/**
 * The server half of a live query: a source of rows and changes, and the messages of a session.
 *
 * A `LiveSource` gives the rows of one query at a position, and the changes after a position. `liveSession` makes the
 * messages of a stream from a source, and `liveAnswer` makes the messages of one read. The two give the same messages, so
 * each transport has one format.
 *
 * An `AsyncLiveSource` is a source whose log is in another process, for example a message broker. A session takes the two kinds.
 *
 * `memoryLiveSource` is a source in memory. Its positions are the count of its writes, so the change counter of a host
 * fits it.
 */

import { realClock, type Clock } from "@procedures/client";
import type { LiveChanges, LiveMessage, LiveOut, LiveResetReason, LiveRow, LiveSignal, LiveSnapshot } from "./format.js";

/** The changes after a position, or the reason that the source cannot give them. */
export type LiveChangesSince = { readonly ok: true; readonly changes: LiveChanges } | { readonly ok: false; readonly reason: LiveResetReason };

/** A source of the rows and the changes of one query. */
export interface LiveSource {
  /** The name of the log of the positions. A source gives it when its log can start again with the same positions. */
  readonly log?: string | undefined;
  /** This method gives the position of the last change. */
  head(): number;
  /** This method gives each row of the query at the head. */
  snapshot(): LiveSnapshot;
  /** This method gives the changes of the query after `since`, up to the head. */
  changesSince(since: number): LiveChangesSince;
  /**
   * This method waits for a change after `position`, for `ms` at most. It resolves with `true` for a change, else with
   * `false`. An abort resolves it with `false`.
   */
  wait(position: number, ms: number, signal?: LiveSignal): Promise<boolean>;
}

/** A source that can await its log and its rows. Each `LiveSource` is one too. A rejected call ends the session, and its reader starts again from its position. */
export interface AsyncLiveSource extends Pick<LiveSource, "log" | "wait"> {
  /** This method gives the position of the last change. */
  head(): number | Promise<number>;
  /** This method gives each row of the query at the head. */
  snapshot(): LiveSnapshot | Promise<LiveSnapshot>;
  /** This method gives the changes of the query after `since`, up to the head. */
  changesSince(since: number): LiveChangesSince | Promise<LiveChangesSince>;
}

/** The answer for a position of another log. */
const OTHER_LOG: LiveChangesSince = { ok: false, reason: "ahead" };

/** This function tells that the last snapshot of a reader came from another log. */
const isOtherLog = (source: Pick<LiveSource, "log">, log: string | undefined): boolean => log !== undefined && source.log !== undefined && log !== source.log;

/** This function gives the messages of the changes after `since`. */
const changeMessages = (changes: LiveChanges, since: number): LiveMessage[] => [...(changes.position > since ? [changes] : []), { type: "caught-up", position: changes.position }];

/** This function gives the messages of a snapshot. With a reason, a reset comes first. */
const snapshotMessages = (snapshot: LiveSnapshot, reason?: LiveResetReason): LiveMessage[] => [
  ...(reason === undefined ? [] : [{ type: "reset", reason } as const]),
  snapshot,
  { type: "caught-up", position: snapshot.position },
];

/**
 * This function gives the messages of the start of a session or of a read from `since`. `log` is the log of the last
 * snapshot of the reader. A position of another log gives a reset. When the head moved with no change of the query, the
 * changes have no row, so that the position of the reader moves too.
 */
export function liveOpening(source: LiveSource, since: number | undefined, log?: string): LiveMessage[] {
  if (since === undefined) return snapshotMessages(source.snapshot());
  const found = isOtherLog(source, log) ? OTHER_LOG : source.changesSince(since);
  return found.ok ? changeMessages(found.changes, since) : snapshotMessages(source.snapshot(), found.reason);
}

/** This function is `liveOpening` for a source that can await its log. */
export async function asyncLiveOpening(source: AsyncLiveSource, since: number | undefined, log?: string): Promise<LiveMessage[]> {
  if (since === undefined) return snapshotMessages(await source.snapshot());
  const found = isOtherLog(source, log) ? OTHER_LOG : await source.changesSince(since);
  return found.ok ? changeMessages(found.changes, since) : snapshotMessages(await source.snapshot(), found.reason);
}

/** This function gives the position after some messages: the position of the last message with a position. */
function positionAfter(messages: readonly LiveMessage[], before: number | undefined): number | undefined {
  let position = before;
  for (const message of messages) if (message.type !== "reset") position = message.position;
  return position;
}

/** The options of a session. */
export interface LiveSessionOptions {
  /** The position of the reader. With no position, the session starts with a snapshot. */
  readonly since?: number | undefined;
  /** The log of the last snapshot of the reader. */
  readonly log?: string | undefined;
  /** The time between two beats of an idle session, in ms. The default is 15000. */
  readonly beatMs?: number | undefined;
  /** The end of the session. */
  readonly signal?: LiveSignal | undefined;
}

/** The default time between two beats, in ms. */
export const DEFAULT_LIVE_BEAT_MS = 15_000;

/**
 * This function gives the messages of one stream session. The session starts with a snapshot or the changes after `since`,
 * then `caught-up`. Then it sends the changes of each write, and a beat when no write comes in `beatMs`. It ends at the abort.
 */
