/**
 * Hybrid Storage Implementation
 *
 * A local copy (an `InMemoryStorage`, or the `local` storage that the application gives) in
 * front of a remote `CollectionStorage` (often an `ApiStorage`). The storage has five modes, and
 * `setMode()` changes the mode while the storage operates (roadmap R28):
 *
 * | Mode | Reads | Writes | Remote calls |
 * |---|---|---|---|
 * | `local-only` | the local copy | the local copy and the queue | none |
 * | `write-through` | the local copy, the remote on a miss | the local copy, then the remote | yes |
 * | `write-back` | the local copy, the remote on a miss | the local copy and the queue, a timer sends it | yes |
 * | `remote-only` | the remote | the remote | yes, and no local copy |
 * | `read-only` | the local copy, the remote on a miss | refused with `ReadOnlyError` | reads and pulls only |
 *
 * - The queue is durable through the `queueStore` that the application gives.
 * - A sync asks for the changes since a version when the remote has `getChangesSince`.
 * - With `versionOf`, a conflict is a change on both sides, and `conflictResolution` decides.
 * - With `versionOf`, the push of a queued write sends its base version as `expectedVersion`
 *   (roadmap CLI-16). A `VERSION_CONFLICT` of the remote goes to `conflictResolution`, as a
 *   conflict of a pull does. The option `sendBaseVersions: false` stops it.
 * - `pullInterval` keeps the local copy fresh.
 * - Each write takes a copy of the value (`structuredClone`), for the local copy, the queue and the
 *   remote. The reads give the copies of the local copy, or of the remote in `remote-only` mode.
 * - A full sync reads the local ids with `getIds()`, so it does not copy each local item.
 * - A pull reads a local item only when the result depends on it. With `versionOf`, the storage
 *   knows the version of each local item that it wrote or read.
 * - The timers run on the clock of the options. After a failed push, pull or send of the queue,
 *   the next delay grows with `backoffDelay` of `@mark1russell7/service/backoff` (roadmap CLI-13).
 * - In `write-through` mode, a remote read that succeeds after a failure sends the queue at once.
 *   The read is a get, a pull or a delta of the feed. The queue does not wait for the drain timer.
 * - `getStatus()` and `onStatus()` give the state of the sync and its errors. Before, the errors
 *   went to the console.
 * - `query()` runs a selector on the local copy, or on the remote in `remote-only` mode.
 * - The newest write of an id wins. `write-order.ts` holds the lanes of the direct writes and the values of an undo.
 * - After `close()`, each operation rejects, and a second `close()` does nothing.
 *
 * The sync engine of roadmap CLI-21 (decision D9: a SignalDB collection is one strategy of the local copy):
 * - `observe()` gives the batches of the changes of the storage, with their origins.
 * - `capture: "observe"` queues the changes that the application writes to the local copy itself.
 * - `syncState` keeps the cursor and the base versions after a reload.
 * - `feed` pushes the remote deltas. A delta whose `since` is the cursor applies without a read.
 * - A pull never erases a delta that came during it, and the echo of an older own write never
 *   writes over a newer local write.
 * - The syncs of one storage run one at a time, in their order: the deltas and the hints of the
 *   feed, the pulls, the pushes, the reads after an own write, and the mode switches. Thus a
 *   remote delta and a full sync never run at the same time.
 * - `aroundRemoteApply` runs each apply of the remote changes inside a hook, for example inside a
 *   span of a trace.
 */

import type {
  CollectionStorage,
  StorageBatchWriteOptions,
  StorageChangeBatch,
  StorageChangeEvent,
  StorageChanges,
  StorageItemWriteOptions,
  StorageMetadata,
  StorageObserver,
  StorageWriteOptions,
  VersionConflict,
} from "@procedures/collections";
import { InMemoryStorage, StorageListeners, type ListenerErrorHandler } from "@procedures/collections";
import {
  queryEntries,
  queryOptionsProblems,
  selectorProblems,
  versionConflictsOf,
  type StorageQueryOptions,
  type StorageQueryPolicy,
  type StorageSelector,
} from "@procedures/client/query";
import { optionalMs, realClock, type Cancel, type Clock, type Duration } from "@procedures/client/browser";
import { backoffDelay } from "@mark1russell7/service/backoff";
import { MemoryQueueStore, chunksOf, idsOf, singlesOf, withoutId, type QueuedOperation, type QueueStore } from "./queue.js";
import type { SyncError, SyncStatus } from "./types.js";
import type { RemoteChangeFeed, RemoteChangeHint, RemoteChanges } from "./feed.js";
import { isSyncState, type SyncStateStore } from "./sync-state.js";
import { OpenWrites, SendLanes, type WriteIds } from "./write-order.js";

/**
 * Conflict resolution strategy.
 */
export type ConflictResolution = "local" | "remote" | "merge" | "error";

/**
 * Write strategy for hybrid storage.
 * @deprecated Use `HybridMode`: the strategies are two of its modes.
 */
export type WriteStrategy = "write-through" | "write-back";

/**
 * The mode of a `HybridStorage` (roadmap R28).
 *
 * - `local-only`: the storage makes no remote call. Each write goes to the local copy and to the
 *   queue, so a later switch to a remote mode sends it.
 * - `write-through`: each write goes to the local copy, then to the remote.
 * - `write-back`: each write goes to the local copy and to the queue. A timer sends the queue.
 * - `remote-only`: each read and each write goes to the remote. The storage keeps no local copy.
 * - `read-only`: the storage refuses each write with `ReadOnlyError` at once, with no change of
 *   the local copy, the queue or the remote. Reads, pulls and the feed work as in `write-through`
 *   (roadmap CLI-89). This mode sends no write: a queue that it holds waits for a mode that writes.
 */
export type HybridMode = "local-only" | "write-through" | "write-back" | "remote-only" | "read-only";

const MODES: ReadonlySet<string> = new Set<HybridMode>(["local-only", "write-through", "write-back", "remote-only", "read-only"]);

/** True for the modes that keep a local copy and read the remote changes into it. */
const pullsRemote = (mode: HybridMode): boolean => mode === "write-through" || mode === "write-back" || mode === "read-only";

/** True for the modes that send writes to the remote. */
const pushesRemote = (mode: HybridMode): boolean => mode !== "local-only" && mode !== "read-only";

/**
 * Hybrid storage configuration options.
 */
export interface HybridStorageOptions {
  /**
   * The first mode. `setMode()` changes it later.
   * @default "write-through"
   */
  mode?: HybridMode;

  /**
   * The first mode, with its old name. `mode` comes first when both are given.
   * @deprecated Use `mode`.
   */
  writeStrategy?: WriteStrategy;

  /**
   * Conflict resolution strategy
   * - local: Local changes win
   * - remote: Remote changes win
   * - merge: Custom merge function (requires mergeFn)
   * - error: The sync throws `ConflictError` with the ids, and changes nothing for them
   *
   * With `versionOf`, a conflict is a queued local write of an id whose remote version changed
   * after the last version that the storage saw. A queued write of an id without a known remote
   * version wins. Without `versionOf`, a conflict is a local value that differs from the remote
   * value, with no queued write: a queued write always wins.
   * @default "remote"
   */
  conflictResolution?: ConflictResolution;

  /**
   * Custom merge function for conflict resolution.
   * Only used when conflictResolution is "merge". A conflict where one side deleted the item
   * keeps the local side.
   *
   * @param local - Local version
   * @param remote - Remote version
   * @param base - The remote value that the queued writes of the id changed (roadmap CLI-109). A
   *   three-way merge uses it. `null`: the remote had no item. The value is undefined when the
   *   storage does not know it. Examples are a storage with no `versionOf`, an operation of an
   *   older version, and a write after a restart, before a sync.
   * @param context - `context.overlap(paths)` reports the paths where the merge kept only one side.
   *   The hook `onDropped` gets one call with the reason `overlap` for each call.
   * @returns Merged value
   */
  mergeFn?: <T>(local: T, remote: T, base: T | null | undefined, context: MergeContext) => T;

  /**
   * The key of a remote item, for the local cache. The default reads a string `id` field. Give
   * a function for items with another key, for example `getSerializedKey` for procedure records.
   */
  keyOf?: (item: any) => string | undefined;

  /**
   * The version of an item, for example its ETag or a revision field (roadmap R28). The sync
   * compares the versions, not the JSON of the values. A remote change of an id with a queued
   * local write is a conflict.
   *
   * The storage keeps the version of each local item that it wrote or read. A pull then reads a
   * local item only for a conflict, or when it does not know the version of the item.
   */
  versionOf?: (item: any) => string | undefined;

  /**
   * With `versionOf`: true sends the base version of each queued write to the remote as its
   * `expectedVersion` (roadmap CLI-16). The remote then refuses a write over a change of another
   * writer with `VERSION_CONFLICT`, and `conflictResolution` decides, as for a pull. The base
   * version is the remote version of the id when the local write was queued. False: the push
   * sends no precondition, and the queued write replaces the remote item, as before CLI-16.
   *
   * The remote must test the precondition: an `ApiStorage` of the core collection procedures over
   * a storage with the same `versionOf`. A remote that cannot test it refuses each push.
   * @default true
   */
  sendBaseVersions?: boolean;

  /**
   * Automatic sync interval (for write-back mode), for example `seconds(5)`.
   * Set to 0 to disable automatic sync. In write-through mode, it is also the delay before the
   * storage sends the queue after a failure (5 seconds when it is 0).
   * @default 5 seconds
   */
  syncInterval?: Duration;

  /**
   * The interval of the periodic pull, for example `minutes(1)` (roadmap R28). A pull reads the
   * remote changes into the local copy in the modes `write-through`, `write-back` and `read-only`.
   * @default no periodic pull
   */
  pullInterval?: Duration;

  /**
   * Initialize by syncing from remote on construction: send the loaded queue, then read the
   * remote. The mode `local-only` makes no remote call. The mode `read-only` sends no queue.
   * @default true
   */
  syncOnInit?: boolean;

  /**
   * The longest time that a read waits for the first sync, for example `seconds(2)`. After it, the
   * reads give the local copy, and the first sync goes on. Each read still waits for the load of the queue.
   * @default no limit: a read waits until the first sync ends
   */
  firstSyncWait?: Duration;

  /**
   * Maximum offline operations to queue. A full queue refuses the next write.
   * @default 1000
   */
  maxOfflineOps?: number;

  /**
   * The queue of the write-through mode.
   * In write-through mode, a write that the remote cannot take stays in the local cache and the
   * queue, and the write throws `PendingWriteError`. A timer sends the queue later.
   * Without the queue, the write is undone in the local cache and the write throws.
   * The modes `write-back` and `local-only` always use the queue.
   * @default true
   */
  offlineQueue?: boolean;

  /**
   * The store that keeps the queue (roadmap R28). A new storage with the same store loads the
   * queue again and sends it. `FileQueueStore` of `@procedures/store/file-queue` keeps it in a
   * file.
   * @default a new `MemoryQueueStore`
   */
  queueStore?: QueueStore;

  /**
   * True when an error of the remote means "not available now", so the write can wait in the
   * queue. Another error (a refusal of the remote) undoes the write. The default: an error with
   * `retryable: true`, an error without a `code`, or a `TIMEOUT` (roadmap O68). The remote can have
   * applied a write that timed out. Its queued copy goes again, and the collection writes are
   * idempotent: a second send of a value by id gives the same item.
   */
  isUnavailable?: (error: unknown) => boolean;

  /**
   * True when an error of the remote refuses a queued write for good: a new send gets the same
   * refusal (roadmap O67). Such a write leaves the queue, and the push goes on with the next write.
   * An error for which `isUnavailable` gives true is never a refusal. Another error keeps the write
   * at the head of the queue, and the next push sends it again. The default: the codes
   * `FORBIDDEN`, `VALIDATION_ERROR`, `INVALID_REQUEST`, `NOT_EXPOSED` and `NOT_DECLARED`. A
   * `TIMEOUT` or an `INTERNAL_ERROR` is not a refusal, because the remote can take a new send.
   * `UNAUTHORIZED` is not a refusal by default, because a new token can let the write through.
   */
  isRefusal?: (error: unknown) => boolean;

  /**
   * True when an error of the remote tells that a write is larger than its limit (roadmap CLI-108). A batch with this
   * error, or with a refusal, goes again as one write for each id. So only the bad write leaves the queue. A write of one
   * id with this error leaves the queue with the reason `too-large`, and the writes behind it go on. The default: the
   * code `PAYLOAD_TOO_LARGE`.
   */
  isTooLarge?: (error: unknown) => boolean;

  /**
   * This function reads the capacity of a send from an error of `isTooLarge` (roadmap CLI-121). It gives the units of
   * the refused send and the capacity of the remote limit, or undefined. Only `pushBatch` reads it. The default reads
   * the numbers `units` and `capacity` of the metadata of the error. A capacity refusal of a limit of the server gives
   * these numbers.
   */
  capacityOf?: (error: unknown) => { readonly units: number; readonly capacity: number } | undefined;

  /**
   * The merge of queued writes into one batch for each send (roadmap CLI-121). Without it, the push sends each queued
   * write alone. With it, the push sends the run of sets at the head of the queue as one `setBatch`. It sends the run
   * of deletes as one `deleteBatch`. Thus a first sync of many writes makes few remote calls.
   *
   * - A run stops at a write of another kind and at an id that the run already has. It also stops at a write that
   *   waits for the queue store, and at the caps of `PushBatch`. So the order of the writes of each id stays.
   * - A delete of one id with a base version does not join a run, because `deleteBatch` sends no base versions.
   * - A queued batch over the caps goes as batches within the caps. Set the caps within the capacity of a remote limit
   *   for each call. Then no send of a flush is larger than that capacity. A limit with a cost for each item is an example.
   * - The writes leave the queue only after the remote took the batch.
   * - When the remote refuses a merged batch or finds a conflict in it, the push sends each write of the run again
   *   alone. Thus `onRefused`, `onDropped` and the conflict policy get the same writes as without the merge.
   * - A send of n ids with an error of `isTooLarge` lowers the cap of ids of each later send. With a capacity of
   *   `capacityOf`, the cap is n × capacity / units. Without it, the cap is half of n. The push then sends the same
   *   writes in smaller sends. Only a write of one id with this error leaves the queue, with the reason `too-large`.
   */
  pushBatch?: PushBatch | undefined;

  /**
   * This hook gets each queued write that the remote refused (roadmap O67). The local copy of its
   * ids gets the remote values again, except for an id that a later queued write changes. An
   * error of the hook does not stop the queue. The storage does not wait for the hook, as for `onDropped`.
   */
  onRefused?: (refusal: QueueRefusal) => void | Promise<void>;

  /**
   * This hook gets each queued write that leaves the queue with no send that the remote took
   * (roadmap CLI-106). The storage gives one call for each id, on a conflict that the policy
   * `remote` decides, on a delete of the remote and on a refusal. The call comes after the local
   * copy changed, so the hook can write the value again. An error of the hook does not stop the
   * sync.
   *
   * The syncs, the writes and `close()` do not wait for the hook, so a hook can use each operation of
   * the storage and wait for it. Only the promises of `sync()`, `syncFromRemote()`, `syncToRemote()`
   * and `flush()` wait for the hooks of their own sync.
   *
   * The hook also gets each overlap that `mergeFn` reports, with the reason `overlap`. The merged write of an overlap
   * stays in the queue.
   */
  onDropped?: (drop: DroppedWrite) => void | Promise<void>;

  /**
   * The storage of the local copy (roadmap R45). A durable storage, for example `SqliteStorage`
   * of `@procedures/sqlite`, keeps the local copy after a restart. Then a new storage in
   * `local-only` mode reads the items of the last run. Give it with a durable `queueStore`.
   * `close()` closes it. Without `capture`, only the storage writes to the local copy: with
   * `versionOf`, a pull does not see a write from outside.
   * @default a new `InMemoryStorage`
   */
  local?: LocalCopyStorage<any>;

  /**
   * The capture of the writes of the application to the local copy (roadmap CLI-21).
   *
   * - `"none"`: only the storage writes to the local copy.
   * - `"observe"`: the storage observes the local copy, and it queues each change whose origin is
   *   not `origin`. The application can then write to the local copy directly, for example with
   *   the synchronous writes of a SignalDB collection. The local copy must have `observe()`.
   *
   * A captured change always goes in the queue, because the application made it already: the limit
   * `maxOfflineOps` does not refuse it. In the modes `write-through` and `remote-only`, the storage
   * sends the queue at once.
   * @default "none"
   */
  capture?: "none" | "observe";

  /**
   * The tag of the writes of this storage (roadmap CLI-21). Each write of the storage to the local
   * copy and to the remote has it. Thus `capture` knows the writes of the storage, and the change
   * events of a server tell which writes came from this storage.
   * @default a new random tag: `hybrid-` and 8 characters
   */
  origin?: string;

  /**
   * The origin of the changes that the sync makes in the local copy, in the batches of `observe()`:
   * a pull, a delta of the feed, a fill after a read, a mode switch and the load of the queue.
   * @default "sync"
   */
  syncOrigin?: string;

  /**
   * The push feed of the remote changes, for example `EventsChangeFeed` (roadmap CLI-21, CLI-15).
   * The storage subscribes in the modes `write-through` and `write-back`.
   *
   * - A delta whose `since` is the cursor applies without a read of the remote.
   * - A delta of the version of the cursor changes nothing: a pull read it already.
   * - Another delta, a gap, a lost event or a new subscription makes the storage pull the changes
   *   since its cursor. Many requests while a pull waits make one pull.
   * - A delta that comes during a pull applies after the pull, so the pull does not erase it.
   * - A hint without values (the default of the change events) makes a pull: the values come
   *   through the checks of a read. A hint with only deletes applies without a read.
   * - The deltas, the hints, the pulls, the pushes and the mode switches run one at a time. A
   *   remote delta and a full sync never run at the same time.
   */
  feed?: RemoteChangeFeed<any>;

  /**
   * The hook around each apply of the remote changes, for example a span of a trace.
   * `RemoteApplyHook` gives the arguments.
   *
   * - The hook wraps the apply of each delta of the feed, each hint of the feed that applies, and
   *   each pull that the feed or a pull of the storage causes.
   * - A pull of the storage is the timer of `pullInterval`, `syncFromRemote()`, `sync()` and the
   *   first sync. The hint of a pull is undefined.
   * - A pull that many hints asked for runs one time. Its hint is the last hint, and
   *   `context.hints` has the last 128 of them.
   * - The hook runs inside the chain of the syncs, so it measures the apply, not the wait.
   * - The sync of a mode switch, the reads of the remote and the new reads of the values that an
   *   own write deferred are not in the hook.
   * - An error of `apply` or of the hook makes the pull fail, and the status keeps it. The next
   *   pull that succeeds clears it.
   * - Only the leader of a `TabCoordinator` or of a `TabGroup` makes a `HybridStorage`, so only
   *   the leader runs the hook.
   * - Without the hook, the applies run as before, with the same timing and no other allocation.
   */
  aroundRemoteApply?: RemoteApplyHook | undefined;

  /**
   * The store of the sync state: the cursor and the base versions (roadmap CLI-21). A new storage
   * with the same store asks the remote only for the changes since the cursor, and it finds the
   * conflicts of the base versions. `IndexedDbSyncStateStore` of `@procedures/store/indexeddb`
   * keeps the state in a browser.
   *
   * The state belongs to the local copy. The storage uses a loaded cursor only with the option
   * `local` and a local copy that has items. Give it with a durable local copy.
   */
  syncState?: SyncStateStore;

  /**
   * With `versionOf` or a `feed`: the time that the storage keeps the mark of an own write for its
   * echo (roadmap CLI-21). The mark is the version, or else the JSON of the value. While a newer own
   * write of an id waits for its echo, a remote change with the mark of an older own write is stale,
   * and the storage does not apply it. A local delete is a tombstone: an older echo does not bring
   * the item back. The time starts again when the write goes to the remote.
   * @default 30 seconds
   */
  echoWindow?: Duration;

  /**
   * The clock of the timers: the push of `write-back`, the periodic pull, and the send of the queue
   * after a failure. A test gives `fakeClock` of `@mark1russell7/service/testing`. The timers do
   * not keep a Node process alive.
   * @default the clock of the platform (`realClock` of `@procedures/client`)
   */
  clock?: Clock;

  /**
   * The growth of the delays after a failure (roadmap CLI-13). After `n` failed runs of a timer in
   * a row, its next delay is `interval × factor^n`, at most `maxDelay`, with the random part
   * `jitter`. A run that succeeds sets the delay back to the interval.
   */
  backoff?: {
    /** @default 2 */
    factor?: number;
    /** The longest backoff, for example `minutes(5)`. A timer with a longer interval uses its interval. @default 5 minutes */
    maxDelay?: Duration;
    /** The random part of each delay after a failure, from 0 to 1. @default 0.5 */
    jitter?: number;
  };

  /**
   * The random numbers of the jitter, from 0 up to 1. A test gives a fixed generator.
   * @default Math.random
   */
  random?: () => number;

  /**
   * The function that gets the error of a listener of `onStatus()`. The default throws the error
   * again in a microtask.
   */
  onListenerError?: ListenerErrorHandler;

  /**
   * The query policy of `query()` for a call without a policy. The storage gives it to the local
   * copy, or to the remote in `remote-only` mode. The procedure `find` gives the policy of its host.
   * @default DEFAULT_QUERY_POLICY: no `$regex`
   */
  queryPolicy?: StorageQueryPolicy;
}

/**
 * The cause of an apply of the remote changes.
 *
 * - `"delta"`: a delta of the feed.
 * - `"hint"`: one or more hints of the feed.
 * - `"gap"`: a gap of the feed: a lost event, an event of another form, or a new subscription.
 * - `"pull"`: a pull of the storage: the timer, `syncFromRemote()`, `sync()` or the first sync.
 */
export type RemoteApplyCause = "delta" | "hint" | "gap" | "pull";

/** The context of an apply of the remote changes, the third argument of `aroundRemoteApply`. */
export interface RemoteApplyContext {
  /** The cause of the apply. A pull that hints and gaps asked for has the cause `"hint"`. */
  readonly cause: RemoteApplyCause;
  /**
   * The hints of the apply, in their order of arrival. A delta gives one hint with its ids and no
   * values. A gap and a pull of the storage give no hint. A pull keeps the last 128 hints.
   */
  readonly hints: readonly RemoteChangeHint[];
}

/**
 * The hook around an apply of the remote changes. The hook calls `apply` one time and
 * gives its promise back, for example from inside a span of a trace.
 *
 * - The storage waits for the hook and for the apply. A hook that does not settle stops the syncs.
 * - The changes apply one time. A second call of `apply` gets the promise of the first call.
 * - When the hook does not call `apply`, the storage applies the changes after the hook. Thus a
 *   hook that fails does not stop the sync.
 * - The sync fails with the error of `apply` first. A hook cannot hide or change it.
 * - Then the sync fails with the error of the hook, and then with `RemoteApplyHookError` when the
 *   hook did not call `apply` one time.
 * - The status of the storage keeps the error of the sync, with the operation `"pull"`.
 *
 * @param hint - The last hint of `context.hints`, or undefined when the apply has no hint
 * @param apply - The function that reads the changes and applies them to the local copy
 * @param context - The cause of the apply and its hints
 *
 * @example
 * ```typescript
 * aroundRemoteApply: (hint, apply) => {
 *   const traceparent = hint?.extra?.["traceparent"];
 *   return runInRemoteTrace(typeof traceparent === "string" ? traceparent : undefined, apply, { name: "realtime.echo" });
 * },
 * ```
 */
