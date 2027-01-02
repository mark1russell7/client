/**
 * The entry `@procedures/store/indexeddb`: the stores of a browser (roadmap R45).
 *
 * - `IndexedDbStorage` is a collection storage in IndexedDB (roadmap CLI-22). It is the durable
 *   local copy of a `HybridStorage` in a browser app without SignalDB.
 * - `IndexedDbProgramStore` keeps programs in IndexedDB.
 * - `IndexedDbQueueStore` keeps the queue of a `HybridStorage` in IndexedDB.
 * - `IndexedDbSyncStateStore` keeps the sync state of a `HybridStorage` in IndexedDB: the cursor
 *   and the base versions (roadmap CLI-21).
 * - `MemoryProgramStore`, `MemoryQueueStore` and `MemorySyncStateStore` are the fallbacks for a
 *   browser without IndexedDB. `hasIndexedDb()` tells which one to use. `InMemoryStorage` of
 *   `@procedures/collections` is the fallback of `IndexedDbStorage`.
 *
 * - `IdbStoreConnection` is one object store in its own database, for a package with records of its own. Its
 *   transactions give their result after the commit. `onResult()` makes the steps inside a transaction.
 *
 * The package root does not import this entry. This entry does not import the root of the client or
 * zod: a page that loads it gets only these stores. It imports `@procedures/client/query`, a module
 * without imports, and `@procedures/collections` (the contract of the storages and its listeners).
 */

export { IndexedDbStorage, type IndexedDbStorageOptions } from "./indexeddb/document-storage.js";
export { IndexedDbProgramStore, DEFAULT_PROGRAM_DATABASE } from "./indexeddb/program-store.js";
export { IndexedDbQueueStore } from "./indexeddb/queue-store.js";
export { IndexedDbSyncStateStore } from "./indexeddb/sync-state-store.js";
export { hasIndexedDb, IdbStoreConnection, onResult } from "./indexeddb/idb.js";
export type {
  IdbCursorLike,
  IdbDatabaseLike,
  IdbDurability,
  IdbFactoryLike,
  IdbIndexLike,
  IdbObjectStoreLike,
  IdbOpenRequestLike,
  IdbRequestLike,
  IdbTransactionLike,
  IndexedDbOptions,
} from "./indexeddb/idb.js";
export { MemoryProgramStore } from "./program-store/memory.js";
export { MemoryQueueStore } from "./storage/queue.js";
export { MemorySyncStateStore } from "./storage/sync-state.js";
export type { SyncState, SyncStateChange, SyncStateStore } from "./storage/sync-state.js";
export type { ProgramStore, ProgramWriteOptions, StoredProgram } from "./program-store/types.js";
export type { QueuedOperation, QueueStore } from "./storage/queue.js";