export async function* liveSession(source: AsyncLiveSource, options: LiveSessionOptions = {}): AsyncGenerator<LiveMessage> {
  const { beatMs = DEFAULT_LIVE_BEAT_MS, signal } = options;
  const opening = await asyncLiveOpening(source, options.since, options.log);
  yield* opening;
  let sent = positionAfter(opening, options.since) ?? (await source.head());
  const aborted = (): boolean => signal?.aborted === true;
  // no-raw-loop: the items of one stream, which its reader pulls (ends when the reader stops the stream)
  while (!aborted()) {
    const moved = await source.wait(sent, beatMs, signal);
    if (aborted()) return;
    if (!moved) {
      yield { type: "beat", position: sent };
      continue;
    }
    const next = await asyncLiveOpening(source, sent);
    // The opening ends with caught-up. In a running session, the changes alone are enough.
    yield* next.filter((message) => message.type !== "caught-up");
    sent = positionAfter(next, sent) ?? sent;
  }
}

/** This function gives the answer of one read from `since`. With `waitMs`, it waits for a change after `since` first. */
export async function liveAnswer(source: AsyncLiveSource, since: number | undefined, waitMs = 0, signal?: LiveSignal, log?: string): Promise<LiveMessage[]> {
  if (since !== undefined && waitMs > 0 && (await source.head()) === since) await source.wait(since, waitMs, signal);
  return asyncLiveOpening(source, since, log);
}

/** One write of a memory source: a row, or the delete of an id. */
export type LiveSourceWrite = { readonly type: "set"; readonly id: string; readonly values: Readonly<Record<string, unknown>> } | { readonly type: "delete"; readonly id: string };

/** The options of a memory source. */
export interface MemoryLiveSourceOptions {
  /** The rule of the query: a row is in the query when it gives `true`. The default admits each row. */
  readonly admits?: ((values: Readonly<Record<string, unknown>>) => boolean) | undefined;
  /** The count of the changes that the source keeps. A reader before them gets a reset and a snapshot. The default is 1000. */
  readonly keep?: number | undefined;
  /** The clock of the waits. */
  readonly clock?: Clock | undefined;
  /** The name of the log of the positions. Give a new name at each start, because the positions start again at 0. */
  readonly log?: string | undefined;
}

/** A source in memory, with its writes. */
export interface MemoryLiveSource extends LiveSource {
  /** This method does one write and gives its position. A write that does not change the query is a position too. */
  write(write: LiveSourceWrite): number;
  /** This method gives the current rows of the query, in the order of their ids. */
  rows(): LiveRow[];
}

/** One change of the log of a memory source: the row at a position, or `null` for a row that left the query. */
interface LoggedChange {
  readonly position: number;
  readonly id: string;
  readonly row: LiveRow | null;
}

/** This function gives a source in memory. Its first write has the position 1, and the empty source has the position 0. */
export function memoryLiveSource(options: MemoryLiveSourceOptions = {}): MemoryLiveSource {
  const { admits = () => true, keep = 1000, clock = realClock, log: name } = options;
  const rows = new Map<string, LiveRow>();
  const log: LoggedChange[] = [];
  let head = 0;
  /** The position before the first change of the log. A reader at or after it gets changes. */
  let oldest = 0;
  const waiters = new Set<() => void>();

  const sorted = (): LiveRow[] => [...rows.values()].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  return {
    log: name,
    head: () => head,
    rows: sorted,
    snapshot: () => ({ type: "snapshot", position: head, ...(name === undefined ? {} : { log: name }), rows: sorted() }),
    changesSince(since) {
      if (since > head) return { ok: false, reason: "ahead" };
      if (since < oldest) return { ok: false, reason: "too-old" };
      const last = new Map<string, LoggedChange>();
      for (const change of log) if (change.position > since) last.set(change.id, change);
      const changed: LiveRow[] = [];
      const out: LiveOut[] = [];
      for (const { id, position, row } of last.values()) {
        if (row === null) out.push({ id, version: position });
        else changed.push(row);
      }
      return { ok: true, changes: { type: "changes", from: since, position: head, rows: changed, out } };
    },
    write(write) {
      head++;
      const had = rows.has(write.id);
      const row = write.type === "set" && admits(write.values) ? { id: write.id, version: head, values: write.values } : null;
      if (row !== null) rows.set(write.id, row);
      else rows.delete(write.id);
      if (row !== null || had) log.push({ position: head, id: write.id, row });
      while (log.length > keep) oldest = log.shift()!.position;
      for (const wake of [...waiters]) wake();
      return head;
    },
    wait(position, ms, signal) {
      if (head > position) return Promise.resolve(true);
      if (signal?.aborted === true) return Promise.resolve(false);
      return new Promise((resolve) => {
        const done = (moved: boolean): void => {
          waiters.delete(wake);
          cancel();
          signal?.removeEventListener("abort", stop);
          resolve(moved);
        };
        const wake = (): void => {
          if (head > position) done(true);
        };
        const stop = (): void => done(false);
        waiters.add(wake);
        const cancel = clock.after(ms, stop);
        signal?.addEventListener("abort", stop, { once: true });
      });
    },
  };
}
