/**
 * The copy and the removal of an entry: a file, a symlink, or a folder with its entries.
 *
 * A copy gives the same tree: a symlink keeps its target text, and each entry keeps its times and its
 * mode. `cp` of Node.js cannot do this, because it does not keep the times of a folder or a symlink.
 */

import { constants, type Stats } from "node:fs";
import { chmod, copyFile, lstat, lutimes, mkdir, readdir, readlink, rm, stat, symlink } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import type { ProcedurePath } from "@procedures/client";
import { isMissing } from "../../link-target.js";
import { throwIfStopped } from "../../stop.js";
import { refuseSpecialFile } from "./open-file.js";

const WINDOWS = process.platform === "win32";

/** The errors of a file system that cannot keep a time or a mode. The entry then has only its content. */
const CANNOT_KEEP: ReadonlySet<string | undefined> = new Set(["ENOSYS", "ENOTSUP", "EOPNOTSUPP", "EPERM"]);

/** The call that does the work: its signal, and its path for the errors. */
export interface TreeCall {
  readonly signal: AbortSignal | undefined;
  readonly procedure: ProcedurePath;
}

/** This function gives the stats of the entry at a path, or undefined when nothing is there. It does not follow a symlink. */
export async function entryAt(path: string): Promise<Stats | undefined> {
  try {
    return await lstat(path);
  } catch (error) {
    if (isMissing(error)) return undefined;
    throw error;
  }
}

/** This function tells if the stats of two paths are of one entry, for example of two hard links of one file. */
export function isSameEntry(left: Stats, right: Stats): boolean {
  return left.dev === right.dev && left.ino === right.ino;
}

/** This function tells if a path leads to a folder. It follows a symlink. */
export async function leadsToFolder(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isDirectory();
  } catch (error) {
    if (isMissing(error)) return false;
    throw error;
  }
}

/** This function makes a symlink with the target text of another symlink. Windows needs the type of the target. */
async function copyLink(src: string, dest: string): Promise<void> {
  const target = await readlink(src);
  const folder = WINDOWS && (await leadsToFolder(src));
  // A junction needs no privilege, but its target is always absolute
  await symlink(target, dest, folder ? (isAbsolute(target) ? "junction" : "dir") : "file");
}

/** This function ignores the error of a file system that cannot keep a time or a mode. */
async function whereKept(change: Promise<void>): Promise<void> {
  try {
    await change;
  } catch (error) {
    if (!CANNOT_KEEP.has((error as NodeJS.ErrnoException).code)) throw error;
  }
}

/**
 * This function copies an entry to a path where nothing is. It looks at the signal before each entry.
 *
 * With `under`, the copy also gets the entries that are only in the folder `under`. When the two
 * folders have the same name, the entry of `src` wins, and two folders become one folder.
 */
export async function copyTree(src: string, dest: string, call: TreeCall, under?: string): Promise<void> {
  throwIfStopped(call.signal, call.procedure);
  const stats = await lstat(src);
  if (stats.isSymbolicLink()) {
    await copyLink(src, dest);
  } else if (stats.isDirectory()) {
    // Only this user sees the folder until it has its entries and its mode
    await mkdir(dest, { mode: 0o700 });
    for (const name of await readdir(src)) {
      await copyTree(join(src, name), join(dest, name), call, under === undefined ? undefined : join(under, name));
    }
    if (under !== undefined && (await entryAt(under))?.isDirectory() === true) {
      for (const name of await readdir(under)) {
        if ((await entryAt(join(dest, name))) === undefined) await copyTree(join(under, name), join(dest, name), call);
      }
    }
  } else {
    refuseSpecialFile(stats, src, call.procedure);
    // The copy of a file also gets its mode
    await copyFile(src, dest, constants.COPYFILE_EXCL);
  }
  // The times come after the entries, because a new entry changes the time of its folder
  await whereKept(lutimes(dest, stats.atimeMs / 1000, stats.mtimeMs / 1000));
  if (stats.isDirectory()) await whereKept(chmod(dest, stats.mode & 0o7777));
}

/** This function lets its user change each folder under a path. It does not follow a symlink. */
async function openFolders(path: string): Promise<void> {
  const stats = await entryAt(path);
  if (stats?.isDirectory() !== true) return;
  await chmod(path, (stats.mode & 0o7777) | 0o700);
  for (const entry of await readdir(path, { withFileTypes: true })) {
    if (entry.isDirectory()) await openFolders(join(path, entry.name));
  }
}

/** This function removes an entry of this package or an entry that a call replaced, also with a folder that is read-only. */
export async function removeTree(path: string): Promise<void> {
  try {
    await rm(path, { recursive: true, force: true });
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== "EACCES" && code !== "EPERM") throw error;
    await openFolders(path);
    await rm(path, { recursive: true, force: true });
  }
}
