/**
 * media.put procedure
 *
 * This procedure keeps a media document at once, and gives the ids of the files that the store does not have.
 */

import type { MediaStore } from "../../media-store.js";
import type { MediaPutInput, MediaPutOutput } from "../../types.js";

/**
 * This function checks the document and keeps it under its name. The answer has the ids of the files whose bytes the
 * store does not have. The client sends each of them with `media.chunk`.
 */
export async function mediaPut(input: MediaPutInput, store: MediaStore): Promise<MediaPutOutput> {
  const result = await store.putDocument(input.name, input.document);
  return { name: result.name, missing: [...result.missing] };
}
