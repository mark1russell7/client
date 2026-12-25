/**
 * The shelf of open uploads for a host with its own upload protocol: the entry `./shelf`. It operates in a browser.
 *
 * The entry `./resume` is for the procedures `media.*`: it sends the upload and goes on with it. This entry only keeps the
 * data. A host uses it when a page sends the files itself, for example with an upload in parts to a cloud store.
 *
 * - The shelf keeps each upload with its files in IndexedDB, because a page cannot open the file of an earlier page again.
 * - It keeps the ETag of each part that the cloud store has, so a new page sends only the other parts.
 * - The mark is an item of the local storage with the name of the database. A page reads it at its start, so a page with no
 *   open upload does not load this module.
 * - The page that sends an upload holds a lock of the browser. A second tab waits, and goes on only after the first page goes away.
 * - No connection stays open after an operation. Thus a sign-out in another tab can delete the database at once.
 * - The shelf is a help and not a condition. When the device has no room, the upload goes on, and a reload ends it.
 */

import { isRecord } from "@mark1russell7/optional/read";
import { noteJournalFailure } from "./telemetry.js";

/** One file of an upload on the shelf. */
export interface ShelfFile {
  readonly sha256: string;
  readonly name: string;
  readonly type: string;
  /** The bytes: a `Blob` or a `File` of the browser. */
  readonly bytes: { readonly size: number; arrayBuffer(): Promise<ArrayBuffer> };
}

/** One upload on the shelf. */
export interface ShelfUpload {
  readonly name: string;
  /** The owner token of the upload. Keep it secret. */
  readonly token: string;
  /** The data of the host, for example the message that gets the files. */
  readonly to: Readonly<Record<string, unknown>>;
  /** The instant of its start, in milliseconds from the epoch. */
  readonly at: number;
  readonly files: readonly ShelfFile[];
}

/** One part of a large file that the cloud store has. */
export interface ShelfPart {
  /** The name of the upload of the shelf. */
  readonly name: string;
  readonly sha256: string;
  readonly part: number;
  readonly etag: string;
  /** The id of the upload in parts of the store. An ETag has no value for another one. */
  readonly upload: string;
}

/** The parts of the browser that the shelf uses. A window has each part. */
export interface ShelfEnv {
  readonly indexedDB?: unknown;
  readonly localStorage?: unknown;
  readonly navigator?: unknown;
}

/** The options of `uploadShelf()`. */
export interface UploadShelfOptions {
  /** The name of the database, of the mark and of the locks. Use one name for each person on an origin. */
  readonly database: string;
  /** The browser. The default is the global scope. */
  readonly env?: ShelfEnv | undefined;
}

/** The shelf of the open uploads of one person. */
export interface UploadShelf {
  /** This function puts an upload on the shelf. It gives false when the device has no room, and for a file with no bytes to read. */
  save(upload: ShelfUpload): Promise<boolean>;
  /** This function keeps the ETag of a part. After a failure, the part goes again after a reload. */
  addPart(part: ShelfPart): Promise<void>;
  /** This function gives the names of the uploads on the shelf. */
  names(): Promise<readonly string[]>;
  /** This function gives an upload and the parts that the cloud store has. */
  get(name: string): Promise<{ readonly upload: ShelfUpload; readonly parts: readonly ShelfPart[] } | undefined>;
  /** This function takes an upload and its parts off the shelf. */
  drop(name: string): Promise<void>;
  /** This function starts `run` when no other page sends the upload, and holds the upload until `run` ends. */
  hold(name: string, run: () => Promise<void>): Promise<void>;
}

// The package compiles with no library of the DOM. These are the parts of IndexedDB, Web Locks and Web Storage that the shelf uses.

interface IdbRequest {
  readonly result: unknown;
  readonly error: unknown;
  onsuccess: (() => void) | null;
  onerror: (() => void) | null;
}

interface IdbStore {
  put(value: unknown): IdbRequest;
  get(key: unknown): IdbRequest;
  getAll(): IdbRequest;
  getAllKeys(): IdbRequest;
  delete(key: unknown): IdbRequest;
}

interface IdbDatabase {
  createObjectStore(name: string, options: { readonly keyPath: string | readonly string[] }): unknown;
  transaction(stores: readonly string[], mode: "readonly" | "readwrite"): { objectStore(name: string): IdbStore; readonly error: unknown; oncomplete: (() => void) | null; onabort: (() => void) | null };
  close(): void;
}

interface Idb {
  open(name: string, version: number): IdbRequest & { onupgradeneeded: (() => void) | null };
}

