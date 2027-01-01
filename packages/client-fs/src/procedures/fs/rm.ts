/**
 * rm procedure
 *
 * Remove file or directory
 */

import type { Dirent } from "node:fs";
import { lstat, readdir, rm as fsRm, rmdir } from "node:fs/promises";
import { basename, join, resolve, sep } from "node:path";
import { withoutEndSlash } from "@mark1russell7/files/url-path";
import { isNoEntry } from "../../path-error.js";
import { endAtStop, throwIfStopped, type StopContext } from "../../stop.js";
import type * as z from "zod";
import { RM_DEFAULTS, withDefaults } from "../../defaults.js";
import type { RmInput, RmInputSchema, RmOutput } from "../../types.js";

/** The path of the procedure, for its errors. */
const RM = ["fs", "rm"];

/** The largest number of files that one step removes together. */
const FILES_PER_STEP = 32;

/**
 * This function removes a folder and its entries. It looks at the signal before each folder and each
 * group of files, so a stop leaves the other entries. It removes a symlink and not its target.
 */
async function removeFolder(folder: string, signal: AbortSignal): Promise<void> {
  const files: string[] = [];
  let entries: Dirent[];
  try {
    entries = await readdir(folder, { withFileTypes: true });
  } catch {
    // `rm` removes an empty folder that it cannot read, or it gives the correct error
    await fsRm(folder, { recursive: true, force: false });
    return;
  }
  for (const entry of entries) {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) {
      throwIfStopped(signal, RM);
      await removeFolder(path, signal);
    } else {
      files.push(path);
    }
  }
  for (let start = 0; start < files.length; start += FILES_PER_STEP) {
    throwIfStopped(signal, RM);
    await Promise.all(files.slice(start, start + FILES_PER_STEP).map((path) => fsRm(path, { force: true })));
  }
  throwIfStopped(signal, RM);
  await rmdir(folder);
}

/** This function tells if a path has a slash at its end. A backslash is a slash on Windows only. */
function hasEndSlash(path: string): boolean {
  return path.endsWith("/") || path.endsWith(sep);
}

/** This function tells if the end of a path names a folder: a slash, or the last name `.`. A root reads `..` as text. */
export function namesFolder(path: string): boolean {
  return hasEndSlash(path) || basename(path) === ".";
}

/**
 * This function gives the path of the entry itself. A slash at the end of the path of a symlink names its target,
 * so the function removes that slash. Each other path stays as it is: an empty path names no entry, and a slash
 * after the name of a file is an error of the system.
 */
async function entryPath(path: string): Promise<string> {
  if (!hasEndSlash(path)) return path;
  const entry = process.platform === "win32" ? resolve(path) : withoutEndSlash(path);
  const isLink = await lstat(entry).then((stats) => stats.isSymbolicLink(), () => false);
  return isLink ? entry : path;
}

/** This function removes an entry. With a signal, a stop can come between the entries of a folder. */
export async function removeEntry(input: RmInput, signal?: AbortSignal): Promise<RmOutput> {
  const { path, recursive, force } = input;
  // Always call with force:false so Node reports a missing path via ENOENT
  // (letting us distinguish "removed" from "didn't exist"). Node's `force`
  // option only suppresses ENOENT anyway, so replicating it here keeps the
  // exact same behavior while still surfacing EPERM/ENOTEMPTY/EBUSY/etc.
  try {
    throwIfStopped(signal, RM);
    const entry = await entryPath(path);
    throwIfStopped(signal, RM);
    // One call of `rm` for a folder has no stop between its entries
    if (signal !== undefined && recursive && (await lstat(entry)).isDirectory()) await removeFolder(entry, signal);
    else await fsRm(entry, { recursive, force: false });
    return { path, removed: true };
  } catch (err) {
    // With force:true a non-existent path is not an error — report it as
    // "nothing removed". Every other error (permissions, non-empty, busy) must
    // propagate rather than being silently swallowed.
    if (force && isNoEntry(err)) {
      return { path, removed: false };
    }
    throw err;
  }
}

/**
 * Remove file or directory
 */
export function rm(input: z.input<typeof RmInputSchema>, ctx?: StopContext): Promise<RmOutput> {
  return endAtStop(ctx?.signal, RM, () => removeEntry(withDefaults<RmInput, keyof typeof RM_DEFAULTS>(RM_DEFAULTS, input), ctx?.signal));
}
