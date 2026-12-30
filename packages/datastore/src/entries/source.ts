/** The documents, the keys and the files of a container in one form. */

import type { ContainerRecord, Shape } from "../catalog/shapes.js";
import type { FileInfo } from "../contract/bucket.js";
import type { Datastore } from "../contract/datastore.js";
import type { DocumentValue } from "../contract/documents.js";

/** The shapes whose entries have one form here. */
export type EntryShape = Extract<Shape, "document" | "key" | "file">;

/** The word of one entry of each shape, for a person. */
export const ENTRY_WORDS: Readonly<Record<EntryShape, string>> = { document: "document", key: "key", file: "file" };

/** This function tells if the entries of a shape have the one form. */
export const isEntryShape = (shape: Shape): shape is EntryShape => Object.hasOwn(ENTRY_WORDS, shape);

/** One entry of a page. The values have the stored names of the fields. */
export interface StoreEntry {
  readonly id: string;
  readonly version: string;
  /** The value of a document or of a key. */
  readonly value?: unknown;
  /** The media type of a file. */
  readonly type?: string;
  /** The count of the bytes of a file. A page has no bytes. */
  readonly size?: number;
}

/** What a write of one entry gives to the store. A file with no bytes or no type keeps the ones that it has, and it always keeps its metadata. */
export interface EntryWrite {
  readonly value?: unknown;
  readonly bytes?: Uint8Array;
  readonly type?: string;
  /** The time limit in seconds. With no limit, the entry gets the limit of its container. */
  readonly seconds?: number;
  /** The version of the current entry, or `null` for a new entry. */
  readonly expectedVersion: string | null;
}

/** The page of a read. The field `after` is the id of the last entry of the page before. */
export interface EntryPage {
  readonly prefix?: string;
  readonly after?: string;
  readonly limit: number;
}

/** The reads and the writes of one container, in one form for each shape. */
export interface EntrySource {
  readonly page: (page: EntryPage) => Promise<readonly StoreEntry[]>;
  /** This function gives the current entry of an id. It reads no bytes of a file. */
  readonly current: (id: string) => Promise<Pick<StoreEntry, "version" | "value"> | undefined>;
  readonly set: (id: string, entry: EntryWrite) => Promise<void>;
  readonly delete: (id: string, expectedVersion: string) => Promise<boolean>;
}

/** The part of an open datastore that the entries need. With no `observed`, a save and a delete have no operation of their own in the telemetry. */
export type EntryStore = Pick<Datastore, "bucket" | "documents" | "keySpace"> & Partial<Pick<Datastore, "observed">>;

/** This function gives the entries of a container of an open datastore in one form. */
export function entrySource(store: EntryStore, { id, shape }: Pick<ContainerRecord, "id"> & { readonly shape: EntryShape }): EntrySource {
  const limitOf = ({ expectedVersion, seconds }: EntryWrite): { readonly expectedVersion: string | null; readonly seconds?: number } => ({ expectedVersion, ...(seconds === undefined ? {} : { seconds }) });
  if (shape === "file") {
    const files = store.bucket(id);
    // A list of one name reads no bytes. The name itself is the first name that starts with it.
    const infoOf = async (name: string): Promise<FileInfo | undefined> => (await files.list({ prefix: name, limit: 1 })).find((one) => one.name === name);
    return {
      page: async (page) => (await files.list(page)).map(({ name, version, type, size }) => ({ id: name, version, type, size })),
      current: async (name) => {
        const info = await infoOf(name);
        return info === undefined ? undefined : { version: info.version };
      },
      set: async (name, entry) => {
        const { bytes, type } = entry;
        const old = bytes === undefined ? await files.get(name) : undefined;
        const info = old?.info ?? (entry.expectedVersion === null ? undefined : await infoOf(name));
        // A put replaces the metadata, and no part of an entry shows it. So a write gives it again.
        const metadata = info?.metadata === undefined ? {} : { metadata: info.metadata };
        await files.put(name, bytes ?? old?.bytes ?? new Uint8Array(), { type: type ?? info?.type ?? "application/octet-stream", ...metadata, ...limitOf(entry) });
      },
      delete: (name, expectedVersion) => files.delete(name, { expectedVersion }),
    };
  }
  if (shape === "key") {
    const keys = store.keySpace(id);
    return {
      page: async (page) => (await keys.entries(page)).map(({ key, value, version }) => ({ id: key, version, value })),
      current: (key) => keys.get(key),
      set: (key, entry) => keys.set(key, entry.value, limitOf(entry)),
      delete: (key, expectedVersion) => keys.delete(key, { expectedVersion }),
    };
  }
  const documents = store.documents(id);
  return {
    page: async (page) => (await documents.list(page)).map(({ id: name, value, version }) => ({ id: name, version, value })),
    current: (name) => documents.get(name),
    set: (name, entry) => documents.set(name, entry.value as DocumentValue, limitOf(entry)),
    delete: (name, expectedVersion) => documents.delete(name, { expectedVersion }),
  };
}