export type RemoteApplyHook = (hint: RemoteChangeHint | undefined, apply: () => Promise<void>, context: RemoteApplyContext) => Promise<unknown>;

/** The hints of an apply without hints. */
const NO_HINTS: readonly RemoteChangeHint[] = Object.freeze([]);

/** The most hints that a pull keeps for the hook. A pull drops the older ones. */
const MAX_JOINED_HINTS = 128;

/** The hint of a delta of the feed: its versions, its ids, its origin and its other fields, without the values. */
function hintOfDelta<T>(changes: RemoteChanges<T>): RemoteChangeHint {
  return {
    ...(changes.since !== undefined && { since: changes.since }),
    ...(changes.version !== undefined && { version: changes.version }),
    changed: changes.changed.map(([id]) => id),
    deleted: [...changes.deleted],
    ...(changes.origin !== undefined && { origin: changes.origin }),
    ...(changes.versions !== undefined && { versions: changes.versions }),
    ...(changes.extra !== undefined && { extra: changes.extra }),
  };
}

/** The kinds of the timers of a `HybridStorage`. */
interface TimerOptions {
  readonly clock: Clock;
  /** The delay of a run after a run that succeeded, in milliseconds */
  readonly interval: number;
  readonly factor: number;
  readonly maxDelay: number;
  readonly jitter: number;
  readonly random: () => number;
  /** True: the timer runs again after a run that succeeded. False: it stops. */
  readonly repeat: boolean;
  readonly work: () => Promise<unknown>;
}

/**
 * A timer of a `HybridStorage` on a clock. It runs `work` after its interval. After a failed run,
 * the next delay grows with `backoffDelay` (roadmap CLI-13). The timer does not keep a Node
 * process alive.
 */
class SyncTimer {
  private readonly options: TimerOptions;

  private cancel: Cancel | undefined;
  private active = false;
  /** True while `work` runs */
  private running = false;
  /** True when `start()` came during a run: the timer waits again after the run */
  private again = false;
  private failures = 0;
  /** True after an early run of `runNow()`, until the timer fires or a run succeeds */
  private early = false;

  constructor(options: TimerOptions) {
    this.options = options;
  }

  /**
   * This method starts the timer. A timer that waits does not start again. A start during a run
   * makes the timer wait again after the run, also when it does not repeat.
   */
  start(): void {
    if (this.running) {
      this.again = true;
      if (this.active) return;
      this.active = true;
      this.failures = 0;
      return;
    }
    if (this.active) return;
    this.active = true;
    this.failures = 0;
    this.arm();
  }

  /**
   * This method starts the work of a waiting timer at once, before the end of its delay. A timer
   * that does not wait, or whose work is on its way, does nothing. A failed run keeps the backoff:
   * the next delay grows from the failures before it. The timer makes one early run for each
   * backoff period. A second call before the timer fires does nothing.
   */
  runNow(): void {
    if (!this.active || this.running || this.early) return;
    this.cancel?.();
    this.cancel = undefined;
    this.early = true;
    void this.run();
  }

  /** This method stops the timer. A run that is on its way ends, and no next run starts. */
  stop(): void {
    this.active = false;
    this.again = false;
    this.early = false;
    this.cancel?.();
    this.cancel = undefined;
  }

  /** The delay of the next run: the interval, or the backoff after failures. */
  private delay(): number {
    const { interval, factor, maxDelay, jitter, random } = this.options;
    if (this.failures === 0) return interval;
    return backoffDelay(
      {
        base: interval,
        factor,
        cap: Math.max(maxDelay, interval),
        jitter: jitter > 0 ? { kind: "subtract", fraction: jitter } : { kind: "none" },
      },
      this.failures + 1,
      random,
    );
  }

  private arm(): void {
    const cancel = this.options.clock.after(this.delay(), () => {
      this.cancel = undefined;
      this.early = false;
      void this.run();
    });
    // The timer must not keep the process alive (deep dive DATA-9)
    cancel.unref?.();
    this.cancel = cancel;
  }

  private async run(): Promise<void> {
    if (!this.active) return;
    this.running = true;
    let failed = false;
    try {
      await this.options.work();
      this.failures = 0;
      this.early = false;
    } catch {
      // The work reports its error in the status of the storage
      failed = true;
      this.failures++;
    } finally {
      this.running = false;
    }
    if (!this.active) return;
    const again = this.again;
    this.again = false;
    if (failed || again || this.options.repeat) this.arm();
    else this.active = false;
  }
}

/** A queued write that the remote refused: the argument of the hook `onRefused` (roadmap O67). */
export interface QueueRefusal {
  /** The write. It is not in the queue now. */
  operation: QueuedOperation;
  /** The ids of the write, or `"*"` for a clear. */
  ids: string[] | "*";
  /** The error of the remote. */
  error: unknown;
  /**
   * True when the local copy got the remote values of the ids. A clear asks for a full pull, and
   * gives false. A failed read of the remote also gives false.
   */
  restored: boolean;
}

/** The fourth argument of `mergeFn` (roadmap CLI-109). */
export interface MergeContext {
  /**
   * This method reports the paths where the merge kept only one side, for example `["title"]`. Each call during the
   * merge gives one call of `onDropped` with the reason `overlap`. A call after the end of the merge changes nothing.
   */
  overlap(paths: readonly string[]): void;
}

/**
 * A queued write that left the queue with no send that the remote took: the argument of the hook
 * `onDropped` (roadmap CLI-106). The hook can get a write again after a crash, because the store
 * of the queue gets the change after the hook.
 */
export interface DroppedWrite {
  /** The id of the write, or `"*"` for a refused clear. */
  id: string;
  /**
   * The value of the write when it left the queue. Undefined for a queued delete and for a clear.
   * The last queued write gives the value when an id has more than one.
   */
  value: unknown;
  /**
   * The cause: the policy took the remote value, the remote deleted the item, or the remote refused the write. The
   * cause `too-large` tells that the write was larger than the limit of the remote (roadmap CLI-108). The cause
   * `overlap` tells that `mergeFn` kept only one side of some paths (roadmap CLI-109). Its merged write stays in the
   * queue.
   */
  reason: "conflict" | "remote-delete" | "refused" | "too-large" | "overlap";
  /** The sync that dropped the write. */
  during: "pull" | "push";
  /** The remote value that replaced the write, for the reason `conflict`. The remote value of the merge, for `overlap`. */
  remote?: unknown;
  /** The base value of the merge, for the reason `overlap`. This value is undefined when the storage does not know it. */
  base?: unknown;
  /** The value that `mergeFn` gave, for the reason `overlap`. */
  merged?: unknown;
  /** The paths that `mergeFn` reported, for the reason `overlap`. */
  paths?: string[];
  /** The error of the remote, for the reasons `refused` and `too-large`. */
  error?: unknown;
}

/**
 * The remote did not take a write of the write-through mode. The write is in the local cache and
 * in the queue, and the storage sends it later (roadmap R2). `cause` is the error of the remote.
 */
export class PendingWriteError extends Error {
  override readonly name = "PendingWriteError";
  readonly code = "WRITE_PENDING";
  readonly pending = true;
  constructor(operation: string, cause: unknown) {
    super(`The remote did not take the ${operation}: it waits in the queue`, { cause });
  }
}

/** The queue of operations is full, so the storage refuses the write (roadmap R2). */
export class QueueFullError extends Error {
  override readonly name = "QueueFullError";
  readonly code = "QUEUE_FULL";
  constructor(max: number) {
    super(`The queue of operations is full (${max} operations): the storage refuses the write`);
  }
}

/**
 * The storage is in `read-only` mode, so it refuses the write (roadmap CLI-89). The local copy, the
 * queue and the remote did not change. `operation` is the name of the refused operation.
 */
export class ReadOnlyError extends Error {
  readonly operation: string;

  override readonly name = "ReadOnlyError";
  readonly code = "READ_ONLY";
  constructor(operation: string) {
    super(`The storage is in read-only mode: it refuses the operation ${operation}`);
    this.operation = operation;
  }
}

/** The remote gave items without a key, so a sync cannot know which local items to keep. */
export class MissingKeysError extends Error {
  override readonly name = "MissingKeysError";
  readonly code = "MISSING_KEYS";
  constructor(count: number) {
    super(`${count} remote items have no key. Give the option keyOf, or a remote storage with getEntries(). The sync changed nothing.`);
  }
}

/**
 * The queue store failed (roadmap R28). A write that the store did not keep is undone and not
 * acknowledged. A storage whose store cannot load refuses each operation.
 */
export class QueueStoreError extends Error {
  override readonly name = "QueueStoreError";
  readonly code = "QUEUE_STORE";
  constructor(action: "load" | "write", cause: unknown) {
    super(`The queue store could not ${action === "load" ? "load the queue" : "keep the queue"}`, { cause });
  }
}

/**
 * The sync found conflicts and `conflictResolution` is "error" (roadmap R28), or `mergeFn` threw for the ids. The
 * local values and their queued writes stay. `ids` are the ids of the conflicts. `cause` is the last error of
 * `mergeFn`.
 */
export class ConflictError extends Error {
  readonly ids: string[];

  override readonly name = "ConflictError";
  readonly code = "SYNC_CONFLICT";
  constructor(ids: string[], options?: { readonly cause?: unknown }) {
    super(`Conflict detected between local and remote versions of ${ids.length} items: ${ids.slice(0, 10).join(", ")}`, options);
    this.ids = ids;
  }
}

/**
 * `setMode()` could not change the mode (roadmap R28). The mode did not change. `cause` is the
 * error of the flush or of the sync.
 */
export class ModeSwitchError extends Error {
  readonly from: HybridMode;
  readonly to: HybridMode;

  override readonly name = "ModeSwitchError";
  readonly code = "MODE_SWITCH_FAILED";
  constructor(from: HybridMode, to: HybridMode, cause: unknown) {
    super(`The storage could not change from ${from} to ${to}: the mode is still ${from}`, { cause });
    this.from = from;
    this.to = to;
  }
}

/**
 * The sync state store failed (roadmap CLI-21). The storage goes on: after a failed load, the first
 * pull reads all items, and after a failed write, the next write gives the whole state.
 */
export class SyncStateError extends Error {
  override readonly name = "SyncStateError";
  readonly code = "SYNC_STATE";
  constructor(action: "load" | "write", cause: unknown) {
    super(`The sync state store could not ${action === "load" ? "load the state" : "keep the state"}`, { cause });
  }
}

/**
 * The storage stopped a sync that waited for the remote: `close()` or a switch to `local-only` came.
 * The queued writes stay in the queue. The remote can have taken the write that the storage stopped. Its next send gives
 * the same item.
 */
export class SyncStoppedError extends Error {
  override readonly name = "SyncStoppedError";
  readonly code = "SYNC_STOPPED";
  constructor(cause: "close" | "local-only") {
    super(cause === "close" ? "The storage closes: it stopped the sync" : "The storage changes to local-only: it stopped the sync");
  }
}

/**
 * The option `versionOf` threw for remote items. The pull goes on, and it compares these items by their
 * JSON. `ids` are the ids of the items. The status keeps this error until each item has a version.
 */
export class ItemVersionError extends Error {
  readonly ids: readonly string[];

  override readonly name = "ItemVersionError";
  readonly code = "ITEM_VERSION";
  constructor(ids: readonly string[], cause: unknown) {
    super(`versionOf failed for ${ids.length} remote items: ${ids.slice(0, 10).join(", ")}`, { cause });
    this.ids = ids;
  }
}

/**
 * The hook `aroundRemoteApply` did not call `apply` one time. The storage applied the
 * changes one time all the same, and the apply succeeded. `calls` is the number of calls of
 * `apply` before the hook settled.
 */
export class RemoteApplyHookError extends Error {
  readonly calls: number;

  override readonly name = "RemoteApplyHookError";
  readonly code = "REMOTE_APPLY_HOOK";
  constructor(calls: number) {
    super(`The hook aroundRemoteApply called apply ${calls} times, not 1 time: the storage applied the changes 1 time`);
    this.calls = calls;
  }
}

const defaultIsUnavailable = (error: unknown): boolean => {
  if (typeof error !== "object" || error === null) return true;
  const { retryable, code } = error as { retryable?: unknown; code?: unknown };
  // A TIMEOUT has `retryable: false`, because the remote can have the request. A write of the
  // queue goes again anyway: it sets a value by id, so a second send changes nothing (roadmap O68).
  return retryable === true || code === undefined || code === "TIMEOUT";
};

/** The options of `HybridStorage.close()`. */
export interface HybridCloseOptions {
  /** The longest time of the close. The default is no limit. */
  readonly grace?: Duration | undefined;
}

/** The result of a call, or the reason of the signal when it aborts first. */
function untilStopped<R>(call: () => Promise<R>, signal: AbortSignal): Promise<R> {
  return new Promise<R>((resolve, reject) => {
    const stop = (): void => reject(signal.reason as Error);
    // A stopped sync makes no new remote call
    if (signal.aborted) return stop();
    signal.addEventListener("abort", stop, { once: true });
    (async () => call())().then(resolve, reject).finally(() => signal.removeEventListener("abort", stop));
  });
}

/** The codes of the protocol that refuse a queued write for good: a new send gets the same refusal (roadmap O67). */
const REFUSAL_CODES: ReadonlySet<string> = new Set(["FORBIDDEN", "VALIDATION_ERROR", "INVALID_REQUEST", "NOT_EXPOSED", "NOT_DECLARED"]);

/** The default of `isRefusal`: an error with a code of `REFUSAL_CODES`. */
const defaultIsRefusal = (error: unknown): boolean => {
  const code = (error as { code?: unknown } | null | undefined)?.code;
  return typeof code === "string" && REFUSAL_CODES.has(code);
};

/** The caps of a merged send of the queue (roadmap CLI-121). */
export interface PushBatch {
  /** The most ids in one merged send. The default is 100. */
  readonly maxItems?: number | undefined;
  /** The most characters of the JSON text of the writes in one merged send. The default is 1048576 (1 MiB). */
  readonly maxBytes?: number | undefined;
}

/** This function gives the caps of a merged send, with the defaults. It throws a `RangeError` for a cap that is not a whole number of 1 or more. */
function pushBatchOf(batch: PushBatch): { maxItems: number; maxBytes: number } {
  const cap = (value: number | undefined, fallback: number, name: string): number => {
    if (value === undefined) return fallback;
    if (!Number.isInteger(value) || value < 1) throw new RangeError(`pushBatch.${name} must be a whole number of 1 or more, not ${String(value)}`);
    return value;
  };
  return { maxItems: cap(batch.maxItems, 100, "maxItems"), maxBytes: cap(batch.maxBytes, 1_048_576, "maxBytes") };
}

/** This function gives the kind of a write in a merged send: `set` for a set or a set batch, `delete` for a delete or its batch. */
function mergeKind(op: QueuedOperation): "set" | "delete" | undefined {
  if (op.type === "set" || op.type === "setBatch") return "set";
  if (op.type === "delete" || op.type === "deleteBatch") return "delete";
  return undefined;
}

/** This function gives one batch with the writes of a run, in their order (roadmap CLI-121). */
function mergedOperation(run: readonly QueuedOperation[]): QueuedOperation {
  const timestamp = run[0]!.timestamp;
  if (mergeKind(run[0]!) === "delete") return { type: "deleteBatch", data: { ids: run.flatMap(idsOf) }, timestamp };
  const items = run.flatMap((op): Array<[string, unknown]> => {
    const data = op.data as { id: string; value: unknown; items: Array<[string, unknown]> };
    return op.type === "set" ? [[data.id, data.value]] : data.items;
  });
  return { type: "setBatch", data: { items }, timestamp };
}

/** The default of `isTooLarge`: an error with the code `PAYLOAD_TOO_LARGE` (roadmap CLI-108). */
const defaultIsTooLarge = (error: unknown): boolean => (error as { code?: unknown } | null | undefined)?.code === "PAYLOAD_TOO_LARGE";

/** The default of `capacityOf`: the numbers `units` and `capacity` of the metadata of the error, with units over the capacity. */
const defaultCapacityOf = (error: unknown): { units: number; capacity: number } | undefined => {
  const metadata = (error as { metadata?: { units?: unknown; capacity?: unknown } | null } | null | undefined)?.metadata;
  const units = metadata?.units;
  const capacity = metadata?.capacity;
  if (typeof units !== "number" || typeof capacity !== "number" || !Number.isFinite(units) || !Number.isFinite(capacity)) return undefined;
  return capacity >= 1 && units > capacity ? { units, capacity } : undefined;
};

/** The full reads after a `NOT_FOUND` of `getChangesSince`, before the storage tries it again. */
const CHANGES_RETRY_PULLS = 20;

/** The good sends after which the storage doubles a cap that an error of `isTooLarge` lowered. */
const CAP_RAISE_SENDS = 10;

/** True when a remote does not know a procedure: an older server without `changes`. */
const isNotFound = (error: unknown): boolean =>
  typeof error === "object" && error !== null && (error as { code?: unknown }).code === "NOT_FOUND";

const defaultKeyOf = (item: unknown): string | undefined => {
  const id = (item as { id?: unknown } | null)?.id;
  return typeof id === "string" && id.length > 0 ? id : undefined;
};

function checkMode(mode: unknown): HybridMode {
  if (typeof mode !== "string" || !MODES.has(mode)) {
    throw new TypeError(`Unknown mode ${JSON.stringify(mode)}: use local-only, write-through, write-back, remote-only or read-only`);
  }
  return mode as HybridMode;
}

/** The changes that a pull applies: from `getChangesSince`, or all entries. */
type PulledChanges<T> = Omit<StorageChanges<T>, "version"> & { version?: string };

/** The data of a queued operation of each type. */
type OperationData<T> = { id: string; value: T; ids: string[]; items: Array<[string, T]> };

/** This function gives the ids of an operation with their values: undefined for a delete, and no id for a clear. */
function valuesOf<T>(op: QueuedOperation): Array<[string, T | undefined]> {
  const data = op.data as OperationData<T>;
  if (op.type === "set") return [[data.id, data.value]];
  if (op.type === "setBatch") return data.items;
  return idsOf(op).map((id) => [id, undefined]);
}

/** An own write that did not end: the remote did not take it, and the queue does not keep it yet. */
interface OwnWrite<T> {
  /** The local values of the ids before the write. */
  readonly before: ReadonlyMap<string, T>;
  /** This method gives the ids that the write touches. A clear gives the ids that had an item. */
  touched(): readonly string[];
  /** This method starts the write: each later write of the ids is newer. */
  start(): void;
  /** This method ends a write that the remote or the queue has. */
  keep(): void;
  /** This method ends a write that failed, and puts the last good values in the local copy. */
  undo(): Promise<void>;
  /** This method releases the ids of the write. Each write calls it one time. */
  end(): void;
}

/** An error of `mergeFn`. `cause` is the error that it threw. */
class MergeFunctionError extends Error {
  override readonly name = "MergeFunctionError";
  constructor(cause: unknown) {
    super("mergeFn threw an error", { cause });
  }
}

/** True when two values have the same JSON. A value without JSON is never the same. */
function sameJson(a: unknown, b: unknown): boolean {
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}

/** A change with an origin, when there is one. */
function withOrigin<T>(change: StorageChangeEvent<T>, origin: string | undefined): StorageChangeEvent<T> {
  return origin === undefined ? change : { ...change, origin };
}

/** A `set` change with a copy of the value: an observer cannot change the stored item. */
function setChange<T>(id: string, value: T, origin: string | undefined): StorageChangeEvent<T> {
  return withOrigin<T>({ type: "set", id, value: structuredClone(value) }, origin);
}

/**
 * The queued operations of a batch of changes of the local copy (roadmap CLI-21). The sets in a
 * row go in one operation, and the deletes in a row too. Each value is a copy.
 */
function operationsOf<T>(changes: readonly StorageChangeEvent<T>[]): QueuedOperation[] {
  const ops: QueuedOperation[] = [];
  const timestamp = Date.now();
  let sets: Array<[string, T]> = [];
  let deletes: string[] = [];
  const flush = (): void => {
    if (sets.length === 1) ops.push({ type: "set", data: { id: sets[0]![0], value: sets[0]![1] }, timestamp });
    else if (sets.length > 1) ops.push({ type: "setBatch", data: { items: sets }, timestamp });
    if (deletes.length === 1) ops.push({ type: "delete", data: { id: deletes[0] }, timestamp });
    else if (deletes.length > 1) ops.push({ type: "deleteBatch", data: { ids: deletes }, timestamp });
    sets = [];
    deletes = [];
  };
  for (const change of changes) {
    if (change.type === "set") {
      if (deletes.length > 0) flush();
      sets.push([change.id, structuredClone(change.value)]);
    } else if (change.type === "delete") {
      if (sets.length > 0) flush();
      deletes.push(change.id);
    } else {
      flush();
      ops.push({ type: "clear", data: {}, timestamp });
    }
  }
  flush();
  return ops;
}

/**
 * The batch of a write of the `remote-only` mode. A delete gives a change only for an id that
 * existed: `existing` has the ids of a `deleteBatch`, or tells if a `clear` found items.
 */
function remoteChangesOf<T>(op: QueuedOperation, result: unknown, existing: ReadonlySet<string> | boolean | undefined, origin: string | undefined): StorageChangeEvent<T>[] {
  const data = op.data as OperationData<T>;
  switch (op.type) {
    case "set":
      return [setChange(data.id, data.value, origin)];
    case "setBatch":
      return data.items.map(([id, value]) => setChange(id, value, origin));
    case "delete":
      return result === true ? [withOrigin<T>({ type: "delete", id: data.id }, origin)] : [];
    case "deleteBatch":
      return [...new Set(data.ids)].filter((id) => existing instanceof Set && existing.has(id)).map((id) => withOrigin<T>({ type: "delete", id }, origin));
    case "clear":
      return existing === true ? [withOrigin<T>({ type: "clear" }, origin)] : [];
  }
}

/** One version of an own write in the echo ledger. */
interface EchoEntry {
  /** The version that the write gives, or `null` for a delete */
  readonly version: string | null;
  /** The time of the write, or of its send to the remote */
  at: number;
}

/**
 * The versions of the own writes of a `HybridStorage` that no remote change echoed yet (roadmap
 * CLI-21).
 *
 * - The ledger keeps the versions of each id in the order of the writes. It records a write when
 *   the local copy takes it, because a stale echo can come before the push.
 * - A remote change with a version of the ledger is an echo: that version and each older version
 *   leave the ledger. When a newer version stays, the echo is stale: the newer echo comes later.
 * - A remote change with another version is a write of another writer.
 * - A version expires `window` milliseconds after its write, or after its send to the remote. Thus
 *   a write whose echo never comes does not hold an id long.
 */
class EchoLedger {
  private readonly window: number;
  private readonly now: () => number;
  private readonly maxPerId: number;
  private readonly maxIds: number;

  /** The versions of each id, the oldest first. The ids are in the order of their last write. */
  private readonly entries = new Map<string, EchoEntry[]>();

  constructor(
    window: number,
    now: () => number,
    maxPerId = 20,
    maxIds = 10_000,
  ) {
    this.window = window;
    this.now = now;
    this.maxPerId = maxPerId;
    this.maxIds = maxIds;
  }

  /** This method records the version that an own write of an id gives. `null`: a delete. */
  wrote(id: string, version: string | null): void {
    const now = this.now();
    const list = this.live(id, now);
    list.push({ version, at: now });
    if (list.length > this.maxPerId) list.shift();
    // The id moves to the end: the ids stay in the order of their last write
    this.entries.delete(id);
    this.entries.set(id, list);
    this.prune(now);
  }

