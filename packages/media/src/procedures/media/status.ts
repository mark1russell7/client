/**
 * media.status procedure
 *
 * This procedure gives a stored media document with the state of each file in the store.
 */

import type { MediaStore } from "../../media-store.js";
import type { MediaStatusInput, MediaStatusOutput } from "../../types.js";

/**
 * This function gives the document with the state of each file from the store: `pending`, `partial`, `complete`,
 * `embedded` or `linked`. It gives the ranges of the bytes of each file too, so a client continues after a cut. A
 * document with an owner needs its token. A wrong token and an unknown name give the same `NOT_OWNER`.
 */
export async function mediaStatus(input: MediaStatusInput, store: MediaStore): Promise<MediaStatusOutput> {
  const result = await store.status(input.name, input.token);
  return {
    name: result.name,
    document: result.document,
    files: result.files.map((file) => ({ ...file, ranges: file.ranges.map(({ start, end }) => ({ start, end })) })),
    missing: [...result.missing],
  };
}
