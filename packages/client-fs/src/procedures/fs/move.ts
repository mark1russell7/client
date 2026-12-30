/**
 * move procedure
 *
 * Move or rename file/directory
 */

import { rename } from "node:fs/promises";
import type { MoveInput, MoveOutput } from "../../types.js";
import { endAtStop, throwIfStopped, type StopContext } from "../../stop.js";
import { copyEntries } from "./copy.js";
import { removeEntry } from "./rm.js";
import { statOf } from "./stat.js";

/** The path of the procedure, for its errors. */
const MOVE = ["fs", "move"];

/**
 * This function moves a file or a folder. After the abort of the signal, it starts no move. A move to
 * another device is a copy and a delete: a stop during the copy leaves the source as it is.
 */
export async function moveEntry(input: MoveInput, signal?: AbortSignal): Promise<MoveOutput> {
  const { src, dest, overwrite } = input;

  if (!overwrite) {
    try {
      await statOf(dest);
      throw new Error(`Destination already exists: ${dest}`);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
    }
  }

  throwIfStopped(signal, MOVE);
  try {
    await rename(src, dest);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "EXDEV") {
      // Cross-device move: copy then delete the source. When not overwriting,
      // use errorOnExist so an already-present destination throws instead of
      // being silently skipped by `cp` — otherwise the subsequent removal of
      // `src` would lose the files that were never copied over.
      await copyEntries(src, dest, overwrite === true, signal, MOVE);
      throwIfStopped(signal, MOVE);
      // The copy is complete, so the delete of the source goes to its end
      await removeEntry({ path: src, recursive: true, force: false });
    } else {
      throw err;
    }
  }

  return { src, dest };
}

/**
 * Move or rename file/directory
 */
export function move(input: MoveInput, ctx?: StopContext): Promise<MoveOutput> {
  return endAtStop(ctx?.signal, MOVE, () => moveEntry(input, ctx?.signal));
}
