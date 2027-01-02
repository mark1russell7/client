/**
 * In-Memory Storage Implementation
 *
 * Fast, volatile storage using JavaScript Map.
 * All operations return Promises for interface consistency.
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
} from "./interface.js";
import { StorageListeners, type ListenerErrorHandler } from "@mark1russell7/collections";
import {
  VersionConflictError,
  applyPatch,
  patchProblems,
  preconditionNotSupported,
  queryEntries,
  versionConflicts,
  type CurrentItem,
  type StoragePatch,
  type StorageQueryOptions,
  type StorageQueryPolicy,
  type StorageSelector,
} from "@procedures/client/query";

/** Options of an in-memory storage. */
export interface InMemoryStorageOptions<T = unknown> {
  /**
   * The function that gets the error of an observer of `observe()`. The default throws the error
   * again in a microtask (`reportListenerError`). The write and the other observers do not fail.
   */
  onObserverError?: ListenerErrorHandler | undefined;
  /**
   * The query policy of `query()` for a call without a policy: the operators and the limits. The
   * procedure `find` gives the policy of its host. A storage that gets selectors of callers that it
   * does not trust keeps the default.
   * @default DEFAULT_QUERY_POLICY: no `$regex`
   */
  queryPolicy?: StorageQueryPolicy | undefined;
  /**
   * The number of deletes that the change log keeps (roadmap R28). After more deletes, the log
   * drops the oldest ones, and `getChangesSince` of an older version gives all items. It is a
   * whole number of 0 or more, or `Infinity` for no limit. Each other number throws a `RangeError`.
   * @default 10000
   */
  maxTombstones?: number;
  /**
   * True: the storage keeps a copy of each value that a write takes, and each read gives a new
   * copy (`structuredClone`). Then a change of a written or a read value does not change the
   * stored item, as in each other storage.
   *
   * False: the storage keeps the values themselves, and the reads give them. This is faster.
   * Give it only when no caller changes a value after a write or a read.
   * @default true
   */
  copies?: boolean;
  /**
   * The version of an item, for example `(item) => item.rev` (roadmap CLI-16). With it, `set`,
   * `delete` and `setBatch` take an expected version: a write whose current item has another
   * version changes nothing and rejects with `VersionConflictError`. The test and the write are
   * one synchronous step. Without it, a write with an expected version rejects with a `TypeError`.
   */
  versionOf?: ((item: T) => string | undefined) | undefined;
}

/** A new epoch: a version of another storage does not match it. */
function newEpoch(): string {
  return Math.random().toString(36).slice(2, 10);
}

/** The old entries that the change log keeps before it removes them, next to one for each id. */
const SPARE_LOG_ENTRIES = 1_000;

/** The copy of a value: `structuredClone`, or the value itself without copies. */
type Copy = <V>(value: V) => V;
const same: Copy = (value) => value;
const clone: Copy = (value) => structuredClone(value);

/** The number of deletes of the change log, from the option `maxTombstones`. */
function tombstoneLimit(max: number): number {
  if (max === Infinity || (Number.isSafeInteger(max) && max >= 0)) return max;
  throw new RangeError(`maxTombstones must be a whole number of 0 or more, or Infinity, not ${String(max)}`);
}

/** A change with the origin of the write, when the write has one. */
function withOrigin<T>(change: StorageChangeEvent<T>, options: StorageWriteOptions | undefined): StorageChangeEvent<T> {
  return options?.origin === undefined ? change : { ...change, origin: options.origin };
}

