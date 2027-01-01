/**
 * The refs and the records of the media store that the copy of the store reads too: the documents and the complete files.
 * The package does not export this file.
 */

import type { BlobStore, ChunkRef, StoredBytes } from "@mark1russell7/backup";
import { isRecord } from "@mark1russell7/optional/read";
import { KeyedLock } from "@procedures/fs/files";
import { isMediaId } from "./document.js";
import { utf8Bytes, utf8Text } from "./web.js";

/** The prefix of the refs of the documents. */
export const DOC_PREFIX = "media/docs/";
/** The prefix of the refs of the complete files. */
export const FILE_PREFIX = "media/files/";

export const docRef = (name: string): string => `${DOC_PREFIX}${name}`;
export const fileRef = (id: string): string => `${FILE_PREFIX}${id}`;

/** The locks of each blob store, so two media stores on one blob store in one process share their locks. */
const LOCKS = new WeakMap<BlobStore, KeyedLock>();

/** This function gives the lock of a blob store. The key of a file is its id, and the key of a document is `doc/<name>`. */
export function lockOf(blobs: BlobStore): KeyedLock {
  let lock = LOCKS.get(blobs);
  if (lock === undefined) {
    lock = new KeyedLock();
    LOCKS.set(blobs, lock);
  }
  return lock;
}

export function jsonBytes(value: unknown): Uint8Array {
  return utf8Bytes(JSON.stringify(value));
}

export function parseJson(bytes: Uint8Array): unknown {
  return JSON.parse(utf8Text(bytes)) as unknown;
}

const isCount = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;
const isChunk = (value: unknown): value is ChunkRef => isRecord(value) && isMediaId(value["id"]) && isCount(value["size"]);

/** This function gives the record of a complete file, or `undefined` for a value that is not the record of this file. */
export function storedBytesOf(value: unknown, id: string): StoredBytes | undefined {
  if (!isRecord(value) || value["id"] !== id || !isCount(value["size"])) return undefined;
  const chunks: unknown = value["chunks"];
  if (!Array.isArray(chunks) || !chunks.every(isChunk)) return undefined;
  const size = chunks.reduce((sum, chunk) => sum + chunk.size, 0);
  return size === value["size"] ? { id, size, chunks } : undefined;
}

/** This function gives the record of a file, or the state of a record that is not there or not correct. */
export async function readStoredBytes(blobs: BlobStore, id: string): Promise<StoredBytes | "missing" | "bad"> {
  const bytes = await blobs.refs.get(fileRef(id));
  if (bytes === undefined) return "missing";
  try {
    return storedBytesOf(parseJson(bytes), id) ?? "bad";
  } catch {
    // The bytes are not UTF-8 or not JSON. An error of the store itself came from the read above.
    return "bad";
  }
}

/** This function writes the record of a complete file. The caller wrote each chunk before it. */
export async function writeStoredBytes(blobs: BlobStore, record: StoredBytes): Promise<void> {
  const chunks: ChunkRef[] = record.chunks.map((chunk) => ({ id: chunk.id, size: chunk.size }));
  await blobs.refs.put(fileRef(record.id), jsonBytes({ id: record.id, size: record.size, chunks }));
}