  /** This method records a delete of each id of the ledger: an own clear. */
  cleared(): void {
    for (const id of [...this.entries.keys()]) this.wrote(id, null);
  }

  /** This method starts the time of the versions of an id again: its write goes to the remote. */
  sent(id: string): void {
    const list = this.entries.get(id);
    if (!list) return;
    const now = this.now();
    for (const entry of list) entry.at = now;
    this.entries.delete(id);
    this.entries.set(id, list);
  }

  /**
   * True when a remote version of an id is a stale echo: a version of the ledger, with a newer
   * version after it. The echo takes its version and each older version out of the ledger.
   */
  isStale(id: string, version: string | null): boolean {
    const list = this.live(id, this.now());
    const at = list.findIndex((entry) => entry.version === version);
    if (at < 0) return false;
    list.splice(0, at + 1);
    if (list.length > 0) return true;
    this.entries.delete(id);
    return false;
  }

  /** This method drops the versions of an id: a read of the remote told its value. */
  forget(id: string): void {
    this.entries.delete(id);
  }

  /** The versions of an id that did not expire. */
  private live(id: string, now: number): EchoEntry[] {
    const list = this.entries.get(id);
    if (!list) return [];
    const kept = list.filter((entry) => now - entry.at < this.window);
    if (kept.length === 0) this.entries.delete(id);
    else this.entries.set(id, kept);
    return kept;
  }

  /** This method drops the ids whose versions expired, and the oldest ids above the limit. */
  private prune(now: number): void {
    for (const [id, list] of this.entries) {
      if (this.entries.size <= this.maxIds && now - list[list.length - 1]!.at < this.window) break;
      this.entries.delete(id);
    }
  }
}

/**
 * The base versions of a `HybridStorage`: a map that keeps the ids that changed since the last
 * write of the sync state (roadmap CLI-21). Without a sync state store, it keeps no ids.
 */
class BaseVersions extends Map<string, string | null> {
  /** The ids that changed since the last write of the sync state */
  readonly changed = new Set<string>();
  /** True when the storage has a sync state store */
  tracked = false;

  /** This function gets each change of a version, after the change. */
  onChange: ((id: string, version: string | null | undefined) => void) | undefined;

  override set(id: string, version: string | null): this {
    super.set(id, version);
    if (this.tracked) this.changed.add(id);
    this.onChange?.(id, version);
    return this;
  }

  override delete(id: string): boolean {
    const had = super.delete(id);
    if (had && this.tracked) this.changed.add(id);
    this.onChange?.(id, undefined);
    return had;
  }
}

/**
 * A storage for the local copy of a `HybridStorage` (roadmap R45): a collection storage that gives
 * its entries. A durable one, for example `SqliteStorage` of `@procedures/sqlite`, keeps the local
 * copy after a restart. With `getIds()`, a full sync reads the local ids without a copy of the
 * values.
 */
export type LocalCopyStorage<T> = CollectionStorage<T> & { getEntries(): Promise<Array<[string, T]>> };

/**
 * Hybrid storage combining local cache with remote persistence.
 *
 * @example
 * ```typescript
 * const client = new Client({
 *   transport: new HttpTransport({ baseUrl: "https://api.example.com" })
 * });
 *
 * const remote = new ApiStorage(client, { collection: "users" });
 * const hybrid = new HybridStorage(remote, {
 *   mode: "write-through",
 *   conflictResolution: "remote",
 *   syncInterval: seconds(5)
 * });
 *
 * // Fast local reads
 * const user = await hybrid.get("123"); // From cache, or from the remote on a miss
 *
 * // Writes go to both local and remote
 * await hybrid.set("123", { name: "John" });
 *
 * // Offline: no remote call. The writes wait in the queue.
 * await hybrid.setMode("local-only");
 * // Online again: the switch sends the queue, then syncs the local copy
 * await hybrid.setMode("write-through");
 * ```
 */
export class HybridStorage<T> implements CollectionStorage<T> {
  private readonly local: LocalCopyStorage<T>;
  private readonly remote: CollectionStorage<T>;
  private readonly queueStore: QueueStore;
  private options: {
    conflictResolution: ConflictResolution;
    mergeFn?: <T>(local: T, remote: T, base: T | null | undefined, context: MergeContext) => T;
    keyOf: (item: T) => string | undefined;
    versionOf?: (item: T) => string | undefined;
    sendBaseVersions: boolean;
    syncInterval: number;
    pullInterval: number;
    syncOnInit: boolean;
    maxOfflineOps: number;
    offlineQueue: boolean;
    isUnavailable: (error: unknown) => boolean;
    isRefusal: (error: unknown) => boolean;
    isTooLarge: (error: unknown) => boolean;
    capacityOf: (error: unknown) => { readonly units: number; readonly capacity: number } | undefined;
    pushBatch?: { maxItems: number; maxBytes: number };
    onRefused?: (refusal: QueueRefusal) => void | Promise<void>;
    onDropped?: (drop: DroppedWrite) => void | Promise<void>;
  };
  private mode: HybridMode;
  private offlineOps: QueuedOperation[] = [];
  /** The operations in `offlineOps` that the queue store does not have yet */
  private readonly unpersisted = new Set<QueuedOperation>();
  /** The count of operations at the head of the queue that the push sends at this time: more than 1 for a merged send (roadmap CLI-121) */
  private sendingCount = 0;
  /** The length of the JSON text of each queued operation, for the byte cap of a merged send */
  private readonly opSizes = new WeakMap<QueuedOperation, number>();
  /** The cap of ids of one send that an error of `isTooLarge` set, below `pushBatch.maxItems` (roadmap CLI-121) */
  private itemCap: number | undefined;
  /** The good sends since the last change of `itemCap` */
  private capSends = 0;
  /** The changes of `offlineOps` that the queue store must get, and the changes that it has */
  private queueChanges = 0;
  private storedChanges = 0;
  /** The number of the newest local write in each operation. A loaded operation has none: it is the oldest. */
  private readonly opNumbers = new WeakMap<QueuedOperation, number>();
  /** The operation that a queued operation replaced, until the queue store has the new one */
  private readonly replaced = new WeakMap<QueuedOperation, QueuedOperation>();
  /** The operations that the queue store refused */
  private readonly rejected = new WeakSet<QueuedOperation>();
  /** The calls of the queue store, one at a time */
  private storeChain: Promise<unknown> = Promise.resolve();
  /** The push timer of the write-back mode, or undefined without `syncInterval` */
  private readonly pushTimer: SyncTimer | undefined;
  /** The periodic pull, or undefined without `pullInterval` */
  private readonly pullTimer: SyncTimer | undefined;
  /** True while pushQueue sends the queue: the first operation can be on its way */
  private pushing = false;
  /** The timer that sends the queue of the write-through mode after a failure */
  private readonly drainTimer: SyncTimer;
  /** The timer that pulls again after a failed pull of the feed or a failed first sync */
  private readonly retryTimer: SyncTimer;
  /** The timer that subscribes to the feed again after its end or a failed subscription */
  private readonly feedTimer: SyncTimer;
  /** The end of the run of `feedTimer`: the new subscription gave an event, or it failed */
  private feedRun: { readonly resolve: () => void; readonly reject: (error: unknown) => void } | undefined;
  /** The stop of the remote calls of the pulls, and of the pushes */
  private pullStop = new AbortController();
  private pushStop = new AbortController();
  /** The switches to `local-only` that did not end */
  private offlineSwitches = 0;
  /** True after the grace time of `close()`: the queue store can have a new owner, so the storage does not write it */
  private abandoned = false;
  /** The hooks that the sync that runs started, when its caller waits for them */
  private hooks: Promise<void>[] | undefined;
  /** The remote items for which `versionOf` threw, and the last error */
  private readonly versionFaults = new Set<string>();
  private versionFault: unknown;
  /** The failures that a later success did not clear, the newest last */
  private readonly failures = new Map<SyncError["operation"], SyncError>();
  /** The number of pushes and pulls that run */
  private syncs = 0;
  /** The time of the last pull that succeeded (`Date.now()`) */
  private lastSync: number | undefined;
  /** The listeners of `onStatus()`, and the status that they got last */
  private readonly statusListeners: StorageListeners<SyncStatus>;
  private lastStatus: SyncStatus | undefined;
  /** The query policy of a call without a policy */
  private readonly queryPolicy: StorageQueryPolicy | undefined;
  /** The load of the queue. The writes wait for it. */
  private readonly loaded: Promise<void>;
  /** The load and the first sync. The reads wait for it, so a read never sees an empty cache by mistake. */
  private readonly ready: Promise<void>;
  /** The promise that a read waits for: `ready`, or the load and the time of `firstSyncWait` */
  private readonly readable: Promise<void>;
  /** The error of the load (of the queue store, or of the local copy): the storage refuses each operation */
  private loadError: Error | undefined;
  /** A mode switch that runs. The operations wait for it. */
  private gate: Promise<void> = Promise.resolve();
  /** The operations that run, and the switches that wait for them to end */
  private active = 0;
  private idleWaiters: Array<() => void> = [];
  private isOnline = true;
  /** True after `close()`: each operation rejects */
  private closed = false;
  /** The clock of the timers and of the grace time of `close()` */
  private readonly clock: Clock;
  /** The work of the first `close()` */
  private closing: Promise<void> | undefined;
  /** The lanes of the direct writes: one write of an id goes to the remote at a time */
  private readonly lanes = new SendLanes();
  /** The own writes that did not end, and the values that an undo gives back */
  private readonly openWrites = new OpenWrites<T>();
  /** The numbers of the newest writes that the remote took while an own write of the id was open */
  private readonly taken = new Map<string, number>();
  private takenClear = 0;
  /** The reads of `get()` that wait for the remote, for each id */
  private readonly fills = new Map<string, Set<{ stale: boolean }>>();
  /** True when a sync changed the queue, until the queue store gets the change */
  private syncChangedQueue = false;
  /** The last error of `mergeFn` in a sync */
  private mergeFault: unknown;
  /** The running sync: syncs run one at a time */
  private syncChain: Promise<unknown> = Promise.resolve();
  /** The remote version of the last delta pull */
  private cursor: string | undefined;
  /** The full reads before the next try of `getChangesSince`, after its server did not know `changes`. 0: the storage uses it */
  private changesRetryIn = 0;
  /** With `versionOf`: the last known remote version of each id. `null`: the remote has no item. */
  private readonly bases = new BaseVersions();
  /**
   * With `versionOf`, the policy `merge` and `capture: "observe"`, this map holds the remote value at the known remote
   * version of each id (roadmap CLI-109). A captured change has no value before it, so its base value comes from here.
   * A write of the storage reads its base value from the local copy, and needs no map. A new version of an id drops
   * its value. A sync or a send gives the value of the new version.
   */
  private readonly baseValues = new Map<string, { version: string; value: T }>();
  /**
   * With `versionOf`: the version of each local item that the storage wrote or read. A pull does
   * not read an item whose version it knows. The version of an id that is not here is unknown.
   */
  private readonly localVersions = new Map<string, string>();
  /** The number of the last local write of each id that runs: only that write records a version */
  private readonly localWrites = new Map<string, number>();
  private localWriteCount = 0;
  /** The number of clears of the local copy: a clear cancels the records of the writes that run */
  private localClears = 0;
  /** The observers of `observe()` */
  private readonly observers: StorageListeners<StorageChangeBatch<T>>;
  /** The tag of the writes of this storage, and the write options that give it */
  private readonly origin: string;
  private readonly own: StorageWriteOptions;
  /** The origin of the changes that the sync makes in the local copy */
  private readonly syncOrigin: string;
  /** The push feed, the stop of its subscription, and the number of the subscription */
  private readonly feed: RemoteChangeFeed<T> | undefined;
  private feedStop: (() => void) | undefined;
  private feedToken = 0;
  /** The hook around each apply of the remote changes */
  private readonly aroundRemoteApply: RemoteApplyHook | undefined;
  /** With the hook: the hints that asked for the pull that waits */
  private readonly joinedHints: RemoteChangeHint[] = [];
  /** True while a pull that a gap asked for waits to start */
  private gapPull = false;
  /** The stop of the capture of the local copy */
  private readonly stopCapture: (() => void) | undefined;
  /** True with `capture: "observe"`. */
  private readonly capturing: boolean;
  /** True when a queued write keeps its base value: with `versionOf` and the policy `merge` (roadmap CLI-109). */
  private readonly keepsBaseValues: boolean;
  /** The captured changes that came before the end of the load. Undefined after the load. */
  private captured: StorageChangeEvent<T>[] | undefined = [];
  /** With `versionOf`: the versions of the own writes that wait for their echo */
  private readonly echoes: EchoLedger | undefined;
  /**
   * The ids with a stale echo whose newer echo did not come yet. The newer echo can stay away: a late copy of an older
   * write can reach the remote after the newer write, and a delete of an item that is not there changes nothing. A pull
   * then reads these ids, because its cursor is after the change of the stale echo.
   */
  private readonly unsettled = new Set<string>();
  /** The store of the sync state, and the state of its writes */
  private readonly stateStore: SyncStateStore | undefined;
  private stateReset = true;
  private savedCursor: string | undefined;
  private stateSaving: Promise<void> | undefined;
  private stateAgain = false;
  /** True when the application gave the local copy */
  private readonly localGiven: boolean;
  /**
   * The own writes of the `write-through` mode that wait for the remote, for each id: their number
   * and the newest value (`undefined` for a delete). A pull does not write over these ids.
   */
  private readonly inFlight = new Map<string, { count: number; value: T | undefined }>();
  /** The number of own clears that wait for the remote: each id waits */
  private inFlightClears = 0;
  /** The remote values that a pull did not apply because an own write of the id waited: `undefined` for a delete */
  private readonly deferred = new Map<string, { readonly item: T | undefined }>();
  /** The number of the last local write, of the last write of each id, and of the last clear */
  private writeSeq = 0;
  private readonly lastWrite = new Map<string, number>();
  private lastClear = 0;
  /** The number at the end of the last direct write of each id, and of the last direct clear */
  private readonly lastEnd = new Map<string, number>();
  private lastClearEnd = 0;
  private stats = {
    cacheHits: 0,
    cacheMisses: 0,
    syncCount: 0,
    conflicts: 0,
    dropped: 0,
    overlaps: 0,
  };

  constructor(
    remote: CollectionStorage<T>,
    options: HybridStorageOptions = {}
  ) {
    // The local copy tests the preconditions of the callers (roadmap CLI-16): it gets `versionOf`
    this.local =
      (options.local as LocalCopyStorage<T> | undefined) ??
      new InMemoryStorage<T>(options.versionOf !== undefined ? { versionOf: options.versionOf as (item: T) => string | undefined } : {});
    this.remote = remote;
    this.queueStore = options.queueStore ?? new MemoryQueueStore();
    this.mode = checkMode(options.mode ?? options.writeStrategy ?? "write-through");
    this.options = {
      conflictResolution: options.conflictResolution ?? "remote",
      ...(options.mergeFn !== undefined && { mergeFn: options.mergeFn }),
      keyOf: options.keyOf ?? defaultKeyOf,
      ...(options.versionOf !== undefined && { versionOf: options.versionOf }),
      sendBaseVersions: options.sendBaseVersions ?? true,
      syncInterval: optionalMs(options.syncInterval, "syncInterval") ?? 5000,
      pullInterval: optionalMs(options.pullInterval, "pullInterval") ?? 0,
      syncOnInit: options.syncOnInit ?? true,
      maxOfflineOps: options.maxOfflineOps ?? 1000,
      offlineQueue: options.offlineQueue ?? true,
      isUnavailable: options.isUnavailable ?? defaultIsUnavailable,
      isRefusal: options.isRefusal ?? defaultIsRefusal,
      isTooLarge: options.isTooLarge ?? defaultIsTooLarge,
      capacityOf: options.capacityOf ?? defaultCapacityOf,
      ...(options.pushBatch !== undefined && { pushBatch: pushBatchOf(options.pushBatch) }),
      ...(options.onRefused !== undefined && { onRefused: options.onRefused }),
      ...(options.onDropped !== undefined && { onDropped: options.onDropped }),
    };
    this.statusListeners = new StorageListeners<SyncStatus>(options.onListenerError);
    this.queryPolicy = options.queryPolicy;
    this.origin = options.origin ?? `hybrid-${Math.random().toString(36).slice(2, 10)}`;
    this.own = { origin: this.origin };
    this.syncOrigin = options.syncOrigin ?? "sync";
    this.observers = new StorageListeners<StorageChangeBatch<T>>(options.onListenerError);
    this.feed = options.feed;
    if (options.aroundRemoteApply !== undefined && typeof options.aroundRemoteApply !== "function") {
      throw new TypeError("aroundRemoteApply must be a function");
    }
    this.aroundRemoteApply = options.aroundRemoteApply;
    this.stateStore = options.syncState;
    this.bases.tracked = this.stateStore !== undefined;
    this.bases.onChange = (id, version) => {
      if (this.baseValues.get(id)?.version !== version) this.baseValues.delete(id);
    };
    this.localGiven = options.local !== undefined;

    // The timers on the clock, with the backoff after a failure (roadmap CLI-13)
    const factor = options.backoff?.factor ?? 2;
    if (!(Number.isFinite(factor) && factor >= 1)) throw new RangeError(`backoff.factor must be a number of 1 or more, not ${factor}`);
    const jitter = options.backoff?.jitter ?? 0.5;
    if (!(jitter >= 0 && jitter <= 1)) throw new RangeError(`backoff.jitter must be from 0 to 1, not ${jitter}`);
    const timing = {
      clock: options.clock ?? realClock,
      factor,
      maxDelay: optionalMs(options.backoff?.maxDelay, "backoff.maxDelay") ?? 300_000,
      jitter,
      random: options.random ?? Math.random,
    };
    this.clock = timing.clock;
    this.pushTimer =
      this.options.syncInterval > 0
        ? new SyncTimer({ ...timing, interval: this.options.syncInterval, repeat: true, work: () => (this.closed ? Promise.resolve() : this.push()) })
        : undefined;
    this.pullTimer =
      this.options.pullInterval > 0
        ? new SyncTimer({ ...timing, interval: this.options.pullInterval, repeat: true, work: () => (this.closed ? Promise.resolve() : this.pull()) })
        : undefined;
    this.drainTimer = new SyncTimer({
      ...timing,
      interval: this.options.syncInterval > 0 ? this.options.syncInterval : 5000,
      repeat: false,
      work: () => (this.closed ? Promise.resolve() : this.push()),
    });
    const retryInterval = this.options.syncInterval > 0 ? this.options.syncInterval : 5000;
    this.retryTimer = new SyncTimer({ ...timing, interval: retryInterval, repeat: false, work: () => (this.closed ? Promise.resolve() : this.pull()) });
    this.feedTimer = new SyncTimer({ ...timing, interval: retryInterval, repeat: false, work: () => this.subscribeAgain() });

    // The echoes of the own writes: by version, or by the JSON of the value with a feed (roadmap CLI-21)
    this.echoes = this.options.versionOf || this.feed
      ? new EchoLedger(optionalMs(options.echoWindow, "echoWindow") ?? 30_000, () => timing.clock.now())
      : undefined;
    const capture: unknown = options.capture ?? "none";
    if (capture !== "none" && capture !== "observe") throw new TypeError(`Unknown capture ${JSON.stringify(capture)}: use none or observe`);
    this.capturing = capture === "observe";
    this.keepsBaseValues = this.options.conflictResolution === "merge" && this.options.versionOf !== undefined;
    if (capture === "observe") {
      if (!this.local.observe) throw new TypeError('capture: "observe" needs a local copy with observe()');
      // The capture starts before the load: a change of the application during the load waits for it
      this.stopCapture = this.local.observe((batch) => this.onLocalChanges(batch));
    } else {
      this.stopCapture = undefined;
    }

    // The queue first, then the first sync. The reads wait for both (roadmap R2, R28).
    this.loaded = this.loadQueue();
    this.ready = this.loaded.then(() => this.initialSync());
    const firstSyncWait = optionalMs(options.firstSyncWait, "firstSyncWait");
    this.readable = firstSyncWait === undefined ? this.ready : this.readyWithin(timing.clock, firstSyncWait);
    this.updateTimers();
  }

  //
  // ═══ The status of the sync ═══
  //

  /**
   * The state of the sync now (roadmap CLI-13).
   *
   * - `connected` is false after a remote call failed, until a remote call succeeds.
   * - `pendingChanges` is the number of operations in the queue.
   * - `syncing` is true while a push or a pull runs.
   * - `lastSync` is the time (`Date.now()`) of the last pull that succeeded.
   * - `error` is the newest failure of a load, a push, a pull or the queue store that a later
   *   success of the same work did not clear.
   */
  getStatus(): SyncStatus {
    const error = [...this.failures.values()].at(-1);
    return {
      connected: this.isOnline,
      lastSync: this.lastSync,
      pendingChanges: this.offlineOps.length,
      syncing: this.syncs > 0,
      mode: this.mode,
      ...(error !== undefined && { error }),
    };
  }

  /**
   * This method starts to send the status to a listener at each change: a failure, a sync that
   * starts or ends, a change of the queue, of the connection or of the mode. A failure of a timer
   * reaches the listeners here: the storage does not write to the console.
   *
   * @returns The function that stops the status. A second use of it does nothing.
   */
  onStatus(listener: (status: SyncStatus) => void): () => void {
    if (this.closed) throw this.closedError();
    return this.statusListeners.add(listener);
  }

  //
  // ═══ The changes of the storage (roadmap CLI-21) ═══
  //

  /**
   * This method starts to send the changes of the storage to an observer. Each write that changes
   * the storage gives one batch, before the write resolves.
   *
   * - A write of this storage gives its batch with the origin of its options.
   * - A pull, a delta of the feed, a fill after a read and a mode switch give their changes with
   *   `syncOrigin`.
   * - With `capture: "observe"`, a write of the application to the local copy gives the batch of
   *   the local copy, with its origin.
   * - In `remote-only` mode, the batches tell the writes of this storage to the remote.
   *
   * @returns The function that stops the batches. A second use of it does nothing.
   * @throws Error after `close()`
   */
  observe(observer: StorageObserver<T>): () => void {
    if (this.closed) throw this.closedError();
    return this.observers.add(observer);
  }

  /** This method sends a batch to the observers. */
  private emit(changes: readonly StorageChangeEvent<T>[]): void {
    if (changes.length > 0 && this.observers.size > 0) this.observers.emit(changes);
  }

  /**
   * This method takes a batch of the local copy. The changes whose origin is not the origin of this
   * storage come from the application: the storage queues them, and its observers get them.
   */
  private onLocalChanges(batch: StorageChangeBatch<T>): void {
    if (this.closed) return;
    const foreign = batch.filter((change) => change.origin !== this.origin);
    if (foreign.length === 0) return;
    if (this.captured) this.captured.push(...foreign);
    else this.captureChanges(foreign);
    this.emit(foreign);
  }

  /**
   * This method queues the changes of the application to the local copy (roadmap CLI-21). The
   * operations go in the queue at once, in the order of the changes. The queue store keeps them
   * later. A failure of the store keeps them in memory, and the status shows it.
   */
  private captureChanges(changes: readonly StorageChangeEvent<T>[]): void {
    // The changes of the load also go in the queue after `close()`: the close sends them, or the queue store keeps them
    if (this.loadError) return;
    for (const op of operationsOf(changes)) {
      this.noteCaptured(op);
      this.noteOwnWrite(op);
      this.attachBase(op);
      this.enqueueCaptured(op);
    }
    this.notify();
    if (!this.closed && (this.mode === "write-through" || this.mode === "remote-only")) {
      // A failed send waits for the timer of the queue
      void this.push().catch(() => this.scheduleDrain());
    }
  }

