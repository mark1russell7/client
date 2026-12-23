/**
 * The entry `@procedures/datastore/memory`: an adapter that keeps its rows in memory. A test and a small tool use it,
 * and the contract tests run on it first. The store does the commit, the versions and the feed. The core does the rest.
 */

import { canonicalHash } from "@mark1russell7/rigor-generators";
import { VersionConflictError, versionConflicts, type VersionConflict } from "@procedures/client/query";
import { InMemoryStorage, StorageListeners } from "@procedures/collections";
import { changesOfBatch } from "../batch-changes.js";
import { bucketFamily } from "../blob/family.js";
import { memoryFileBytes } from "../blob/memory.js";
import type { DatastoreRow, StoreAdapter, StoreChange, StoreWrite } from "../contract/adapter.js";
import type { StoreDocuments } from "../contract/documents.js";
import type { StoreBucket } from "../contract/bucket.js";
import type { CapabilityLine, CapabilityList } from "../contract/capabilities.js";
import { CORE_DEFINITIONS, CORE_INDEX, CORE_SEARCH, NO_CALL, NO_GRAPH_LINES, NO_SOURCES, NO_SQL } from "../contract/definition-lines.js";
import type { StoreKeySpace } from "../contract/key-space.js";
import { copyOf } from "../copy.js";
import { documentFamily } from "../document/family.js";
import { keyFamily } from "../key/family.js";
import { memoryRecords, type Clock } from "../key/memory.js";
import { serial } from "../serial.js";
import { memoryDocuments } from "./documents.js";

/** This function makes a line that a contract test shows. */
const line = (level: CapabilityLine["level"], how: string): CapabilityLine => ({ level, how, evidence: "contract" });

/** The reason of a step that the query document does not have. */
const NO_STEP = "The query document has no such step.";

/** The capability list of the memory adapter. */
export const MEMORY_CAPABILITIES: CapabilityList = {
  "filter": line("core", "The core reads the rows and evaluates the query."),
  "totals": line("core", "The core reads the rows and evaluates the query."),
  "link": line("core", "The core reads the rows of each table and joins them."),
  "full-join": line("none", NO_STEP),
  "sets": line("none", NO_STEP),
  "path": line("none", NO_STEP),
  "nested": line("core", "The core reads the documents, opens the lists and evaluates the query."),
  ...CORE_SEARCH,
  "commit": line("store", "One step changes the maps of all the tables."),
  "version": line("store", "The version is a hash of the row, and one step tests it and writes."),
  "values": line("core", "The core reads the types of the catalog before the write."),
  "unique": line("core", "The core reads the rows of the table before the write."),
  "keys": line("core", "The core reads the other table, and follows the delete rule."),
  "feed": line("store", "The adapter tells each commit to its listeners."),
  "kept": line("none", "No program keeps the result of a view."),
  "index": line("none", "A read looks at each row."),
  "explain": line("none", "The adapter does not explain its own work. The datastore gives the plan of a query."),
  "one-record": line("store", "The adapter keeps a copy of the full row."),
  "one-container": line("store", "One step changes the map of the table."),
  "define-namespace": line("store", "The id of a container is its place, so two namespaces can have containers with one name."),
  "define-container": line("core", "The core writes the record. The adapter makes the map of a container at its first write."),
  "define-field": line("core", "The core writes the record. A row keeps a cell of each column."),
  "define-type": line("core", "The core reads the rows, and refuses a type that does not accept a cell."),
  "define-move": line("store", "The id of a container is its place, so a move keeps the data."),
  "define-key": line("core", "The core reads the rows of the table before the change and before each write."),
  "define-link": line("core", "The core reads the two tables before the change and before each write."),
  "key-value": line("store", "The adapter keeps the JSON text of each value in a map."),
  "key-scan": line("store", "The adapter reads each key and sorts them."),
  "key-expiry": line("store", "Each call compares the end time of a key with the clock."),
  "key-swap": line("store", "Each write gives a new version, and one step tests it and writes."),
  "key-count": line("store", "A write has the version of the number that it read, and it starts again after a different write."),
  "key-feed": line("store", "The adapter tells each write to its listeners. The end of a time has no change."),
  "file-value": line("store", "The adapter keeps a copy of the bytes in a map."),
  "file-range": line("store", "The adapter gives a part of the bytes."),
  "file-list": line("store", "The adapter reads each name and sorts them."),
  "file-versions": line("store", "The adapter keeps the last versions of each file."),
  "file-expiry": line("store", "Each call compares the end time of a file with the clock."),
  "file-swap": line("store", "Each write gives a new version, and one step tests it and writes."),
  "file-grace": line("store", "A deleted file keeps its bytes until the end of its grace time."),
  "file-feed": line("store", "The adapter tells each write to its listeners. The end of a time has no change."),
  "document-value": line("store", "The adapter keeps a copy of each document in a map. The core checks its fields and its rules before the write."),
  "document-list": line("store", "The adapter reads each id and sorts them."),
  "document-swap": line("store", "Each write gives a new version, and one step tests it and writes."),
  "document-key": line("store", "One step compares the values of the key with each document and writes."),
  "document-guard": line("none", "No different program can write into the memory of the process."),
  "document-index": line("none", "A read looks at each document."),
  "document-search": line("store", "The adapter reads the words of each document."),
  "document-expiry": line("store", "Each call compares the end time of a document with the clock."),
  "document-size": line("store", "Each write removes the oldest documents that have no place."),
  "document-time": line("store", "The adapter sorts the documents by their times."),
  ...NO_GRAPH_LINES,
  ...NO_SQL,
  ...CORE_DEFINITIONS,
  ...NO_CALL,
  ...NO_SOURCES,
  ...CORE_INDEX,
};

