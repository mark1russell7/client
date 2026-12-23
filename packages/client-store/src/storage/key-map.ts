/**
 * A collection storage whose ids have another form in the storage inside.
 *
 * An application can keep the items of many partitions in one kind of storage, with a key such as
 * `<scope>|<id>`. The sync of one partition works with the ids of the remote. `mapStorageKeys()`
 * gives that sync a storage with the ids of the remote, and writes the keys of the application.
 *
 * The file imports no module of Node, so it runs in a browser.
 */

import type {
  CollectionStorage,
  StorageBatchWriteOptions,
  StorageItemWriteOptions,
  StorageWriteOptions,
} from "@procedures/collections";
import { VersionConflictError, asVersionConflictError } from "@procedures/client/query";
import type { LocalCopyStorage } from "./hybrid.js";

/** The two directions of a key map. `toId(toKey(id))` is `id` for each id. */
export interface StorageKeyMap {
  /** This function gives the key of the storage inside for an id. */
  readonly toKey: (id: string) => string;
  /** This function gives the id for a key of the storage inside. */
  readonly toId: (key: string) => string;
}

/**
 * This function gives the key map of a prefix: the key is the prefix and the id.
 *
 * @param prefix - The text before each id, for example `board:7|`
 */
export function prefixKeyMap(prefix: string): StorageKeyMap {
  return {
    toKey: (id) => prefix + id,
    toId: (key) => {
      if (!key.startsWith(prefix)) throw new Error(`The key ${JSON.stringify(key)} does not start with the prefix ${JSON.stringify(prefix)}`);
      return key.slice(prefix.length);
    },
  };
}

/** This function runs a write. A version conflict of the storage inside names the ids, not the keys. */
async function withIds<R>(map: StorageKeyMap, write: () => Promise<R>): Promise<R> {
  try {
    return await write();
  } catch (error) {
    const conflict = asVersionConflictError(error);
    if (conflict === undefined) throw error;
    throw new VersionConflictError(conflict.conflicts.map((entry) => ({ ...entry, id: map.toId(entry.id) })));
  }
}

/**
 * This function gives a storage with the ids of a key map in front of another storage.
 *
 * - Each id goes in as `toKey(id)`, and each key comes out as `toId(key)`. This includes the
 *   batches of `observe()`, the changes of `getChangesSince()` and the ids of a version conflict.
 * - The values do not change.
 * - The storage inside holds the items of this map only. Thus the size, a find and a clear are
 *   those of the storage inside.
 * - The result has an optional method only when the storage inside has it.
 *
 * @param inner - The storage inside, with `getEntries()`
 * @param map - The key map
 *
 * @example
 * ```typescript
 * const board = new HybridStorage(remote, { local: mapStorageKeys(copies, prefixKeyMap("board:7|")) });
 * ```
 */
export function mapStorageKeys<T>(inner: LocalCopyStorage<T>, map: StorageKeyMap): LocalCopyStorage<T> {
  const { toKey, toId } = map;
  const entries = <V>(items: ReadonlyArray<readonly [string, V]>): Array<[string, V]> => items.map(([key, value]) => [toId(key), value]);
  const required = {
    get: (id: string) => inner.get(toKey(id)),
    getAll: () => inner.getAll(),
    getEntries: async () => entries(await inner.getEntries()),
    find: (predicate: (item: T) => boolean) => inner.find(predicate),
    has: (id: string) => inner.has(toKey(id)),
    size: () => inner.size(),
    set: (id: string, value: T, options?: StorageItemWriteOptions) => withIds(map, () => inner.set(toKey(id), value, options)),
    delete: (id: string, options?: StorageItemWriteOptions) => withIds(map, () => inner.delete(toKey(id), options)),
    clear: (options?: StorageWriteOptions) => inner.clear(options),
    setBatch: (items: Array<[string, T]>, options?: StorageBatchWriteOptions) => {
      const expected = options?.expectedVersions?.map(([id, version]) => [toKey(id), version] as const);
      return withIds(map, () =>
        inner.setBatch(
          items.map(([id, value]) => [toKey(id), value]),
          expected === undefined ? options : { ...options, expectedVersions: expected },
        ),
      );
    },
    deleteBatch: (ids: string[], options?: StorageWriteOptions) => inner.deleteBatch(ids.map(toKey), options),
    getBatch: async (ids: string[]) => new Map(entries([...(await inner.getBatch(ids.map(toKey)))])),
    close: () => inner.close(),
  };
  const { getIds, getChangesSince, query, observe, patch, flush, getMetadata } = inner as CollectionStorage<T>;
  return {
    ...required,
    ...(getIds && { getIds: async () => (await getIds.call(inner)).map(toId) }),
    ...(getChangesSince && {
      getChangesSince: async (since?: string) => {
        const changes = await getChangesSince.call(inner, since);
        return { ...changes, changed: entries(changes.changed), deleted: changes.deleted.map(toId) };
      },
    }),
    ...(query && { query: async (...input: Parameters<typeof query>) => entries(await query.apply(inner, input)) }),
    ...(observe && {
      observe: (observer: Parameters<typeof observe>[0]) =>
        observe.call(inner, (batch) => observer(batch.map((change) => (change.type === "clear" ? change : { ...change, id: toId(change.id) })))),
    }),
    ...(patch && { patch: (id: string, ...rest: [Parameters<typeof patch>[1], StorageWriteOptions?]) => patch.call(inner, toKey(id), ...rest) }),
    ...(flush && { flush: () => flush.call(inner) }),
    ...(getMetadata && { getMetadata: () => getMetadata.call(inner) }),
  };
}