  /**
   * This method records a captured change as a local write: a sync that runs keeps its value. The
   * version of the local item is not known. The change can come late, for example from another tab
   * of a shared copy, and a sync can write over it before that. Thus the pull of the echo of the
   * change reads the local item one time, and it puts the value back.
   */
  private noteCaptured(op: QueuedOperation): void {
    if (op.type === "clear") {
      this.bumpClear();
      this.localClears++;
      this.localVersions.clear();
      this.opNumbers.set(op, this.writeSeq);
      this.openWrites.noteClear(this.writeSeq);
      return;
    }
    const values = new Map(valuesOf<T>(op));
    this.bump(values.keys());
    for (const id of values.keys()) {
      this.localWrites.delete(id);
      this.localVersions.delete(id);
    }
    this.opNumbers.set(op, this.writeSeq);
    for (const [id, value] of values) this.openWrites.note(id, value, this.writeSeq);
  }

  /** This method puts a captured operation in the queue, and then in the queue store. */
  private enqueueCaptured(op: QueuedOperation): void {
    const index = this.replaceableIndex(op);
    if (index >= 0) {
      const previous = this.offlineOps[index]!;
      if (previous.base) op.base = previous.base;
      else delete op.base;
      if (previous.baseValues) op.baseValues = previous.baseValues;
      else delete op.baseValues;
      this.offlineOps[index] = op;
    } else {
      this.offlineOps.push(op);
    }
    this.unpersisted.add(op);
    // The application made the change already: a failure of the store keeps the operation, and
    // the next write of the store gives the whole queue
    void this.persist(op, index < 0, () => undefined).catch(() => undefined);
  }

  /**
   * This method queues the changes that the application made during the load. The load wrote the
   * loaded queue to the local copy, so the changes go to the local copy again, in order.
   */
  private async flushCaptured(): Promise<void> {
    const changes: StorageChangeEvent<T>[] = [];
    while (this.captured && this.captured.length > 0 && !this.loadError) {
      const batch = this.captured.splice(0);
      changes.push(...batch);
      for (const op of operationsOf(batch)) await this.applyToLocal(op, this.syncOrigin);
    }
    this.captured = undefined;
    if (changes.length > 0) this.captureChanges(changes);
  }

  /**
   * The mark of a value in the echo ledger: its version with `versionOf`, or else its JSON. A
   * delete is `null` in the ledger: a tombstone, so an older echo does not bring the item back.
   */
  private echoPrint(value: T): string | undefined {
    if (this.options.versionOf) return this.versionOfItem(value);
    try {
      return JSON.stringify(value);
    } catch {
      return undefined;
    }
  }

  /** This method records the versions of an own write, for its echo (roadmap CLI-21). */
  private noteOwnWrite(op: QueuedOperation): void {
    const echoes = this.echoes;
    if (!echoes) return;
    const data = op.data as OperationData<T>;
    const wrote = (id: string, value: T): void => {
      const print = this.echoPrint(value);
      if (print !== undefined) echoes.wrote(id, print);
    };
    switch (op.type) {
      case "set":
        wrote(data.id, data.value);
        break;
      case "setBatch":
        for (const [id, value] of data.items) wrote(id, value);
        break;
      case "delete":
        echoes.wrote(data.id, null);
        break;
      case "deleteBatch":
        for (const id of data.ids) echoes.wrote(id, null);
        break;
      case "clear":
        echoes.cleared();
        break;
    }
  }

  /** This method starts the echo time of the ids of an operation again: it goes to the remote. */
  private echoSent(op: QueuedOperation): void {
    if (!this.echoes) return;
    for (const id of idsOf(op)) if (id !== "*") this.echoes.sent(id);
  }

  //
  // ═══ The push feed (roadmap CLI-21, CLI-15) ═══
  //

  /**
   * This method subscribes to the feed in the modes with a local copy and a remote, and stops it in the others. A
   * subscription that fails or ends starts again with the backoff. The status keeps its error under the operation
   * `feed` until the feed gives an event.
   */
  private updateFeed(): void {
    const feed = this.feed;
    if (!feed) return;
    const wanted = !this.closed && pullsRemote(this.mode);
    if (!wanted) {
      this.feedToken++;
      this.feedTimer.stop();
      this.feedRun?.resolve();
      this.feedRun = undefined;
      this.stopFeed();
      this.succeed("feed");
      return;
    }
    if (this.feedStop !== undefined) return;
    const token = ++this.feedToken;
    // The server can know `changes` now
    this.changesRetryIn = 0;
    const live = (): boolean => {
      if (token !== this.feedToken || this.closed) return false;
      // The feed gave an event: the subscription works
      this.succeed("feed");
      this.feedRun?.resolve();
      this.feedRun = undefined;
      return true;
    };
    const ended = (error: unknown): void => {
      if (token !== this.feedToken || this.closed) return;
      this.feedToken++;
      this.stopFeed();
      this.fail("feed", error);
      const run = this.feedRun;
      this.feedRun = undefined;
      // A failed run of the timer makes its next delay longer
      if (run) run.reject(error);
      else this.feedTimer.start();
    };
    try {
      const stop = feed.subscribe({
        onChanges: (changes) => {
          if (live()) this.onRemoteChanges(changes);
        },
        onHint: (hint) => {
          if (live()) this.onRemoteHint(hint);
        },
        onGap: () => {
          if (live()) this.requestPull(undefined);
        },
        onError: ended,
      });
      if (token === this.feedToken && !this.closed) this.feedStop = stop;
      else stop();
    } catch (error) {
      ended(error);
    }
  }

  /** This method stops the subscription of the feed. */
  private stopFeed(): void {
    const stop = this.feedStop;
    this.feedStop = undefined;
    try {
      stop?.();
    } catch {
      // The subscription is gone
    }
  }

  /** One run of the timer of the feed: a new subscription. It ends at the first event or at the error of the feed. */
  private subscribeAgain(): Promise<void> {
    if (this.closed || this.feedStop !== undefined || !pullsRemote(this.mode)) return Promise.resolve();
    return new Promise<void>((resolve, reject) => {
      this.feedRun = { resolve, reject };
      this.updateFeed();
    });
  }

  /**
   * This method takes a delta of the feed. The delta applies after the syncs that run, so a pull
   * that runs does not erase it. Each decision about it comes when it applies, at its turn in the
   * chain of the syncs, from the local state of that time: the queue, the own writes that wait,
   * the echo ledger and the versions. On arrival, the storage keeps only the count of the local
   * writes: a local write after the arrival is newer than the delta, and it keeps its value.
   */
  private onRemoteChanges(changes: RemoteChanges<T>): void {
    const mark = this.writeSeq;
    void this.loaded
      .then(() => this.serialize(() => this.track("pull", () => this.applyFeed(changes, mark))))
      .catch((error: unknown) => this.retryPull(error));
  }

  /**
   * This method applies a delta of the feed: without a read when its `since` is the cursor. A
   * delta of the version of the cursor changes nothing. Another delta is a gap: a pull.
   */
  private async applyFeed(changes: RemoteChanges<T>, mark: number): Promise<void> {
    if (this.loadError) throw this.loadError;
    if (this.closed || !pullsRemote(this.mode)) return;
    if (changes.version === this.cursor) return;
    const follows = changes.since !== undefined && changes.since === this.cursor;
    const hook = this.aroundRemoteApply;
    if (hook) {
      const apply = follows ? () => this.applyDelta(changes, mark) : () => this.pullRemote(false);
      await this.hookedApply(hook, "delta", [hintOfDelta(changes)], apply);
    } else if (follows) {
      await this.applyDelta(changes, mark);
    } else {
      await this.pullRemote(false);
    }
  }

  /** This method applies a delta. An id whose direct write ended after the delta came gets a read of the remote. */
  private async applyDelta(changes: PulledChanges<T>, mark: number): Promise<void> {
    const late = await this.applyChanges(changes, mark);
    if (late.length > 0) await this.settleStale(late);
  }

  /**
   * This method takes a hint of the feed: the ids that changed, without their values (roadmap
   * CLI-15). The hint applies after the syncs that run, against the cursor and the local state of
   * that time, as a delta does.
   */
  private onRemoteHint(hint: RemoteChangeHint): void {
    const mark = this.writeSeq;
    void this.loaded
      .then(() => this.serialize(() => this.track("pull", () => this.applyHint(hint, mark))))
      .catch((error: unknown) => this.retryPull(error));
  }

  /**
   * This method applies a hint. A hint of the version of the cursor changes nothing. A hint whose
   * `since` is the cursor and that changed no value applies its deletes without a read. Each other
   * hint asks for a pull: the values come through the checks of a read of the remote, and the
   * hints that come while the pull waits join it.
   */
  private async applyHint(hint: RemoteChangeHint, mark: number): Promise<void> {
    if (this.loadError) throw this.loadError;
    if (this.closed || !pullsRemote(this.mode)) return;
    // The remote cannot tell what changed: a full pull
    if (hint.reset === true) return this.requestPull(hint, true);
    if (hint.version !== undefined && hint.version === this.cursor) return;
    if (hint.since !== undefined && hint.since === this.cursor && hint.version !== undefined && hint.changed.length === 0) {
      const version = hint.version;
      const hook = this.aroundRemoteApply;
      if (hook) await this.hookedApply(hook, "hint", [hint], () => this.applyDeletes(version, hint.deleted, mark));
      else await this.applyDeletes(version, hint.deleted, mark);
      return;
    }
    this.requestPull(hint);
  }

  /** This method applies the deletes of a hint whose `since` is the cursor and that changed no value. */
  private applyDeletes(version: string, deleted: readonly string[], mark: number): Promise<void> {
    return this.applyDelta({ version, full: false, changed: [], deleted: [...deleted] }, mark);
  }

  /**
   * This method asks for a pull after the syncs that run. A request while a pull waits joins it.
   * With `aroundRemoteApply`, the pull keeps the last hints of the requests for the hook.
   *
   * `full` drops the cursor. Each pull then reads the remote in full until one succeeds, also after a failed pull and
   * after a restart. So an item that the remote does not have any more cannot stay in the local copy.
   * A caller with `full` runs in the chain of the syncs, so no pull that runs can put the old cursor back.
   */
  private requestPull(hint: RemoteChangeHint | undefined, full = false): void {
    if (full) this.cursor = undefined;
    if (hint !== undefined && this.aroundRemoteApply) {
      this.joinedHints.push(hint);
      if (this.joinedHints.length > MAX_JOINED_HINTS) this.joinedHints.shift();
    }
    if (this.gapPull) return;
    this.gapPull = true;
    void this.loaded
      .then(() =>
        this.serialize(() => {
          this.gapPull = false;
          const hints = this.joinedHints.length > 0 ? this.joinedHints.splice(0) : NO_HINTS;
          if (this.closed) return Promise.resolve();
          return this.track("pull", async () => {
            if (this.loadError) throw this.loadError;
            if (pullsRemote(this.mode)) await this.pullThrough(hints.length > 0 ? "hint" : "gap", hints);
          });
        }),
      )
      .catch((error: unknown) => this.retryPull(error));
  }

  /**
   * This method pulls again with the backoff after a failed pull of the feed or a failed first sync. Nobody else asks
   * again: the caller of `syncFromRemote()` gets its error, and `pullInterval` has its own timer. A conflict and a
   * remote without keys give the same error again, so they wait for the next pull.
   */
  private retryPull(error: unknown): void {
    if (this.closed || error === this.loadError || !pullsRemote(this.mode)) return;
    if (error instanceof ConflictError || error instanceof MissingKeysError || error instanceof SyncStoppedError) return;
    if (this.pullTimer === undefined) this.retryTimer.start();
  }

  /**
   * This method pulls the changes since the cursor, through the hook `aroundRemoteApply` when the
   * options give it. Without the hook, it is `pullRemote(false)`, with no other step.
   */
  private pullThrough(cause: RemoteApplyCause, hints: readonly RemoteChangeHint[]): Promise<void> {
    const hook = this.aroundRemoteApply;
    return hook ? this.hookedApply(hook, cause, hints, () => this.pullRemote(false)) : this.pullRemote(false);
  }

  /**
   * This method runs an apply of the remote changes through the hook.
   *
   * - The apply runs one time. A second call of `apply` gets the promise of the first call.
   * - When the hook does not call `apply`, the apply runs after the hook. Thus no change is lost.
   * - The error of the apply comes first, then the error of the hook, then the misuse of the hook.
   */
  private async hookedApply(hook: RemoteApplyHook, cause: RemoteApplyCause, hints: readonly RemoteChangeHint[], apply: () => Promise<void>): Promise<void> {
    let run: Promise<void> | undefined;
    let calls = 0;
    const once = (): Promise<void> => {
      calls++;
      if (run === undefined) {
        run = apply();
        // The method reads the result after the hook: this handler only stops a report of an unhandled rejection
        run.catch(() => undefined);
      }
      return run;
    };
    let failure: { readonly error: unknown } | undefined;
    try {
      await hook(hints.at(-1), once, { cause, hints });
    } catch (error) {
      failure = { error };
    }
    // The count of the hook. A call of apply after the hook settled gets the promise of the first call.
    const called = calls;
    // A hook that did not call apply: the storage applies the changes itself
    await (run ?? once());
    if (failure) throw failure.error;
    if (called !== 1) throw new RemoteApplyHookError(called);
  }

  //
  // ═══ The sync state (roadmap CLI-21) ═══
  //

  /** This method loads the sync state: the bases, and the cursor that the load then examines. */
  private async loadState(): Promise<string | undefined> {
    if (!this.stateStore) return undefined;
    try {
      const state: unknown = await this.stateStore.load();
      if (state === undefined) return undefined;
      if (!isSyncState(state)) throw new TypeError("The store gave a value that is not a sync state");
      for (const [id, version] of state.bases) this.bases.set(id, version);
      return state.cursor;
    } catch (error) {
      // The storage goes on without the state: the first pull reads all items
      this.fail("store", new SyncStateError("load", error));
      return undefined;
    }
  }

  /**
   * This method writes the changes of the sync state to its store: the cursor and the bases that
   * changed. The writes run one at a time, and a change during a write goes in the next write.
   */
  private saveState(): void {
    if (!this.stateStore || this.loadError || this.abandoned) return;
    if (!this.stateReset && this.bases.changed.size === 0 && this.cursor === this.savedCursor) return;
    if (this.stateSaving) {
      this.stateAgain = true;
      return;
    }
    this.stateSaving = this.writeState().finally(() => {
      this.stateSaving = undefined;
      if (this.stateAgain) {
        this.stateAgain = false;
        this.saveState();
      }
    });
  }

  /** One write of the sync state. The first write, and the write after a failure, give the whole state. */
  private async writeState(): Promise<void> {
    const reset = this.stateReset;
    const ids = reset ? [...this.bases.keys()] : [...this.bases.changed];
    this.bases.changed.clear();
    this.stateReset = false;
    const cursor = this.cursor;
    const bases: Array<[string, string | null]> = [];
    const forgotten: string[] = [];
    for (const id of ids) {
      const version = this.bases.get(id);
      if (version === undefined) forgotten.push(id);
      else bases.push([id, version]);
    }
    try {
      await this.stateStore!.write({ reset, cursor, bases, forgotten: reset ? [] : forgotten });
      this.savedCursor = cursor;
      this.succeed("store");
    } catch (error) {
      this.stateReset = true;
      this.fail("store", new SyncStateError("write", error));
    }
  }

  /** This method sends the status to the listeners when it changed. */
  private notify(): void {
    if (this.statusListeners.size === 0) return;
    const status = this.getStatus();
    const last = this.lastStatus;
    if (
      last &&
      last.connected === status.connected &&
      last.lastSync === status.lastSync &&
      last.pendingChanges === status.pendingChanges &&
      last.syncing === status.syncing &&
      last.mode === status.mode &&
      last.error === status.error
    ) {
      return;
    }
    this.lastStatus = status;
    this.statusListeners.emit(status);
  }

  /** This method keeps a failure for the status. The failure of an operation replaces its older one. */
  private fail(operation: SyncError["operation"], error: unknown): void {
    this.failures.delete(operation);
    this.failures.set(operation, { operation, error });
    this.notify();
  }

  /** This method clears the failure of an operation after a success. */
  private succeed(operation: SyncError["operation"]): void {
    if (this.failures.delete(operation)) this.notify();
  }

  /** A push or a pull: the status shows it while it runs, and keeps its failure. */
  private async track(operation: "push" | "pull", work: () => Promise<void>): Promise<void> {
    this.syncs++;
    this.notify();
    try {
      await work();
      this.succeed(operation);
    } catch (error) {
      // A storage whose load failed keeps the failure of the load. A sync that the storage stopped did not fail.
      if (error !== this.loadError && !(error instanceof SyncStoppedError)) this.fail(operation, error);
      throw error;
    } finally {
      this.syncs--;
      this.notify();
      this.saveState();
    }
  }

  //
  // ═══ Modes ═══
  //

  /** The mode of the storage now. */
  getMode(): HybridMode {
    return this.mode;
  }

  /**
   * This method changes the mode while the storage operates (roadmap R28).
   *
   * - The switch waits for the operations that run. The operations that start later wait for
   *   the switch. Switches and syncs run one at a time.
   * - A switch to a remote mode sends the queue first. A switch to `local-only` makes no remote
   *   call: the queue stays until the next remote mode. A switch to `read-only` also sends the
   *   queue first, so this mode starts with an empty queue, or the switch fails.
   * - A switch to `remote-only` drops the local copy, after the queue reached the remote.
   * - A switch from `local-only` or `remote-only` to a mode with a local copy syncs the local
   *   copy. The reads wait for the sync.
   * - A switch to `local-only` stops the syncs that wait for the remote, also the first sync. Their
   *   queued writes stay in the queue. It waits for the reads and the writes that run.
   * - When the flush or the sync fails, the mode does not change, and the switch throws
   *   `ModeSwitchError`.
   */
  async setMode(mode: HybridMode): Promise<void> {
    const target = checkMode(mode);
    if (this.closed) throw this.closedError();
    // The syncs that run stop, and the syncs that wait for them make no remote call until the switch ends. A switch from
    // `remote-only` reads the local copy from the remote, so nothing stops.
    const stops = target === "local-only" && this.mode !== "remote-only";
    if (stops) {
      this.offlineSwitches++;
      this.pullStop.abort(new SyncStoppedError("local-only"));
      this.pushStop.abort(new SyncStoppedError("local-only"));
    }
    const previous = this.gate;
    let release!: () => void;
    this.gate = new Promise<void>((resolve) => (release = resolve));
    try {
      await previous;
      await this.loaded;
      if (this.loadError) throw this.loadError;
      await this.idle();
      await this.serialize(() => this.switchTo(target));
    } finally {
      if (stops && --this.offlineSwitches === 0) {
        if (!this.closed) this.pullStop = new AbortController();
        if (!this.abandoned) this.pushStop = new AbortController();
      }
      release();
    }
  }

  private async switchTo(target: HybridMode): Promise<void> {
    const from = this.mode;
    if (target === from) return;
    try {
      if (target !== "local-only") {
        // The queue reaches the remote before the mode changes
        await this.pushQueue();
        await this.ensureStoreClean();
      }
      if (target === "remote-only") {
        await this.dropLocal();
      } else if (from === "remote-only" || from === "local-only") {
        if (from === "remote-only") await this.rebuildLocal();
        await this.pullRemote(from === "remote-only");
      }
    } catch (error) {
      throw new ModeSwitchError(from, target, error);
    }
    this.mode = target;
    this.changesRetryIn = 0;
    this.updateTimers();
    this.notify();
    this.saveState();
  }

  /** This method drops the local copy. A read in flight does not fill it again. */
  private async dropLocal(): Promise<void> {
    this.bumpClear();
    this.cursor = undefined;
    await this.localClear(this.syncOrigin);
  }

  /** This method makes the local copy from the queue only, before a full sync. */
  private async rebuildLocal(): Promise<void> {
    await this.dropLocal();
    for (const op of this.offlineOps) await this.applyToLocal(op, this.syncOrigin);
  }

  /**
   * This method starts and stops the timers for the mode. The push timer runs in `write-back`, the
   * pull timer in `write-through`, `write-back` and `read-only`, and the send of the queue after a failure only
   * in `write-through`. A failed run reports its error in the status, and the next delay grows.
   */
  private updateTimers(): void {
    if (this.closed) return;
    if (this.mode === "write-back") this.pushTimer?.start();
    else this.pushTimer?.stop();

    if (pullsRemote(this.mode)) this.pullTimer?.start();
    else {
      this.pullTimer?.stop();
      this.retryTimer.stop();
    }

    if (this.mode !== "write-through") this.drainTimer.stop();

    this.updateFeed();
  }

  //
  // ═══ Read Operations ═══
  //

  /**
   * The local item, or else the remote item (which the cache then keeps). When the remote
   * cannot answer, the storage is offline and the result is undefined. When the remote refuses the read, the
   * result is undefined too, and the status keeps the error under the operation `read`. In `local-only` mode, a
   * miss is undefined. In `remote-only` mode, the remote answers, and its error passes through.
   */
  async get(id: string): Promise<T | undefined> {
    return this.run(true, async () => {
      if (this.mode === "remote-only") return this.remoteRead(() => this.remote.get(id));
      // Try local cache first
      const cached = await this.local.get(id);
      if (cached !== undefined) {
        this.stats.cacheHits++;
        return cached;
      }

      this.stats.cacheMisses++;
      // A pending local delete means "no item": do not read it back from the remote. An own delete
      // that waits for the remote too (roadmap CLI-21).
      if (this.mode === "local-only" || this.hasPendingOp(id) || this.waitsForRemote(id)) {
        return undefined;
      }
      const mark = this.writeSeq;
      const fill = { stale: false };
      const fills = this.fills.get(id) ?? new Set();
      this.fills.set(id, fills.add(fill));
      try {
        const remote = await this.remote.get(id);
        this.remoteReached();
        this.succeed("read");
        // A write, a pull or a delta that changed the id during the read is newer than the answer
        if (!fill.stale && !this.changedSince(mark, id) && !this.hasPendingOp(id) && !this.waitsForRemote(id)) {
          if (remote !== undefined) await this.syncSet(id, remote);
          this.noteBase(id, remote);
        }
        return remote;
      } catch (error) {
        if (this.options.isUnavailable(error)) this.isOnline = false;
        else this.fail("read", error);
        return undefined;
      } finally {
        fills.delete(fill);
        if (fills.size === 0) this.fills.delete(id);
      }
    });
  }

  async getAll(): Promise<T[]> {
    return this.run(true, () => (this.mode === "remote-only" ? this.remoteRead(() => this.remote.getAll()) : this.local.getAll()));
  }

  /** Every item with its id. */
  async getEntries(): Promise<Array<[string, T]>> {
    return this.run(true, () => (this.mode === "remote-only" ? this.remoteRead(() => this.remoteEntries()) : this.local.getEntries()));
  }

  /**
   * The ids of the items, in the order of the entries: the ids of the local copy, or of the remote
   * in `remote-only` mode. The ids come without a copy of the values when the storage under them
   * has `getIds()`.
   */
  async getIds(): Promise<string[]> {
    return this.run(true, () => (this.mode === "remote-only" ? this.remoteRead(() => this.remoteIds()) : this.localIds()));
  }

