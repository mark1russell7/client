/**
 * The reader half of a live query: the transport strategies and the reader that applies the messages.
 *
 * A strategy opens one session from a position and gives its messages. Each strategy gives the messages of the format
 * `live-query/1`, so the reader is the same for each one:
 *
 * - `stream`: the procedure `<path>.watch` through `stream` of a client. Over a WebSocket transport this is the strategy
 *   `websocket`, over the HTTP transport `http-stream`, and over a local transport `local`.
 * - `long-poll`: the procedure `<path>.read` with `waitMs`, one call after the other.
 * - `poll`: the procedure `<path>.read` with no wait, one call each `everyMs`.
 *
 * The reader opens a new session from its position after an error or the end of a stream. A gap that a `caught-up` or a
 * `beat` shows also opens a new session.
 */

import { pathToMethod, realClock, type Clock, type Method } from "@procedures/client";
import { countLiveMessage, countLiveStale, liveReopened, type LiveReopenReason } from "../../telemetry.js";
import { liveAbort, readLiveMessage, type LiveMessage, type LiveSignal, type LiveReadInput, type LiveReadOutput, type LiveRow, type LiveWatchInput } from "./format.js";
import { applyLiveMessage, emptyLiveState, liveRows, liveSince, type LiveState } from "./apply.js";

/** The names of the five strategies. The three stream strategies differ only in the transport of the client. */
export const LIVE_STRATEGIES = ["local", "websocket", "http-stream", "long-poll", "poll"] as const;

/** The name of a strategy. */
export type LiveStrategyName = (typeof LIVE_STRATEGIES)[number];

/** One transport strategy of a live query. */
export interface LiveStrategy {
  /** The name of the strategy in the telemetry. */
  readonly name: string;
  /**
   * This method opens one session from `since` and gives its messages. It ends at the abort, and it throws at an error of
   * the transport. `log` is the log of the last snapshot of the reader.
   */
  open(since: number | undefined, signal: LiveSignal, log?: string): AsyncIterable<LiveMessage>;
}

/** The parts of a client that the strategies use. A `Client` of `@procedures/client` has them. */
export interface LiveCaller {
  call<TReq, TRes>(method: Method, payload: TReq, options?: { readonly signal?: LiveSignal }): Promise<TRes>;
  stream<TReq, TRes>(method: Method, payload: TReq, options?: { readonly signal?: LiveSignal }): AsyncIterable<TRes>;
}

/** This function gives a message of the format, or throws for data that is not a message. */
function checked(data: unknown): LiveMessage {
  const message = readLiveMessage(data);
  if (message === undefined) throw new TypeError("The data is not a message of the format live-query/1");
  return message;
}

/** This function waits for `ms` on a clock. An abort ends the wait at once. */
function pause(clock: Clock, ms: number, signal: LiveSignal): Promise<void> {
  if (signal.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    const done = (): void => {
      cancel();
      signal.removeEventListener("abort", done);
      resolve();
    };
    const cancel = clock.after(ms, done);
    signal.addEventListener("abort", done, { once: true });
  });
}

/**
 * This function gives the stream strategy: the procedure `<path>.watch` through `stream` of the client. Give the name of
 * the transport of the client: `websocket`, `http-stream` or `local`.
 */
export function streamStrategy(caller: LiveCaller, path: readonly string[], name: "local" | "websocket" | "http-stream" = "websocket"): LiveStrategy {
  const method = pathToMethod([...path, "watch"]);
  return {
    name,
    async *open(since, signal, log) {
      for await (const data of caller.stream<LiveWatchInput, unknown>(method, since === undefined ? {} : { since, ...(log === undefined ? {} : { log }) }, { signal })) {
        if (signal.aborted) return;
        yield checked(data);
      }
    },
  };
}

/** The options of the poll strategies. */
export interface LivePollOptions {
  /** The clock of the waits between two polls. */
  readonly clock?: Clock | undefined;
}

/**
 * This function gives a poll strategy over the procedure `<path>.read`. One session is one call after the other, from the
 * position of the last answer, until the abort or an error.
 */
function readStrategy(caller: LiveCaller, path: readonly string[], name: string, waitMs: number, everyMs: number, clock: Clock): LiveStrategy {
  const method = pathToMethod([...path, "read"]);
  return {
    name,
    async *open(since, signal, log) {
      let from = since;
      let name = log;
      while (!signal.aborted) {
        const input: LiveReadInput = { ...(from === undefined ? {} : { since: from }), ...(from === undefined || name === undefined ? {} : { log: name }), ...(waitMs > 0 && from !== undefined ? { waitMs } : {}) };
        const answer = await caller.call<LiveReadInput, LiveReadOutput>(method, input, { signal });
        if (signal.aborted) return;
        for (const data of answer.messages) {
          const message = checked(data);
          if (message.type === "caught-up") from = message.position;
          if (message.type === "snapshot") name = message.log;
          yield message;
        }
        if (everyMs > 0) await pause(clock, everyMs, signal);
      }
    },
  };
}

/** This function gives the long-poll strategy: each read waits on the server for a change, `waitMs` at most. */
export function longPollStrategy(caller: LiveCaller, path: readonly string[], waitMs = 25_000, options: LivePollOptions = {}): LiveStrategy {
  return readStrategy(caller, path, "long-poll", waitMs, 0, options.clock ?? realClock);
}