/**
 * In-memory storage backed by JavaScript Map.
 *
 * Features:
 * - Fast lookups O(1)
 * - No persistence (data lost on restart)
 * - Memory-bound (limited by available RAM)
 * - Returns Promises for API consistency with remote storage
 * - Each error is a rejected promise: an error of a `find` predicate does not throw at once
 * - A change log: `getChangesSince(version)` gives the changes after a version (roadmap R28)
 * - Copies: a change of a written or a read value does not change the stored item (the option
 *   `copies: false` turns this off)
 * - `getIds()` gives the ids without a copy of the values
 * - `query()` runs a selector, `observe()` tells each change with the origin of its write, and
 *   `patch()` merges fields into an item in one step
 * - Each `set()` and each `patch()` of an item is a change, also when the value stays the same. It
 *   gives a batch and a new version. A delete of a missing id and a clear of no item are no change.
 * - After `close()`, each operation rejects, and a second `close()` does nothing
 * - With the option `versionOf`, a write can expect the version of the current item (roadmap
 *   CLI-16). The test and the write are one synchronous step.
 *
 * @example
 * ```typescript
 * const storage = new InMemoryStorage<User>();
 * await storage.set("123", { id: "123", name: "John" });
 * const user = await storage.get("123"); // { id: "123", name: "John" }
 * ```
 */
export class InMemoryStorage<T> implements CollectionStorage<T> {
  private data = new Map<string, T>();

  // The change log (roadmap R28). Each write gets the next number of `seq`. A version is
  // `<epoch>:<seq>`.
  private readonly epoch = newEpoch();
  private seq = 0;
  /** The number of the last write of each id that has an item */
  private readonly changedAt = new Map<string, number>();
  /** The number of the delete of each id that has no item, the oldest first (the tombstones) */
  private readonly deletedAt = new Map<string, number>();
  /**
   * Each number of the log with its id, the oldest first. An entry is old when its id changed again.
   * `compactLog` removes the old entries, so the list stays in proportion to the ids.
   */
  private log: Array<readonly [at: number, id: string]> = [];
  /** The log does not know the deletes at or below this number: they were dropped */
  private floor = 0;
  private readonly maxTombstones: number;
  private readonly copy: Copy;
  private closed = false;
  /** The observers of `observe()` */
  private readonly observers: StorageListeners<StorageChangeBatch<T>>;
  /** The batches that the observers did not get yet, the oldest first */
  private readonly untold: Array<StorageChangeBatch<T>> = [];
  /** True while the observers get a batch */
  private telling = false;
  /** The query policy of a call without a policy */
  private readonly queryPolicy: StorageQueryPolicy | undefined;
  /** The version of an item, for the preconditions of the writes (roadmap CLI-16) */
  private readonly versionOf: ((item: T) => string | undefined) | undefined;

  /**
   * @param options - The options of the storage
   * @throws RangeError when `maxTombstones` is not a whole number of 0 or more, or `Infinity`
   */
  constructor(options: InMemoryStorageOptions<T> = {}) {
    this.maxTombstones = tombstoneLimit(options.maxTombstones ?? 10_000);
    this.copy = options.copies === false ? same : clone;
    this.observers = new StorageListeners<StorageChangeBatch<T>>(options.onObserverError);
    this.queryPolicy = options.queryPolicy;
    this.versionOf = options.versionOf;
  }

  //
  // ═══ Read Operations ═══
  //

  async get(id: string): Promise<T | undefined> {
    this.checkOpen();
    return this.copy(this.data.get(id));
  }

  async getAll(): Promise<T[]> {
    this.checkOpen();
    return Array.from(this.data.values(), this.copy);
  }

  async getEntries(): Promise<Array<[string, T]>> {
    this.checkOpen();
    return this.copiedEntries();
  }

  /** The ids of the items, in the order of the entries. This method copies no value. */
  async getIds(): Promise<string[]> {
    this.checkOpen();
    return Array.from(this.data.keys());
  }

  /**
   * The changes after a version (roadmap R28). A version of another storage, or older than the
   * dropped deletes, gives all items (`full: true`) in the order of the entries. A delta gives
   * the changed items and the deleted ids in the order of the last change of each id. The cost of a
   * delta is in proportion to the writes after the version, not to the items of the storage.
   */
  async getChangesSince(since?: string): Promise<StorageChanges<T>> {
    this.checkOpen();
    const version = `${this.epoch}:${this.seq}`;
    const from = this.parseVersion(since);
    if (from === undefined || from < this.floor) {
      return { version, full: true, changed: this.copiedEntries(), deleted: [] };
    }
    const changed: Array<[string, T]> = [];
    const deleted: string[] = [];
    let first = this.log.length;
    while (first > 0 && this.log[first - 1]![0] > from) first--;
    for (const [at, id] of this.log.slice(first)) {
      if (this.changedAt.get(id) === at) changed.push([id, this.copy(this.data.get(id) as T)]);
      else if (this.deletedAt.get(id) === at) deleted.push(id);
    }
    return { version, full: false, changed, deleted };
  }

