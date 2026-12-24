/**
 * media.chunk procedure
 *
 * This procedure keeps the bytes of one file at an offset. After the last byte, it checks the SHA-256 of the file.
 */

import { decodeBase64 } from "@mark1russell7/text/base64";
import type { MediaStore } from "../../media-store.js";
import type { MediaChunkInput, MediaChunkOutput } from "../../types.js";

/**
 * This function keeps one chunk of a file. After a cut, the client sends only the ranges that the store does not
 * have (`media.status` gives them). A chunk that the store has changes nothing. A wrong SHA-256 after the last byte
 * refuses the file, and the store drops the bytes of the upload of that owner. The chunk goes with the owner token of
 * the document. A wrong token gives `NOT_OWNER`.
 */
export async function mediaChunk(input: MediaChunkInput, store: MediaStore): Promise<MediaChunkOutput> {
  const bytes = decodeBase64(input.base64);
  if (bytes === undefined) throw new RangeError("The field base64 is not the canonical base64 text of the bytes (RFC 4648, with padding)");
  const result = await store.putChunk(input.id, input.offset, bytes, input.token);
  return { id: result.id, size: result.size, state: result.state, received: result.received, ranges: result.ranges.map(({ start, end }) => ({ start, end })) };
}
