/**
 * mkdir procedure
 *
 * Create directory
 */

import { mkdir as fsMkdir } from "node:fs/promises";
import { FileType, type MkdirInput, type MkdirOutput, type StatOutput } from "../../types.js";
import { endAtStop, throwIfStopped, type StopContext } from "../../stop.js";
import { statOf } from "./stat.js";

/** The path of the procedure, for its errors. */
const MKDIR = ["fs", "mkdir"];

/** This function makes a folder. It makes nothing after the abort of the signal. */
export async function makeFolder(input: MkdirInput, signal?: AbortSignal): Promise<MkdirOutput> {
  const { path, recursive } = input;

  // Probe the existing path. Only a genuine "not found" (ENOENT) means we
  // should proceed to create it; any other stat error (e.g. EACCES) must
  // propagate rather than being masked by an mkdir attempt.
  let existing: StatOutput | undefined;
  try {
    existing = await statOf(path);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
  }

  if (existing) {
    // The path already exists. It's only a no-op success if it's a directory;
    // an existing file (or other non-directory) is a real conflict, not a
    // silently-"already created" directory.
    if (existing.type === FileType.Directory) {
      return { path, created: false };
    }
    const conflict = new Error(
      `Cannot create directory: path already exists and is not a directory: ${path}`,
    ) as NodeJS.ErrnoException;
    conflict.code = "EEXIST";
    throw conflict;
  }

  throwIfStopped(signal, MKDIR);
  await fsMkdir(path, { recursive });
  return { path, created: true };
}

/**
 * Create directory
 */
export function mkdir(input: MkdirInput, ctx?: StopContext): Promise<MkdirOutput> {
  return endAtStop(ctx?.signal, MKDIR, () => makeFolder(input, ctx?.signal));
}