  /** The items for which the predicate gives true. The predicate gets a copy of each item. */
  async find(predicate: (item: T) => boolean): Promise<T[]> {
    this.checkOpen();
    const results: T[] = [];
    for (const stored of this.data.values()) {
      const item = this.copy(stored);
      if (predicate(item)) {
        results.push(item);
      }
    }
    return results;
  }

  /**
   * The entries whose items match the selector, with the order, the skip and the limit of
   * `queryEntries()`, under the policy of the call or of the options. The result has copies of the
   * items.
   */
  async query(selector: StorageSelector, options?: StorageQueryOptions, policy?: StorageQueryPolicy): Promise<Array<[string, T]>> {
    this.checkOpen();
    return queryEntries(this.data, selector, options, policy ?? this.queryPolicy).map(([id, value]): [string, T] => [id, this.copy(value)]);
  }

  /**
   * This method starts to send the changes of each write to the observer, before the write resolves.
   * The values of the changes are copies, unless the option `copies` is false. The observers share
   * each batch.
   *
   * Each observer gets the batches in the order of the writes. When an observer writes, the other
   * observers first get the batch of the first write, and then the batch of the new write. An
   * observer that answers each batch with a new write has no end.
   */
  observe(observer: StorageObserver<T>): () => void {
    this.checkOpen();
    return this.observers.add(observer);
  }

  async has(id: string): Promise<boolean> {
    this.checkOpen();
    return this.data.has(id);
  }

  async size(): Promise<number> {
    this.checkOpen();
    return this.data.size;
  }

  //
  // ═══ Write Operations ═══
  //

  async set(id: string, value: T, options?: StorageItemWriteOptions): Promise<void> {
    this.checkOpen();
    if (options?.expectedVersion !== undefined) this.checkVersions([[id, options.expectedVersion]]);
    const stored = this.copy(value);
    this.data.set(id, stored);
    this.noteSet(id);
    if (this.observers.size > 0) this.tell([this.setChange(id, stored, options)]);
  }

  async delete(id: string, options?: StorageItemWriteOptions): Promise<boolean> {
    this.checkOpen();
    if (options?.expectedVersion !== undefined) this.checkVersions([[id, options.expectedVersion]]);
    const existed = this.data.delete(id);
    if (existed) {
      this.noteDelete(id);
      if (this.observers.size > 0) this.tell([withOrigin<T>({ type: "delete", id }, options)]);
    }
    return existed;
  }

  async clear(options?: StorageWriteOptions): Promise<void> {
    this.checkOpen();
    const had = this.data.size > 0;
    for (const id of this.data.keys()) this.noteDelete(id);
    this.data.clear();
    if (had && this.observers.size > 0) this.tell([withOrigin<T>({ type: "clear" }, options)]);
  }

  /**
   * This method changes the item of the id in one step (a JSON Merge Patch, or the operations
   * `$set`, `$unset`, `$remove` and `$insert` of `StoragePatchOperations`), and gives a copy of the new item. A missing id stays missing, and the
   * result is undefined. A patch that cannot apply to the item changes nothing.
   */
  async patch(id: string, fields: StoragePatch, options?: StorageWriteOptions): Promise<T | undefined> {
    this.checkOpen();
    const [problem] = patchProblems(fields);
    if (problem !== undefined) throw new TypeError(`The patch of ${id} is not correct: ${problem}`);
    if (!this.data.has(id)) return undefined;
    const stored = this.copy(applyPatch(this.data.get(id), fields) as unknown as T);
    this.data.set(id, stored);
    this.noteSet(id);
    if (this.observers.size > 0) this.tell([this.setChange(id, stored, options)]);
    return this.copy(stored);
  }

  //
  // ═══ Bulk Operations ═══
  //

