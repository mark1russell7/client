/**
 * The procedure `fs.write` writes text, or the bytes that a hex or base64 text has, to a file.
 *
 * - The mode `write` replaces a file in one step: a reader sees the old file or the whole new file. The write goes in
 *   place, as before, for a device, for a file with more than one hard link, for a file of another owner or group, and for a
 *   file whose folder takes no new file. On Windows, it also goes in place for a file that a program holds open for about
 *   two seconds, because the open file blocks the rename.
 * - The mode `create` makes a file, and an existing name gives `EEXIST`. The system refuses the name, so of two calls only
 *   one makes the file.
 * - The mode `append` writes at the end of the file.
 * - A text that is not correct hex or base64 gives the code `ERR_FS_BAD_CONTENT`, and the file does not change.
 */

import { constants, type Stats } from "node:fs";
import { access, stat, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import type * as z from "zod";
import { writeFileAtomic } from "@mark1russell7/files/atomic";
import { pathToKey, type ProcedurePath } from "@procedures/client";
import { WRITE_DEFAULTS, withDefaults } from "../../defaults.js";
import type { WriteInput, WriteInputSchema, WriteOutput } from "../../types.js";
import { endAtStop, throwIfStopped, type StopContext } from "../../stop.js";
import { withCallPath } from "../../path-error.js";
import { realPathOf } from "../../root.js";
import { NO_WAIT, refusePipe } from "./open-file.js";
import { codeOf, failWithout, pathNextTo, place } from "./place.js";
import { entryAt } from "./tree.js";

/** The path of the procedure, for its errors. */
const WRITE: ProcedurePath = ["fs", "write"];

/** The error code of a content that is not correct hex or base64. */
export const BAD_CONTENT = "ERR_FS_BAD_CONTENT";

/** The codes of a replacement that the folder of the file refuses. The file itself can still take the bytes. */
const FOLDER_REFUSES: ReadonlySet<string | undefined> = new Set(["EACCES", "EPERM", "EBUSY"]);

/** The one form of a text of bytes: hex in lower case, and base64 with the letters of base64url and no padding. */
function plainForm(text: string, encoding: string): string {
  return encoding === "hex" ? text.toLowerCase() : text.replace(/={1,2}$/, "").replaceAll("+", "-").replaceAll("/", "_");
}

/**
 * This function gives the bytes of a content. Node.js reads hex and base64 only to the first character that is not correct,
 * and tells nothing. This function reads the bytes back, and a difference is an error with the code `ERR_FS_BAD_CONTENT`.
 */
function bytesOf(content: string, encoding: string): Buffer {
  const bytes = Buffer.from(content, encoding as BufferEncoding);
  const form = encoding.toLowerCase();
  if (form !== "hex" && form !== "base64" && form !== "base64url") return bytes;
  if (plainForm(bytes.toString(form), form) === plainForm(content, form)) return bytes;
  const message = `fs.write: the content is not correct ${form}. It can have only the characters of ${form}, with no space and no line break.`;
  throw Object.assign(new TypeError(message), { code: BAD_CONTENT });
}

/** This function gives the error of a file that must not be there. */
function alreadyThere(path: string, procedure: ProcedurePath): Error {
  return Object.assign(new Error(`${pathToKey(procedure)}: a file exists already at ${JSON.stringify(path)}. The mode create makes only a new file.`), { code: "EEXIST", path });
}

/**
 * This function makes a file with its whole content, and it refuses an existing name with `EEXIST`. The bytes go to a file
 * next to it, which then gets the name. So no reader sees a part of the file, and a failure leaves no file.
 */
export async function createFile(path: string, bytes: Buffer, procedure: ProcedurePath, signal?: AbortSignal): Promise<void> {
  if ((await entryAt(path)) !== undefined) throw alreadyThere(path, procedure);
  const part = pathNextTo(path);
  try {
    await writeFile(part, bytes, { flag: "wx", flush: true, ...(signal !== undefined && { signal }) });
    throwIfStopped(signal, procedure);
    await place(part, path, false, procedure);
  } catch (error) {
    await failWithout(part, codeOf(error) === "EEXIST" ? alreadyThere(path, procedure) : error);
  }
}

/** The bit of a folder that gives its group to each new file. macOS and the BSD systems do so in each folder. */
const GROUP_OF_FOLDER = 0o2000;

/** This function tells if a new file next to the file has the same owner and group. Windows has no such numbers. */
async function keepsOwner(path: string, stats: Stats): Promise<boolean> {
  if (process.geteuid === undefined || process.getegid === undefined) return true;
  if (stats.uid !== process.geteuid()) return false;
  const folder = await stat(dirname(await realPathOf(resolve(path))));
  const group = (folder.mode & GROUP_OF_FOLDER) !== 0 || process.platform !== "linux" ? folder.gid : process.getegid();
  return stats.gid === group;
}

/**
 * This function replaces a file in one step, or it gives false when the bytes must go into the file itself: a device, a
 * folder (the write gives its error), a file with more than one hard link, a file of another owner or group, or a file whose
 * folder refuses a new file.
 */
async function replaceFile(path: string, bytes: Buffer, stats: Stats | undefined): Promise<boolean> {
  if (stats !== undefined) {
    if (!stats.isFile() || stats.nlink > 1 || !(await keepsOwner(path, stats))) return false;
    // A rename also replaces a file that this user cannot write, so the file itself must take a write
    await access(path, constants.W_OK);
  }
  try {
    // A link to a file that does not exist stays a link, and the file is made where it leads
    await writeFileAtomic(stats === undefined ? await realPathOf(resolve(path)) : path, bytes);
    return true;
  } catch (error) {
    if (stats !== undefined && FOLDER_REFUSES.has(codeOf(error))) return false;
    throw error;
  }
}

/** This function writes a file. The abort of the signal before the write leaves the file as it was. A stop of an append can leave a part. */
export async function writeContent(input: WriteInput, signal?: AbortSignal): Promise<WriteOutput> {
  const { path, content, encoding, mode } = input;
  const bytes = bytesOf(content, encoding);
  const stats = mode === "create" ? undefined : await refusePipe(path, WRITE);
  throwIfStopped(signal, WRITE);
  try {
    if (mode === "create") {
      await createFile(path, bytes, WRITE, signal);
    } else if (mode === "append" || !(await replaceFile(path, bytes, stats))) {
      // A pipe that comes after the check does not stop the open
      const flag = constants.O_WRONLY | constants.O_CREAT | (mode === "append" ? constants.O_APPEND : constants.O_TRUNC) | NO_WAIT;
      await writeFile(path, bytes, { flag, ...(signal !== undefined && { signal }) });
    }
  } catch (error) {
    throw withCallPath(error, path);
  }
  return { path, bytesWritten: bytes.length };
}

/**
 * Write content to file
 */
export function write(input: z.input<typeof WriteInputSchema>, ctx?: StopContext): Promise<WriteOutput> {
  return endAtStop(ctx?.signal, WRITE, () => writeContent(withDefaults<WriteInput, keyof typeof WRITE_DEFAULTS>(WRITE_DEFAULTS, input), ctx?.signal));
}
