/**
 * A live query as the remote of a saved copy: the rows stay after a restart, and a page opens offline.
 *
 * `liveQueryRemote` gives one object that is a read-only collection storage and its push feed. A `HybridStorage` of
 * `@procedures/store` in the mode `read-only` keeps the rows in its local copy and the position in its sync state. In a
 * browser, both are in IndexedDB. Thus the package has no store of its own.
 *
 * - `getChangesSince(cursor)` opens a session from the position of the copy. It gives the changes up to `caught-up`, or
 *   each row when the server cannot give the changes after the position.
 * - While a listener is there, the session stays open. Each later message goes to the listener as a delta, so the copy
 *   applies it with no read.
 * - A cut, the end of a session, or a gap asks the copy to read again from its saved position. So only the copy decides
 *   where the next session starts, and the answer has only the changes after that position.
 * - The cursor has the position, and the name of the log when a snapshot gives one.
 */

import { realClock, type Clock } from "@procedures/client";
import type { CollectionStorage, StorageChanges } from "@procedures/collections";
import { countLiveMessage, countLiveOpening, liveReopened, type LiveReopenReason } from "../../telemetry.js";
import { applyLiveMessage, emptyLiveState, liveRows, NO_POSITION } from "./apply.js";
import { liveAbort, type LiveAbort, type LiveMessage, type LiveRow, type LiveSignal } from "./format.js";
import type { LiveStrategy } from "./reader.js";
import { untilAbort } from "./session.js";

/** The changes of one message: the rows and the ids that left between two cursors. */
export interface LiveRemoteChanges extends StorageChanges<LiveRow> {
  /** The cursor before the changes. */
  readonly since: string;
}

/** The functions that get the pushes of a remote. The listener of a `HybridStorage` has them. */
export interface LiveRemoteListener {
  /** This function gets the changes of one message. */
  onChanges(changes: LiveRemoteChanges): void;
  /** This function gets a hint. The remote gives one only with `reset`: the copy reads each row again. */
  onHint?(hint: { readonly changed: readonly string[]; readonly deleted: readonly string[]; readonly reset?: boolean }): void;
  /** This function tells that the copy reads the changes after its cursor. */
  onGap(): void;
}

/** A live query as a read-only collection storage and its push feed. */
export interface LiveQueryRemote extends CollectionStorage<LiveRow> {
  getEntries(): Promise<Array<[string, LiveRow]>>;
  getIds(): Promise<string[]>;
  getChangesSince(since?: string): Promise<StorageChanges<LiveRow>>;
  /** This method starts the pushes to a listener, and gives the function that stops them. A remote has one listener. */
  subscribe(listener: LiveRemoteListener): () => void;
}

/** The options of `liveQueryRemote`. */
export interface LiveQueryRemoteOptions {
  /** The wait before a new session after the first failure, in ms. Each later failure doubles it. The default is 250. */
  readonly retryMs?: number | undefined;
  /** The longest wait before a new session, in ms. The default is 30000. */
  readonly maxRetryMs?: number | undefined;
  /** The longest time with no message, in ms. Then the remote ends the session. The default is 45000. */
  readonly idleMs?: number | undefined;
  /** The clock of the waits. */
  readonly clock?: Clock | undefined;
}

/**
 * The code of a `LiveRemoteError`.
 *
 * - `LIVE_UNAVAILABLE`: the session failed or ended. A later read can work.
 * - `LIVE_BEHIND`: the session did not give each change after the position.
 * - `LIVE_READ_ONLY`: a live query takes no write.
 * - `LIVE_CLOSED`: the remote is closed.
 */
export type LiveRemoteErrorCode = "LIVE_UNAVAILABLE" | "LIVE_BEHIND" | "LIVE_READ_ONLY" | "LIVE_CLOSED";

/** The error of a remote of a live query. */
export class LiveRemoteError extends Error {
  override readonly name = "LiveRemoteError";
  readonly code: LiveRemoteErrorCode;
  /** This field is `true` when a later call can work. */
  readonly retryable: boolean;

  constructor(code: LiveRemoteErrorCode, message: string, cause?: unknown) {
    super(message, cause === undefined ? undefined : { cause });
    this.code = code;
    this.retryable = code === "LIVE_UNAVAILABLE" || code === "LIVE_BEHIND";
  }
}

/** A place in the changes of a server: a position, and the log that it belongs to. */
interface Cursor {
  readonly position: number;
  readonly log: string | undefined;
}

/** A session that a remote opened: its messages, its end and the last position that it gave to the copy. */
interface Session {
  readonly messages: AsyncIterator<LiveMessage>;
  readonly abort: LiveAbort;
  log: string | undefined;
  last: number;
}

