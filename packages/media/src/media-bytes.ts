/**
 * The reads of all the bytes of a file, over the interface of a media store.
 *
 * This file has no import of a platform, so the module stays a browser entry.
 */

import { decodeBase64 } from "@mark1russell7/text/base64";
import type { MediaDocument } from "./document.js";
import { MAX_READ_BYTES, MediaStoreError, type MediaReadResult, type ReadableMediaStore } from "./media-store.js";

/** This function gives the bytes of a complete file in parts of at most `MAX_READ_BYTES`. An error of the store goes to the caller. */
export async function* readAllMedia(store: Pick<ReadableMediaStore, "read">, id: string): AsyncGenerator<Uint8Array, void, undefined> {
  let offset = 0;
  for (;;) {
    const { size, bytes } = await store.read(id, offset);
    if (bytes.length > 0) yield bytes;
    offset += bytes.length;
    if (offset >= size) return;
    if (bytes.length === 0) throw new Error(`The store gave no byte at ${offset} of ${size}`);
  }
}

/**
 * This function gives a range of the bytes of one file of a media document, as `read` of the store does. The bytes of an
 * `embedded` file come from the document, and the bytes of each other file come from the store.
 *
 * A file that the document does not name throws a `MediaStoreError` with the code `NO_FILE`. A `linked` file does too, because
 * its bytes are at its URL. A range that is not in the file gives `BAD_RANGE`.
 */
export async function readMediaFile(store: Pick<ReadableMediaStore, "read">, document: MediaDocument, id: string, offset = 0, length?: number): Promise<MediaReadResult> {
  const entry = Object.hasOwn(document.$media, id) ? document.$media[id] : undefined;
  if (entry === undefined || entry.state === "linked") throw new MediaStoreError("NO_FILE", `The document has no bytes of the file ${id}`);
  if (entry.state !== "embedded") return store.read(id, offset, length);
  const bytes = decodeBase64(entry.base64);
  if (bytes === undefined) throw new MediaStoreError("BAD_DOCUMENT", `The base64 text of the file ${id} is not canonical`);
  const most = Math.min(bytes.length - offset, MAX_READ_BYTES);
  const count = length ?? most;
  if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(count) || count < 0 || count > most) {
    throw new MediaStoreError("BAD_RANGE", `The range of ${String(length)} bytes from ${offset} is not in the file ${id} of ${bytes.length} bytes`);
  }
  return { id, size: bytes.length, offset, bytes: bytes.slice(offset, offset + count) };
}
