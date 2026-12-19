/**
 * The apply rule of a live query: by id and version. A reader applies each message of the format `live-query/1` with
 * `applyLiveMessage`. The rule gives the same rows for any order of the messages, and for a message that comes two times.
 *
 * - The reader keeps an entry for each id: a row, or a mark of a row that left. Each entry has its version.
 * - A row or an out applies only when its version is larger than the known version of its id. The known version is the
 *   version of the entry, else the floor.
 * - The floor is the position of the latest snapshot. A snapshot holds each row up to its position, so a change at or
 *   before the floor is old.
 * - A snapshot after the floor replaces each entry at or before its position, and keeps each later entry.
 * - The position goes forward only when a message starts at or before it. The reader keeps the ranges of the changes
 *   that come early, and joins them when the gap closes. So a gap stays visible, and the next session starts before it.
 */

import type { LiveMessage, LiveRow } from "./format.js";

/** The position of a reader with no message. */
export const NO_POSITION = -1;

/** One entry of a reader: a row, or the mark of a row that left the query (`values` is `undefined`). */
export interface LiveEntry {
  readonly version: number;
  readonly values: Readonly<Record<string, unknown>> | undefined;
}

/** The state of one reader of a live query. `applyLiveMessage` changes it. */
export interface LiveState {
  /** The entry of each id, also the marks of the rows that left. */
  readonly entries: Map<string, LiveEntry>;
  /** The position of the latest snapshot, or `NO_POSITION`. */
  floor: number;
  /** The position up to which the reader has each change, or `NO_POSITION`. */
  position: number;
  /** The position of the latest `caught-up` or `beat`, or `NO_POSITION`. */
  head: number;
  /** The ranges of the changes after a gap, as pairs of `from` and `position`. */
  readonly early: Array<readonly [from: number, position: number]>;
}

/** The result of one message. */
export interface LiveApplied {
  /** `true` when the rows changed. */
  readonly changed: boolean;
  /** The count of the rows and outs that the rule did not apply, because a later version is known. */
  readonly stale: number;
  /**
   * `true` when the reader misses changes: a `caught-up` or a `beat` has a position after the position of the reader.
   * Then the reader opens a new session from its position.
   */
  readonly behind: boolean;
}

/** This function gives a new state with no rows. */
export function emptyLiveState(): LiveState {
  return { entries: new Map(), floor: NO_POSITION, position: NO_POSITION, head: NO_POSITION, early: [] };
}

/** This function gives the rows of a state, in the order of their ids. */
export function liveRows(state: LiveState): LiveRow[] {
  return [...state.entries]
    .flatMap(([id, { version, values }]) => (values === undefined ? [] : [{ id, version, values }]))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** This function gives the position to start a session from: the position of the reader, or `undefined` for a snapshot. */
export function liveSince(state: LiveState): number | undefined {
  return state.position === NO_POSITION ? undefined : state.position;
}

/** This function applies one row or out by the rule. It gives `true` when it applied it. */
function applyEntry(state: LiveState, id: string, entry: LiveEntry): boolean {
  const known = state.entries.get(id)?.version ?? state.floor;
  if (entry.version <= known) return false;
  state.entries.set(id, entry);
  return true;
}

/** This function moves the position to `to` when `from` is at or before it, and joins each early range that then fits. */
function advance(state: LiveState, from: number, to: number): void {
  if (state.position === NO_POSITION || from > state.position) {
    if (to > state.position) state.early.push([from, to]);
    return;
  }
  state.position = Math.max(state.position, to);
  let joined = true;
  while (joined) {
    joined = false;
    for (const [index, [start, end]] of state.early.entries()) {
      if (start > state.position) continue;
      state.position = Math.max(state.position, end);
      state.early.splice(index, 1);
      joined = true;
      break;
    }
  }
  for (let index = state.early.length - 1; index >= 0; index--) if (state.early[index]![1] <= state.position) state.early.splice(index, 1);
}

/** This function drops the marks of the rows that left at or before the floor. The floor covers them. */
function dropOldMarks(state: LiveState): void {
  for (const [id, { version, values }] of state.entries) if (values === undefined && version <= state.floor) state.entries.delete(id);
}

/** This function applies one message to the state of a reader, by the rule of this file. */
export function applyLiveMessage(state: LiveState, message: LiveMessage): LiveApplied {
  switch (message.type) {
    case "reset": {
      const changed = liveRows(state).length > 0;
      state.entries.clear();
      state.floor = NO_POSITION;
      state.position = NO_POSITION;
      state.head = NO_POSITION;
      state.early.length = 0;
      return { changed, stale: 0, behind: false };
    }
    case "snapshot": {
      if (message.position <= state.floor) return { changed: false, stale: message.rows.length, behind: false };
      let changed = false;
      for (const [id, { version, values }] of state.entries) {
        if (version > message.position) continue;
        state.entries.delete(id);
        if (values !== undefined) changed = true;
      }
      let stale = 0;
      for (const { id, version, values } of message.rows) {
        if (state.entries.has(id)) stale++;
        else {
          state.entries.set(id, { version, values });
          changed = true;
        }
      }
      state.floor = message.position;
      if (state.position === NO_POSITION) state.position = message.position;
      advance(state, state.position, message.position);
      dropOldMarks(state);
      return { changed, stale, behind: false };
    }
    case "changes": {
      let changed = false;
      let stale = 0;
      for (const { id, version, values } of message.rows) {
        if (applyEntry(state, id, { version, values })) changed = true;
        else stale++;
      }
      for (const { id, version } of message.out) {
        const had = state.entries.get(id)?.values !== undefined;
        if (applyEntry(state, id, { version, values: undefined })) changed ||= had;
        else stale++;
      }
      // A reader with no snapshot has no position, so changes alone do not give it one.
      advance(state, message.from, message.position);
      return { changed, stale, behind: false };
    }
    case "caught-up":
    case "beat":
      state.head = Math.max(state.head, message.position);
      return { changed: false, stale: 0, behind: message.position > state.position };
  }
}