  async find(predicate: (item: T) => boolean): Promise<T[]> {
    return this.run(true, () =>
      this.mode === "remote-only" ? this.remoteRead(() => this.remote.find(predicate)) : this.local.find(predicate),
    );
  }

  /**
   * The entries whose items match the selector (roadmap CLI-14): from the local copy, or from the
   * remote in `remote-only` mode. A storage under it with `query()` runs the selector itself, for
   * example `ApiStorage` on its server. Else this method runs `queryEntries()` on its entries. The
   * policy of the call, or of the options, goes to the storage under it.
   */
  async query(selector: StorageSelector, options?: StorageQueryOptions, policy?: StorageQueryPolicy): Promise<Array<[string, T]>> {
    return this.run(true, async () => {
      const limits = policy ?? this.queryPolicy;
      const problems = [...selectorProblems(selector, limits), ...queryOptionsProblems(options, limits)];
      if (problems.length > 0) throw new TypeError(`The query is not correct: ${problems.join(". ")}`);
      if (this.mode === "remote-only") {
        return this.remoteRead(async () =>
          this.remote.query ? this.remote.query(selector, options, limits) : queryEntries(await this.remoteEntries(), selector, options, limits),
        );
      }
      return this.local.query ? this.local.query(selector, options, limits) : queryEntries(await this.local.getEntries(), selector, options, limits);
    });
  }

  async has(id: string): Promise<boolean> {
    return this.run(true, () => (this.mode === "remote-only" ? this.remoteRead(() => this.remote.has(id)) : this.local.has(id)));
  }

  async size(): Promise<number> {
    return this.run(true, () => (this.mode === "remote-only" ? this.remoteRead(() => this.remote.size()) : this.local.size()));
  }

  async getBatch(ids: string[]): Promise<Map<string, T>> {
    return this.run(true, () =>
      this.mode === "remote-only" ? this.remoteRead(() => this.remote.getBatch(ids)) : this.local.getBatch(ids),
    );
  }

  /** A read of the remote-only mode. A queue that a restart loaded reaches the remote first. */
  private async remoteRead<R>(read: () => Promise<R>): Promise<R> {
    if (this.offlineOps.length > 0) await this.serialize(() => this.pushQueue());
    try {
      const result = await read();
      this.isOnline = true;
      return result;
    } catch (error) {
      if (!(error instanceof MissingKeysError) && this.options.isUnavailable(error)) this.isOnline = false;
      throw error;
    }
  }

  //
  // ═══ Write Operations ═══
  //

  /**
   * This method sets an item. The storage takes a copy of the value, so a later change of the
   * value does not change the local copy, the queue or the remote write. The origin of the options
   * goes to the batches of `observe()`. The local copy and the remote get the origin of the storage.
   *
   * An `expectedVersion` (roadmap CLI-16) is a precondition on the item as the storage reads it.
   * The local copy tests it (the default local copy needs `versionOf`). In `write-through` mode, the
   * remote write also gets it. In `remote-only` mode, only the remote tests it.
   */
  async set(id: string, written: T, options?: StorageItemWriteOptions): Promise<void> {
    const value = structuredClone(written);
    const origin = options?.origin;
    const expected = this.expectedOf(options);
    await this.write("set", { id, value }, [id], origin, () => this.localSet(id, value, origin, expected), () =>
      this.remote.set(id, value, { ...this.own, ...expected }),
    );
  }

  /** This method deletes an item. An `expectedVersion` is a precondition, as for `set`. */
  async delete(id: string, options?: StorageItemWriteOptions): Promise<boolean> {
    const origin = options?.origin;
    const expected = this.expectedOf(options);
    return this.write("delete", { id }, [id], origin, () => this.localDelete(id, origin, expected), () =>
      this.remote.delete(id, { ...this.own, ...expected }),
    );
  }

  /** The precondition of the caller: the field `expectedVersion`, or no field. */
  private expectedOf(options: StorageItemWriteOptions | undefined): { expectedVersion?: string | null } {
    return options?.expectedVersion === undefined ? {} : { expectedVersion: options.expectedVersion };
  }

  async clear(options?: StorageWriteOptions): Promise<void> {
    const origin = options?.origin;
    await this.write("clear", {}, "*", origin, () => this.localClear(origin), async (op) => {
      // A newer write of an id reached the remote before the clear: the clear then deletes the other ids only
      if (op.type === "deleteBatch") await this.remote.deleteBatch(idsOf(op), this.own);
      else await this.remote.clear(this.own);
    });
  }

  //
  // ═══ Bulk Operations ═══
  //

  /**
   * This method sets several items. The storage takes a copy of each value, as `set` does. The
   * `expectedVersions` are preconditions, as `expectedVersion` of `set` is.
   */
  async setBatch(written: Array<[string, T]>, options?: StorageBatchWriteOptions): Promise<void> {
    const items = written.map(([id, value]): [string, T] => [id, structuredClone(value)]);
    const origin = options?.origin;
    const versions = options?.expectedVersions ?? [];
    const expectedOfIds = (ids: readonly string[]): StorageBatchWriteOptions => {
      const expectedVersions = versions.filter(([id]) => ids.includes(id));
      return expectedVersions.length > 0 ? { expectedVersions } : {};
    };
    const all = versions.length > 0 ? { expectedVersions: versions } : {};
    await this.write("setBatch", { items }, items.map(([id]) => id), origin, () => this.localSetBatch(items, origin, all), (op) => {
      const left = (op.data as { items: Array<[string, T]> }).items;
      return this.remote.setBatch(left, { ...this.own, ...(left === items ? all : expectedOfIds(left.map(([id]) => id))) });
    });
  }

  /** This method deletes several items. The storage takes a copy of the array, so the caller can use its array again. */
  async deleteBatch(written: string[], options?: StorageWriteOptions): Promise<number> {
    const ids = [...written];
    const origin = options?.origin;
    return this.write("deleteBatch", { ids }, ids, origin, () => this.localDeleteBatch(ids, origin), (op) =>
      this.remote.deleteBatch(idsOf(op), this.own),
    );
  }

  /**
   * One write, in the mode of the storage. The result is the result of the local copy, or of the
   * remote in `remote-only` mode.
   *
   * - `read-only`: the write throws `ReadOnlyError`, and nothing changes.
   * - `remote-only`: the remote only. Its error passes through.
   * - `write-back` and `local-only`: the local copy and the queue. A full queue refuses the write
   *   before the local change. The queue store keeps the operation before the write ends.
   * - `write-through`, the remote refuses the write: the local change is undone, and the error
   *   of the remote passes through.
   * - `write-through`, the remote is not available: with the queue, the write waits in it, a timer
   *   sends it later, and the write throws `PendingWriteError`. Without the queue, or with a full
   *   queue, the local change is undone.
   * - `write-through`, a queued write before this one fails: with the queue, this write waits behind it, and the
   *   write throws `PendingWriteError`. The error belongs to the other write, so it does not undo this one.
   *   `dropPending()` takes a write that the remote does not take out of the queue.
   * - `write-through` and `remote-only`: a write of an id goes to the remote after the older writes of that id
   *   ended. A failed write does not go in the queue for an id that a newer write replaced.
   *
   * The undo gives back the last value that the remote or the queue took, also after other failed writes of the id.
   *
   * Before, a failed write-through stayed in the local cache and in the queue, no timer sent the
   * queue, a second try queued the operation again, and a full queue dropped the oldest operation
   * without a word (roadmap R2).
   */
  private write<R>(
    type: QueuedOperation["type"],
    data: unknown,
    ids: WriteIds,
    origin: string | undefined,
    applyLocal: () => Promise<R>,
    applyRemote: (op: QueuedOperation) => Promise<unknown>,
  ): Promise<R> {
    return this.run(false, async () => {
      if (this.mode === "read-only") throw new ReadOnlyError(type);
      const op: QueuedOperation = { type, data, timestamp: Date.now() };

      if (this.mode === "remote-only") {
        const send = async (): Promise<R> => {
          await this.ensureStoreClean();
          // The observers get a delete only for an id that existed
          const existing = this.observers.size > 0 ? await this.remoteExisting(op) : undefined;
          // The mode has no local copy: the result of the remote is the result of the write
          const result = (await applyRemote(op)) as R;
          this.noteRemoteWrite(op);
          if (this.observers.size > 0) this.emit(remoteChangesOf<T>(op, result, existing, origin));
          return result;
        };
        const turn = this.lanes.enter(ids);
        try {
          if (turn.ready) await turn.ready;
          const result = this.offlineOps.length > 0
            ? await this.serialize(async () => {
                await this.pushQueue();
                return send();
              })
            : await send();
          this.isOnline = true;
          return result;
        } catch (error) {
          if (!(error instanceof QueueStoreError) && this.options.isUnavailable(error)) this.isOnline = false;
          throw error;
        } finally {
          turn.leave();
        }
      }

      if (this.mode === "write-back" || this.mode === "local-only") {
        this.ensureQueueRoom(op);
        this.attachBase(op);
        const own = await this.openWrite(op, origin);
        try {
          this.fillBaseValues(op, own.before);
          own.start();
          const result = await applyLocal();
          this.noteOwnWrite(op);
          await this.enqueue(op, own);
          return result;
        } finally {
          own.end();
        }
      }

      const own = await this.openWrite(op, origin);
      // The local writes and the lanes have one order: nothing comes between these three lines
      own.start();
      const turn = this.lanes.enter(ids);
      // Until the remote takes the write, or the queue or the undo replaces it, a pull does not
      // write over its local value (roadmap CLI-21)
      this.startFlight(op);
      try {
        const result = await applyLocal();
        this.noteOwnWrite(op);
        // An older write of the same id ends first
        if (turn.ready) await turn.ready;
        /** True when a queued write before this one failed */
        let behind = false;
        try {
          if (this.offlineOps.length > 0) {
            // The queued operations are older: they reach the remote first, or the older value of a
            // queued write replaces this one later. A failed send keeps this write behind them.
            await this.serialize(async () => {
              behind = true;
              await this.pushQueue();
              behind = false;
              await this.sendDirect(op, own, applyRemote);
            });
          } else {
            await this.sendDirect(op, own, applyRemote);
          }
          this.isOnline = true;
          own.keep();
        } catch (error) {
          if (
            !(error instanceof QueueStoreError) &&
            this.options.offlineQueue &&
            (behind || this.options.isUnavailable(error)) &&
            this.hasQueueRoom(op)
          ) {
            // The status shows the queue and the connection. The caller gets PendingWriteError.
            if (!behind) this.isOnline = false;
            this.attachBase(op);
            this.fillBaseValues(op, own.before);
            const waits = await this.enqueue(op, own);
            this.scheduleDrain();
            if (waits) throw new PendingWriteError(type, error);
            return result;
          }
          await own.undo();
          throw error;
        }
        return result;
      } finally {
        this.endFlight(op);
        turn.leave();
        own.end();
      }
    });
  }

  /** This method sends a direct write, without the ids that a newer write of the remote has already. */
  private async sendDirect(op: QueuedOperation, own: OwnWrite<T>, applyRemote: (op: QueuedOperation) => Promise<unknown>): Promise<void> {
    await this.ensureStoreClean();
    const part = this.withoutNewer(op, own.touched(), []);
    if (part === undefined) return;
    this.echoSent(part);
    await applyRemote(part);
    this.noteTaken(part);
  }

  //
  // ═══ The order of the own writes ═══
  //

  /**
   * This method opens an own write: it reads the local values that the write replaces.
   *
   * - `start()` gives the write its number. The caller starts the local write directly after it.
   * - `keep()` tells that the remote or the queue has the write.
   * - `undo()` puts back the last good value of each id. An id with a newer write keeps its value.
   * - `end()` ends the write. The caller calls it in each case.
   */
  private async openWrite(op: QueuedOperation, origin: string | undefined): Promise<OwnWrite<T>> {
    const held: WriteIds = op.type === "clear" ? "*" : [...new Set(idsOf(op))];
    // The hold comes before the read, so the undo of another write cannot make the read wrong
    this.openWrites.hold(held);
    let before: ReadonlyMap<string, T>;
    try {
      before = held === "*" ? new Map(await this.local.getEntries()) : await this.local.getBatch([...held]);
    } catch (error) {
      this.openWrites.release(held);
      throw error;
    }
    const touched = (): readonly string[] => (held === "*" ? [...before.keys()] : held);
    let number = 0;
    let open = true;
    return {
      before,
      touched,
      start: () => {
        if (held === "*") this.bumpClear();
        else this.bump(held);
        number = this.writeSeq;
        this.opNumbers.set(op, number);
        const values = new Map(valuesOf<T>(op));
        for (const id of touched()) this.openWrites.start(number, id, values.get(id), before.get(id));
      },
      keep: () => {
        for (const id of touched()) this.openWrites.keep(number, id);
      },
      undo: async () => {
        const ended = ++this.writeSeq;
        for (const id of touched()) {
          // The remote does not get this write: a pull that runs now must not skip a change of the remote
          this.lastEnd.set(id, ended);
          const back = this.openWrites.fail(number, id, this.newestWrite(id));
          if (!back) continue;
          if (back.value === undefined) await this.localDelete(id, origin);
          else await this.localSet(id, back.value, origin);
        }
      },
      end: () => {
        if (!open) return;
        open = false;
        // The local copy refused the write: the id keeps its value
        for (const id of touched()) this.openWrites.fail(number, id, this.newestWrite(id));
        this.openWrites.release(held);
        if (this.openWrites.empty) {
          this.taken.clear();
          this.takenClear = 0;
        }
      },
    };
  }

  /** The number of the newest local write or clear of an id. */
  private newestWrite(id: string): number {
    return Math.max(this.lastWrite.get(id) ?? 0, this.lastClear);
  }

  /** The number of an operation: the number of its newest local write, or 0 for a loaded operation. */
  private numberOf(op: QueuedOperation): number {
    return this.opNumbers.get(op) ?? 0;
  }

  /** This method gives the operations that come from an operation the number of that operation. */
  private numbered(from: QueuedOperation, parts: readonly QueuedOperation[]): readonly QueuedOperation[] {
    const number = this.opNumbers.get(from);
    if (number !== undefined) for (const part of parts) this.opNumbers.set(part, number);
    return parts;
  }

  /** This method records a write that the remote took: its versions and its number. */
  private noteTaken(op: QueuedOperation): void {
    this.noteRemoteWrite(op);
    this.recordTaken(op);
  }

  /** This method records the number of a write that the remote took, while an own write of its ids is open. */
  private recordTaken(op: QueuedOperation): void {
    if (this.openWrites.empty) return;
    const number = this.numberOf(op);
    if (op.type === "clear") {
      this.takenClear = Math.max(this.takenClear, number);
      return;
    }
    for (const id of idsOf(op)) {
      if (this.openWrites.has(id)) this.taken.set(id, Math.max(this.taken.get(id) ?? 0, number));
    }
  }

  /**
   * The operation without the ids that a newer write replaced: a newer write that the remote took, or an operation of
   * `queue` with a larger number. Undefined when no id stays. A clear becomes a delete of the other ids of `touched`.
   */
  private withoutNewer(op: QueuedOperation, touched: readonly string[], queue: readonly QueuedOperation[]): QueuedOperation | undefined {
    const number = this.numberOf(op);
    const queued = queue.filter((other) => this.numberOf(other) > number);
    const takenIds = [...this.taken].filter(([, other]) => other > number).map(([id]) => id);
    if (this.takenClear > number || queued.some((other) => other.type === "clear")) return undefined;
    if (queued.length === 0 && takenIds.length === 0) return op;
    const newer = new Set([...takenIds, ...queued.flatMap(idsOf)]);
    if (op.type === "clear") {
      const ids = touched.filter((id) => !newer.has(id));
      return ids.length === 0 ? undefined : this.numbered(op, [{ type: "deleteBatch", data: { ids }, timestamp: op.timestamp }])[0];
    }
    let part: QueuedOperation | undefined = op;
    for (const id of new Set(idsOf(op))) if (part && newer.has(id)) part = withoutId(part, id);
    if (part !== undefined && part !== op) this.numbered(op, [part]);
    return part;
  }

  //
  // ═══ The own writes that wait for the remote (roadmap CLI-21) ═══
  //

  /** This method records an own write of the `write-through` mode that goes to the remote. */
  private startFlight(op: QueuedOperation): void {
    if (op.type === "clear") {
      this.inFlightClears++;
      return;
    }
    // One count for each id, as in `endFlight`, also when a batch has an id two times. The last value counts.
    for (const [id, value] of new Map(valuesOf<T>(op))) {
      const flight = this.inFlight.get(id);
      if (flight) {
        flight.count++;
        flight.value = value;
      } else {
        this.inFlight.set(id, { count: 1, value });
      }
    }
  }

  /**
   * This method ends an own write that went to the remote: the remote took it, or the queue or the
   * undo replaced it. The deferred remote values of the ids that no own write waits for now go
   * through a new read of the remote, after the syncs that run.
   */
  private endFlight(op: QueuedOperation): void {
    if (op.type === "clear") {
      this.inFlightClears--;
      this.lastClearEnd = ++this.writeSeq;
    } else {
      const end = ++this.writeSeq;
      for (const id of new Set(idsOf(op))) {
        this.lastEnd.set(id, end);
        const flight = this.inFlight.get(id);
        if (!flight) continue;
        if (--flight.count <= 0) this.inFlight.delete(id);
      }
    }
    const ready = [...this.deferred.keys()].filter((id) => !this.waitsForRemote(id));
    if (ready.length === 0) return;
    void this.serialize(() => this.track("pull", () => this.applyDeferred(ready))).catch(() => undefined);
  }

  /** True when an own write of the id waits for the remote. */
  private waitsForRemote(id: string): boolean {
    return this.inFlightClears > 0 || this.inFlight.has(id);
  }

  /**
   * True when a remote value of an id is the value of the newest own write that waits for the
   * remote: its echo. `undefined` is a delete. With `versionOf` the versions decide, else the JSON.
   */
  private isFlightValue(id: string, item: T | undefined): boolean {
    const flight = this.inFlight.get(id);
    const value = flight ? flight.value : undefined;
    if (item === undefined || value === undefined) return item === undefined && value === undefined;
    if (this.options.versionOf) {
      const version = this.versionOfItem(item);
      return version !== undefined && version === this.versionOfItem(value);
    }
    return JSON.stringify(item) === JSON.stringify(value);
  }

  /**
   * A pull keeps the local value of an id whose own write waits for the remote, and the storage
   * keeps the remote value for later. True when the pull defers the id. The echo of the write
   * itself is not deferred: it is the local value.
   */
  private deferIfInFlight(id: string, item: T | undefined): boolean {
    if (!this.waitsForRemote(id) || this.isFlightValue(id, item)) return false;
    this.deferred.set(id, { item });
    return true;
  }

  /**
   * This method applies the deferred remote values of ids whose own writes ended. The storage
   * reads each id from the remote again: the deferred value can be older than the write, or a
   * newer write of another writer. Then the rules of a pull decide. When the remote cannot answer,
   * the deferred value goes through the rules.
   */
  private async applyDeferred(ids: readonly string[]): Promise<void> {
    if (this.loadError) throw this.loadError;
    if (this.closed) return;
    const conflicts: string[] = [];
    try {
      for (const id of ids) {
        const deferred = this.deferred.get(id);
        // A new own write of the id waits: its end applies the value
        if (!deferred || this.waitsForRemote(id)) continue;
        this.deferred.delete(id);
        const mark = this.writeSeq;
        let item = deferred.item;
        if (pullsRemote(this.mode)) {
          try {
            item = await this.pullCall(() => this.remote.get(id));
            this.remoteReached();
          } catch (error) {
            if (error instanceof SyncStoppedError) {
              this.unsettled.add(id);
              throw error;
            }
            // The deferred value is the newest value that the storage knows
            this.isOnline = false;
          }
        }
        if (item === undefined) await this.pullDelete(id, mark, conflicts);
        else await this.pullItem(id, item, mark, conflicts);
      }
    } finally {
      await this.storeQueueChanges();
    }
    if (conflicts.length > 0) throw this.conflictError(conflicts);
  }

  //
  // ═══ Sync Operations ═══
  //

  /**
   * Sync from the remote to the local copy, in the modes `write-through` and `write-back`. The
   * other modes have no local copy to sync (`remote-only`) or make no remote call (`local-only`):
   * the call does nothing.
   *
   * - The sync asks for the changes since the version of the last sync when the remote has
   *   `getChangesSince`. Else it reads all entries.
   * - Each remote item goes into the cache under its id.
   * - A local item that the remote does not have is removed, unless a queued local operation
   *   changes it.
   * - An id that a local write changed during the sync keeps the local value: the remote value
   *   is older.
   * - Syncs run one at a time.
   */
  syncFromRemote(): Promise<void> {
    if (this.closed) return Promise.reject(this.closedError());
    return this.withHooks((hooks) => this.pull(hooks)).then(() => undefined);
  }

  /**
   * Sync all pending offline operations to remote.
   * Processes queued operations in order. When one fails, it and the later operations stay in
   * the queue: the operations that reached the remote are not sent again. In the modes `local-only`
   * and `read-only`, the call does nothing. A write that a hook made during the sync goes to the remote too.
   */
  async syncToRemote(): Promise<void> {
    if (this.closed) throw this.closedError();
    const hooks = await this.withHooks((started) => this.push(started));
    if (hooks > 0 && this.offlineOps.length > 0 && !this.closed) await this.withHooks((started) => this.push(started));
  }

  /**
   * This method runs a sync and waits for the hooks that it started. The sync itself does not wait for them, so a hook can
   * write and sync: it waits only for later syncs. It gives the count of the hooks.
   */
  private async withHooks(sync: (hooks: Promise<void>[]) => Promise<void>): Promise<number> {
    const hooks: Promise<void>[] = [];
    try {
      await sync(hooks);
    } finally {
      await Promise.all(hooks);
    }
    return hooks.length;
  }

  /** This method starts a hook of the application. Its error does not stop the sync, and the sync does not wait for it. */
  private startHook(hook: () => void | Promise<void>): void {
    const run = (async () => hook())().catch(() => undefined);
    this.hooks?.push(run);
  }

  /**
   * This method takes the queued writes of one id out of the queue with no send (for example a write that the remote does
   * not take and does not refuse). The other queued writes then go on. The local copy gets the remote value of the id. When
   * the remote cannot answer, the next pull reads it.
   *
   * @param id - The id of the item, or `"*"` for the queued clears
   * @returns False when no queued write of the id exists, or when a queued clear touches it too
   * @throws QueueStoreError when the queue store did not take the change. The write is not in the queue of this storage.
   */
  async dropPending(id: string): Promise<boolean> {
    return this.run(false, () =>
      this.serialize(async () => {
        if (id === "*") {
          const kept = this.offlineOps.filter((op) => op.type !== "clear");
          if (kept.length === this.offlineOps.length) return false;
          this.offlineOps = kept;
        } else {
          const older = this.droppable();
          if (!older || !this.hasPendingOp(id)) return false;
          this.dropQueued(id, older);
        }
        this.markDirty();
        if (id === "*") {
          this.requestPull(undefined, true);
        } else {
          this.echoes?.forget(id);
          this.unsettled.delete(id);
          // The next pull reads the id when the remote cannot answer now
          if (!pullsRemote(this.mode) || !(await this.restoreRemote([id]))) this.unsettled.add(id);
        }
        await this.persistAll();
        return true;
      }),
    );
  }

  /**
   * This method sends the queue to the remote (roadmap R28). `ProcedureServer.useStorage` uses it. In
   * the modes `local-only` and `read-only`, it sends nothing: the queue waits for a mode that writes.
   */
  flush(): Promise<void> {
    return this.syncToRemote();
  }