/** `open` of a strategy, with the log of the last snapshot. A strategy that knows no log drops it. */
type OpenFrom = (since: number | undefined, signal: LiveSignal, log?: string) => AsyncIterable<LiveMessage>;

/** This function gives the text of a cursor. */
const cursorText = (position: number, log: string | undefined): string => (log === undefined ? String(position) : `${position}@${log}`);

/** This function reads the text of a cursor. It gives `undefined` for another text, and the copy then reads each row. */
function readCursor(text: string | undefined): Cursor | undefined {
  const found = text === undefined ? null : /^(\d{1,15})(?:@(.+))?$/s.exec(text);
  return found === null ? undefined : { position: Number(found[1]), log: found[2] };
}

/**
 * This function gives a live query as the remote of a saved copy. Give it to a `HybridStorage` as its remote and as its
 * `feed`, with the mode `read-only`.
 *
 * The items of the copy are the rows of the query: `{ id, version, values }`. A read of the remote itself, for example
 * `get`, reads a snapshot. The copy answers its reads from its rows.
 */
export function liveQueryRemote(strategy: LiveStrategy, options: LiveQueryRemoteOptions = {}): LiveQueryRemote {
  const { retryMs = 250, maxRetryMs = 30_000, idleMs = 45_000, clock = realClock } = options;
  let listener: LiveRemoteListener | undefined;
  /** The session that sends its changes to the listener, or the session that a read opens. */
  let current: Session | undefined;
  let failures = 0;
  let closed = false;
  let cancelRetry = (): void => undefined;
  const reads = new Set<LiveAbort>();
  let snapshot: Promise<LiveRow[]> | undefined;

  /** This generator gives the messages of a session. A time with no message ends it with an error. */
  async function* messagesOf(since: Cursor | undefined, abort: LiveAbort): AsyncGenerator<LiveMessage> {
    let idle = false;
    let cancelIdle = (): void => undefined;
    const watchIdle = (): void => {
      cancelIdle();
      cancelIdle = clock.after(idleMs, () => {
        idle = true;
        abort.abort();
      });
    };
    try {
      watchIdle();
      for await (const message of untilAbort((strategy.open as OpenFrom).call(strategy, since?.position, abort.signal, since?.log), abort.signal)) {
        watchIdle();
        countLiveMessage("client", message.type);
        yield message;
      }
      if (idle) throw new LiveRemoteError("LIVE_UNAVAILABLE", "The session sent no message for the idle time");
    } finally {
      cancelIdle();
      abort.abort();
    }
  }

  /**
   * This function reads the start of a session, up to its first `caught-up`. A `caught-up` after a position that the
   * messages did not reach is a gap.
   */
  async function readOpening(session: Session, since: Cursor | undefined): Promise<StorageChanges<LiveRow>> {
    const state = emptyLiveState();
    if (since !== undefined) state.floor = state.position = since.position;
    let full = since === undefined;
    while (true) {
      const next = await session.messages.next();
      if (next.done === true) throw new LiveRemoteError("LIVE_UNAVAILABLE", "The session ended before its first caught-up");
      const message = next.value;
      if (message.type === "caught-up") {
        if (state.position === NO_POSITION || message.position > state.position) throw new LiveRemoteError("LIVE_BEHIND", "The session did not give each change");
        session.last = state.position;
        const entries = [...state.entries];
        countLiveOpening(strategy.name, full ? "snapshot" : "changes");
        return {
          version: cursorText(state.position, session.log),
          full,
          changed: liveRows(state).map((row) => [row.id, row]),
          deleted: full ? [] : entries.filter(([, { values }]) => values === undefined).map(([id]) => id),
        };
      }
      if (message.type === "reset") {
        full = true;
        session.log = undefined;
      } else if (message.type === "snapshot" && message.position > state.floor) {
        full = true;
        session.log = (message as { readonly log?: string }).log;
      }
      applyLiveMessage(state, message);
    }
  }

  /** This function opens a session from a cursor. */
  const open = (since: Cursor | undefined): Session => {
    const abort = liveAbort();
    return { messages: messagesOf(since, abort), abort, log: since?.log, last: NO_POSITION };
  };

  /** This function ends the current session and the wait for the next one. */
  const drop = (): void => {
    cancelRetry();
    cancelRetry = (): void => undefined;
    const session = current;
    current = undefined;
    session?.abort.abort();
  };

  /** This function asks the listener to read again after a wait. */
  const retryLater = (reason: LiveReopenReason, error?: unknown): void => {
    drop();
    if (listener === undefined || closed) return;
    liveReopened(strategy.name, reason, error);
    const wait = Math.min(retryMs * 2 ** Math.min(failures, 30), maxRetryMs);
    failures++;
    cancelRetry = clock.after(wait, () => listener?.onGap());
  };

  /** This function gives the later messages of a session to the listener, until the session ends or another one starts. */
  async function follow(session: Session): Promise<void> {
    try {
      while (true) {
        const next = await session.messages.next();
        if (current !== session) return;
        if (next.done === true) return retryLater("end");
        const message = next.value;
        failures = 0;
        switch (message.type) {
          case "changes":
            session.last = Math.max(session.last, message.position);
            // A gap or a message that comes two times: the copy compares `since` with its cursor, and reads again.
            listener?.onChanges({
              since: cursorText(message.from, session.log),
              version: cursorText(message.position, session.log),
              full: false,
              changed: message.rows.map((row) => [row.id, row]),
              deleted: message.out.map(({ id }) => id),
            });
            break;
          case "caught-up":
          case "beat":
            if (message.position <= session.last) break;
            drop();
            liveReopened(strategy.name, "behind");
            return listener?.onGap();
          case "snapshot":
          case "reset":
            // The rows of the copy do not apply now. A read from the saved position does not tell this, so the copy reads each row.
            drop();
            liveReopened(strategy.name, "behind");
            return listener?.onHint === undefined ? listener?.onGap() : listener.onHint({ changed: [], deleted: [], reset: true });
        }
      }
    } catch (error) {
      if (current === session) retryLater("error", error);
    }
  }

  /** This function gives the error of a session as a `LiveRemoteError`. */
  const failureOf = (error: unknown): LiveRemoteError =>
    closed ? new LiveRemoteError("LIVE_CLOSED", "The remote of the live query is closed") : error instanceof LiveRemoteError ? error : new LiveRemoteError("LIVE_UNAVAILABLE", "The session of the live query failed", error);

  /** This function throws after `close()`. */
  const assertOpen = (): void => {
    if (closed) throw new LiveRemoteError("LIVE_CLOSED", "The remote of the live query is closed");
  };

  async function getChangesSince(since?: string): Promise<StorageChanges<LiveRow>> {
    assertOpen();
    let cursor = readCursor(since);
    // The session gave each change up to its last position, and the copy has them: a new session has nothing more.
    if (current !== undefined && cursor !== undefined && since === cursorText(current.last, current.log)) return { version: since, full: false, changed: [], deleted: [] };
    while (true) {
      drop();
      const session = (current = open(cursor));
      try {
        const changes = await readOpening(session, cursor);
        if (current === session) {
          if (listener === undefined) drop();
          else {
            failures = 0;
            void follow(session);
          }
        }
        return changes;
      } catch (error) {
        session.abort.abort();
        const failure = failureOf(error);
        // The server did not give each change after the position: each row is always a full answer.
        if (failure.code === "LIVE_BEHIND" && cursor !== undefined && current === session) {
          liveReopened(strategy.name, "behind");
          cursor = undefined;
          continue;
        }
        if (current === session) retryLater("error", failure.cause ?? failure);
        throw failure;
      }
    }
  }

  /** This function reads each row in a session of its own. The reads at the same time share it. */
  const readRows = (): Promise<LiveRow[]> => {
    if (closed) return Promise.reject(failureOf(undefined));
    snapshot ??= (async () => {
      const session = open(undefined);
      reads.add(session.abort);
      try {
        return (await readOpening(session, undefined)).changed.map(([, row]) => row);
      } catch (error) {
        throw failureOf(error);
      } finally {
        reads.delete(session.abort);
        session.abort.abort();
        snapshot = undefined;
      }
    })();
    return snapshot;
  };

  const refused = (): Promise<never> => Promise.reject(new LiveRemoteError("LIVE_READ_ONLY", "A live query takes no write"));

  return {
    getChangesSince,
    subscribe(next) {
      if (listener !== undefined) throw new TypeError("The remote of a live query has one listener");
      assertOpen();
      listener = next;
      next.onGap();
      return () => {
        if (listener !== next) return;
        listener = undefined;
        drop();
      };
    },
    getAll: readRows,
    getEntries: async () => (await readRows()).map((row) => [row.id, row]),
    getIds: async () => (await readRows()).map(({ id }) => id),
    get: async (id) => (await readRows()).find((row) => row.id === id),
    has: async (id) => (await readRows()).some((row) => row.id === id),
    size: async () => (await readRows()).length,
    find: async (predicate) => (await readRows()).filter(predicate),
    getBatch: async (ids) => {
      const wanted = new Set(ids);
      return new Map((await readRows()).filter(({ id }) => wanted.has(id)).map((row) => [row.id, row]));
    },
    set: refused,
    delete: refused,
    clear: refused,
    setBatch: refused,
    deleteBatch: refused,
    close: () => {
      closed = true;
      listener = undefined;
      drop();
      for (const abort of reads) abort.abort();
      return Promise.resolve();
    },
  };
}
