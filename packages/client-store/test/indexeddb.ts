/** The helpers of the tests that use IndexedDB: a remote that stays open, and raw records of another application. */

import type { IDBDatabase, IDBFactory } from "fake-indexeddb";
import type { CollectionStorage } from "@procedures/collections";

/** The instances of the classes of `fake-indexeddb`: the package exports the classes as values. */
export type FakeFactory = InstanceType<typeof IDBFactory>;
export type FakeDatabase = InstanceType<typeof IDBDatabase>;

/**
 * A connection to a remote that outlives the storage: its `close()` leaves the remote open, as the
 * close of an `ApiStorage` leaves the server. `HybridStorage.close()` closes its remote.
 */
export function connectionTo<T>(remote: CollectionStorage<T>): CollectionStorage<T> {
  return new Proxy(remote, {
    get(target, key) {
      if (key === "close") return async () => undefined;
      const value: unknown = Reflect.get(target, key, target);
      return typeof value === "function" ? (value as (...args: unknown[]) => unknown).bind(target) : value;
    },
  });
}

/** This function opens a database at version 1 without a store of the package, as another application does. */
export async function openRaw(factory: FakeFactory, database: string, upgrade?: (db: FakeDatabase) => void): Promise<FakeDatabase> {
  return new Promise<FakeDatabase>((resolve, reject) => {
    const request = factory.open(database, 1);
    request.onupgradeneeded = () => upgrade?.(request.result);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/**
 * This function writes raw records in an object store, as another application or an old version
 * does. `upgrade` makes the object store when the database is new.
 */
export async function putRaw(
  factory: FakeFactory,
  database: string,
  store: string,
  records: Array<{ value: unknown; key?: string }>,
  upgrade?: (db: FakeDatabase) => void,
): Promise<void> {
  const db = await openRaw(factory, database, upgrade);
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(store, "readwrite");
    for (const { value, key } of records) {
      if (key === undefined) transaction.objectStore(store).put(value);
      else transaction.objectStore(store).put(value, key);
    }
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
  });
  db.close();
}