  /**
   * This method resolves when the queue store holds the operations that the queue has at the call
   * (roadmap CLI-25): the loaded queue, the captured changes and the queued writes. It sends
   * nothing to the remote. A failed write of the store resolves it too, and the status keeps the
   * failure. `whenStored()` rejects then.
   *
   * @throws The error of the load, when the storage could not load its queue
   */
  async whenQueued(): Promise<void> {
    await this.loaded;
    if (this.loadError) throw this.loadError;
    await this.storeChain;
  }

  /**
   * This method resolves when the queue store holds the operations that the queue has at the call, as
   * `whenQueued()`, and it rejects when the store does not hold them. After a failed write of the
   * store, it tries to write the queue again. A `TabCoordinator` acknowledges the batches of another
   * tab after it: that tab then drops its own copy of them.
   *
   * @throws The error of the load, when the storage could not load its queue
   * @throws QueueStoreError when the store did not take the queue
   */
  async whenStored(): Promise<void> {
    await this.whenQueued();
    if (!this.storeDirty && this.unpersisted.size === 0) return;
    await this.persistAll();
    if (this.abandoned && this.offlineOps.length > 0) throw new QueueStoreError("write", this.closedError());
  }

  /**
   * Force a full sync (both directions).
   */
  async sync(): Promise<void> {
    await this.syncToRemote();
    await this.syncFromRemote();
  }

  /** The pull of `syncFromRemote()`, after the syncs that run. The status keeps its failure. */
  private pull(hooks?: Promise<void>[]): Promise<void> {
    return this.serialize(
      () =>
        this.track("pull", async () => {
          await this.loaded;
          if (this.loadError) throw this.loadError;
          if (pullsRemote(this.mode)) await this.pullThrough("pull", NO_HINTS);
        }),
      hooks,
    );
  }

  /** The push of `syncToRemote()`, after the syncs that run. The status keeps its failure. */
  private push(hooks?: Promise<void>[]): Promise<void> {
    return this.serialize(
      () =>
        this.track("push", async () => {
          await this.loaded;
          if (this.loadError) throw this.loadError;
          if (pushesRemote(this.mode)) await this.pushQueue();
        }),
      hooks,
    );
  }

  /** The error of an operation after `close()`. */
  private closedError(): Error {
    return new Error("The HybridStorage is closed");
  }

  //
  // ═══ Lifecycle & Metadata ═══
  //

  /**
   * This method closes the storage.
   *
   * - It stops the timers, and waits for the operations, the mode switch and the syncs that run. A pull that waits
   *   for the remote stops at once.
   * - It sends the queue (not in the modes `local-only` and `read-only`). The queue store keeps the operations that
   *   the remote did not take.
   * - It closes the remote and the local copy. A durable local copy keeps its items.
   * - After it, each operation rejects. A second `close()` does nothing: it gives the promise of
   *   the first one, without its error.
   * - With `grace`, it ends at the latest after that time, also when the remote or a store does not
   *   answer. The queue store then keeps the operations that it has, and the storage does not write it any more.
   *
   * @param options - `grace`: the longest time of the close, for example `seconds(5)`. The default is no limit
   */
  close(options: HybridCloseOptions = {}): Promise<void> {
    if (this.closing) return this.closing.catch(() => undefined);
    const grace = optionalMs(options.grace, "grace");
    this.closed = true;
    if (this.offlineSwitches === 0) this.pushStop = new AbortController();
    this.pullStop.abort(new SyncStoppedError("close"));
    this.closing = grace === undefined ? this.shutDown() : this.closeWithin(grace);
    return this.closing;
  }

  /** The work of `close()` with a grace time. */
  private async closeWithin(grace: number): Promise<void> {
    if (grace === 0) {
      // No time at all: the storage writes nothing more, also when its load or its push hangs
      this.abandoned = true;
      this.pushStop.abort(new SyncStoppedError("close"));
      this.shutDown().catch(() => undefined);
      this.statusListeners.clear();
      this.observers.clear();
      return;
    }
    let cancel: Cancel | undefined;
    const late = new Promise<void>((resolve) => {
      cancel = this.clock.after(grace, () => {
        this.abandoned = true;
        this.pushStop.abort(new SyncStoppedError("close"));
        resolve();
      });
    });
    const work = this.shutDown();
    // After the grace time, nobody waits for the error of the close
    work.catch(() => undefined);
    try {
      await Promise.race([work, late]);
    } finally {
      cancel?.();
      this.statusListeners.clear();
      this.observers.clear();
    }
  }

  /** The answer of a remote call of a pull, or `SyncStoppedError` when the storage stops the pulls first. */
  private pullCall<R>(call: () => Promise<R>): Promise<R> {
    return untilStopped(call, this.pullStop.signal);
  }

  /** The answer of a remote call of a push, or `SyncStoppedError` when the storage stops the pushes first. */
  private pushCall<R>(call: () => Promise<R>): Promise<R> {
    return untilStopped(call, this.pushStop.signal);
  }

  /** The work of `close()`. */
  private async shutDown(): Promise<void> {
    this.pushTimer?.stop();
    this.pullTimer?.stop();
    this.drainTimer.stop();
    this.retryTimer.stop();
    this.updateFeed();
    this.stopCapture?.();

    try {
      await this.loaded;
      // The operations and the switch that started before close() end first
      await this.gate;
      await this.idle();
      // After the syncs that run: send the pending operations. The queue store keeps the ones that
      // the remote did not take, and the status gets the failure.
      await this.serialize(async () => {
        if (this.abandoned || this.loadError || this.offlineOps.length === 0 || !pushesRemote(this.mode)) return;
        await this.track("push", () => this.pushQueue()).catch(() => undefined);
      });
      await this.storeChain;
      // The last changes of the sync state reach its store
      this.saveState();
      while (this.stateSaving) await this.stateSaving;

      // Close remote storage (an ApiStorage leaves the caller's client open)
      try {
        await this.remote.close();
      } finally {
        await this.local.close();
      }
    } finally {
      this.statusListeners.clear();
      this.observers.clear();
    }
  }

  /**
   * The metadata of the storage. `size` is the result of `size()`: the number of items of the
   * storage, also in `remote-only` mode. `stats.localSize` is the number of items of the local
   * copy. Before, `size` was the size of the local copy, which `remote-only` keeps empty (found by
   * the contract suite of `@procedures/collections/testing`).
   */
  async getMetadata(): Promise<StorageMetadata> {
    const currentSize = await this.size();
    const localSize = await this.local.size();
    const totalOps = this.stats.cacheHits + this.stats.cacheMisses;
    const hitRate = totalOps > 0 ? (this.stats.cacheHits / totalOps) * 100 : 0;

    return {
      type: "hybrid",
      size: currentSize,
      stats: {
        localSize,
        hitRate: Math.round(hitRate * 100) / 100,
        cacheHits: this.stats.cacheHits,
        cacheMisses: this.stats.cacheMisses,
        syncCount: this.stats.syncCount,
        conflicts: this.stats.conflicts,
        dropped: this.stats.dropped,
        overlaps: this.stats.overlaps,
        pendingOps: this.offlineOps.length,
        isOnline: this.isOnline,
        mode: this.mode,
        writeStrategy: this.mode,
        conflictResolution: this.options.conflictResolution,
      },
    };
  }

  //
  // ═══ Internal Helpers ═══
  //

  /**
   * This method starts a public operation: after the load of the queue (a write) or the first sync (a read),
   * and never during a mode switch.
   */
  private async run<R>(read: boolean, work: () => Promise<R>): Promise<R> {
    if (this.closed) throw this.closedError();
    await (read ? this.readable : this.loaded);
    for (;;) {
      const gate = this.gate;
      await gate;
      // No new switch started while this operation waited
      if (this.gate === gate) break;
    }
    // close() started while this operation waited
    if (this.closed) throw this.closedError();
    if (this.loadError) throw this.loadError;
    this.active++;
    try {
      return await work();
    } finally {
      if (--this.active === 0) {
        for (const resolve of this.idleWaiters.splice(0)) resolve();
      }
      // A write changes the queue, and a remote call the connection
      this.notify();
      // A remote write or a read of the remote changes the bases
      this.saveState();
    }
  }

  /** A promise that resolves when no operation runs. */
  private idle(): Promise<void> {
    if (this.active === 0) return Promise.resolve();
    return new Promise<void>((resolve) => this.idleWaiters.push(resolve));
  }

  /** This method loads the queue, and puts its writes in the local copy. */
  private async loadQueue(): Promise<void> {
    // The sync state first: its bases are newer than the bases of the queued operations
    const cursor = await this.loadState();
    let ops: QueuedOperation[];
    try {
      ops = await this.queueStore.load();
    } catch (error) {
      // The storage refuses each operation. The status shows the failure.
      this.loadError = new QueueStoreError("load", error);
      this.fail("load", this.loadError);
      this.captured = undefined;
      return;
    }
    this.offlineOps = ops.slice();
    try {
      for (const op of this.offlineOps) {
        for (const [id, version] of op.base ?? []) {
          if (!this.bases.has(id)) this.bases.set(id, version);
        }
        // A durable local copy can hold the operation already: each operation gives the same
        // result two times
        await this.applyToLocal(op, this.syncOrigin);
      }
      // The cursor belongs to a durable local copy with items. Else the first pull reads all items.
      if (cursor !== undefined && this.localGiven && (await this.local.size()) > 0) this.cursor = cursor;
      await this.flushCaptured();
    } catch (error) {
      this.loadError = new Error("The local copy could not take the loaded queue: the storage refuses each operation", { cause: error });
      this.fail("load", this.loadError);
      this.captured = undefined;
    }
  }

  /** The first sync: send the loaded queue, then read the remote. */
  private async initialSync(): Promise<void> {
    // A close() before the first sync: the storage makes no remote call
    if (this.loadError || this.closed) return;
    if (this.options.syncOnInit && this.mode !== "local-only") {
      // A failure goes to the status: the reads go on with the local copy
      if (this.offlineOps.length > 0) await this.push().catch(() => undefined);
      if (!this.closed && pullsRemote(this.mode)) {
        await this.pull().catch((error: unknown) => this.retryPull(error));
      }
    }
    if (this.offlineOps.length > 0) this.scheduleDrain();
  }

  /** The load of the queue and the first sync, or the load and the time of `firstSyncWait`. */
  private async readyWithin(clock: Clock, wait: number): Promise<void> {
    let cancel: Cancel | undefined;
    const late = new Promise<void>((resolve) => {
      cancel = clock.after(wait, resolve);
      // The timer must not keep the process alive
      cancel.unref?.();
    });
    try {
      await Promise.race([this.ready, late]);
    } finally {
      cancel?.();
    }
    await this.loaded;
  }

  /** This method applies a queued operation to the local copy. The observers get the origin. */
  private async applyToLocal(op: QueuedOperation, origin: string | undefined): Promise<void> {
    const data = op.data as OperationData<T>;
    switch (op.type) {
      case "set":
        await this.localSet(data.id, data.value, origin);
        break;
      case "delete":
        await this.localDelete(data.id, origin);
        break;
      case "setBatch":
        await this.localSetBatch(data.items, origin);
        break;
      case "deleteBatch":
        await this.localDeleteBatch(data.ids, origin);
        break;
      case "clear":
        await this.localClear(origin);
        break;
    }
  }

  //
  // ═══ The writes of the local copy ═══
  //

  /**
   * This method writes to the local copy. With `versionOf`, it records the version of each item
   * that the write gives, so a pull does not read the item to know its version.
   *
   * - During the write, the versions of its ids are unknown. A failed write keeps them unknown.
   * - Only the last write of an id that started records its version, and a clear that started
   *   after the write cancels the record.
   */
  private writeLocal<R>(versionsOf: () => Array<[string, string | undefined]>, write: () => Promise<R>): Promise<R> {
    return this.options.versionOf ? this.recordedWrite(versionsOf(), write) : write();
  }

  /** The write of `writeLocal` with `versionOf`. */
  private async recordedWrite<R>(versions: Array<[string, string | undefined]>, write: () => Promise<R>): Promise<R> {
    const clears = this.localClears;
    const numbers = versions.map(([id]) => {
      this.localVersions.delete(id);
      const number = ++this.localWriteCount;
      this.localWrites.set(id, number);
      return number;
    });
    let written = false;
    try {
      const result = await write();
      written = true;
      return result;
    } finally {
      versions.forEach(([id, version], index) => {
        if (this.localWrites.get(id) !== numbers[index]) return;
        this.localWrites.delete(id);
        if (written && version !== undefined && clears === this.localClears) this.localVersions.set(id, version);
      });
    }
  }

  /**
   * This method reads a local item for a pull. With `versionOf`, it records the version of the item
   * when no local write started or ran during the read.
   */
  private async readLocal(id: string): Promise<T | undefined> {
    const writes = this.localWriteCount;
    const clears = this.localClears;
    const item = await this.local.get(id);
    if (
      item !== undefined &&
      this.options.versionOf &&
      writes === this.localWriteCount &&
      clears === this.localClears &&
      !this.localWrites.has(id)
    ) {
      const version = this.versionOfItem(item);
      if (version !== undefined) this.localVersions.set(id, version);
    }
    return item;
  }

  /**
   * The version of a remote item that a pull read. When `versionOf` throws, the pull goes on without the
   * version, and the status tells the ids.
   */
  private pulledVersion(id: string, item: T): string | undefined {
    try {
      const version = this.options.versionOf?.(item);
      this.versionFaults.delete(id);
      return version;
    } catch (error) {
      this.versionFaults.add(id);
      this.versionFault = error;
      return undefined;
    }
  }

  /** This method gives the items without a version to the status, or clears their error. */
  private reportVersionFaults(): void {
    if (this.versionFaults.size > 0) this.fail("version", new ItemVersionError([...this.versionFaults], this.versionFault));
    else this.succeed("version");
  }

  // The writes of the local copy have the origin of this storage, so the capture does not queue
  // them. The observers get each change with the origin of the caller.

  // A precondition of a caller goes to the local copy, which tests it and writes in one step
  // (roadmap CLI-16).

  /** This method writes a value of a sync to the local copy. A read of `get()` that runs then does not write its older answer. */
  private syncSet(id: string, value: T): Promise<void> {
    this.noteSyncWrite(id, value);
    return this.localSet(id, value, this.syncOrigin);
  }

  /** This method deletes an item of the local copy for a sync. */
  private syncDelete(id: string): Promise<boolean> {
    this.noteSyncWrite(id, undefined);
    return this.localDelete(id, this.syncOrigin);
  }

  private noteSyncWrite(id: string, value: T | undefined): void {
    for (const fill of this.fills.get(id) ?? []) fill.stale = true;
    this.openWrites.note(id, value);
  }

  private async localSet(id: string, value: T, origin: string | undefined, expected: { expectedVersion?: string | null } = {}): Promise<void> {
    await this.writeLocal(() => [[id, this.versionOfItem(value)]], () => this.local.set(id, value, { ...this.own, ...expected }));
    if (this.observers.size > 0) this.emit([setChange(id, value, origin)]);
  }

  private async localDelete(id: string, origin: string | undefined, expected: { expectedVersion?: string | null } = {}): Promise<boolean> {
    const existed = await this.writeLocal(() => [[id, undefined]], () => this.local.delete(id, { ...this.own, ...expected }));
    if (existed) this.emit([withOrigin<T>({ type: "delete", id }, origin)]);
    return existed;
  }

  private async localSetBatch(items: Array<[string, T]>, origin: string | undefined, expected: StorageBatchWriteOptions = {}): Promise<void> {
    await this.writeLocal(() => items.map(([id, value]) => [id, this.versionOfItem(value)]), () => this.local.setBatch(items, { ...this.own, ...expected }));
    if (this.observers.size > 0) this.emit(items.map(([id, value]) => setChange(id, value, origin)));
  }

  private async localDeleteBatch(ids: string[], origin: string | undefined): Promise<number> {
    // The observers get a delete for each id that existed
    const before = this.observers.size > 0 ? await this.local.getBatch(ids) : undefined;
    const count = await this.writeLocal(() => ids.map((id): [string, undefined] => [id, undefined]), () => this.local.deleteBatch(ids, this.own));
    if (before && count > 0) this.emit([...new Set(ids)].filter((id) => before.has(id)).map((id) => withOrigin<T>({ type: "delete", id }, origin)));
    return count;
  }

  private localClear(origin: string | undefined): Promise<void> {
    this.localClears++;
    this.localVersions.clear();
    if (this.observers.size === 0) return this.local.clear(this.own);
    return this.observedClear(origin);
  }

  /** A clear of the local copy with observers: they get the change when the copy had items. */
  private async observedClear(origin: string | undefined): Promise<void> {
    const had = (await this.local.size()) > 0;
    await this.local.clear(this.own);
    if (had) this.emit([withOrigin<T>({ type: "clear" }, origin)]);
  }

  /** The ids that a delete of the `remote-only` mode finds, for its batch. */
  private async remoteExisting(op: QueuedOperation): Promise<ReadonlySet<string> | boolean | undefined> {
    if (op.type === "deleteBatch") {
      const ids = [...new Set((op.data as OperationData<T>).ids)];
      return new Set((await this.remote.getBatch(ids)).keys());
    }
    if (op.type === "clear") return (await this.remote.size()) > 0;
    return undefined;
  }

  /**
   * One pull. `full`: ask for all items (after the local copy was dropped).
   *
   * - The versions of the local writes at the start: a write during the pull keeps its value.
   * - The cursor moves only after a pull without conflicts, so a conflict of the "error" policy
   *   comes again at the next pull.
   */
  private async pullRemote(full: boolean): Promise<void> {
    // A local write after this mark keeps its value: the remote value is older
    const mark = this.writeSeq;

    let changes: PulledChanges<T>;
    try {
      changes = await this.fetchChanges(full);
    } catch (error) {
      if (!(error instanceof MissingKeysError) && !(error instanceof SyncStoppedError)) this.isOnline = false;
      throw error;
    }
    await this.applyChanges(changes, mark);
    await this.settleStale([...this.unsettled]);
    this.retryTimer.stop();
  }

  /**
   * This method reads the unsettled ids whose newer own write is not in the queue: the ids with a stale echo, and the
   * ids whose direct write ended during a pull. The remote answered that write already, so the value of the remote is
   * not older than it. The rules of a pull then decide.
   */
  private async settleStale(unsettled: readonly string[]): Promise<void> {
    const ids = unsettled.filter((id) => !this.hasPendingOp(id) && !this.waitsForRemote(id));
    if (ids.length === 0) return;
    const mark = this.writeSeq;
    const items = await this.pullCall(() => this.remote.getBatch(ids));
    const conflicts: string[] = [];
    try {
      for (const id of ids) {
        // The newer local write goes to the remote, and the next pull reads the id again
        if (this.changedSince(mark, id)) continue;
        this.unsettled.delete(id);
        this.echoes?.forget(id);
        const item = items.get(id);
        if (item === undefined) await this.pullDelete(id, mark, conflicts);
        else await this.pullItem(id, item, mark, conflicts);
      }
    } finally {
      await this.storeQueueChanges();
    }
    if (conflicts.length > 0) throw this.conflictError(conflicts);
  }

  /** True when a remote change of an id is a stale echo. The storage keeps the id until the newer echo comes. */
  private isStaleEcho(id: string, version: string | null): boolean {
    const stale = this.echoes?.isStale(id, version) ?? false;
    if (stale) this.unsettled.add(id);
    else this.unsettled.delete(id);
    return stale;
  }

  /**
   * This method applies remote changes to the local copy: the changes of a pull, or a delta of
   * the feed. `mark` is the value of `writeSeq` before the changes left the remote. An id that a local
   * write changed after it keeps its local value. The cursor moves only without conflicts. The queue store gets the
   * changes of the queue also when the local copy fails in the middle.
   *
   * @returns The ids whose own direct write ended after the mark. The storage must read them again.
   */
  private async applyChanges(changes: PulledChanges<T>, mark: number): Promise<readonly string[]> {
    const conflicts: string[] = [];
    if (changes.full) {
      this.versionFaults.clear();
      // The remote can have deleted the id of a read that runs, and a full pull does not name such an id
      for (const fills of this.fills.values()) for (const fill of fills) fill.stale = true;
    }
    const remoteIds = new Set<string>();
    let gone: readonly string[] = [];
    try {
      for (const [id, item] of changes.changed) {
        remoteIds.add(id);
        await this.pullItem(id, item, mark, conflicts);
      }
      // The remote deleted these items. A full pull reads only the local ids: before, it read each
      // local entry, and the local copy copied each value for it.
      gone = changes.full ? (await this.localIds()).filter((id) => !remoteIds.has(id)) : changes.deleted;
      for (const id of gone) await this.pullDelete(id, mark, conflicts);
    } finally {
      await this.storeQueueChanges();
    }
    this.stats.syncCount++;
    this.remoteReached();
    this.reportVersionFaults();
    if (conflicts.length > 0) throw this.conflictError(conflicts);
    if (changes.version !== undefined) this.cursor = changes.version;
    this.lastSync = Date.now();
    return this.unsettled.size === 0 ? [] : [...remoteIds, ...gone].filter((id) => this.unsettled.has(id) && this.endedSince(mark, id));
  }

  /**
   * This method writes the changes of the queue that a sync made to the queue store. The status gets a failure of the
   * store. A later direct write repairs the store first.
   */
  private async storeQueueChanges(): Promise<void> {
    if (!this.syncChangedQueue) return;
    this.syncChangedQueue = false;
    if (this.storeDirty) await this.persistAll().catch(() => undefined);
  }

  /** The error of the conflicts of a sync, with the last error of `mergeFn` as its cause. */
  private conflictError(ids: string[]): ConflictError {
    const cause = this.mergeFault;
    this.mergeFault = undefined;
    return new ConflictError(ids, cause === undefined ? undefined : { cause });
  }

  /**
   * The remote changes: since the cursor from `getChangesSince` when the remote has it, or else
   * all entries.
   */
  private async fetchChanges(full: boolean): Promise<PulledChanges<T>> {
    if (this.changesRetryIn > 0) this.changesRetryIn--;
    if (this.remote.getChangesSince && this.changesRetryIn === 0) {
      try {
        return await this.pullCall(() => this.remote.getChangesSince!(full ? undefined : this.cursor));
      } catch (error) {
        if (!isNotFound(error)) throw error;
        // A server without the procedure `changes`: the next pulls read all entries. A proxy or a server that starts
        // gives the same error, so the storage tries again after some pulls, a new subscription and a mode switch.
        this.changesRetryIn = CHANGES_RETRY_PULLS;
      }
    }
    return { full: true, changed: await this.pullCall(() => this.remoteEntries()), deleted: [] };
  }

