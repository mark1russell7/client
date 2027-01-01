/**
 * The entries under a folder, one by one. The caller can stop between two entries, and it decides
 * which folders the walk opens. The walk of `@mark1russell7/files` has no such stop.
 */

import type { Dirent } from "node:fs";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { pathToKey, type ProcedurePath } from "@procedures/client";
import { isMissing } from "../../link-target.js";

/** One entry of a walk. */
export interface WalkEntry {
  /** The path of the entry: the path of the walk and the names under it. */
  readonly path: string;
  /** The names from the folder of the walk to the entry, with `/`. */
  readonly relative: string;
  readonly entry: Dirent;
}

/** The code of a list with more entries than its limit. */
export const TOO_MANY_ENTRIES = "ERR_FS_TOO_MANY_ENTRIES";

/** This function refuses a list with more entries than the limit `maxEntries`. */
export function checkEntries(count: number, maxEntries: number | undefined, procedure: ProcedurePath): void {
  if (maxEntries === undefined || count <= maxEntries) return;
  const message = `${pathToKey(procedure)}: the answer has more than ${String(maxEntries)} entries, the limit of this call. Ask for a smaller folder or for fewer matches.`;
  throw Object.assign(new RangeError(message), { code: TOO_MANY_ENTRIES });
}

/** The options of `entriesUnder()`. */
export interface WalkOptions {
  /** This function tells if the walk opens a folder or a symlink. Its first argument is the relative path of the entry. */
  readonly enter: (relative: string, path: string, entry: Dirent) => boolean | Promise<boolean>;
  /** This function gets each folder that cannot be read, and its error. The walk then goes on. Without it, the walk fails, but a subfolder that is gone has no entries. */
  readonly onUnreadable?: (relative: string, error: unknown) => void;
}

/**
 * This function gives each entry under a folder, depth first. A folder comes before its entries. The entries of a folder come
 * in the order of their names, because the order of the disk is not stable. The walk follows the path of the first folder,
 * and it follows a symlink only when `enter` tells it.
 */
export async function* entriesUnder(folder: string, options: WalkOptions, above = ""): AsyncGenerator<WalkEntry, void, undefined> {
  let entries: Dirent[];
  try {
    entries = await readdir(folder, { withFileTypes: true });
    entries.sort((a, b) => (a.name < b.name ? -1 : 1));
  } catch (error) {
    // A subfolder can go away after the list of its parent. The first folder must exist.
    if (above !== "" && isMissing(error)) return;
    if (options.onUnreadable === undefined) throw error;
    options.onUnreadable(above, error);
    return;
  }
  for (const entry of entries) {
    const path = join(folder, entry.name);
    const relative = above === "" ? entry.name : `${above}/${entry.name}`;
    yield { path, relative, entry };
    if ((entry.isDirectory() || entry.isSymbolicLink()) && (await options.enter(relative, path, entry))) yield* entriesUnder(path, options, relative);
  }
}