/** This function gives the poll strategy: one read each `everyMs`. */
export function pollStrategy(caller: LiveCaller, path: readonly string[], everyMs = 2_000, options: LivePollOptions = {}): LiveStrategy {
  return readStrategy(caller, path, "poll", 0, everyMs, options.clock ?? realClock);
}

/** The options of a reader. */
export interface LiveReaderOptions {
  /** This function gets the rows after each change of the rows. */
  readonly onChange?: ((rows: readonly LiveRow[]) => void) | undefined;
  /** The wait before a new session after an error or the end of a stream, in ms. The default is 250. */
  readonly retryMs?: number | undefined;
  /** The clock of the waits. */
  readonly clock?: Clock | undefined;
  /**
   * The longest time with no message, in ms. Then the reader ends the session and opens a new one, because a connection can
   * die with no error. Give a time longer than the beats of the server and the waits of a long poll. The default is 45000.
   */
  readonly idleMs?: number | undefined;
}

/** A reader of a live query. */
export interface LiveReader {
  /** The state of the reader: its entries and its positions. */
  readonly state: LiveState;
  /** This method gives the rows, in the order of their ids. */
  rows(): LiveRow[];
  /** This promise resolves after the first snapshot. */
  readonly ready: Promise<void>;
  /** The count of the sessions that the reader opened. */
  readonly sessions: number;
  /** This method stops the reader. A second call does nothing. */
  close(): void;
}

/** The error that ends a session when the reader sees a gap. */
class BehindError extends Error {
  override readonly name = "LiveBehindError";
}

/** The error that ends a session with no message for the idle time. */
class IdleError extends Error {
  override readonly name = "LiveIdleError";
}

/**
 * This function gives the messages of a session until its abort. A transport that does not stop at the abort does not keep
 * the reader: the reader stops its wait, and the iterator gets `return`.
 */
async function* untilAbort(messages: AsyncIterable<LiveMessage>, signal: LiveSignal): AsyncGenerator<LiveMessage> {
  const iterator = messages[Symbol.asyncIterator]();
  let stop!: () => void;
  const aborted = new Promise<undefined>((resolve) => (stop = () => resolve(undefined)));
  signal.addEventListener("abort", stop, { once: true });
  if (signal.aborted) stop();
  try {
    while (true) {
      const next = await Promise.race([iterator.next(), aborted]);
      if (next === undefined || next.done === true) return;
      yield next.value;
    }
  } finally {
    signal.removeEventListener("abort", stop);
    // The end of a transport that does not stop can reject: the session is over, so the reader drops it.
    void Promise.resolve(iterator.return?.()).catch(() => undefined);
  }
}

/**
 * This function starts a reader of a live query over a strategy. The reader applies each message by the rule of
 * `applyLiveMessage`. After a cut, an end or a gap, it opens a new session from its position.
 */
export function readLiveQuery(strategy: LiveStrategy, options: LiveReaderOptions = {}): LiveReader {
  const { onChange, retryMs = 250, clock = realClock, idleMs = 45_000 } = options;
  const state = emptyLiveState();
  const stop = liveAbort();
  let sessions = 0;
  let resolveReady!: () => void;
  const ready = new Promise<void>((resolve) => (resolveReady = resolve));

  const run = async (): Promise<void> => {
    while (!stop.signal.aborted) {
      sessions++;
      const session = liveAbort();
      const end = (): void => session.abort();
      stop.signal.addEventListener("abort", end, { once: true });
      let reason: LiveReopenReason = "end";
      let failure: unknown;
      let idle = false;
      let cancelIdle = (): void => undefined;
      const watchIdle = (): void => {
        cancelIdle();
        cancelIdle = clock.after(idleMs, () => {
          idle = true;
          session.abort();
        });
      };
      try {
        watchIdle();
        for await (const message of untilAbort(strategy.open(liveSince(state), session.signal, state.log), session.signal)) {
          watchIdle();
          countLiveMessage("client", message.type);
          const applied = applyLiveMessage(state, message);
          countLiveStale(applied.stale, strategy.name);
          if (message.type === "snapshot") resolveReady();
          if (applied.changed) onChange?.(liveRows(state));
          if (applied.behind) throw new BehindError("The reader misses changes");
        }
        if (idle) throw new IdleError("The session sent no message for the idle time");
      } catch (error) {
        reason = error instanceof BehindError ? "behind" : "error";
        failure = idle ? new IdleError("The session sent no message for the idle time") : error;
      } finally {
        cancelIdle();
        session.abort();
        stop.signal.removeEventListener("abort", end);
      }
      if (stop.signal.aborted) return;
      liveReopened(strategy.name, reason, reason === "error" ? failure : undefined);
      // A gap opens the next session at once. An error or an end waits first, so a server that is down gets no flood of calls.
      if (reason !== "behind") await pause(clock, retryMs, stop.signal);
    }
  };
  void run();

  return {
    state,
    rows: () => liveRows(state),
    ready,
    get sessions() {
      return sessions;
    },
    close: () => stop.abort(),
  };
}