  /**
   * This method sets several items. When one value has no copy, or one expected version has a
   * conflict, nothing changes.
   */
  async setBatch(items: Array<[string, T]>, options?: StorageBatchWriteOptions): Promise<void> {
    this.checkOpen();
    if (options?.expectedVersions !== undefined && options.expectedVersions.length > 0) this.checkVersions(options.expectedVersions);
    const copies = items.map(([id, value]): [string, T] => [id, this.copy(value)]);
    for (const [id, value] of copies) {
      this.data.set(id, value);
      this.noteSet(id);
    }
    if (copies.length > 0 && this.observers.size > 0) {
      this.tell(copies.map(([id, value]) => this.setChange(id, value, options)));
    }
  }

  async deleteBatch(ids: string[], options?: StorageWriteOptions): Promise<number> {
    this.checkOpen();
    const deleted: string[] = [];
    for (const id of ids) {
      if (this.data.delete(id)) {
        this.noteDelete(id);
        deleted.push(id);
      }
    }
    if (deleted.length > 0 && this.observers.size > 0) {
      this.tell(deleted.map((id) => withOrigin<T>({ type: "delete", id }, options)));
    }
    return deleted.length;
  }

  async getBatch(ids: string[]): Promise<Map<string, T>> {
    this.checkOpen();
    const result = new Map<string, T>();
    for (const id of ids) {
      // `has`, not the value: a stored `undefined` is an item, as for `has()` and `size()`
      if (this.data.has(id)) result.set(id, this.copy(this.data.get(id) as T));
    }
    return result;
  }

  //
  // ═══ Lifecycle & Metadata ═══
  //

  /**
   * This method closes the storage and drops its items. After it, each operation rejects (and
   * each method of the `Map` interface throws). A second `close()` does nothing.
   */
  async close(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    this.data.clear();
    this.changedAt.clear();
    this.deletedAt.clear();
    this.log = [];
    this.observers.clear();
  }

  /** The type and the number of items. The storage does not measure its memory, so it gives no `stats`. */
  async getMetadata(): Promise<StorageMetadata> {
    this.checkOpen();
    return { type: "memory", size: this.data.size };
  }

  //
  // ═══ Additional Methods (Map compatibility) ═══
  //
  // One rule for a write during an iteration, for `keys()`, `values()`, `entries()` and `for…of`:
  // the iteration visits the ids that the storage had at the call. An id that lost its item since
  // does not come. A value is a copy of the item at its turn, so a loop that stops early copies only
  // the values that it read.
  //

  /**
   * The ids in storage at the call. An id that loses its item before its turn does not come.
   *
   * @returns Iterator of keys
   */
  keys(): IterableIterator<string> {
    this.checkOpen();
    return this.idsAtCall(Array.from(this.data.keys()));
  }

  /**
   * The values of the ids of `keys()`. Each value is a copy of the item at its turn, unless the
   * option `copies` is false.
   *
   * @returns Iterator of values
   */
  values(): IterableIterator<T> {
    return this.copiedAtTurn(this.keys(), (_id, value) => value);
  }

  /**
   * The ids of `keys()` with their values. Each value is a copy of the item at its turn, unless the
   * option `copies` is false.
   *
   * @returns Iterator of [id, value] tuples
   */
  entries(): IterableIterator<[string, T]> {
    return this.copiedAtTurn(this.keys(), (id, value): [string, T] => [id, value]);
  }

  /**
   * Iterate over storage entries. The callback gets a copy of each value, and a `Map` of the
   * copies, unless the option `copies` is false. The method copies all the items at its start, so a
   * write of the callback does not change the entries that it gets.
   *
   * @param callback - Function to call for each entry
   */
  forEach(callback: (value: T, key: string, map: Map<string, T>) => void): void {
    this.checkOpen();
    new Map(this.copiedEntries()).forEach(callback);
  }

  /**
   * Make storage iterable.
   */
  [Symbol.iterator](): IterableIterator<[string, T]> {
    return this.entries();
  }

  //
  // ═══ Internal Helpers ═══
  //

  /** This method throws after `close()`. In an async method, the throw rejects the promise. */
  private checkOpen(): void {
    if (this.closed) throw new Error("The InMemoryStorage is closed");
  }

