/** The bridge from an upload to a file. It has no import of Node.js, so the module of the procedures can use it. */

import type { ReadableMediaStore } from "@procedures/media";

/** The part of a media store that gives the bytes of its files. */
export type MediaReader = Pick<ReadableMediaStore, "read">;

/**
 * This function gives the bytes of a complete file of a media store as chunks, for `put` of a bucket. A client sends the
 * file with `uploadMedia` of `@procedures/media/upload`, which continues after a cut. Then the host puts it in a bucket:
 *
 * ```ts
 * await bucket.put("photos/fern.jpg", fileFromMedia(media, id), { type: "image/jpeg" });
 * ```
 *
 * @throws MediaStoreError when the media store does not have all bytes of the file
 */
export async function* fileFromMedia(media: MediaReader, id: string): AsyncIterable<Uint8Array> {
  for (let at = 0, size = 1; at < size; ) {
    const part = await media.read(id, at);
    size = part.size;
    at += part.bytes.byteLength;
    yield part.bytes;
  }
}
