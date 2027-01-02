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
import { VersionConflictError, asVersionConflictError, queryEntries } from "@procedures/client/query";
import type { LocalCopyStorage } from "./hybrid.js";

/** The two directions of a key map. `toId(toKey(id))` is `id` for each id. */
export interface StorageKeyMap {
  /** This function gives the key of the storage inside for an id. */
  readonly toKey: (id: string) => string;
  /** This function gives the id for a key of the storage inside. */
  readonly toId: (key: string) => string;
  /**
   * This function gives true for a key of this map, and false for a key of another writer of the
   * storage inside. Without it, each key of the storage inside must be a key of this map.
   */
  readonly owns?: (key: string) => boolean;
}

/**
 * This function gives the key map of a prefix: the key is the prefix and the id. The map owns each
 * key that starts with the prefix. So no prefix can be the start of another one: use a separator
 * at the end that no name has.
 *
 * @param prefix - The text before each id, for example `board:7|`
 */
export function prefixKeyMap(prefix: string): StorageKeyMap {
  return {
    owns: (key) => key.startsWith(prefix),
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
 * - With `owns` in the map, as in a prefix map, several maps can share one storage inside. Each
 *   read, each change, the size and a clear then see only the keys of the map. For this, they read
 *   the entries or the ids of the whole storage inside. A query filters these entries too.
 * - Without `owns`, the storage inside holds the items of this map only. Thus the size, a find and
 *   a clear are those of the storage inside.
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
  const owns = map.owns ?? (() => true);
  const shared = map.owns !== undefined;
  const entries = <V>(items: ReadonlyArray<readonly [string, V]>): Array<[string, V]> =>
    items.filter(([key]) => owns(key)).map(([key, value]) => [toId(key), value]);
  const ownEntries = async (): Promise<Array<[string, T]>> => entries(await inner.getEntries());
  const ownKeys = async (): Promise<string[]> => {
    const keys = await (inner as CollectionStorage<T>).getIds?.();
    return (keys ?? (await inner.getEntries()).map(([key]) => key)).filter((key) => owns(key));
  };
  const required = {
    get: (id: string) => inner.get(toKey(id)),
    getAll: async () => (shared ? (await ownEntries()).map(([, value]) => value) : inner.getAll()),
    getEntries: ownEntries,
    find: async (predicate: (item: T) => boolean) =>
      shared ? (await ownEntries()).map(([, value]) => value).filter((value) => predicate(value)) : inner.find(predicate),
    has: (id: string) => inner.has(toKey(id)),
    size: async () => (shared ? (await ownKeys()).length : inner.size()),
    set: (id: string, value: T, options?: StorageItemWriteOptions) => withIds(map, () => inner.set(toKey(id), value, options)),
    delete: (id: string, options?: StorageItemWriteOptions) => withIds(map, () => inner.delete(toKey(id), options)),
    clear: async (options?: StorageWriteOptions) => {
      const own = shared ? await ownKeys() : undefined;
      // With no item of another map, the storage inside clears itself: its observers get one change, not one for each item
      if (own === undefined || own.length === (await inner.size())) await inner.clear(options);
      else await inner.deleteBatch(own, options);
    },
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
    ...(getIds && { getIds: async () => (await ownKeys()).map(toId) }),
    ...(getChangesSince && {
      getChangesSince: async (since?: string) => {
        const changes = await getChangesSince.call(inner, since);
        return { ...changes, changed: entries(changes.changed), deleted: changes.deleted.filter((key) => owns(key)).map(toId) };
      },
    }),
    // The skip and the limit count the items of this map, so a shared storage inside cannot apply them
    ...(query && {
      query: async (...input: Parameters<typeof query>) =>
        shared ? queryEntries(await ownEntries(), ...input) : entries(await query.apply(inner, input)),
    }),
    ...(observe && {
      observe: (observer: Parameters<typeof observe>[0]) =>
        observe.call(inner, (batch) => {
          const own = batch.filter((change) => change.type === "clear" || owns(change.id));
          if (own.length > 0) observer(own.map((change) => (change.type === "clear" ? change : { ...change, id: toId(change.id) })));
        }),
    }),
    ...(patch && { patch: (id: string, ...rest: [Parameters<typeof patch>[1], StorageWriteOptions?]) => patch.call(inner, toKey(id), ...rest) }),
    ...(flush && { flush: () => flush.call(inner) }),
    ...(getMetadata && {
      getMetadata: async () => {
        const metadata = await getMetadata.call(inner);
        return shared ? { ...metadata, size: (await ownKeys()).length } : metadata;
      },
    }),
  };
}
