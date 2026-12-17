/**
 * The entry `@procedures/datastore/memory`: an adapter that keeps its rows in memory. A test and a small tool use it,
 * and the contract tests run on it first. The store does the commit, the versions and the feed. The core does the rest.
 */

import { canonicalHash } from "@mark1russell7/rigor-generators";
import { VersionConflictError, versionConflicts, type VersionConflict } from "@procedures/client/query";
import { InMemoryStorage, StorageListeners } from "@procedures/collections";
import type { DatastoreRow, StoreAdapter, StoreChange, StoreWrite } from "../contract/adapter.js";
import type { CapabilityLine, CapabilityList } from "../contract/capabilities.js";
import { serial } from "../serial.js";

/** The copy function of the host. Each browser and Node.js have it, and the types of this package name no host. */
const copyOf = <T>(value: T): T => (globalThis as unknown as { structuredClone<V>(value: V): V }).structuredClone(value);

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
  "nested": line("none", NO_STEP),
  "search": line("none", NO_STEP),
  "commit": line("store", "One step changes the maps of all the tables."),
  "version": line("store", "The version is a hash of the row, and one step tests it and writes."),
  "values": line("core", "The core reads the types of the catalog before the write."),
  "unique": line("core", "The core reads the rows of the table before the write."),
  "keys": line("core", "The core reads the other table, and follows the delete rule."),
  "feed": line("store", "The adapter tells each commit to its listeners."),
  "kept": line("none", "No program keeps the result of a view."),
  "index": line("none", "A read looks at each row."),
  "explain": line("none", "The datastore does not give its plan."),
};

/** The options of `memoryAdapter`. */
export interface MemoryAdapterOptions {
  /** The version of a row. The default is a hash of its canonical JSON form. */
  readonly versionOf?: (row: DatastoreRow) => string | undefined;
}

/** This function makes an adapter with empty tables. */
export function memoryAdapter({ versionOf = canonicalHash }: MemoryAdapterOptions = {}): StoreAdapter {
  const collections = new Map<string, InMemoryStorage<DatastoreRow>>();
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
        const tag = origin === undefined ? {} : { origin };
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
        const changes = writes.flatMap((write, index): StoreChange[] => {
          if (!done[index]) return [];
          const { collection } = write;
          if (write.type === "set") return [{ type: "set", collection, id: write.id, value: write.row, ...tag }];
          return [write.type === "delete" ? { type: "delete", collection, id: write.id, ...tag } : { type: "clear", collection, ...tag }];
        });
        if (changes.length > 0) listeners.emit(changes);
        return done;
      }),
    observe: (listener) => listeners.add(listener),
    close: async () => {
      listeners.clear();
      await Promise.all([...collections.values()].map((storage) => storage.close()));
    },
  };
}
