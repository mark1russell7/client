/**
 * The last step of a copy and of a move: a whole entry gets its name in one step.
 *
 * - Without `overwrite`, the system itself refuses an existing name (`link`, `mkdir` and the flag `wx`).
 *   A check before the write is not sufficient, because another call can write between the two.
 * - With `overwrite`, the new entry replaces the old one as a whole: a file replaces a file or a symlink,
 *   and a folder replaces a folder. Entries that are only in the old folder go away with it.
 * - After a failure, the destination is as it was.
 */

import { randomBytes } from "node:crypto";
import type { Stats } from "node:fs";
import { link, lstat, mkdir, open, realpath, rmdir, unlink } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { isInside } from "@mark1russell7/files";
import { renameWithRetry } from "@mark1russell7/files/atomic";
import { pathToKey, type ProcedurePath } from "@procedures/client";
import { withLock } from "../../files/lock.js";
import { realPathOf } from "../../root.js";
import { refuseSpecialFile } from "./open-file.js";
import { entryAt, leadsToFolder, removeTree } from "./tree.js";

const WINDOWS = process.platform === "win32";

/** The codes of `link` that another way cannot repair. */
const LINK_ENDS: ReadonlySet<string | undefined> = new Set(["EEXIST", "EXDEV", "ENOENT"]);

/** The codes of a write onto a name that another call took. Windows has its own codes for a rename. */
const TAKEN: ReadonlySet<string | undefined> = new Set(["EEXIST", "ENOTEMPTY", "ENOTDIR", "EISDIR", ...(WINDOWS ? ["EPERM", "EACCES"] : [])]);

/** The codes of a folder that is not empty, or that is not there. */
const NOT_EMPTY: ReadonlySet<string | undefined> = new Set(["ENOTEMPTY", "EEXIST", "ENOENT"]);

/** This function gives the code of an error of the system. */
export function codeOf(error: unknown): string | undefined {
  return (error as NodeJS.ErrnoException | undefined)?.code;
}

/** This function gives an error of a path with a code of the system. */
function pathError(code: string, message: string, path: string): Error {
  return Object.assign(new Error(message), { code, path });
}

/** This function gives the error of a name that must stay. */
function alreadyExists(dest: string): Error {
  return pathError("EEXIST", `Destination already exists: ${dest}. Set overwrite to replace it.`, dest);
}

/** This function gives a new path next to `path`, for a part of a work. The name keeps 32 characters of its owner. */
export function pathNextTo(path: string): string {
  const absolute = resolve(path);
  return join(dirname(absolute), `.${[...basename(absolute)].slice(0, 32).join("")}.${randomBytes(8).toString("hex")}.tmp`);
}

/**
 * This function gives an error with the path of an entry that a call could not remove or move back, so no
 * entry stays without a word. It has the code of `error`, and also the text of the failure of the call.
 */
function withRest(error: unknown, message: string, rest: string, failure?: unknown): Error {
  const start = failure === undefined ? "" : `${(failure as Error).message}. `;
  return Object.assign(new Error(`${start}${message} ${rest}: ${(error as Error).message}`, { cause: failure ?? error }), { code: codeOf(error), path: rest });
}

/** This function removes the part that a failed work made, and then throws the error of the work. */
export async function failWithout(part: string, error: unknown): Promise<never> {
  try {
    await removeTree(part);
  } catch (rest) {
    throw withRest(rest, "The part of the call stays at", part, error);
  }
  throw error;
}

/**
 * This function removes an empty entry that a failed call made. It gives false when the entry is not
 * empty or not there, because another call uses the name.
 */
export async function removeEmpty(path: string, folder: boolean, failure: unknown): Promise<boolean> {
  try {
    await (folder ? rmdir(path) : unlink(path));
    return true;
  } catch (error) {
    if (NOT_EMPTY.has(codeOf(error))) return false;
    throw withRest(error, "An empty entry of the call stays at", path, failure);
  }
}

/** This function removes the entries that a complete call replaced or moved. It tries each one, also after an error. */
export async function removeReplaced(paths: ReadonlyArray<string | undefined>, procedure: ProcedurePath): Promise<void> {
  let failure: Error | undefined;
  for (const path of paths) {
    if (path === undefined) continue;
    try {
      await removeTree(path);
    } catch (error) {
      failure ??= withRest(error, `${pathToKey(procedure)}: the new entry is complete at its destination, but the old entry stays at`, path);
    }
  }
  if (failure !== undefined) throw failure;
}

