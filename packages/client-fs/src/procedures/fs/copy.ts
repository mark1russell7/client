/**
 * copy procedure
 *
 * Copy file or directory
 */

import { copyFile, cp, constants, lstat, stat } from "node:fs/promises";
import type { ProcedurePath } from "@procedures/client";
import type { CopyInput, CopyOutput } from "../../types.js";
import { endAtStop, throwIfStopped, type StopContext } from "../../stop.js";
import { refusePipe, refuseSpecialFile } from "./open-file.js";

/** The path of the procedure, for its errors. */
const COPY = ["fs", "copy"];

/** This function gives true when something exists at the path: a file, a folder or a link. */
async function exists(path: string): Promise<boolean> {
  try {
    await lstat(path);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw error;
  }
}

/**
 * This function copies a file or a folder with its entries. With a signal, it looks at the signal
 * before each entry, so a stop leaves the other entries.
 */
export async function copyEntries(src: string, dest: string, overwrite: boolean, signal: AbortSignal | undefined, procedure: ProcedurePath): Promise<void> {
  const filter = (): boolean => {
    throwIfStopped(signal, procedure);
    return true;
  };
  // errorOnExist: a file that appears at the destination after the check is an error too
  await cp(src, dest, { recursive: true, force: overwrite, errorOnExist: !overwrite, ...(signal !== undefined && { filter }) });
}

/**
 * This function copies a file or a folder.
 *
 * Without `overwrite`, an existing destination is an error with the code `EEXIST`, and the copy
 * changes nothing. Before, the default copy (`recursive: true`) kept an existing file and
 * reported success (roadmap R33). With `overwrite`, the copy replaces the files at the
 * destination.
 */
export async function copyEntry(input: CopyInput, signal?: AbortSignal): Promise<CopyOutput> {
  const { src, dest, recursive, overwrite } = input;

  if (!overwrite && (await exists(dest))) {
    throw Object.assign(new Error(`Destination already exists: ${dest}. Set overwrite to replace it.`), {
      code: "EEXIST",
      path: dest,
    });
  }

  // A device can have no end, and the open of a pipe waits for its other side
  refuseSpecialFile(await stat(src), src, COPY);
  throwIfStopped(signal, COPY);
  if (recursive) {
    await copyEntries(src, dest, overwrite === true, signal, COPY);
  } else {
    await refusePipe(dest, COPY);
    await copyFile(src, dest, overwrite ? 0 : constants.COPYFILE_EXCL);
  }

  return { src, dest };
}

/**
 * Copy file or directory
 */
export function copy(input: CopyInput, ctx?: StopContext): Promise<CopyOutput> {
  return endAtStop(ctx?.signal, COPY, () => copyEntry(input, ctx?.signal));
}
