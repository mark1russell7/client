/**
 * media.put procedure
 *
 * This procedure keeps a media document at once, and gives the ids of the files that the store does not have.
 */

import type { MediaStore } from "../../media-store.js";
import type { MediaPutInput, MediaPutOutput } from "../../types.js";

/**
 * This function checks the document and keeps it under its name. The answer has the ids of the files whose bytes the
 * store does not have, and the owner token. The client sends each file with `media.chunk` and the token. A document
 * with an owner needs its token, so another caller cannot replace it. With `keep`, a document of the store stays.
 */
export async function mediaPut(input: MediaPutInput, store: MediaStore): Promise<MediaPutOutput> {
  const result = await (input.keep === true ? store.putDocument(input.name, input.document, input.token, { keep: true }) : store.putDocument(input.name, input.document, input.token));
  return result.token === undefined ? { name: result.name, missing: [...result.missing] } : { name: result.name, missing: [...result.missing], token: result.token };
}
