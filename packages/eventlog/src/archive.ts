/**
 * The move of old events to a backup store, for the retention `archive`.
 *
 * - The step puts the events of one batch into the store as JSON lines, and only then removes them from the log. Thus a
 *   stop between the two leaves each event in the log, and the next step puts the same bytes again.
 * - The store is a parameter: a function that keeps bytes and gives their id, for example a content-addressed blob store.
 *
 * This module has no browser and no Node import.
 */

import { type Awaitable } from "./backend.js";
import { encodeEvent } from "./identity.js";
import { type ArchiveBatch } from "./log.js";
import { observeAsync } from "./telemetry.js";

/** A store of bytes. `put` ends when the store has the bytes, and gives their id. */
export interface ArchiveStore {
  put(bytes: Uint8Array): Promise<string>;
}

/** The part of a log that gives and removes its old events. The log on one file, the log in a thread and the log on two hosts have it. */
export interface ArchiveSource {
  archivable(options?: { readonly limit?: number | undefined }): Awaitable<readonly ArchiveBatch[]>;
  dropArchived(batch: ArchiveBatch): Awaitable<object>;
}

/** One batch that moved: its type, its time range, its count of events and the id of its bytes in the store. */
export interface ArchivedBatch {
  readonly type: string;
  readonly through: string;
  readonly count: number;
  /** The id of the bytes, or `undefined` for a batch with only redacted events. */
  readonly blob: string | undefined;
}

/** The encoder of the platform. */
const encoder = new (globalThis as unknown as { readonly TextEncoder: new () => { encode(text: string): Uint8Array } }).TextEncoder();

/** This function moves one batch of each type with the retention `archive`. An empty list tells that no event is old. */
export function archiveStep(log: ArchiveSource, store: ArchiveStore, options: { readonly limit?: number | undefined } = {}): Promise<readonly ArchivedBatch[]> {
  return observeAsync("archive", async () => {
    const moved: ArchivedBatch[] = [];
    for (const batch of await log.archivable(options)) {
      const { type, through, events } = batch;
      const blob = events.length === 0 ? undefined : await store.put(encoder.encode(events.map((event) => `${encodeEvent(event)}\n`).join("")));
      await log.dropArchived(batch);
      moved.push({ type, through, count: events.length, blob });
    }
    return moved;
  });
}