  /**
   * This method applies one remote item that left the remote after the mark.
   *
   * The pull reads the local item only when the result depends on it (roadmap R28):
   * - An id with a queued write: only when the remote version changed after the last known remote
   *   version. Without versions, the queued write wins, and the pull reads nothing.
   * - An id without a queued write: not when the storage knows the version of the local item.
   *   Without versions, the pull compares the JSON of the two items, so it reads the local item.
   * Before, the pull read each local item.
   */
  private async pullItem(
    id: string,
    item: T,
    mark: number,
    conflicts: string[],
  ): Promise<void> {
    if (this.skipsPull(mark, id)) return;
    const remoteVersion = this.pulledVersion(id, item);
    // The echo of an older own write: a newer own write of the id, or its delete (a tombstone),
    // waits for its echo (roadmap CLI-21)
    const print = this.echoes ? this.echoPrint(item) : undefined;
    if (print !== undefined && this.isStaleEcho(id, print)) return;
    // An own write of the id waits for the remote: the remote value can be older (roadmap CLI-21)
    if (this.deferIfInFlight(id, item)) return;
    const knownVersion = remoteVersion === undefined ? undefined : this.localVersions.get(id);

    if (this.hasPendingOp(id)) {
      // Without versions, the queued write wins, as before
      if (remoteVersion === undefined) return;
      // The remote did not change since the last sync, or the storage never saw a remote version
      // of the id: the queued write wins
      const base = this.bases.get(id);
      if (base === undefined || base === remoteVersion) return;
      if (knownVersion === remoteVersion) {
        this.bases.set(id, remoteVersion);
        this.noteBaseValue(id, remoteVersion, item);
        return;
      }
      const queued = this.queuedValue(id);
      const localItem = queued ? queued.value : await this.readLocal(id);
      if (this.changedSince(mark, id)) return;
      if (localItem !== undefined && this.versionOfItem(localItem) === remoteVersion) {
        this.bases.set(id, remoteVersion);
        this.noteBaseValue(id, remoteVersion, item);
        return;
      }
      await this.resolvePending(id, localItem, item, remoteVersion, conflicts, "pull");
      return;
    }

    // An own write of the id ended during the read of the remote: the remote value can be older, or newer
    if (this.endedSince(mark, id) && (knownVersion === undefined || knownVersion !== remoteVersion)) {
      this.unsettled.add(id);
      return;
    }

    if (knownVersion !== undefined) {
      // Only the remote changed: it is not a conflict. The version of the local item is known.
      if (knownVersion !== remoteVersion) await this.syncSet(id, item);
      this.bases.set(id, remoteVersion!);
      this.noteBaseValue(id, remoteVersion!, item);
      return;
    }

    const localItem = await this.readLocal(id);
    if (this.changedSince(mark, id)) return;
    const localVersion = localItem === undefined ? undefined : this.versionOfItem(localItem);
    if (localItem === undefined) {
      await this.syncSet(id, item);
    } else if (this.versionFaults.has(id)) {
      // No local write of the id waits, so only the remote changed
      if (JSON.stringify(localItem) !== JSON.stringify(item)) await this.syncSet(id, item);
    } else if (remoteVersion !== undefined && localVersion !== undefined) {
      // Only the remote changed: it is not a conflict
      if (localVersion !== remoteVersion) await this.syncSet(id, item);
    } else if (JSON.stringify(localItem) !== JSON.stringify(item)) {
      // Conflict - resolve according to strategy
      if (this.options.conflictResolution === "error") {
        this.stats.conflicts++;
        conflicts.push(id);
        return;
      }
      const overlaps: string[][] = [];
      this.stats.conflicts++;
      const resolved = this.tryResolve(id, localItem, item, undefined, overlaps, conflicts);
      if (!resolved) return;
      await this.syncSet(id, resolved.value);
      this.reportOverlaps({ id, during: "pull", local: localItem, remote: item, base: undefined, merged: resolved.value }, overlaps);
    }
    if (remoteVersion !== undefined) {
      this.bases.set(id, remoteVersion);
      this.noteBaseValue(id, remoteVersion, item);
    }
  }

  /** This method applies one remote delete that left the remote after the mark. */
  private async pullDelete(id: string, mark: number, conflicts: string[]): Promise<void> {
    if (this.skipsPull(mark, id)) return;
    this.versionFaults.delete(id);
    // The echo of an older own delete: a newer own write of the id waits for its echo (roadmap CLI-21)
    if (this.isStaleEcho(id, null)) return;
    // An own write of the id waits for the remote: the remote delete can be older (roadmap CLI-21)
    if (this.deferIfInFlight(id, undefined)) return;
    if (!this.hasPendingOp(id)) {
      if (this.endedSince(mark, id)) {
        this.unsettled.add(id);
        return;
      }
      await this.syncDelete(id);
      if (this.options.versionOf) this.bases.set(id, null);
      return;
    }
    // Without versions, the queued write wins, as before. With versions, the remote deleted the
    // item only if the last sync saw a version of it.
    const base = this.bases.get(id);
    if (!this.options.versionOf || base === undefined || base === null) return;
    const queued = this.queuedValue(id);
    const localItem = queued ? queued.value : await this.readLocal(id);
    if (this.changedSince(mark, id)) return;
    if (localItem === undefined) {
      // Both sides deleted the item
      this.bases.set(id, null);
      return;
    }
    this.stats.conflicts++;
    switch (this.options.conflictResolution) {
      case "remote": {
        const older = this.droppable();
        if (!older) break;
        await this.syncDelete(id);
        this.dropQueued(id, older);
        this.bases.set(id, null);
        this.reportDropped({ id, value: localItem, reason: "remote-delete", during: "pull" });
        return;
      }
      case "error":
        conflicts.push(id);
        return;
      default:
        // "local", and "merge" with one deleted side: the queued write wins
        break;
    }
    this.bases.set(id, null);
  }

  /**
   * A queued local write of an id whose remote version changed: a conflict, and the policy
   * decides. True when the queue changed.
   */
  private async resolvePending(
    id: string,
    localItem: T | undefined,
    remoteItem: T,
    remoteVersion: string,
    conflicts: string[],
    during: DroppedWrite["during"],
  ): Promise<boolean> {
    this.stats.conflicts++;
    switch (this.options.conflictResolution) {
      case "remote": {
        // The remote value replaces the queued write. A queued clear cannot lose one id.
        const older = this.droppable();
        if (!older) break;
        await this.syncSet(id, remoteItem);
        this.dropQueued(id, older);
        this.bases.set(id, remoteVersion);
        this.noteBaseValue(id, remoteVersion, remoteItem);
        this.reportDropped({ id, value: localItem, reason: "conflict", during, remote: remoteItem });
        return true;
      }
      case "merge": {
        if (localItem === undefined) break;
        const base = this.queuedBaseValue(id);
        const overlaps: string[][] = [];
        const resolved = this.tryResolve(id, localItem, remoteItem, base, overlaps, conflicts);
        if (!resolved) return false;
        const merged = resolved.value;
        const older = this.droppable();
        if (!older) break;
        const mark = this.writeSeq;
        await this.syncSet(id, merged);
        this.dropQueued(id, older);
        // The application wrote the id during the local write, and the queue has that newer write. The merged value is
        // older, so it must not go behind it. The base stays, so the send of the newer write meets this remote version
        // again, and the policy merges the two.
        if (this.changedSince(mark, id)) return true;
        this.bases.set(id, remoteVersion);
        this.noteBaseValue(id, remoteVersion, remoteItem);
        // The merged write changes the remote item of this conflict: that item is its base
        const op: QueuedOperation = { type: "set", data: { id, value: merged }, timestamp: Date.now(), base: [[id, remoteVersion]], baseValues: [[id, remoteItem]] };
        this.opNumbers.set(op, this.newestWrite(id));
        this.offlineOps.push(op);
        this.reportOverlaps({ id, during, local: localItem, remote: remoteItem, base, merged }, overlaps);
        return true;
      }
      case "error":
        conflicts.push(id);
        return false;
      default:
        break;
    }
    // "local": the queued write wins, and it replaces this remote version
    this.bases.set(id, remoteVersion);
    return false;
  }

  /** This method counts a dropped write and gives it to the hook `onDropped`. */
  private reportDropped(drop: DroppedWrite): void {
    this.stats.dropped++;
    const hook = this.options.onDropped;
    if (hook) this.startHook(() => hook(drop));
  }

  /**
   * This method gives each overlap of a merge to the hook `onDropped` (roadmap CLI-109). It counts the overlaps, not the
   * dropped writes: the merged write stays in the queue.
   */
  private reportOverlaps(
    merge: { id: string; during: DroppedWrite["during"]; local: T; remote: T; base: T | null | undefined; merged: T },
    overlaps: readonly string[][],
  ): void {
    const hook = this.options.onDropped;
    for (const paths of overlaps) {
      this.stats.overlaps++;
      if (!hook) continue;
      const { id, during, local: value, remote, base, merged } = merge;
      this.startHook(() => hook({ id, value, reason: "overlap", during, remote, base, merged, paths }));
    }
  }

  /**
   * The queued operations from which a conflict can remove an id, or undefined when a queued clear touches each id.
   *
   * A conflict first writes the local copy, and only then it removes the id with `dropQueued()`. During the write, the
   * queue and its store keep the older write: a leader that dies there gives it to the next leader.
   */
  private droppable(): ReadonlySet<QueuedOperation> | undefined {
    return this.offlineOps.some((op) => op.type === "clear") ? undefined : new Set(this.offlineOps);
  }

  /** This method removes an id from the operations of `droppable()`. A newer operation of the application stays. */
  private dropQueued(id: string, older: ReadonlySet<QueuedOperation>): void {
    const next: QueuedOperation[] = [];
    for (const op of this.offlineOps) {
      const kept = older.has(op) ? withoutId(op, id) : op;
      if (kept && kept !== op) this.numbered(op, [kept]);
      if (kept) next.push(kept);
    }
    this.offlineOps = next;
    this.markDirty();
    this.syncChangedQueue = true;
  }

  /**
   * The remote items with their ids: from `getEntries()` when the remote has it, or else from
   * `getAll()` and `keyOf`. An item without a key stops the sync before any change. Before, the
   * sync skipped such items and then deleted each local item that the remote list did not have,
   * so the remote list without ids emptied the cache (roadmap R2).
   */
  private async remoteEntries(): Promise<Array<[string, T]>> {
    if (this.remote.getEntries) return this.remote.getEntries();
    const items = await this.remote.getAll();
    const entries: Array<[string, T]> = [];
    let missing = 0;
    for (const item of items) {
      const id = this.options.keyOf(item);
      if (id) entries.push([id, item]);
      else missing++;
    }
    if (missing > 0) throw new MissingKeysError(missing);
    return entries;
  }

  /** The ids of the local copy: from `getIds()` when it has it, without a copy of the values. */
  private async localIds(): Promise<string[]> {
    if (this.local.getIds) return this.local.getIds();
    return (await this.local.getEntries()).map(([id]) => id);
  }

  /** The ids of the remote: from `getIds()` when it has it, or else from its entries. */
  private async remoteIds(): Promise<string[]> {
    if (this.remote.getIds) return this.remote.getIds();
    return (await this.remoteEntries()).map(([id]) => id);
  }

  /**
   * This method sends the queue. The operations that reached the remote leave the queue. The queue store
   * gets the change at the end.
   */
  private async pushQueue(): Promise<void> {
    this.pushing = true;
    let sent = 0;
    // True when a batch went again as one write for each id: the queue store gets the new operations
    let split = false;
    // The operations whose conflicts this push resolved once (roadmap CLI-16)
    const resolved = new Set<QueuedOperation>();
    // The operations that go alone: a merged send of them failed (roadmap CLI-121)
    const alone = new Set<QueuedOperation>();
    // The ids of the deletes that left the queue as sent
    const deleted = new Set<string>();
    const noteDeleted = (op: QueuedOperation): void => {
      if (op.type === "delete") for (const id of idsOf(op)) deleted.add(id);
    };
    try {
      while (this.offlineOps.length > 0) {
        const op = this.offlineOps[0]!;
        if (this.unpersisted.has(op)) {
          // The write of this operation waits for the queue store
          await this.storeChain;
          continue;
        }
        const guarded = this.guardedDeletes(op);
        if (guarded !== undefined) {
          // The remote tests the base version of each of these deletes, and a conflict goes to the policy
          if (alone.has(op)) for (const part of guarded) alone.add(part);
          this.offlineOps.splice(0, 1, ...this.numbered(op, guarded));
          split = true;
          this.markDirty();
          continue;
        }
        const chunks = this.chunksOfHead(op);
        if (chunks.length > 1) {
          // A batch over the caps goes as batches within the caps (roadmap CLI-121)
          if (alone.has(op)) for (const chunk of chunks) alone.add(chunk);
          this.offlineOps.splice(0, 1, ...this.numbered(op, chunks));
          split = true;
          this.markDirty();
          continue;
        }
        const run = this.pushRun(alone);
        if (run.length > 1) {
          this.sendingCount = run.length;
          try {
            for (const queued of run) this.echoSent(queued);
            await this.executeOperation(mergedOperation(run));
          } catch (error) {
            if (error instanceof SyncStoppedError) throw error;
            const conflicts = this.sendsBaseVersions() ? versionConflictsOf(error) : undefined;
            const refusal = this.refusalOf(error, conflicts);
            if (refusal === "too-large" && this.lowerItemCap(run.reduce((sum, queued) => sum + idsOf(queued).length, 0), error)) {
              // The same writes go again in smaller sends
              this.isOnline = true;
              continue;
            }
            if ((conflicts !== undefined && conflicts.length > 0) || refusal !== undefined) {
              // Each write of the run goes again alone, so the policy and the hooks get each write as without the merge
              this.isOnline = true;
              for (const queued of run) alone.add(queued);
              continue;
            }
            // The run and the later operations stay queued
            if (conflicts === undefined) this.isOnline = false;
            throw error;
          } finally {
            this.sendingCount = 0;
          }
          this.raiseItemCap();
          for (const queued of run) this.noteTaken(queued);
          // Remove the operations only after they reached the remote
          for (const queued of run) {
            if (this.offlineOps[0] !== queued) break;
            this.offlineOps.shift();
            noteDeleted(queued);
            sent++;
            this.markDirty();
          }
          continue;
        }
        try {
          this.echoSent(op);
          await this.executeOperation(op);
        } catch (error) {
          // The storage stopped the push: the queue keeps the operation
          if (error instanceof SyncStoppedError) throw error;
          // The remote refused a base version: the conflict policy decides, then the push goes on
          const conflicts = this.sendsBaseVersions() ? versionConflictsOf(error) : undefined;
          if (conflicts !== undefined && conflicts.length > 0 && !resolved.has(op)) {
            resolved.add(op);
            this.isOnline = true;
            if (await this.resolvePushConflicts(op, conflicts)) {
              // Each id is the echo of an earlier send: the operation leaves the queue as sent (roadmap O69)
              this.recordTaken(op);
              if (this.offlineOps[0] === op) {
                this.offlineOps.shift();
                noteDeleted(op);
                sent++;
                this.markDirty();
              }
            }
            continue;
          }
          const refusal = this.refusalOf(error, conflicts);
          if (refusal === "too-large" && this.lowerItemCap(idsOf(op).length, error)) {
            // The batch goes again in smaller batches, not as one write for each id (roadmap CLI-121)
            this.isOnline = true;
            continue;
          }
          if (refusal !== undefined) {
            this.isOnline = true;
            const singles = singlesOf(op);
            if (singles.length > 1 && this.offlineOps[0] === op) {
              // A batch goes again as one write for each id, so only the bad write leaves the queue (roadmap CLI-108)
              if (alone.has(op)) for (const single of singles) alone.add(single);
              this.offlineOps.splice(0, 1, ...this.numbered(op, singles));
              split = true;
              this.markDirty();
              continue;
            }
            // The remote refused the write: it leaves the queue, and the push goes on (roadmap O67)
            if (this.offlineOps[0] === op) {
              this.offlineOps.shift();
              sent++;
              this.markDirty();
            }
            await this.refuseQueued(op, error, refusal);
            continue;
          }
          // This operation and the later ones stay queued
          if (conflicts === undefined) this.isOnline = false;
          throw error;
        }
        this.raiseItemCap();
        this.noteTaken(op);
        // Remove the operation only after it reached the remote
        if (this.offlineOps[0] === op) {
          this.offlineOps.shift();
          noteDeleted(op);
          sent++;
          this.markDirty();
        }
      }
      this.isOnline = true;
    } finally {
      this.pushing = false;
      await this.dropDeleted(deleted);
      if (sent > 0 || split) {
        // The store keeps sent operations, and the status gets the failure. A later direct write
        // repairs the store first.
        await this.persistAll().catch(() => undefined);
      }
    }
  }

  /**
   * This method removes the items of sent deletes from the local copy again. With `capture`, the copy can hold such an
   * item: a storage that loads its queue writes an older queued item after the application deleted it, and before the
   * capture gets the delete. A remote that never had the item then tells no delete, so no pull removes it.
   */
  private async dropDeleted(ids: ReadonlySet<string>): Promise<void> {
    if (!this.capturing) return;
    for (const id of ids) {
      // A newer write of the application stays
      if (!this.hasPendingOp(id)) await this.syncDelete(id).catch(() => undefined);
    }
  }

  /**
   * This method tells if the remote refused a write: `too-large`, `refused`, or undefined for another error. A conflict
   * and an error of the queue store are not a refusal.
   */
  private refusalOf(error: unknown, conflicts: readonly VersionConflict[] | undefined): "too-large" | "refused" | undefined {
    if (conflicts !== undefined || error instanceof QueueStoreError) return undefined;
    if (this.options.isTooLarge(error)) return "too-large";
    return !this.options.isUnavailable(error) && this.options.isRefusal(error) ? "refused" : undefined;
  }

  /**
   * This method gives the run of queued operations at the head of the queue that one send takes (roadmap CLI-121). The
   * run is the head operation alone when `pushBatch` is not set, or when the head cannot join a merged send.
   */
  private pushRun(alone: ReadonlySet<QueuedOperation>): QueuedOperation[] {
    const head = this.offlineOps[0]!;
    const caps = this.options.pushBatch;
    const kind = mergeKind(head);
    if (caps === undefined || kind === undefined || alone.has(head) || !this.canJoinRun(head)) return [head];
    const run: QueuedOperation[] = [];
    const ids = new Set<string>();
    let items = 0;
    let bytes = 0;
    for (const op of this.offlineOps) {
      if (mergeKind(op) !== kind || alone.has(op) || this.unpersisted.has(op) || !this.canJoinRun(op)) break;
      const opIds = idsOf(op);
      // A second write of an id goes in a later send, so the order of the writes of the id stays
      if (opIds.some((id) => ids.has(id))) break;
      const size = this.sizeOf(op);
      if (run.length > 0 && (items + opIds.length > this.maxItemsOf(caps) || bytes + size > caps.maxBytes)) break;
      run.push(op);
      for (const id of opIds) ids.add(id);
      items += opIds.length;
      bytes += size;
    }
    return run;
  }

  /**
   * This method splits a queued `deleteBatch`: one delete for each id with a known base version, and one batch for the
   * other ids. `deleteBatch` of the remote takes no expected versions, so it can delete a newer item with no conflict.
   * It gives undefined when no id has a base version.
   */
  private guardedDeletes(op: QueuedOperation): QueuedOperation[] | undefined {
    if (op.type !== "deleteBatch" || !this.sendsBaseVersions()) return undefined;
    const singles = new Map(singlesOf(op).map((single): [string, QueuedOperation] => [idsOf(single)[0]!, single]));
    const guarded = [...singles].filter(([id]) => this.bases.get(id) !== undefined);
    if (guarded.length === 0) return undefined;
    for (const [id] of guarded) singles.delete(id);
    const free: QueuedOperation[] = singles.size === 0 ? [] : [{ type: "deleteBatch", data: { ids: [...singles.keys()] }, timestamp: op.timestamp }];
    return [...free, ...guarded.map(([, single]) => single)];
  }

  /** This method gives the batches within the caps of `pushBatch` of the head operation, or the head alone. */
  private chunksOfHead(op: QueuedOperation): QueuedOperation[] {
    const caps = this.options.pushBatch;
    if (caps === undefined || mergeKind(op) === undefined) return [op];
    const maxItems = this.maxItemsOf(caps);
    if (idsOf(op).length <= maxItems && this.sizeOf(op) <= caps.maxBytes) return [op];
    return chunksOf(op, maxItems, caps.maxBytes);
  }

  /** This method gives the cap of ids of one send: `pushBatch.maxItems`, or the lower cap that an error of `isTooLarge` set. */
  private maxItemsOf(caps: { maxItems: number }): number {
    return this.itemCap === undefined ? caps.maxItems : Math.min(caps.maxItems, this.itemCap);
  }

  /**
   * This method lowers the cap of ids of each later send after an error of `isTooLarge` for a send of `ids` ids (roadmap
   * CLI-121). With a capacity of `capacityOf`, the cap is ids × capacity / units, else half of the ids. It is false when
   * `pushBatch` is not set or the send had one id: then the write leaves the queue as before.
   */
  private lowerItemCap(ids: number, error: unknown): boolean {
    if (this.options.pushBatch === undefined || ids <= 1) return false;
    const capacity = this.options.capacityOf(error);
    const next = capacity === undefined ? Math.floor(ids / 2) : Math.floor((ids * capacity.capacity) / capacity.units);
    // Each lower cap is smaller than the refused send, thus the push ends
    const cap = Math.max(1, Math.min(ids - 1, next));
    this.itemCap = this.itemCap === undefined ? cap : Math.min(this.itemCap, cap);
    this.capSends = 0;
    return true;
  }

  /**
   * This method doubles a lowered cap after some good sends. One large item lowers the cap, and the writes after it can
   * be small. A send that is too large again lowers the cap again, and no write is lost.
   */
  private raiseItemCap(): void {
    if (this.itemCap === undefined || ++this.capSends < CAP_RAISE_SENDS) return;
    this.capSends = 0;
    const cap = this.itemCap * 2;
    this.itemCap = cap >= (this.options.pushBatch?.maxItems ?? 1) ? undefined : cap;
  }

  /** True when an operation can join a merged send. A delete of one id with a base version cannot: `deleteBatch` sends no base versions. */
  private canJoinRun(op: QueuedOperation): boolean {
    if (op.type !== "delete" || !this.sendsBaseVersions()) return true;
    return this.bases.get((op.data as { id: string }).id) === undefined;
  }

  /** The length of the JSON text of the data of an operation. */
  private sizeOf(op: QueuedOperation): number {
    let size = this.opSizes.get(op);
    if (size === undefined) {
      size = JSON.stringify(op.data)?.length ?? 0;
      this.opSizes.set(op, size);
    }
    return size;
  }

  /**
   * This method ends a queued write that the remote refused (roadmap O67). The local copy of its ids
   * gets the remote values, and the hook `onRefused` gets the refusal. A refused clear asks for a
   * full pull.
   */
  private async refuseQueued(op: QueuedOperation, error: unknown, reason: "refused" | "too-large"): Promise<void> {
    const ids = idsOf(op);
    const all = ids.includes("*");
    let restored = false;
    if (all) {
      this.requestPull(undefined, true);
    } else if (this.mode !== "remote-only") {
      restored = await this.restoreRemote(ids.filter((id) => !this.hasPendingOp(id)));
    }
    const hook = this.options.onRefused;
    if (hook) this.startHook(() => hook({ operation: op, ids: all ? "*" : ids, error, restored }));
    for (const id of all ? ["*"] : ids) {
      const written = this.writtenValue(op, id);
      this.reportDropped({ id, value: written ? written.value : undefined, reason, during: "push", error });
    }
  }

  /**
   * This method writes the remote values of these ids into the local copy. It skips an id that a
   * queued write or an own write in flight changes, and an id that a local write changed during the read. The next
   * pull reads an id whose direct write ended during the read. It gives false when the read of the remote fails.
   */
  private async restoreRemote(ids: string[]): Promise<boolean> {
    if (ids.length === 0) return true;
    const mark = this.writeSeq;
    let items: Map<string, T>;
    try {
      items = await this.pushCall(() => this.remote.getBatch(ids));
    } catch {
      return false;
    }
    for (const id of ids) {
      if (this.hasPendingOp(id) || this.waitsForRemote(id)) continue;
      if (this.endedSince(mark, id)) this.unsettled.add(id);
      if (this.endedSince(mark, id) || this.changedSince(mark, id)) continue;
      const item = items.get(id);
      if (item === undefined) await this.syncDelete(id);
      else await this.syncSet(id, item);
      this.noteBase(id, item);
    }
    return true;
  }

