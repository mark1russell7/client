/**
 * The parts of the local models that read the browser: the private file store of the origin (OPFS) and the facts of the connection.
 *
 * - The types here are the parts of the browser objects that the functions use, so the package needs no DOM types.
 * - Each function takes the browser object as a parameter, with the object of the page as the default. A test gives a fake object.
 */
import { LocalModelError } from "./errors.js";
import type { ConnectionFacts } from "./fetch-step.js";
import type { FileStore } from "./keep.js";

/** The part of a `FileSystemWritableFileStream` that the store uses. */
export interface WritableLike {
  write(chunk: Uint8Array): Promise<void>;
  close(): Promise<void>;
  abort(): Promise<void>;
}

/** The part of a `FileSystemFileHandle` that the store uses. */
export interface FileHandleLike {
  getFile(): Promise<Blob>;
  createWritable(): Promise<WritableLike>;
}

/** The part of a `FileSystemDirectoryHandle` that the store uses. */
export interface DirectoryLike {
  getFileHandle(name: string, options?: { create?: boolean }): Promise<FileHandleLike>;
  removeEntry(name: string): Promise<void>;
  keys(): AsyncIterable<string>;
}

/** The part of a `StorageManager` that the store uses. */
export interface StorageLike {
  getDirectory(): Promise<DirectoryLike>;
  persist?(): Promise<boolean>;
}

/** The part of a `NetworkInformation` that the functions use. Only some browsers have it. */
export interface ConnectionLike {
  readonly type?: string | undefined;
  readonly saveData?: boolean | undefined;
  addEventListener?(type: "change", listener: () => void): void;
  removeEventListener?(type: "change", listener: () => void): void;
}

/** The part of a `Navigator` that the functions use. */
export interface NavigatorLike {
  readonly onLine?: boolean | undefined;
  readonly storage?: Partial<StorageLike> | undefined;
  readonly connection?: ConnectionLike | undefined;
}

/** The part of the `window` of a page that `watchConnection` uses: the events `online` and `offline`. */
export interface WindowLike {
  addEventListener(type: "online" | "offline", listener: () => void): void;
  removeEventListener(type: "online" | "offline", listener: () => void): void;
}

/** This function gives the navigator of the page, or undefined in a host with no navigator. */
export function pageNavigator(): NavigatorLike | undefined {
  return (globalThis as unknown as { readonly navigator?: NavigatorLike }).navigator;
}

/** This function gives the window of the page, or undefined in a host with no events `online` and `offline`. */
export function pageWindow(): WindowLike | undefined {
  const page = globalThis as unknown as Partial<WindowLike>;
  return typeof page.addEventListener === "function" && typeof page.removeEventListener === "function" ? (page as WindowLike) : undefined;
}

/** This function tells if the browser has the private file store of the origin. */
export function hasFileStore(navigator: NavigatorLike | undefined = pageNavigator()): boolean {
  return typeof navigator?.storage?.getDirectory === "function";
}

/**
 * This function gives the store of the page: the private file store of the origin.
 *
 * @throws LocalModelError `NO_FILE_STORE` when the browser has no such store.
 */
export function pageStore(navigator: NavigatorLike | undefined = pageNavigator()): FileStore {
  const storage = navigator?.storage;
  if (typeof storage?.getDirectory !== "function") throw new LocalModelError("NO_FILE_STORE", "This browser cannot keep a file for the page.");
  return originStore(storage as StorageLike);
}

/**
 * This function gives the store in the private file store of the origin (OPFS). A new copy asks the browser to keep the store when the disk is low.
 * A write goes to a new copy of the file. The browser replaces the old copy only at `close`, so a stop in the middle keeps no part of a file.
 */
export function originStore(storage: StorageLike): FileStore {
  const folder = (): Promise<DirectoryLike> => storage.getDirectory();
  return {
    read: async (kept) => {
      try {
        const file = await (await (await folder()).getFileHandle(kept.file)).getFile();
        return kept.bytes === undefined || file.size === kept.bytes ? file : undefined;
      } catch {
        return undefined;
      }
    },
    open: async (kept) => {
      await storage.persist?.().catch(() => false);
      const writable = await (await (await folder()).getFileHandle(kept.file, { create: true })).createWritable();
      return {
        write: (chunk) => writable.write(chunk),
        close: () => writable.close(),
        abort: () => writable.abort(),
      };
    },
    remove: async (kept) => {
      await (await folder()).removeEntry(kept.file).catch(() => undefined);
    },
    names: async () => {
      const names: string[] = [];
      for await (const name of (await folder()).keys()) names.push(name);
      return names;
    },
  };
}

/** This function gives the facts of the connection of the browser. A field that the browser does not give is absent. */
export function connectionOf(navigator: NavigatorLike | undefined = pageNavigator()): ConnectionFacts {
  const connection = navigator?.connection;
  return {
    ...(navigator?.onLine === undefined ? {} : { online: navigator.onLine }),
    ...(connection?.type === undefined ? {} : { type: connection.type }),
    ...(connection?.saveData === undefined ? {} : { saveData: connection.saveData }),
  };
}

/**
 * This function calls `onChange` with the new facts at each change of the connection: a new network type, or the browser goes online or offline.
 *
 * @returns the function that stops the watch.
 */
export function watchConnection(
  onChange: (facts: ConnectionFacts) => void,
  navigator: NavigatorLike | undefined = pageNavigator(),
  page: WindowLike | undefined = pageWindow(),
): () => void {
  const listener = (): void => onChange(connectionOf(navigator));
  navigator?.connection?.addEventListener?.("change", listener);
  page?.addEventListener("online", listener);
  page?.addEventListener("offline", listener);
  return () => {
    navigator?.connection?.removeEventListener?.("change", listener);
    page?.removeEventListener("online", listener);
    page?.removeEventListener("offline", listener);
  };
}
