/**
 * copy procedure
 *
 * Copy file or directory
 */

import { lstat, mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { isInside } from "@mark1russell7/files";
import type * as z from "zod";
import { COPY_DEFAULTS, withDefaults } from "../../defaults.js";
import type { CopyInput, CopyInputSchema, CopyOutput } from "../../types.js";
import { endAtStop, throwIfStopped, type StopContext } from "../../stop.js";
import { refuseSpecialFile } from "./open-file.js";
import { failWithout, pathNextTo, place, refuseDestination, refuseNested, removeEmpty, removeReplaced } from "./place.js";
import { copyTree, isSameEntry } from "./tree.js";

/** The path of the procedure, for its errors. */
const COPY = ["fs", "copy"];

/** This function removes the empty folders that a failed copy made above its destination: from `folder` up to `first`. */
async function removeMade(folder: string, first: string | undefined, failure: unknown): Promise<void> {
  if (first === undefined) return;
  let current = folder;
  // Another call can use a folder, and then it stays
  while (isInside(first, current) && (await removeEmpty(current, true, failure))) current = dirname(current);
}

/**
 * This function copies a file, a symlink or a folder.
 *
 * - The copy is the same tree: a symlink keeps its target, and each entry keeps its times and its mode.
 * - The copy grows next to the destination and gets its name at the end. After a failure or a stop,
 *   the destination is as it was.
 * - Without `overwrite`, an existing destination is an error with the code `EEXIST`, also when it comes
 *   during the copy.
 * - With `overwrite`, the copy replaces the destination as a whole (`place.ts`).
 */
export async function copyEntry(input: CopyInput, signal?: AbortSignal): Promise<CopyOutput> {
  const { src, dest, recursive, overwrite } = input;

  const source = await lstat(src);
  // A device can have no end, and the open of a pipe waits for its other side. A link to them stays a link.
  if (!source.isSymbolicLink()) refuseSpecialFile(source, src, COPY);
  const folder = source.isDirectory();
  if (folder && !recursive) throw Object.assign(new Error(`${src} is a folder. Set recursive to copy it.`), { code: "EISDIR", path: src });

  const there = await refuseDestination(folder, dest, overwrite, COPY);
  if (there !== undefined && (await isSameEntry(src, dest))) {
    throw Object.assign(new Error(`The source and the destination are the same entry: ${dest}`), { code: "EINVAL", path: dest });
  }
  if (folder) await refuseNested(src, dest);

  throwIfStopped(signal, COPY);
  const above = dirname(resolve(dest));
  const made = recursive ? await mkdir(above, { recursive: true }) : undefined;
  const part = pathNextTo(dest);
  let old: string | undefined;
  try {
    await copyTree(src, part, { signal, procedure: COPY });
    throwIfStopped(signal, COPY);
    old = await place(part, dest, overwrite, COPY);
  } catch (error) {
    return await failWithout(part, error).finally(() => removeMade(above, made, error));
  }
  await removeReplaced([old], COPY);
  return { src, dest };
}

/**
 * Copy file or directory
 */
export function copy(input: z.input<typeof CopyInputSchema>, ctx?: StopContext): Promise<CopyOutput> {
  return endAtStop(ctx?.signal, COPY, () => copyEntry(withDefaults<CopyInput, keyof typeof COPY_DEFAULTS>(COPY_DEFAULTS, input), ctx?.signal));
}