  /**
   * This method tests the expected versions against the current items (roadmap CLI-16). A conflict
   * throws `VersionConflictError` with copies of the current items. Without `versionOf`, it throws
   * a `TypeError`. The caller writes in the same synchronous step, so no write comes between.
   */
  private checkVersions(expected: Iterable<readonly [string, string | null]>): void {
    const versionOf = this.versionOf;
    if (!versionOf) throw preconditionNotSupported("This InMemoryStorage");
    const currentOf = (id: string): CurrentItem<T> => (this.data.has(id) ? { found: true, value: this.data.get(id) as T } : { found: false });
    const conflicts = versionConflicts(expected, currentOf, versionOf);
    if (conflicts.length > 0) {
      throw new VersionConflictError(conflicts.map((conflict) => (conflict.found ? { ...conflict, value: this.copy(conflict.value) } : conflict)));
    }
  }

  /** The ids of the list that still have an item at their turn. */
  private *idsAtCall(ids: readonly string[]): Generator<string, undefined, undefined> {
    for (const id of ids) if (this.data.has(id)) yield id;
    return undefined;
  }

  /** The result of a function for each id and a copy of its item, made at the turn of the id. */
  private *copiedAtTurn<R>(ids: Iterable<string>, of: (id: string, value: T) => R): Generator<R, undefined, undefined> {
    for (const id of ids) yield of(id, this.copy(this.data.get(id) as T));
    return undefined;
  }

  /**
   * This method gives a batch to the observers. An observer can write, and that write also comes
   * here. Its batch then waits until each observer has the batch before it, so each observer gets
   * the batches in the order of the writes. The write of the observer resolves after that.
   */
  private tell(changes: StorageChangeBatch<T>): void {
    this.untold.push(changes);
    if (this.telling) return;
    this.telling = true;
    try {
      for (let next = this.untold.shift(); next !== undefined; next = this.untold.shift()) this.observers.emit(next);
    } finally {
      this.telling = false;
    }
  }

  /** The entries with copies of the values. */
  private copiedEntries(): Array<[string, T]> {
    return Array.from(this.data, ([id, value]): [string, T] => [id, this.copy(value)]);
  }

  /** The `set` change of a stored value: a copy of it for the observers. */
  private setChange(id: string, stored: T, options: StorageWriteOptions | undefined): StorageChangeEvent<T> {
    return withOrigin<T>({ type: "set", id, value: this.copy(stored) }, options);
  }

  //
  // ═══ The change log ═══
  //

  /** This method writes the next number of the log for an id, and gives it. */
  private nextNumber(id: string): number {
    this.log.push([++this.seq, id]);
    return this.seq;
  }

  /** This method removes the old entries of the log when they are more than the ids and some spare entries. */
  private compactLog(): void {
    if (this.log.length <= 2 * (this.changedAt.size + this.deletedAt.size) + SPARE_LOG_ENTRIES) return;
    this.log = this.log.filter(([at, id]) => this.changedAt.get(id) === at || this.deletedAt.get(id) === at);
  }

  private noteSet(id: string): void {
    this.changedAt.set(id, this.nextNumber(id));
    this.deletedAt.delete(id);
    this.compactLog();
  }

  private noteDelete(id: string): void {
    this.changedAt.delete(id);
    // Delete, then set: the tombstone goes to the end of the order (the newest)
    this.deletedAt.delete(id);
    this.deletedAt.set(id, this.nextNumber(id));
    while (this.deletedAt.size > this.maxTombstones) {
      const [oldest, at] = this.deletedAt.entries().next().value as [string, number];
      this.deletedAt.delete(oldest);
      this.floor = Math.max(this.floor, at);
    }
    this.compactLog();
  }

  /** The number of a version of this storage, or undefined for another or an unknown version. */
  private parseVersion(since: string | undefined): number | undefined {
    if (since === undefined) return undefined;
    const separator = since.lastIndexOf(":");
    if (separator < 0 || since.slice(0, separator) !== this.epoch) return undefined;
    const at = Number(since.slice(separator + 1));
    return Number.isInteger(at) && at >= 0 && at <= this.seq ? at : undefined;
  }
}
