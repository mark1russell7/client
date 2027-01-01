/**
 * The open of a file that a procedure reads: a regular file only.
 *
 * The open of a pipe waits for a writer, and that wait holds a thread of Node.js that no signal can
 * stop. Four such waits stop each file call of the process. So a pipe, a socket and a device are
 * refused at once, before the open and again on the open file.
 */

import { constants, type Stats } from "node:fs";
import { open, stat, type FileHandle } from "node:fs/promises";
import { pathToKey, type ProcedurePath } from "@procedures/client";
import { isMissing } from "../../link-target.js";

/** The flag that stops the open of a pipe from a wait. Windows does not have it. */
export const NO_WAIT: number = (constants.O_NONBLOCK as number | undefined) ?? 0;

/** The error code of a path that is a pipe, a socket or a device. */
export const NOT_A_FILE = "ERR_FS_NOT_A_FILE";

/** This function gives the error of a path that is not a file. */
function notAFile(path: string, procedure: ProcedurePath): Error {
  const message = `${pathToKey(procedure)}: ${JSON.stringify(path)} is a pipe, a socket or a device, and not a file`;
  return Object.assign(new Error(message), { code: NOT_A_FILE, path });
}

/** This function refuses a pipe, a socket and a device. A folder passes: its read gives `EISDIR`. */
export function refuseSpecialFile(stats: Stats, path: string, procedure: ProcedurePath): void {
  if (!stats.isFile() && !stats.isDirectory()) throw notAFile(path, procedure);
}

/**
 * This function refuses a pipe and a socket as the file of a write, because the open of a pipe for a
 * write waits for a reader. A device passes, for example `/dev/null`. A missing file passes too. The
 * function gives the stats of the file, or undefined when the system gives none.
 */
export async function refusePipe(path: string, procedure: ProcedurePath): Promise<Stats | undefined> {
  let stats: Stats;
  try {
    stats = await stat(path);
  } catch {
    // The write gives the error of the path
    return undefined;
  }
  if (stats.isFIFO() || stats.isSocket()) throw notAFile(path, procedure);
  return stats;
}

/**
 * This function opens a file with `open`. With `allowMissing`, a file that does not exist gives undefined. The open itself
 * tells that the file is missing, so no time is between a check and the read.
 */
export async function openIfPresent(open: () => Promise<FileHandle>, allowMissing: boolean | undefined): Promise<FileHandle | undefined> {
  try {
    return await open();
  } catch (error) {
    if (allowMissing === true && isMissing(error)) return undefined;
    throw error;
  }
}

/** This function opens a regular file for a read. It never waits for a writer. */
export async function openRegularFile(path: string, procedure: ProcedurePath): Promise<FileHandle> {
  // The first look keeps a device closed: the open of a device can change it
  refuseSpecialFile(await stat(path), path, procedure);
  const handle = await open(path, constants.O_RDONLY | NO_WAIT);
  try {
    // The second look examines the file that is open
    refuseSpecialFile(await handle.stat(), path, procedure);
    return handle;
  } catch (error) {
    await handle.close();
    throw error;
  }
}
