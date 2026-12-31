/**
 * The files of a SQLite store: a folder next to the file of the store, with the folder adapter. The folder has an index of its own,
 * and its open writes that index. So the folder opens at the first call for a file, and a call for a row does not open it.
 */

import { existsSync, mkdirSync } from "node:fs";
import type { StoreAdapter, StoreContainer } from "../../contract/adapter.js";
import type { StoreBucket } from "../../contract/bucket.js";
import { DatastoreRefusal } from "../../contract/refusal.js";
import { folderAdapter } from "../index.js";
import type { Clock } from "../../key/memory.js";

/** This function gives the folder with the files of a SQLite store. */
export const filesFolderOf = (path: string): string => `${path}.files`;

/** What the folder of a store needs. */
export interface LateFilesOptions {
  /** The file of the SQLite store. */
  readonly path: string;
  /** With `false`, each write is refused and no folder is made. */
  readonly write: boolean;
  readonly now: Clock;
  /** The time in milliseconds that a call waits for a lock on the index of the folder. */
  readonly busyTimeoutMs: number;
}

/** The buckets of a store whose folder opens at the first call for a file. */
export interface LateFiles {
  bucket(container: StoreContainer): StoreBucket;
  close(): Promise<void>;
}

/** This function gives the buckets of a SQLite store. A store with no folder has no files, and a read of it makes nothing. */
export function lateFiles({ path, write, now, busyTimeoutMs }: LateFilesOptions): LateFiles {
  const root = filesFolderOf(path);
  let opened: Promise<StoreAdapter> | undefined;
  /** This function opens the folder one time. With `make`, it makes a folder that is not there. */
  const open = async (make: boolean): Promise<StoreAdapter | undefined> => {
    if (opened !== undefined) return opened;
    if (make) mkdirSync(root, { recursive: true, mode: 0o700 });
    if (!existsSync(root)) return undefined;
    opened = folderAdapter({ root, now, busyTimeoutMs });
    // The next call tries a folder that did not open again.
    opened.catch(() => (opened = undefined));
    return opened;
  };
  return {
    bucket: (container) => {
      /** This function does a call on the bucket of the folder. With no folder, the answer is `empty`. */
      const call = async <T>(make: boolean, work: (files: Required<StoreBucket>) => Promise<T>, empty: T): Promise<T> => {
        const store = await open(make);
        // The folder adapter has each method of a bucket.
        return store === undefined ? empty : work(store.bucket!(container) as Required<StoreBucket>);
      };
      const change = async <T>(make: boolean, work: (files: Required<StoreBucket>) => Promise<T>, empty: T): Promise<T> => {
        if (!write) throw new DatastoreRefusal("READ_ONLY", "The store is open for reads only");
        return call(make, work, empty);
      };
      return {
        metadata: true,
        get: (name, options) => call(false, (files) => files.get(name, options), undefined),
        list: (page) => call(false, (files) => files.list(page), []),
        versions: (name) => call(false, (files) => files.versions(name), []),
        // A listener of a store for writes needs the folder now, because a later write tells its change to the listeners of the folder.
        observe: (listener) => call(write, (files) => files.observe(listener), () => undefined),
        put: (name, source, options) => change(true, (files) => files.put(name, source, options), undefined as never),
        delete: (name, options) => change(false, (files) => files.delete(name, options), false),
        restore: (name) => change(false, (files) => files.restore(name), false),
        sweep: () => change(false, (files) => files.sweep(), 0),
      };
    },
    // The call for a file has the error of a folder that did not open.
    close: async () => (await opened?.catch(() => undefined))?.close(),
  };
}
