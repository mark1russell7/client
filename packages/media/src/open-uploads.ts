/**
 * The journal of the open uploads of a device. A record has all that a new page uses to go on with an upload that did
 * not end. The interface has no platform. `memoryUploadJournal()` is for a test and for a browser with no IndexedDB.
 *
 * A record has the owner token of its document. The token gives the right to change the document, so the journal is
 * as secret as the session of the person. A host removes the records at a sign-out with `clear()`.
 */

import { isRecord } from "@mark1russell7/optional/read";
import { checkMediaDocument, isMediaId, type MediaDocument } from "./document.js";
import { isMediaName, isOwnerToken } from "./media-store.js";
import type { ByteRange } from "./ranges.js";
import { MediaUploadError, type MediaBytesOf } from "./upload.js";

/** The bytes of a file of the device: a `Blob` or a `File` of a browser or of Node.js. */
export interface MediaBlob {
  readonly size: number;
  slice(start: number, end: number): { arrayBuffer(): Promise<ArrayBuffer> };
}

/** A handle of a file of the device: the `FileSystemFileHandle` of a browser. It holds no copy of the bytes. */
export interface MediaFileHandle {
  getFile(): Promise<MediaBlob>;
}

/** The source of the bytes of one file. IndexedDB can keep both kinds. */
export type MediaFileSource = MediaBlob | MediaFileHandle;

/** One file of an open upload. */
export interface OpenMediaFile {
  /** The id of the file: its SHA-256. */
  readonly id: string;
  readonly source: MediaFileSource;
}

/** One open upload: a document whose files are not all on the store. */
export interface OpenMediaUpload {
  /** The name of the document in the store. The journal has one record for each name. */
  readonly name: string;
  /** The owner token of the document. Keep it secret. */
  readonly token: string;
  readonly document: MediaDocument;
  readonly files: readonly OpenMediaFile[];
  /** True after the store has the document. A new page then asks for the missing bytes, and does not send the document again. */
  readonly stored: boolean;
  /** The instant of the start of the upload, in milliseconds from the epoch. */
  readonly at: number;
}

/** The journal of the open uploads. */
export interface MediaUploadJournal {
  /** This function writes a record. It replaces the record with the same name. */
  put(upload: OpenMediaUpload): Promise<void>;
  /**
   * This function replaces the record with the same name and the same token. With no such record it changes nothing. Thus a
   * step of an upload does not write a record again after a sign-out removed it.
   *
   * A journal with no `update` gets a `list` and then a `put`. These are two steps, so a `clear` between them has no effect.
   */
  update?(upload: OpenMediaUpload): Promise<void>;
  /** This function gives the records, the oldest first. It gives no record that it cannot read. */
  list(): Promise<readonly OpenMediaUpload[]>;
  /** This function removes the record of a name, when its token is `token`. Thus an old upload does not remove the record of a newer one. */
  remove(name: string, token: string): Promise<void>;
  /** This function removes each record, for example at a sign-out. */
  clear(): Promise<void>;
}

const isSource = (value: unknown): value is MediaFileSource => {
  if (typeof value !== "object" || value === null) return false;
  const source = value as { readonly getFile?: unknown; readonly slice?: unknown; readonly size?: unknown };
  return typeof source.getFile === "function" || (typeof source.slice === "function" && typeof source.size === "number");
};

const isFile = (value: unknown): boolean => isRecord(value) && typeof value["id"] === "string" && isMediaId(value["id"]) && isSource(value["source"]);

/** This function tells if a value of a store is a record of an open upload. Another version of an app can write other values. */
export function isOpenMediaUpload(value: unknown): value is OpenMediaUpload {
  return (
    isRecord(value) &&
    typeof value["name"] === "string" &&
    isMediaName(value["name"]) &&
    typeof value["token"] === "string" &&
    isOwnerToken(value["token"]) &&
    typeof value["stored"] === "boolean" &&
    Number.isFinite(value["at"]) &&
    Array.isArray(value["files"]) &&
    value["files"].every(isFile) &&
    checkMediaDocument(value["document"]).tag === "ok"
  );
}

/** This function gives the readable records of a list of values, the oldest first. */
export function openUploadsOf(values: readonly unknown[]): OpenMediaUpload[] {
  return values.filter(isOpenMediaUpload).sort((a, b) => a.at - b.at || (a.name < b.name ? -1 : 1));
}

/** This function gives a journal in the memory. It ends with the page, so an upload does not go on after a reload. */
export function memoryUploadJournal(): MediaUploadJournal {
  const records = new Map<string, OpenMediaUpload>();
  return {
    put: async (upload) => void records.set(upload.name, upload),
    update: async (upload) => {
      if (records.get(upload.name)?.token === upload.token) records.set(upload.name, upload);
    },
    list: async () => openUploadsOf([...records.values()]),
    remove: async (name, token) => {
      if (records.get(name)?.token === token) records.delete(name);
    },
    clear: async () => records.clear(),
  };
}

/** This function gives the bytes of the files of an upload from their sources. It opens each source one time, at its first range. */
export function bytesOfFiles(files: readonly OpenMediaFile[]): MediaBytesOf {
  const sources = new Map(files.map(({ id, source }) => [id, source]));
  const open = new Map<string, Promise<MediaBlob>>();
  const blobOf = async (id: string): Promise<MediaBlob> => {
    const source = sources.get(id);
    if (source === undefined) throw new Error("The upload has no source of the file");
    return "getFile" in source ? source.getFile() : source;
  };
  return async (id: string, range: ByteRange): Promise<Uint8Array> => {
    try {
      let blob = open.get(id);
      if (blob === undefined) open.set(id, (blob = blobOf(id)));
      return new Uint8Array(await (await blob).slice(range.start, range.end).arrayBuffer());
    } catch (cause) {
      // The device refuses each new try too: a moved file, a changed file or a permission that ended
      throw new MediaUploadError("NO_BYTES", `The device does not give the bytes of the file ${id}`, { cause, id });
    }
  };
}
