/**
 * The entry `@procedures/datastore/folder`: an adapter that keeps the containers of the shape `file` in a folder of the
 * host. It keeps no tables and no keys. It operates in Node.js only.
 *
 * - The file `index.db` of the folder has one record for each file, in SQLite. Two processes can use one folder at the
 *   same time.
 * - The folder `files/<container>/<version>` has the bytes of one version as blobs of `@mark1russell7/backup`. Thus the
 *   name of a file is not a path on the host. A file that a different program puts in the folder is not in a bucket.
 * - The guard of `@procedures/fs/root` checks the real path before each use. A link that leads out of the folder is
 *   refused, and a name that leaves the folder with two dots too.
 * - The check and the use are two steps of the system. Thus keep the folder where no other user can make a link in it.
 */

import { rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { folderBytes, type ByteStore } from "@mark1russell7/backup";
import { openDatabase } from "@mark1russell7/sqlite";
import { holdRoots, isInside, realPathIsInside, resolveRoot, type ResolvedRoot } from "@procedures/fs/root";
import { blobFileBytes, bucketFamily, type FileBytes } from "../blob/index.js";
import type { StoreAdapter } from "../contract/adapter.js";
import type { StoreBucket } from "../contract/bucket.js";
import type { CapabilityLine, CapabilityList } from "../contract/capabilities.js";
import { refuseEntry } from "../contract/key-space.js";
import { listWithoutTables, WITHOUT_TABLES } from "../contract/no-tables.js";
import { DatastoreRefusal } from "../contract/refusal.js";
import type { Clock } from "../key/memory.js";
import { sqliteKeys } from "../sqlite/keys.js";

/** This function makes a line that a contract test shows. */
const line = (how: string): CapabilityLine => ({ level: "store", how, evidence: "contract" });

/** The capability list of the folder adapter. */
export const FOLDER_CAPABILITIES: CapabilityList = listWithoutTables({
  "file-value": line("The folder has the bytes of each version as chunks, and an index in SQLite has the names."),
  "file-range": line("The adapter reads the chunks of the range."),
  "file-list": line("The index gives the names in their order."),
  "file-versions": line("The record of a file has its last versions, and each version has its own bytes."),
  "file-expiry": line("Each call compares the end time of a file with the clock."),
  "file-swap": line("One transaction of the index tests the version and writes. A second process waits for its end."),
  "file-grace": line("A deleted file keeps its bytes until the end of its grace time."),
  "file-feed": line("The index tells each write, also the writes of other processes after an interval. The end of a time has no change."),
});

/** The options of `folderAdapter`. */
export interface FolderAdapterOptions {
  /** The folder. It must exist. No error of the adapter has its path. */
  readonly root: string;
  /** The most bytes of one chunk on the disk. The default is 8 MiB. */
  readonly chunkBytes?: number | undefined;
  /** The clock of the time limits, in milliseconds. The default is `Date.now`. A test gives its own clock. */
  readonly now?: Clock | undefined;
}

/** The file of the index, with the two files that SQLite puts next to it. */
const INDEX_FILES = ["index.db", "index.db-wal", "index.db-shm"];

/** The time in milliseconds that a call waits for a second process with the same folder. */
const BUSY_MS = 5_000;

/** This function does some work with paths of the root, after the check of their real paths. */
function guarded<T>(root: ResolvedRoot, keys: readonly string[], work: () => Promise<T>): Promise<T> {
  // The hold stops a file procedure of this process that makes a link between the check and the work.
  return holdRoots("shared", async () => {
    for (const key of keys) {
      if (!(await realPathIsInside(root, join(root.folder, key)))) throw new DatastoreRefusal("BAD_ROWS", "A link in the folder of the store leads out of the folder");
    }
    return work();
  });
}

/** This function gives the bytes of a folder with the guard before each call. */
function guardedBytes(root: ResolvedRoot): ByteStore {
  const bytes = folderBytes(root.folder);
  return {
    label: "folder",
    get: (key) => guarded(root, [key], () => bytes.get(key)),
    // A write goes to a temporary file first.
    put: (key, own) => guarded(root, [".tmp", key], () => bytes.put(key, own)),
    has: (key) => guarded(root, [key], () => bytes.has(key)),
    delete: (key) => guarded(root, [key], () => bytes.delete(key)),
    keys: async function* (prefix) {
      yield* await guarded(root, [prefix], () => Array.fromAsync(bytes.keys(prefix)));
    },
  };
}

/** This function makes a bucket that refuses each name that leaves the folder as a path. */
function guardedNames({ folder }: ResolvedRoot, container: string, bucket: StoreBucket): StoreBucket {
  const checked = (name: string): string => (isInside(folder, resolve(folder, name)) ? name : refuseEntry(container, name, "the name of the file leaves the folder"));
  return {
    ...bucket,
    get: async (name, options) => bucket.get(checked(name), options),
    put: async (name, source, options) => bucket.put(checked(name), source, options),
  };
}

/**
 * This function makes an adapter of a folder.
 *
 * @throws DatastoreRefusal when a link at the place of the index leads out of the folder
 */
export async function folderAdapter({ root: folder, chunkBytes, now = Date.now }: FolderAdapterOptions): Promise<StoreAdapter> {
  const root = await resolveRoot(folder, "the folder adapter");
  const bytes = guardedBytes(root);
  const db = await guarded(root, INDEX_FILES, async () => openDatabase(join(root.folder, INDEX_FILES[0]!), { busyTimeoutMs: BUSY_MS }));
  const index = sqliteKeys(db, { now });
  /** This function gives the bytes of the files of a container. The byte store removes files only, so a drop removes the empty folders too. */
  const filesOf = (place: string): FileBytes => {
    const files = blobFileBytes(bytes, place, { chunkBytes });
    return {
      ...files,
      drop: async (version) => {
        await files.drop(version);
        await guarded(root, [`${place}/${version}`], () => rm(join(root.folder, place, version), { recursive: true, force: true }));
      },
    };
  };
  return {
    ...WITHOUT_TABLES,
    system: "folder",
    capabilities: FOLDER_CAPABILITIES,
    bucket: ({ id }) => guardedNames(root, id, bucketFamily(index.records(id), filesOf(`files/${id}`), now)),
    close: async () => {
      index.close();
      if (db.isOpen) db.close();
    },
  };
}