  /** Run syncs one at a time. `hooks` gets the hooks that the sync starts, for a caller that waits for them. */
  private serialize<R>(run: () => Promise<R>, hooks?: Promise<void>[]): Promise<R> {
    const start = (): Promise<R> => {
      this.hooks = hooks;
      return run();
    };
    const next = this.syncChain.then(start, start);
    this.syncChain = next.catch(() => undefined);
    return next;
  }

  /** A local write of these ids: they get one number, also when a batch has an id two times. */
  private bump(ids: Iterable<string>): void {
    const number = ++this.writeSeq;
    for (const id of ids) this.lastWrite.set(id, number);
  }

  /** A local clear: each id changed. */
  private bumpClear(): void {
    this.lastClear = ++this.writeSeq;
  }

  /** True when a local write changed the id after the mark, a value of `writeSeq`. */
  private changedSince(mark: number, id: string): boolean {
    return this.lastClear > mark || (this.lastWrite.get(id) ?? 0) > mark;
  }

  /** True when a direct write of the id ended after the mark: a remote value of that time can be older than the write. */
  private endedSince(mark: number, id: string): boolean {
    return this.lastClearEnd > mark || (this.lastEnd.get(id) ?? 0) > mark;
  }

  /**
   * True when a local write changed the id after the mark. When that write ended too, no later push shows a change of
   * the remote, so the storage must read the id again.
   */
  private skipsPull(mark: number, id: string): boolean {
    if (!this.changedSince(mark, id)) return false;
    if (this.endedSince(mark, id) && !this.hasPendingOp(id)) this.unsettled.add(id);
    return true;
  }

  /** The version of an item, or undefined when the storage does not know it: also when `versionOf` throws. */
  private versionOfItem(item: T): string | undefined {
    try {
      return this.options.versionOf?.(item);
    } catch {
      return undefined;
    }
  }

  /** This method records the remote version of an id that the storage read. */
  private noteBase(id: string, item: T | undefined): void {
    if (!this.options.versionOf) return;
    if (item === undefined) {
      this.bases.set(id, null);
      return;
    }
    const version = this.versionOfItem(item);
    if (version === undefined) {
      this.bases.delete(id);
      return;
    }
    this.bases.set(id, version);
    this.noteBaseValue(id, version, item);
  }

  /** This method keeps the remote value of the remote version of an id, for a captured change (roadmap CLI-109). */
  private noteBaseValue(id: string, version: string, value: T): void {
    if (!this.keepsBaseValues || !this.capturing) return;
    if (this.bases.get(id) === version) this.baseValues.set(id, { version, value });
  }

  /**
   * This method gives a write of the storage the base value of each id that has no queued write (roadmap CLI-109).
   * The value is the local item before the write, when that item has the base version. The local copy then holds the
   * remote value of a sync or a send.
   */
  private fillBaseValues(op: QueuedOperation, before: ReadonlyMap<string, T>): void {
    if (!this.keepsBaseValues || !op.base) return;
    const values = op.baseValues ? [...op.baseValues] : [];
    const known = new Set(values.map(([id]) => id));
    for (const [id, version] of op.base) {
      if (known.has(id) || version === null) continue;
      const value = before.get(id);
      if (value !== undefined && this.versionOfItem(value) === version) values.push([id, value]);
    }
    if (values.length > 0) op.baseValues = values;
  }

  /** The remote value at a remote version of an id: `null` for no item, and undefined when the storage does not know it. */
  private baseValueAt(id: string, version: string | null | undefined): T | null | undefined {
    if (version === null) return null;
    const known = this.baseValues.get(id);
    return known !== undefined && known.version === version ? known.value : undefined;
  }

  /**
   * The remote value that the queued writes of an id changed: the base value of the first queued operation of the id.
   * The value is undefined when that operation has none, or when it is a clear.
   */
  private queuedBaseValue(id: string): T | null | undefined {
    const op = this.offlineOps.find((queued) => {
      const ids = idsOf(queued);
      return ids.includes(id) || ids.includes("*");
    });
    return op?.baseValues?.find(([valueId]) => valueId === id)?.[1] as T | null | undefined;
  }

  /** This method records the remote versions after a write reached the remote. */
  private noteRemoteWrite(op: QueuedOperation): void {
    if (!this.options.versionOf) return;
    const data = op.data as { id: string; value: T; ids: string[]; items: Array<[string, T]> };
    switch (op.type) {
      case "set":
        this.noteBase(data.id, data.value);
        break;
      case "delete":
        this.bases.set(data.id, null);
        break;
      case "setBatch":
        for (const [id, value] of data.items) this.noteBase(id, value);
        break;
      case "deleteBatch":
        for (const id of data.ids) this.bases.set(id, null);
        break;
      case "clear":
        for (const id of this.bases.keys()) this.bases.set(id, null);
        break;
    }
  }

  /**
   * This method puts in the operation the remote version that it changes, for each id: the version that an
   * older queued operation of the id writes, or else the known remote version. A storage that
   * loads the queue after a restart takes the version of the first operation of each id.
   */
  private attachBase(op: QueuedOperation): void {
    if (!this.options.versionOf) return;
    const base: Array<[string, string | null]> = [];
    const values: Array<[string, unknown]> = [];
    for (const id of idsOf(op)) {
      if (id === "*") continue;
      const version = this.expectedBase(id);
      if (version !== undefined) base.push([id, version]);
      const value = this.expectedBaseValue(id, version);
      if (value !== undefined) values.push([id, value]);
    }
    if (base.length > 0) op.base = base;
    if (values.length > 0) op.baseValues = values;
  }

  /**
   * This method gives the remote value at the version of `expectedBase`, for the policy `merge` (roadmap CLI-109). It
   * is the value of an older queued operation of the id. Without one, it is the kept value of the known remote version.
   */
  private expectedBaseValue(id: string, version: string | null | undefined): T | null | undefined {
    if (!this.keepsBaseValues || version === undefined) return undefined;
    for (let index = this.offlineOps.length - 1; index >= 0; index--) {
      const op = this.offlineOps[index]!;
      const data = op.data as { id?: string; value?: T; ids?: string[]; items?: Array<[string, T]> };
      switch (op.type) {
        case "set":
          if (data.id === id) return data.value as T;
          break;
        case "delete":
          if (data.id === id) return null;
          break;
        case "setBatch": {
          const item = (data.items ?? []).findLast(([itemId]) => itemId === id);
          if (item) return item[1];
          break;
        }
        case "deleteBatch":
          if ((data.ids ?? []).includes(id)) return null;
          break;
        case "clear":
          return null;
      }
    }
    return this.baseValueAt(id, version);
  }

  /** The remote version of an id after the queued operations, or undefined when it is not known. */
  private expectedBase(id: string): string | null | undefined {
    for (let index = this.offlineOps.length - 1; index >= 0; index--) {
      const op = this.offlineOps[index]!;
      const data = op.data as { id?: string; value?: T; ids?: string[]; items?: Array<[string, T]> };
      switch (op.type) {
        case "set":
          if (data.id === id) return this.versionOfItem(data.value as T);
          break;
        case "delete":
          if (data.id === id) return null;
          break;
        case "setBatch": {
          const item = (data.items ?? []).findLast(([itemId]) => itemId === id);
          if (item) return this.versionOfItem(item[1]);
          break;
        }
        case "deleteBatch":
          if ((data.ids ?? []).includes(id)) return null;
          break;
        case "clear":
          return null;
      }
    }
    return this.bases.get(id);
  }

  private hasPendingOp(id: string): boolean {
    return this.offlineOps.some((op) => {
      const ids = idsOf(op);
      return ids.includes(id) || ids.includes("*");
    });
  }

  /**
   * This method resolves a conflict as `resolveConflict` does. A throw of `mergeFn` is a conflict of the id: the id goes
   * in `conflicts`, the local value and the queue stay, and the sync goes on with the other ids.
   */
  private tryResolve(
    id: string,
    local: T,
    remote: T,
    base: T | null | undefined,
    overlaps: string[][],
    conflicts: string[],
  ): { readonly value: T } | undefined {
    try {
      return { value: this.resolveConflict(local, remote, base, overlaps) };
    } catch (error) {
      if (!(error instanceof MergeFunctionError)) throw error;
      this.mergeFault = error.cause;
      conflicts.push(id);
      return undefined;
    }
  }

  /**
   * Resolve conflict between local and remote versions.
   */
  private resolveConflict(local: T, remote: T, base?: T | null, overlaps?: string[][]): T {
    switch (this.options.conflictResolution) {
      case "local":
        return local;

      case "remote":
        return remote;

      case "merge":
        if (!this.options.mergeFn) {
          throw new Error(
            "Merge function required for conflict resolution strategy 'merge'"
          );
        }
        {
          let open = true;
          const context: MergeContext = {
            overlap: (paths) => {
              if (open) overlaps?.push([...paths]);
            },
          };
          try {
            return this.options.mergeFn(local, remote, base, context);
          } catch (error) {
            throw new MergeFunctionError(error);
          } finally {
            open = false;
          }
        }

      case "error":
        throw new Error(
          `Conflict detected between local and remote versions`
        );

      default:
        return remote;
    }
  }

  //
  // ═══ The queue and its store ═══
  //

  /**
   * This method puts an operation in the queue, then in the queue store. The write ends only after the store
   * kept it. When the store fails, the operation leaves the queue, the local change is undone,
   * and the write throws `QueueStoreError`.
   *
   * A set or a delete of one id replaces the queued set or delete of that id, when no later
   * operation touches the id: a second try of a write does not queue it two times. Only a newer write replaces an
   * older one: the ids with a newer write in the queue or in the remote do not go in the queue.
   *
   * @returns False when newer writes replaced each id of the write: it does not wait in the queue
   */
  private async enqueue(written: QueuedOperation, own: OwnWrite<T>): Promise<boolean> {
    let op = this.withoutNewer(written, own.touched(), this.offlineOps);
    if (op === undefined) {
      // The queue store can refuse the newer write: then this write is the newest one
      await this.storeChain;
      op = this.withoutNewer(written, own.touched(), this.offlineOps);
      if (op === undefined) {
        own.keep();
        return false;
      }
    }
    await this.enqueueNewest(op, own);
    own.keep();
    return true;
  }

  /** The work of `enqueue` for an operation that no newer write replaced. */
  private async enqueueNewest(op: QueuedOperation, own: OwnWrite<T>): Promise<void> {
    const index = this.replaceableIndex(op);
    let rollback: () => void;
    if (index >= 0) {
      const previous = this.offlineOps[index]!;
      // The new operation changes the same remote version as the operation that it replaces
      if (previous.base) op.base = previous.base;
      else delete op.base;
      if (previous.baseValues) op.baseValues = previous.baseValues;
      else delete op.baseValues;
      this.offlineOps[index] = op;
      this.replaced.set(op, previous);
      rollback = () => {
        const at = this.offlineOps.indexOf(op);
        if (at < 0) return;
        // The queue store refused some of the older writes too: their callers got the error
        let back: QueuedOperation | undefined = previous;
        while (back && this.rejected.has(back)) back = this.replaced.get(back);
        if (back) this.offlineOps[at] = back;
        else this.offlineOps.splice(at, 1);
      };
    } else {
      try {
        this.ensureQueueRoom(op);
      } catch (error) {
        await own.undo();
        throw error;
      }
      this.offlineOps.push(op);
      rollback = () => {
        const at = this.offlineOps.indexOf(op);
        if (at >= 0) this.offlineOps.splice(at, 1);
      };
    }
    this.unpersisted.add(op);
    try {
      await this.persist(op, index < 0, rollback);
      this.replaced.delete(op);
    } catch (error) {
      await own.undo();
      throw error;
    }
  }

  /**
   * This method writes one operation to the queue store: an append when the store holds each operation
   * before it, or else the whole queue. On a failure, `rollback` removes the operation from the
   * queue before the next call of the store.
   */
  private persist(op: QueuedOperation, appended: boolean, rollback: () => void): Promise<void> {
    const run = this.storeChain.then(async () => {
      // An earlier write of the whole queue kept it already
      if (!this.unpersisted.has(op)) return;
      if (this.abandoned) {
        this.unpersisted.delete(op);
        this.rejected.add(op);
        rollback();
        throw new QueueStoreError("write", this.closedError());
      }
      const at = this.offlineOps.indexOf(op);
      const canAppend =
        appended && !this.storeDirty && at >= 0 && this.offlineOps.slice(0, at).every((other) => !this.unpersisted.has(other));
      const snapshot = this.offlineOps.slice();
      const changes = this.queueChanges;
      try {
        if (canAppend) {
          await this.queueStore.append(op);
          this.unpersisted.delete(op);
        } else {
          await this.queueStore.replace(snapshot);
          for (const kept of snapshot) this.unpersisted.delete(kept);
          this.unpersisted.delete(op);
          // A change of the queue during the write stays for the next write
          this.storedChanges = changes;
        }
        this.succeed("store");
      } catch (error) {
        this.markDirty();
        this.unpersisted.delete(op);
        this.rejected.add(op);
        rollback();
        const failure = new QueueStoreError("write", error);
        this.fail("store", failure);
        throw failure;
      }
    });
    this.storeChain = run.catch(() => undefined);
    return run;
  }

  /** True when the queue store can differ from `offlineOps`: a failed write, or sent operations. */
  private get storeDirty(): boolean {
    return this.queueChanges !== this.storedChanges;
  }

  /** This method records a change of the queue that the queue store does not have. */
  private markDirty(): void {
    this.queueChanges++;
  }

  /** This method writes the whole queue to the queue store when the store can differ from the queue. */
  private persistAll(): Promise<void> {
    const run = this.storeChain.then(async () => {
      if (this.abandoned || (!this.storeDirty && this.unpersisted.size === 0)) return;
      const snapshot = this.offlineOps.slice();
      const changes = this.queueChanges;
      try {
        if (snapshot.length === 0) await this.queueStore.clear();
        else await this.queueStore.replace(snapshot);
        for (const kept of snapshot) this.unpersisted.delete(kept);
        this.storedChanges = changes;
        this.succeed("store");
      } catch (error) {
        this.markDirty();
        const failure = new QueueStoreError("write", error);
        this.fail("store", failure);
        throw failure;
      }
    });
    this.storeChain = run.catch(() => undefined);
    return run;
  }

  /**
   * Before a write goes to the remote directly, the queue store must not hold a sent operation:
   * after a restart, it would replace this newer write.
   */
  private async ensureStoreClean(): Promise<void> {
    if (this.storeDirty) await this.persistAll();
  }

  /** The index of the queued operation that `op` replaces, or -1. */
  private replaceableIndex(op: QueuedOperation): number {
    if (op.type !== "set" && op.type !== "delete") return -1;
    const [id] = idsOf(op);
    if (id === undefined) return -1;
    for (let index = this.offlineOps.length - 1; index >= 0; index--) {
      const queued = this.offlineOps[index]!;
      const ids = idsOf(queued);
      if (!ids.includes(id) && !ids.includes("*")) continue;
      // pushQueue can be sending the first operations at this time: do not change them
      const sending = index < Math.max(1, this.sendingCount) && this.pushing;
      return !sending && (queued.type === "set" || queued.type === "delete") ? index : -1;
    }
    return -1;
  }

  /** True when the queue can take the operation. */
  private hasQueueRoom(op: QueuedOperation): boolean {
    return this.replaceableIndex(op) >= 0 || this.offlineOps.length < this.options.maxOfflineOps;
  }

  /** A full queue refuses the write. Before, it dropped the oldest operation (roadmap R2). */
  private ensureQueueRoom(op: QueuedOperation): void {
    if (!this.hasQueueRoom(op)) throw new QueueFullError(this.options.maxOfflineOps);
  }

  /**
   * In write-through mode, a timer sends the queue after a failure, and again after each failed
   * send, until the queue is empty. The delay after a failed send grows with the backoff.
   */
  private scheduleDrain(): void {
    if (this.closed || this.mode !== "write-through") return;
    this.drainTimer.start();
  }

  /**
   * This method records a read of the remote that succeeded: a get, a pull or a delta of the
   * feed. When the remote was down before it, a queue that waits for the drain timer goes at once.
   * Before, the queue waited for the timer, up to the longest backoff.
   */
  private remoteReached(): void {
    if (this.isOnline) return;
    this.isOnline = true;
    if (!this.closed && this.offlineOps.length > 0) this.drainTimer.runNow();
  }

  /**
   * Execute a queued operation against remote storage.
   */
  private async executeOperation(op: QueuedOperation): Promise<void> {
    const data = op.data as any;

    switch (op.type) {
      case "set":
        await this.pushCall(() => this.remote.set(data.id, data.value, this.withBase(data.id)));
        break;

      case "delete":
        await this.pushCall(() => this.remote.delete(data.id, this.withBase(data.id)));
        break;

      case "setBatch":
        await this.pushCall(() => this.remote.setBatch(data.items, this.withBases(data.items)));
        break;

      case "deleteBatch":
        await this.pushCall(() => this.remote.deleteBatch(data.ids, this.own));
        break;

      case "clear":
        await this.pushCall(() => this.remote.clear(this.own));
        break;
    }
  }

  //
  // ═══ The base versions as preconditions (roadmap CLI-16) ═══
  //

  /** True when a push sends the base versions of its operations as expected versions. */
  private sendsBaseVersions(): boolean {
    return this.options.sendBaseVersions && this.options.versionOf !== undefined;
  }

  /**
   * The options of the push of a set or a delete of one id: the base version of the id as its
   * expected version. The first queued operation of an id changes the remote version in `bases`.
   * An id without a known base version gets no precondition: the queued write wins, as before.
   */
  private withBase(id: string): StorageItemWriteOptions {
    if (!this.sendsBaseVersions()) return this.own;
    const base = this.bases.get(id);
    return base === undefined ? this.own : { ...this.own, expectedVersion: base };
  }

  /** The options of the push of a batch: the base version of each id that has one. */
  private withBases(items: Array<[string, T]>): StorageBatchWriteOptions {
    if (!this.sendsBaseVersions()) return this.own;
    const expectedVersions: Array<[string, string | null]> = [];
    for (const id of new Set(items.map(([id]) => id))) {
      const base = this.bases.get(id);
      if (base !== undefined) expectedVersions.push([id, base]);
    }
    return expectedVersions.length === 0 ? this.own : { ...this.own, expectedVersions };
  }

  /**
   * The value that a queued operation writes for an id: the value of the last item of the id, or
   * `null` for a delete. Undefined when the operation does not write the id.
   */
  private writtenValue(op: QueuedOperation, id: string): { value: T } | null | undefined {
    const data = op.data as OperationData<T>;
    switch (op.type) {
      case "set":
        return data.id === id ? { value: data.value } : undefined;
      case "setBatch": {
        const item = data.items.findLast(([itemId]) => itemId === id);
        return item ? { value: item[1] } : undefined;
      }
      case "delete":
        return data.id === id ? null : undefined;
      default:
        return undefined;
    }
  }

  /**
   * The value of the last queued write of an id: `undefined` for a delete and a clear. The method gives undefined when
   * no queued write changes the id. A conflict reads this value, not the local item: a sync can write over the item of a
   * captured write before the storage gets the write, for example in a copy that the tabs share.
   */
  private queuedValue(id: string): { readonly value: T | undefined } | undefined {
    const last = this.offlineOps.findLast((op) => {
      const ids = idsOf(op);
      return ids.includes(id) || ids.includes("*");
    });
    return last && { value: this.writtenValue(last, id)?.value };
  }

  /**
   * This method applies the conflicts of a push that the remote refused (`VERSION_CONFLICT`). Each
   * conflict goes to `conflictResolution`, as a conflict of a pull does:
   *
   * - The remote item is the value of the operation itself, or a delete finds no remote item. An
   *   earlier send of it reached the remote, and its answer was lost. The base becomes the current
   *   version. When each id of the operation is such an echo, the operation leaves the queue with
   *   no further send (roadmap O69). Else the policy decides for the other ids.
   * - `remote`: the remote item replaces the local item, and the queued writes of the id go.
   * - `merge`: the merged item replaces the local item, and a new queued write sends it.
   * - `local`: the base becomes the current version, so the next send replaces the remote item.
   * - `error`: the queue keeps the operation, and the push throws `ConflictError` with the ids.
   *
   * The method gives true when each id of the operation is an echo. An id without a conflict is
   * not an echo: the remote did not show its value.
   */
  private async resolvePushConflicts(op: QueuedOperation, conflicts: readonly VersionConflict[]): Promise<boolean> {
    const ids: string[] = [];
    const echoes = new Set<string>();
    let queueChanged = false;
    for (const conflict of conflicts) {
      const { id } = conflict;
      const written = this.writtenValue(op, id);
      if (written === undefined) continue;
      if (conflict.found) {
        const remoteItem = conflict.value as T;
        const remoteVersion = conflict.version ?? this.versionOfItem(remoteItem);
        // The echo of this operation, or a remote item without a version: the queued write wins
        const echo = written !== null && sameJson(written.value, remoteItem);
        if (remoteVersion === undefined || echo) {
          if (remoteVersion === undefined) this.bases.delete(id);
          else {
            this.bases.set(id, remoteVersion);
            this.noteBaseValue(id, remoteVersion, remoteItem);
          }
          if (echo) echoes.add(id);
          continue;
        }
        const queued = this.queuedValue(id);
        const localItem = queued ? queued.value : await this.readLocal(id);
        if (await this.resolvePending(id, localItem, remoteItem, remoteVersion, ids, "push")) queueChanged = true;
        continue;
      }
      // The remote has no item: the echo of a delete, or a delete of another writer
      if (written === null) {
        this.bases.set(id, null);
        echoes.add(id);
        continue;
      }
      if (await this.resolveRemoteDelete(id, ids)) queueChanged = true;
    }
    if (queueChanged) {
      this.markDirty();
      // The status gets the failure of the queue store. A later direct write repairs the store first.
      await this.persistAll().catch(() => undefined);
    }
    if (ids.length > 0) throw this.conflictError(ids);
    // A clear and a delete of a batch write no value that a conflict shows: they are never echoes
    const written = idsOf(op);
    return !queueChanged && written.length > 0 && written.every((id) => echoes.has(id));
  }

  /**
   * A queued write of an id that the remote deleted: a conflict, and the policy decides, as for
   * a delete of a pull. True when the queue changed.
   */
  private async resolveRemoteDelete(id: string, conflicts: string[]): Promise<boolean> {
    this.stats.conflicts++;
    switch (this.options.conflictResolution) {
      case "remote": {
        const queued = this.queuedValue(id);
        const value = queued ? queued.value : await this.readLocal(id);
        const older = this.droppable();
        if (!older) break;
        await this.syncDelete(id);
        this.dropQueued(id, older);
        this.bases.set(id, null);
        this.reportDropped({ id, value, reason: "remote-delete", during: "push" });
        return true;
      }
      case "error":
        conflicts.push(id);
        return false;
      default:
        // "local", and "merge" with one deleted side: the queued write wins
        break;
    }
    this.bases.set(id, null);
    return false;
  }

  /**
   * Get current online status.
   */
  isRemoteOnline(): boolean {
    return this.isOnline;
  }

  /**
   * Get pending offline operations count.
   */
  getPendingOpsCount(): number {
    return this.offlineOps.length;
  }
}
