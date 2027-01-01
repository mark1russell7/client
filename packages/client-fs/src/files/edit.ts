/**
 * The edit of a file, one at a time for each path (roadmap O51). An edit reads the file, changes
 * the text and writes it with `writeFileAtomic()`, while it holds the lock of the path.
 */

import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathKey } from "@mark1russell7/files";
import { writeFileAtomic, type WriteFileAtomicOptions } from "@mark1russell7/files/atomic";
import { isNoEntry } from "../path-error.js";
import { realPathOf } from "../root.js";
import { sharedState } from "../shared-state.js";
import { KeyedLock } from "./lock.js";

/** The options of `editFile()`. */
export interface EditFileOptions extends WriteFileAtomicOptions {
  /** The text that the transform gets when the file does not exist. Without it, the transform gets `undefined`. */
  initial?: string | undefined;
  /** The abort of this signal stops the wait for the lock of the path. */
  signal?: AbortSignal | undefined;
}

/** The result of `editFile()`. */
export interface EditFileResult {
  /** True when the function wrote the file. */
  readonly changed: boolean;
  /** The text of the file after the edit, or `undefined` when the file does not exist. */
  readonly content: string | undefined;
}

/** The function that changes the text. It gives the new text, or `undefined` to write nothing. */
export type EditTransform<Current> = (current: Current) => string | undefined | PromiseLike<string | undefined>;

/** The error code of a file whose bytes are not correct UTF-8. */
export const NOT_UTF8 = "ERR_FS_NOT_UTF8";

/**
 * The key of the lock of a path: the real path of the file that a write changes. So a symlink and its file have one key, also
 * when the file does not exist. On Windows and macOS, the case of the letters is not significant. On macOS, an accented letter
 * can also be one character or two.
 */
async function lockKeyOf(absolute: string): Promise<string> {
  let key = absolute;
  try {
    key = await realPathOf(absolute);
  } catch {
    // For example a symlink that leads to itself. The read then gives the error of the path.
  }
  const { platform } = process;
  if (platform !== "win32" && platform !== "darwin") return key;
  return pathKey(platform === "darwin" ? key.normalize() : key, platform);
}

/**
 * This function decodes the bytes of a file. Bytes that are not correct UTF-8 give an error with the code `ERR_FS_NOT_UTF8`.
 * Without the error, the write of the edit stores a replacement character for each of them, and the old bytes are lost.
 */
function decodedText(bytes: Buffer, encoding: BufferEncoding, path: string): string {
  if (!/^utf-?8$/i.test(encoding)) return bytes.toString(encoding);
  try {
    // The byte order mark stays in the text, so the write keeps it
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch (error) {
    const message = `editFile: the file ${JSON.stringify(path)} is not correct UTF-8. Give its encoding in the options, for example latin1.`;
    throw Object.assign(new TypeError(message, { cause: error }), { code: NOT_UTF8, path });
  }
}

/** The text of the file, or `undefined` when the file does not exist. Another error is an error. */
async function readOrUndefined(path: string, encoding: BufferEncoding): Promise<string | undefined> {
  let bytes: Buffer;
  try {
    bytes = await readFile(path);
  } catch (error) {
    if (isNoEntry(error)) return undefined;
    throw error;
  }
  return decodedText(bytes, encoding, path);
}

/**
 * This function changes a file with `transform`, one edit at a time for each path in the process.
 *
 * - The function reads the file. A missing file gives `options.initial`, or `undefined`.
 * - Then it waits for `transform` and writes its text with `writeFileAtomic()`.
 * - A transform that gives the same text, or `undefined`, writes nothing. For a missing file, the text `initial` is new, so the function makes the file.
 * - Do not wait for an edit of the same path in `transform`. Each of the two edits then waits for the other.
 *   An edit that `transform` does not wait for is deprecated: a later release gives an error for it.
 * - Two paths of the same file share the lock: a symlink and its file, and two spellings of the letters on Windows or macOS.
 * - A file that is not correct UTF-8 is an error, and the file does not change. `options.encoding` gives another encoding.
 *
 * The lock is in the process. It does not stop another process. The options of `writeFileAtomic()` apply to the write,
 * also `tempName` and the `0o600` temporary file of a secret file.
 */
export function editFile(
  path: string,
  transform: EditTransform<string>,
  options: EditFileOptions & { initial: string },
): Promise<EditFileResult>;
export function editFile(
  path: string,
  transform: EditTransform<string | undefined>,
  options?: EditFileOptions,
): Promise<EditFileResult>;
export async function editFile(
  path: string,
  transform: EditTransform<string> | EditTransform<string | undefined>,
  options: EditFileOptions = {},
): Promise<EditFileResult> {
  // The overloads give a transform of `string` only with `initial`, so the current text is a string then
  const change = transform as EditTransform<string | undefined>;
  const { initial, signal, ...write } = options;
  const target = resolve(path);
  const pathLock = sharedState("paths", () => new KeyedLock());
  const release = await pathLock.acquire(await lockKeyOf(target), { signal });
  try {
    const encoding = write.encoding ?? "utf8";
    const current = await readOrUndefined(target, encoding);
    const next = await change(current ?? initial);
    if (next === undefined || next === current) return { changed: false, content: current };
    await writeFileAtomic(target, next, { ...write, encoding });
    return { changed: true, content: next };
  } finally {
    release();
  }
}
