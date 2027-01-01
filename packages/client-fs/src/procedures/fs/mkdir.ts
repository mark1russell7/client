/**
 * mkdir procedure
 *
 * Create directory
 */

import { mkdir as fsMkdir } from "node:fs/promises";
import { basename, dirname } from "node:path";
import type * as z from "zod";
import { MKDIR_DEFAULTS, withDefaults } from "../../defaults.js";
import { FileType, type MkdirInput, type MkdirInputSchema, type MkdirOutput, type StatOutput } from "../../types.js";
import { endAtStop, throwIfStopped, type StopContext } from "../../stop.js";
import { isNoEntry } from "../../path-error.js";
import { statOf } from "./stat.js";

/** The path of the procedure, for its errors. */
const MKDIR = ["fs", "mkdir"];

/** This function tells if a folder is at the path. An entry that is not a folder is an error with the code `EEXIST`. */
async function isFolderThere(path: string): Promise<boolean> {
  let existing: StatOutput;
  try {
    existing = await statOf(path);
  } catch (error) {
    // Only a missing path permits the new folder. Each other error, for example EACCES, is the error of the call.
    if (isNoEntry(error)) return false;
    throw error;
  }
  if (existing.type === FileType.Directory) return true;
  const message = `Cannot create directory: path already exists and is not a directory: ${path}`;
  throw Object.assign(new Error(message), { code: "EEXIST", path });
}

/** This function removes each last name `.` of a path. The path `a/b/.` is the folder `a/b`. */
function withoutEndDot(path: string): string {
  let folder = path;
  while (basename(folder) === "." && dirname(folder) !== folder) folder = dirname(folder);
  return folder;
}

/**
 * This function makes the parent of a folder. A parent that is a file gives `ENOTDIR`. Windows gives
 * `ENOENT` for a path below a file, so only this call finds the file there, with the code `EEXIST`.
 */
async function makeParent(folder: string): Promise<void> {
  try {
    await fsMkdir(dirname(folder), { recursive: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    const message = `ENOTDIR: not a directory, mkdir '${folder}'`;
    throw Object.assign(new Error(message, { cause: error }), { code: "ENOTDIR", syscall: "mkdir", path: folder });
  }
}

/**
 * This function makes a folder. It makes nothing after the abort of the signal. One of the calls that run
 * together for a path gives `created: true`: the system makes the last folder for one caller only. For a path that ends with `..`, `created` tells if
 * the call made a folder of the path.
 */
export async function makeFolder(input: MkdirInput, signal?: AbortSignal): Promise<MkdirOutput> {
  const { path, recursive } = input;
  if (await isFolderThere(path)) return { path, created: false };
  throwIfStopped(signal, MKDIR);
  const folder = recursive ? withoutEndDot(path) : path;
  // The last name `..` is no new folder, so one call makes the folders before it
  if (recursive && basename(folder) === "..") return { path, created: (await fsMkdir(folder, { recursive })) !== undefined };
  try {
    await fsMkdir(folder).catch(async (error: unknown) => {
      if (!recursive || !isNoEntry(error)) throw error;
      // Only a missing parent needs this call: Windows refuses it for the root of a drive
      await makeParent(folder);
      await fsMkdir(folder);
    });
    return { path, created: true };
  } catch (error) {
    // Another call made the entry after the first look
    if ((error as NodeJS.ErrnoException).code === "EEXIST" && (await isFolderThere(path))) return { path, created: false };
    throw error;
  }
}

/**
 * Create directory
 */
export function mkdir(input: z.input<typeof MkdirInputSchema>, ctx?: StopContext): Promise<MkdirOutput> {
  return endAtStop(ctx?.signal, MKDIR, () => makeFolder(withDefaults<MkdirInput, keyof typeof MKDIR_DEFAULTS>(MKDIR_DEFAULTS, input), ctx?.signal));
}
