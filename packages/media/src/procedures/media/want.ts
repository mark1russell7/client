/**
 * media.want procedure
 *
 * This procedure gives the ids of the files of a stored media document that the store does not have.
 */

import type { MediaStore } from "../../media-store.js";
import type { MediaWantInput, MediaWantOutput } from "../../types.js";

/** This function gives the ids of the files of the document whose bytes the store does not have, in sorted order. */
export async function mediaWant(input: MediaWantInput, store: MediaStore): Promise<MediaWantOutput> {
  const result = await store.status(input.name);
  return { name: result.name, missing: [...result.missing] };
}
