/**
 * A source of a live query for a store with no log of its changes. The host reads the whole query again after a sign of
 * a change, for example a doorbell or a file watch. The source compares the read with the rows that it has, and the
 * reader gets only the difference.
 */

import { canonicalJson } from "@mark1russell7/rigor-generators";
import type { LiveRow } from "./format.js";
import { memoryLiveSource, type LiveSource, type MemoryLiveSourceOptions } from "./source.js";

/** One row of a read of the query. */
export type ReadRow = Pick<LiveRow, "id" | "values">;

/** The difference between the rows of a source and a read. */
export interface ReadDifference {
  /** The rows of the read that are new or different, in the order of the read. */
  readonly changed: readonly ReadRow[];
  /** The ids of the rows that are not in the read. */
  readonly left: readonly string[];
}

/** The options of a read source. The host reads the query, so there is no rule for its rows. */
export type ReadLiveSourceOptions = Omit<MemoryLiveSourceOptions, "admits">;

/** A source that takes whole reads of its query. */
export interface ReadLiveSource extends LiveSource {
  /**
   * This method takes a whole read of the query, and it gives the difference from the read before. A read with no
   * difference moves no position and wakes no reader. When an id is in the read two times, its last row counts.
   */
  take(read: readonly ReadRow[]): ReadDifference;
  /** This method gives the current rows of the query, in the order of their ids. */
  rows(): LiveRow[];
}

/**
 * This function gives a source that takes whole reads. It has no row before the first read.
 *
 * It does not need a sign for each change: one read after a gap in the signs gives each change of the gap. The order of the
 * keys of a row is not a difference.
 */
export function readLiveSource(options: ReadLiveSourceOptions = {}): ReadLiveSource {
  const source = memoryLiveSource(options);
  let texts = new Map<string, string>();
  return {
    log: source.log,
    head: () => source.head(),
    rows: () => source.rows(),
    snapshot: () => source.snapshot(),
    changesSince: (since) => source.changesSince(since),
    wait: (position, ms, signal) => source.wait(position, ms, signal),
    take(read) {
      const last = new Map(read.map((row) => [row.id, row]));
      // Each text comes before the first write, so a row that has no JSON text changes nothing.
      const next = new Map([...last].map(([id, { values }]) => [id, canonicalJson(values)]));
      const changed = [...last.values()].filter(({ id }) => texts.get(id) !== next.get(id));
      const left = [...texts.keys()].filter((id) => !next.has(id));
      texts = next;
      // The writes have no wait between them, so a session wakes after the last one and sends them as one message.
      for (const { id, values } of changed) source.write({ type: "set", id, values });
      for (const id of left) source.write({ type: "delete", id });
      return { changed, left };
    },
  };
}