interface Locks {
  request(name: string, run: () => Promise<void>): Promise<void>;
}

interface Marks {
  setItem(name: string, value: string): void;
  removeItem(name: string): void;
}

/** This function gives the three parts of a browser, or undefined when one is absent. A browser can throw at the read of a storage. */
function partsOf(env: ShelfEnv): { readonly idb: Idb; readonly locks: Locks; readonly marks: Marks } | undefined {
  try {
    const idb = env.indexedDB as Idb | undefined;
    const locks = (env.navigator as { readonly locks?: Locks } | undefined)?.locks;
    const marks = env.localStorage as Marks | undefined;
    return idb && locks && marks ? { idb, locks, marks } : undefined;
  } catch {
    return undefined;
  }
}

/** This function tells if a value of the store is an upload. Another version of an app can write other values. */
const isUpload = (value: unknown): value is ShelfUpload =>
  isRecord(value) && typeof value["name"] === "string" && typeof value["token"] === "string" && isRecord(value["to"]) && Number.isFinite(value["at"]) && Array.isArray(value["files"]);

/**
 * This function makes the shelf of one person. It gives undefined in a browser with no IndexedDB, no local storage or no
 * Web Locks, because two tabs can then send the same upload.
 */
export function uploadShelf({ database, env = globalThis as ShelfEnv }: UploadShelfOptions): UploadShelf | undefined {
  const parts = partsOf(env);
  if (parts === undefined) return undefined;
  const { idb, locks, marks } = parts;

  /** This function runs `act` in one transaction, and gives the result of its request after the commit. */
  const using = (mode: "readonly" | "readwrite", act: (uploads: IdbStore, parts: IdbStore) => IdbRequest): Promise<unknown> =>
    new Promise((resolve, reject) => {
      const opened = idb.open(database, 1);
      opened.onupgradeneeded = () => {
        const made = opened.result as IdbDatabase;
        made.createObjectStore("uploads", { keyPath: "name" });
        made.createObjectStore("parts", { keyPath: ["name", "sha256", "part"] });
      };
      opened.onerror = () => reject(opened.error);
      opened.onsuccess = () => {
        const db = opened.result as IdbDatabase;
        const failed = (error: unknown): void => {
          db.close();
          reject(error);
        };
        try {
          const all = db.transaction(["uploads", "parts"], mode);
          const request = act(all.objectStore("uploads"), all.objectStore("parts"));
          all.oncomplete = () => {
            db.close();
            resolve(request.result);
          };
          // A full device ends the transaction with an abort.
          all.onabort = () => failed(all.error ?? new Error("The transaction did not end"));
        } catch (error) {
          failed(error);
        }
      };
    });

  return {
    async save(upload) {
      if (!upload.files.every(({ bytes }) => typeof bytes.arrayBuffer === "function")) return false;
      try {
        // The mark comes first, so an upload is not on the shelf with no mark. It comes again, because another tab can remove it at that time.
        marks.setItem(database, "1");
        await using("readwrite", (uploads) => uploads.put(upload));
        marks.setItem(database, "1");
        return true;
      } catch (error) {
        noteJournalFailure("put", error);
        return false;
      }
    },
    async addPart(part) {
      await using("readwrite", (_uploads, all) => all.put(part)).catch((error: unknown) => noteJournalFailure("part", error));
    },
    async names() {
      const names = await using("readonly", (uploads) => uploads.getAllKeys()).catch((error: unknown) => {
        noteJournalFailure("list", error);
        return undefined;
      });
      // The mark stays after a failure: the next page tries again.
      if (names !== undefined && (names as string[]).length === 0) marks.removeItem(database);
      return (names ?? []) as string[];
    },
    async get(name) {
      const upload = await using("readonly", (uploads) => uploads.get(name));
      if (!isUpload(upload)) return undefined;
      const all = (await using("readonly", (_uploads, stored) => stored.getAll())) as ShelfPart[];
      return { upload, parts: all.filter((part) => part.name === name) };
    },
    async drop(name) {
      try {
        const left = (await using("readwrite", (uploads, stored) => {
          uploads.delete(name);
          const keys = stored.getAllKeys();
          keys.onsuccess = () => {
            for (const key of keys.result as [string, string, number][]) if (key[0] === name) stored.delete(key);
          };
          return uploads.getAllKeys();
        })) as string[];
        if (left.length === 0) marks.removeItem(database);
      } catch (error) {
        // The upload stays. The host drops an upload that is too old.
        noteJournalFailure("remove", error);
      }
    },
    hold: (name, run) => locks.request(`${database}:${name}`, run),
  };
}
