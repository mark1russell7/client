/**
 * The entry `@procedures/store/browser`: the storages of the store that run in a browser
 * (roadmap CLI-19).
 *
 * - `HybridStorage` keeps a local copy in front of a remote storage, with its errors and its types.
 * - `ApiStorage` is the remote storage over the collection procedures of a server.
 * - `EventsChangeFeed` pushes the remote changes to a `HybridStorage`. `joinHints()` limits its rate.
 * - `mapStorageKeys()` gives a storage other keys inside, for example one prefix for each partition.
 * - `ArtifactDbStorage` is a remote storage over the db of an artifact page (`window.claude.use("db")`).
 * - `TabCoordinator` lets one leader tab run the sync of a `HybridStorage`, and the other tabs
 *   copy its changes (roadmap CLI-25). It uses the Web Locks API and `BroadcastChannel`.
 * - `TabGroup` does the same for many collections, with one lock and one channel (roadmap CLI-64).
 * - The entry also has all of `@procedures/store/indexeddb`: `IndexedDbStorage`, the IndexedDB
 *   stores and their fallbacks in memory.
 *
 * No module of this entry imports a module of Node, directly or through another module. The
 * modules import `@procedures/client/browser` and not the root of the client, because the root
 * imports `http` and `ws`. `browser.test.ts` examines the imports.
 *
 * This entry does not have `FileProgramStore` or `FileQueueStore`, because they use `node:fs`.
 * An import of this entry registers nothing.
 */

export * from "./indexeddb.js";
export {
  HybridStorage,
  PendingWriteError,
  QueueFullError,
  ReadOnlyError,
  MissingKeysError,
  QueueStoreError,
  ConflictError,
  ModeSwitchError,
  SyncStateError,
  StorageClosedError,
  RemoteApplyHookError,
} from "./storage/hybrid.js";
export type {
  ConflictChoice,
  DroppedWrite,
  HybridStorageOptions,
  HybridMode,
  LocalCopyStorage,
  MergeContext,
  PushBatch,
  QueueRefusal,
  RemoteApplyCause,
  RemoteApplyContext,
  RemoteApplyHook,
} from "./storage/hybrid.js";
export { TabCoordinator, TabGroup } from "./storage/tab-coordinator.js";
export type {
  TabAbortSignalLike,
  TabChannelFactory,
  TabChannelLike,
  TabCollection,
  TabCollectionOptions,
  TabCoordinatorOptions,
  TabGroupOptions,
  TabLockManagerLike,
  TabRetryOptions,
  TabRole,
  TabSnapshotOptions,
} from "./storage/tab-coordinator.js";
export type { ConflictResolution, SyncError, SyncStatus, WriteStrategy } from "./storage/types.js";
// The collection storage over the db of an artifact page
export { ArtifactDbError, ArtifactDbStorage, artifactDbId, artifactDbSegment } from "./storage/artifact-db.js";
export type {
  ArtifactDb,
  ArtifactDbCollectionRef,
  ArtifactDbData,
  ArtifactDbDocRef,
  ArtifactDbDocSnapshot,
  ArtifactDbQuerySnapshot,
  ArtifactDbStorageOptions,
} from "./storage/artifact-db.js";
export { ApiStorage } from "./storage/api.js";
export type { ApiStorageOptions } from "./storage/api.js";
export { EventsChangeFeed } from "./storage/feed.js";
// At most one hint in each window of a feed, and a storage with other keys inside
export { joinHints, joinedHint } from "./storage/hint-window.js";
export type { JoinHintsOptions } from "./storage/hint-window.js";
export { mapStorageKeys, prefixKeyMap } from "./storage/key-map.js";
export type { StorageKeyMap } from "./storage/key-map.js";
export type {
  ChangeEventSource,
  EventSubscriber,
  EventsChangeFeedOptions,
  RemoteChangeFeed,
  RemoteChangeHint,
  RemoteChangeListener,
  RemoteChanges,
} from "./storage/feed.js";
