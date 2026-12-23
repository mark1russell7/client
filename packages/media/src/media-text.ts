/**
 * The text of a stored file: the read of the bytes from the store, and the call of the text reader of the host.
 *
 * This file has no import of a platform, so the module stays a browser entry. The entry `./text` has the reader for Node.js.
 */

import { MAX_READ_BYTES, type ReadableMediaStore } from "./media-store.js";

/** The text of a file. `none` tells that the file has no text to read, and `failed` tells that its read failed. */
export type FileText =
  | { readonly state: "ready"; readonly text: string; readonly cut: boolean }
  | { readonly state: "none" | "failed"; readonly why: string };

/** A text reader: a function that gives the text of a file from its name and its bytes. It does not throw. */
export type FileTextRead = (name: string, bytes: Uint8Array) => Promise<FileText>;

/** The most bytes of a file that `media.text` reads, when the host gives no limit: 64 MiB. */
export const MAX_TEXT_FILE_BYTES: number = 64 * 1024 * 1024;

/** The text reader of a host, with its limit. */
export interface MediaTexts {
  /** The reader, for example `fileTextReader()` of the entry `./text`. */
  readonly read: FileTextRead;
  /** The most bytes of a file. A larger file gives the state `none`, and the store gives none of its bytes. The default is 64 MiB. */
  readonly maxBytes?: number | undefined;
}

/**
 * This function gives the text of a complete file of the store. It reads the bytes in parts of at most 4 MiB. An error of
 * the store goes to the caller.
 */
export async function storedText(store: Pick<ReadableMediaStore, "read">, texts: MediaTexts, id: string, name: string): Promise<{ readonly size: number; readonly text: FileText }> {
  const { size } = await store.read(id, 0, 0);
  const most = texts.maxBytes ?? MAX_TEXT_FILE_BYTES;
  if (size > most) return { size, text: { state: "none", why: `the file has more than ${most} bytes` } };
  const bytes = new Uint8Array(size);
  for (let offset = 0; offset < size; ) {
    const part = await store.read(id, offset, Math.min(MAX_READ_BYTES, size - offset));
    if (part.bytes.length === 0) throw new Error(`The store gave no byte at ${offset} of ${size}`);
    bytes.set(part.bytes, offset);
    offset += part.bytes.length;
  }
  return { size, text: await texts.read(name, bytes) };
}