/** The options of `memoryAdapter`. */
export interface MemoryAdapterOptions {
  /** The version of a row. The default is a hash of its canonical JSON form. */
  readonly versionOf?: (row: DatastoreRow) => string | undefined;
  /** The clock of the time limits, in milliseconds. The default is `Date.now`. A test gives its own clock. */
  readonly now?: Clock;
}

/** This function makes an adapter with empty tables. */
export function memoryAdapter({ versionOf = canonicalHash, now = Date.now }: MemoryAdapterOptions = {}): StoreAdapter {
  const collections = new Map<string, InMemoryStorage<DatastoreRow>>();
  const keySpaces = new Map<string, StoreKeySpace>();
  const buckets = new Map<string, StoreBucket>();
  const documents = new Map<string, StoreDocuments>();
  let versions = 0;
  /** This function gives the part of a container, by its id. It makes the part one time. */
  const partOf = <T>(parts: Map<string, T>, id: string, make: (clock: Clock) => T): T => {
    const part = parts.get(id) ?? make(now);
    parts.set(id, part);
    return part;
  };
  const listeners = new StorageListeners<readonly StoreChange[]>();
  const inOrder = serial();
  const storageOf = (stored: string): InMemoryStorage<DatastoreRow> => {
    const storage = collections.get(stored) ?? new InMemoryStorage<DatastoreRow>();
    collections.set(stored, storage);
    return storage;
  };

  /** This function gives the conflicts of the expected versions of a batch with the current rows. */
  const conflictsOf = async (batch: readonly StoreWrite[]): Promise<VersionConflict[]> => {
    const conflicts: VersionConflict[] = [];
    for (const write of batch) {
      if (write.type === "clear" || write.expectedVersion === undefined) continue;
      const row = await storageOf(write.collection).get(write.id);
      conflicts.push(...versionConflicts([[write.id, write.expectedVersion]], () => (row === undefined ? { found: false } : { found: true, value: row }), versionOf));
    }
    return conflicts;
  };

  return {
    system: "memory",
    capabilities: MEMORY_CAPABILITIES,
    versionOf,
    collection: storageOf,
    write: (batch, { origin } = {}) =>
      inOrder(async () => {
        const conflicts = await conflictsOf(batch);
        if (conflicts.length > 0) throw new VersionConflictError(conflicts);
        // A row that has no copy throws here, before the first write.
        const writes = copyOf(batch);
        // Each storage writes before its promise, so no read is between two writes of the batch.
        const done = await Promise.all(
          writes.map(async (write): Promise<boolean> => {
            const storage = storageOf(write.collection);
            if (write.type === "delete") return storage.delete(write.id);
            if (write.type === "set") return storage.set(write.id, write.row).then(() => true);
            const size = storage.size();
            await storage.clear();
            return (await size) > 0;
          }),
        );
        const changes = changesOfBatch(writes, done, origin);
        if (changes.length > 0) listeners.emit(changes);
        return done;
      }),
    observe: (listener) => listeners.add(listener),
    keySpace: ({ id }) => partOf(keySpaces, id, (clock) => keyFamily(memoryRecords(clock))),
    bucket: ({ id }) => partOf(buckets, id, (clock) => bucketFamily(memoryRecords(clock), memoryFileBytes(), clock)),
    documents: ({ id }, form) => partOf(documents, id, (clock) => documentFamily(memoryDocuments(form), form, { now: clock, version: () => String((versions += 1)) })),
    close: async () => {
      listeners.clear();
      await Promise.all([...collections.values()].map((storage) => storage.close()));
    },
  };
}
