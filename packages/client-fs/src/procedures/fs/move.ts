/**
 * move procedure
 *
 * Move or rename file/directory
 */

import { lstat, rename } from "node:fs/promises";
import type { MoveInput, MoveOutput } from "../../types.js";
import { endAtStop, throwIfStopped, type StopContext } from "../../stop.js";
import { codeOf, failWithout, pathNextTo, place, refuseDestination, refuseNested, moveBack, removeReplaced } from "./place.js";
import { copyTree, isSameEntry } from "./tree.js";

/** The path of the procedure, for its errors. */
const MOVE = ["fs", "move"];

/**
 * This function takes the source of a complete copy away from its name, and gives its new path. So a
 * delete that fails leaves no half source, which a second call could move over the whole copy.
 *
 * Some file systems do not rename a folder (a lower layer of an overlay). Then the function gives
 * undefined.
 */
async function takeAway(src: string): Promise<string | undefined> {
  const away = pathNextTo(src);
  try {
    await rename(src, away);
    return away;
  } catch (error) {
    if (codeOf(error) === "EXDEV") return undefined;
    throw error;
  }
}

/**
 * This function puts a folder in the place of another folder on one disk. The source first gets a name
 * next to the destination. So a move to another disk ends with `EXDEV` before it touches the old folder.
 */
async function replaceOnDisk(src: string, dest: string): Promise<string | undefined> {
  const part = pathNextTo(dest);
  await rename(src, part);
  try {
    return await place(part, dest, true);
  } catch (error) {
    await moveBack(part, src);
    throw error;
  }
}

/**
 * This function moves an entry to another disk: a copy and then a delete. The delete starts only when
 * the whole copy has its name. It gives the paths of the entries to remove.
 */
async function moveAcross(src: string, dest: string, overwrite: boolean, signal: AbortSignal | undefined): Promise<Array<string | undefined>> {
  const part = pathNextTo(dest);
  try {
    await copyTree(src, part, { signal, procedure: MOVE });
    throwIfStopped(signal, MOVE);
    const away = await takeAway(src);
    try {
      return [await place(part, dest, overwrite), away ?? src];
    } catch (error) {
      if (away !== undefined) await moveBack(away, src);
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
  const there = await refuseDestination(source.isDirectory(), dest, overwrite);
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
    rest = [await (there?.isDirectory() === true ? replaceOnDisk(src, dest) : place(src, dest, overwrite))];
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
