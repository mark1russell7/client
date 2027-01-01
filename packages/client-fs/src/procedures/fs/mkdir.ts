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

/**
 * This function makes a folder. It makes nothing after the abort of the signal. One of the calls that run
 * together for a path gives `created: true`: the system makes the last folder for one caller only.
 */
export async function makeFolder(input: MkdirInput, signal?: AbortSignal): Promise<MkdirOutput> {
  const { path, recursive } = input;
  if (await isFolderThere(path)) return { path, created: false };
  throwIfStopped(signal, MKDIR);
  // The last name `.` or `..` is no new folder, so one call makes the folders and tells if it made one
  const last = basename(path);
  if (recursive && (last === "." || last === "..")) return { path, created: (await fsMkdir(path, { recursive })) !== undefined };
  try {
    await fsMkdir(path).catch(async (error: unknown) => {
      if (!recursive || !isNoEntry(error)) throw error;
      // Only a missing parent needs this call: Windows refuses it for the root of a drive
      await fsMkdir(dirname(path), { recursive });
      await fsMkdir(path);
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
