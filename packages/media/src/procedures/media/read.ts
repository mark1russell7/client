/**
 * media.read procedure
 *
 * This procedure gives a range of the bytes of a complete file, at most 4 MiB in one call.
 */

import { encodeBase64 } from "@mark1russell7/text/base64";
import type { ReadableMediaStore } from "../../media-store.js";
import type { MediaReadInput, MediaReadOutput } from "../../types.js";

/**
 * This function reads a range of a complete file. Without `length`, it gives the bytes to the end, at most 4 MiB. A
 * client reads a large file in many calls. A file that is not complete, an unknown id or a range past the end gives
 * a `MediaStoreError`. The read needs no owner token: the host guards `media.read`, for example with the access rules
 * of its documents.
 */
export async function mediaRead(input: MediaReadInput, store: Pick<ReadableMediaStore, "read">): Promise<MediaReadOutput> {
  const result = await store.read(input.id, input.offset, input.length);
  return { id: result.id, size: result.size, offset: result.offset, base64: encodeBase64(result.bytes) };
}
