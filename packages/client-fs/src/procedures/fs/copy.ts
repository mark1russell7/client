/**
 * copy procedure
 *
 * Copy file or directory
 */

import type { Stats } from "node:fs";
import { lstat, mkdir, rmdir, stat } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { isInside } from "@mark1russell7/files";
import type { CopyInput, CopyOutput } from "../../types.js";
import { isMissing } from "../../link-target.js";
import { endAtStop, throwIfStopped, type StopContext } from "../../stop.js";
import { refuseSpecialFile } from "./open-file.js";
import { failWithout, pathNextTo, place, refuseDestination, refuseNested, removeReplaced } from "./place.js";
import { copyTree, isSameEntry } from "./tree.js";

/** The path of the procedure, for its errors. */
const COPY = ["fs", "copy"];

/** This function gives the stats of the file that a path leads to, or undefined when the path leads to nothing. */
async function targetOf(path: string): Promise<Stats | undefined> {
  try {
    return await stat(path);
  } catch (error) {
    if (isMissing(error)) return undefined;
    throw error;
  }
}

/** This function removes the empty folders that the copy made above its destination: from `folder` up to `first`. */
async function removeMade(folder: string, first: string | undefined): Promise<void> {
  if (first === undefined) return;
  try {
    for (let current = folder; isInside(first, current); current = dirname(current)) await rmdir(current);
  } catch {
    // Another call uses the folder, so it stays
  }
}

/**
 * This function copies a file, a symlink or a folder.
 *
 * - The copy is the same tree: a symlink keeps its target, and each entry keeps its times and its mode.
 * - The copy grows next to the destination and gets its name at the end. After a failure or a stop,
 *   the destination is as it was.
 * - Without `overwrite`, an existing destination is an error with the code `EEXIST`, also when it comes
 *   during the copy.
 * - With `overwrite`, the copy replaces the destination as a whole (`place.ts`). With `merge` too, the
 *   entries that are only in the old folder stay.
 */
export async function copyEntry(input: CopyInput, signal?: AbortSignal): Promise<CopyOutput> {
  const { src, dest, recursive, overwrite, merge } = input;

  const source = await lstat(src);
  // A device can have no end, and the open of a pipe waits for its other side
  const target = source.isSymbolicLink() ? await targetOf(src) : source;
  if (target !== undefined) refuseSpecialFile(target, src, COPY);
  const folder = source.isDirectory();
  if (folder && !recursive) throw Object.assign(new Error(`${src} is a folder. Set recursive to copy it.`), { code: "EISDIR", path: src });

  const there = await refuseDestination(folder, dest, overwrite);
  // A pipe or a device at the destination stays, also behind a symlink
  const replaced = there?.isDirectory() === false ? await targetOf(dest) : undefined;
  if (replaced !== undefined) refuseSpecialFile(replaced, dest, COPY);
  if (there !== undefined && isSameEntry(source, there)) {
    throw Object.assign(new Error(`The source and the destination are the same entry: ${dest}`), { code: "EINVAL", path: dest });
  }
  if (folder) await refuseNested(src, dest);

  throwIfStopped(signal, COPY);
  const above = dirname(resolve(dest));
  const made = recursive ? await mkdir(above, { recursive: true }) : undefined;
  const part = pathNextTo(dest);
  let old: string | undefined;
  try {
    await copyTree(src, part, { signal, procedure: COPY }, merge === true && there !== undefined ? dest : undefined);
    throwIfStopped(signal, COPY);
    old = await place(part, dest, overwrite);
  } catch (error) {
    return await failWithout(part, error).finally(() => removeMade(above, made));
  }
  await removeReplaced([old], COPY);
  return { src, dest };
}

/**
 * Copy file or directory
 */
export function copy(input: CopyInput, ctx?: StopContext): Promise<CopyOutput> {
  return endAtStop(ctx?.signal, COPY, () => copyEntry(input, ctx?.signal));
}
