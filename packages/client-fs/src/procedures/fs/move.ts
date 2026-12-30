/**
 * move procedure
 *
 * Move or rename file/directory
 */

import { lstat, rename } from "node:fs/promises";
import type { MoveInput, MoveOutput } from "../../types.js";
import { endAtStop, throwIfStopped, type StopContext } from "../../stop.js";
import { codeOf, failWithout, moveBack, pathNextTo, place, refuseDestination, refuseNested, removeReplaced } from "./place.js";
import { copyTree, isSameEntry } from "./tree.js";

/** The path of the procedure, for its errors. */
const MOVE = ["fs", "move"];

/**
 * This function takes the source of a complete copy away from its name, and gives its new path. So a
 * delete that fails leaves no half source, which a second call could move over the whole copy.
 *
 * Some file systems do not rename a folder (a lower layer of an overlay). Then the function gives the
 * path of the source, and the delete starts there.
 */
async function takeAway(src: string): Promise<string> {
  const away = pathNextTo(src);
  try {
    await rename(src, away);
    return away;
  } catch (error) {
    if (codeOf(error) === "EXDEV") return src;
    throw error;
  }
}

/**
 * This function moves an entry to another disk: a copy and then a delete. The source keeps its name until
 * the whole copy has its name, so a process that stops at once leaves one of them whole. The function
 * gives the paths of the entries to remove.
 */
async function moveAcross(src: string, dest: string, overwrite: boolean, signal: AbortSignal | undefined): Promise<Array<string | undefined>> {
  const part = pathNextTo(dest);
  try {
    await copyTree(src, part, { signal, procedure: MOVE });
    throwIfStopped(signal, MOVE);
    const old = await place(part, dest, overwrite, MOVE, true);
    try {
      return [old, await takeAway(src)];
    } catch (error) {
      // The system does not let the source go, so the destination gets its old state
      await moveBack(dest, part, error);
      if (old !== undefined) await moveBack(old, dest, error);
      throw error;
    }
  } catch (error) {
    return failWithout(part, error);
  }
}

/**
 * This function moves a file, a symlink or a folder. The result is the same on one disk and between two
 * disks: a symlink keeps its target, and each entry keeps its times and its mode.
 *
 * - Without `overwrite`, an existing destination is an error with the code `EEXIST`, also when it comes
 *   during the move. With `overwrite`, the source replaces it as a whole (`place.ts`).
 * - After a failure or a stop, the source and the destination are as they were.
 * - After the abort of the signal, the function starts no move.
 */
export async function moveEntry(input: MoveInput, signal?: AbortSignal): Promise<MoveOutput> {
  const { src, dest, overwrite } = input;

  const source = await lstat(src);
  const there = await refuseDestination(source.isDirectory(), dest, overwrite, MOVE);
  throwIfStopped(signal, MOVE);
  if (there !== undefined && isSameEntry(source, there)) {
    // One entry with two names, for example on a disk that ignores the case of the letters
    await rename(src, dest);
    return { src, dest };
  }
  if (source.isDirectory()) await refuseNested(src, dest);

  throwIfStopped(signal, MOVE);
  let rest: Array<string | undefined>;
  try {
    // A folder of another disk: the rename cannot work, so it does not touch the old folder
    const across = there?.isDirectory() === true && there.dev !== source.dev;
    rest = across ? await moveAcross(src, dest, overwrite, signal) : [await place(src, dest, overwrite, MOVE)];
  } catch (error) {
    if (codeOf(error) !== "EXDEV") throw error;
    rest = await moveAcross(src, dest, overwrite, signal);
  }
  await removeReplaced(rest, MOVE);
  return { src, dest };
}

/**
 * Move or rename file/directory
 */
export function move(input: MoveInput, ctx?: StopContext): Promise<MoveOutput> {
  return endAtStop(ctx?.signal, MOVE, () => moveEntry(input, ctx?.signal));
}