/**
 * This function refuses a destination that the rule does not let the call replace. Without
 * `overwrite`, that is each entry. With it, a folder replaces only a folder, and no file replaces a
 * folder. A pipe, a socket and a device always stay. It gives the entry at the destination.
 */
export async function refuseDestination(folder: boolean, dest: string, overwrite: boolean, procedure: ProcedurePath): Promise<Stats | undefined> {
  const there = await entryAt(dest);
  if (there === undefined) return undefined;
  if (!overwrite) throw alreadyExists(dest);
  if (!there.isSymbolicLink()) refuseSpecialFile(there, dest, procedure);
  if (folder && !there.isDirectory()) throw pathError("ENOTDIR", `A folder cannot replace a file or a symlink: ${dest}`, dest);
  if (!folder && there.isDirectory()) throw pathError("EISDIR", `A file or a symlink cannot replace a folder: ${dest}`, dest);
  return there;
}

/** This function refuses a folder and a destination where one contains the other. */
export async function refuseNested(src: string, dest: string): Promise<void> {
  const from = await realpath(src);
  const to = await realPathOf(resolve(dest));
  if (isInside(from, to)) throw pathError("EINVAL", `The destination ${dest} is in the source ${src}`, dest);
  if (isInside(to, from)) throw pathError("EINVAL", `The source ${src} is in the destination ${dest}, which the call replaces`, dest);
}

/** This function gives `from` the name `dest` when nothing has that name. The system refuses an existing name. */
async function placeNew(from: string, dest: string, stats: Stats): Promise<void> {
  // Windows does not rename a folder, or a link to a folder, onto an existing name
  if (WINDOWS && (stats.isDirectory() || (await leadsToFolder(from)))) return renameWithRetry(from, dest);
  if (stats.isFile()) {
    try {
      await link(from, dest);
    } catch (error) {
      if (LINK_ENDS.has(codeOf(error))) throw error;
      // The file system has no hard links, or it refuses this one
      return placeOnClaim(from, dest, false);
    }
    try {
      return await unlink(from);
    } catch (error) {
      await unlink(dest);
      throw error;
    }
  }
  return placeOnClaim(from, dest, stats.isDirectory());
}

/** This function makes an empty entry with the name, which only one call can do, and renames `from` onto it. */
async function placeOnClaim(from: string, dest: string, folder: boolean): Promise<void> {
  if (folder) await mkdir(dest);
  else await (await open(dest, "wx")).close();
  try {
    await renameWithRetry(from, dest);
  } catch (error) {
    await removeEmpty(dest, folder, error);
    throw error;
  }
}

/** This function gives an entry its old name again after a failure. When it cannot, its error tells where the entry is. */
export async function moveBack(from: string, name: string, failure: unknown): Promise<void> {
  try {
    await renameWithRetry(from, name);
  } catch (error) {
    throw withRest(error, `The entry of ${name} stays at`, from, failure);
  }
}

/** This function replaces the entry at `dest`, and gives the new path of the old entry. */
async function replaceAside(from: string, dest: string): Promise<string> {
  const old = pathNextTo(dest);
  await renameWithRetry(dest, old);
  try {
    await renameWithRetry(from, dest);
  } catch (error) {
    await moveBack(old, dest, error);
    throw error;
  }
  return old;
}

/**
 * This function gives the whole entry `from` the name `dest`, on one disk. It gives the path of the
 * folder that it replaced, which the caller then removes with `removeReplaced()`. With `keep`, it
 * also gives the path of a file or a symlink that it replaced, so the caller can put that entry back.
 *
 * Two calls of one process take turns for one destination, so each one finds a complete entry there.
 */
export async function place(from: string, dest: string, overwrite: boolean, procedure: ProcedurePath, keep = false): Promise<string | undefined> {
  return withLock(`fs.place:${await realPathOf(dirname(resolve(dest)))}:${basename(resolve(dest))}`, async () => {
    const stats = await lstat(from);
    if (overwrite) {
      const there = await refuseDestination(stats.isDirectory(), dest, overwrite, procedure);
      if (there !== undefined && (keep || there.isDirectory())) return replaceAside(from, dest);
      await renameWithRetry(from, dest);
      return undefined;
    }
    try {
      await placeNew(from, dest, stats);
    } catch (error) {
      if (TAKEN.has(codeOf(error)) && (await entryAt(dest)) !== undefined) throw alreadyExists(dest);
      throw error;
    }
    return undefined;
  });
}
