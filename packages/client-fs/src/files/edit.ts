/**
 * The edit of a file, one at a time for each path (roadmap O51). An edit reads the file, changes
 * the text and writes it with `writeFileAtomic()`, while it holds the lock of the path.
 */

import { AsyncLocalStorage } from "node:async_hooks";
import { readFile, realpath } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { pathKey } from "@mark1russell7/files";
import { writeFileAtomic, type WriteFileAtomicOptions } from "@mark1russell7/files/atomic";
import { isNoEntry } from "../path-error.js";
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

/** The error code of an edit in the transform of an edit of the same path. */
const NESTED_EDIT = "ERR_FS_NESTED_EDIT";

/** An edit that runs, and the edit whose transform started it. */
export interface RunningEdit {
  readonly key: string;
  readonly outer: RunningEdit | undefined;
  /** This flag is false after the end of the edit, so work that its transform left behind can edit the path. */
  active: boolean;
}

/** This function gives the keys of the active edits, from `edit` to the first one. */
function activeKeys(edit: RunningEdit | undefined): string[] {
  const keys: string[] = [];
  for (let at = edit; at !== undefined; at = at.outer) if (at.active) keys.push(at.key);
  return keys;
}

/** This function gives the error of an edit in the transform of an edit of the same path. Each of the two waits for the other. */
function nestedEdit(path: string): Error {
  const message = `editFile: an edit of ${JSON.stringify(path)} runs in the transform of an edit of the same file. Return the new text from the transform.`;
  return Object.assign(new Error(message), { code: NESTED_EDIT, path });
}

/**
 * The key of the lock of a path. The key is absolute, with the real path of the folder. On Windows and
 * macOS, the case of the letters is not significant. On macOS, an accented letter can also be one
 * character or two. The function does not follow a symlink of the file.
 */
async function lockKeyOf(absolute: string): Promise<string> {
  let folder = dirname(absolute);
  try {
    folder = await realpath(folder);
  } catch {
    // A folder that does not exist keeps its path. The write then fails.
  }
  const key = join(folder, basename(absolute));
  const { platform } = process;
  if (platform !== "win32" && platform !== "darwin") return key;
  return pathKey(platform === "darwin" ? key.normalize() : key, platform);
}

/** The text of the file, or `undefined` when the file does not exist. Another error is an error. */
async function readOrUndefined(path: string, encoding: BufferEncoding): Promise<string | undefined> {
  try {
    return await readFile(path, { encoding });
  } catch (error) {
    if (isNoEntry(error)) return undefined;
    throw error;
  }
}

/**
 * This function changes a file with `transform`, one edit at a time for each path in the process.
 *
 * - The function reads the file. A missing file gives `options.initial`, or `undefined`.
 * - Then it waits for `transform` and writes its text with `writeFileAtomic()`.
 * - A transform that gives the same text, or `undefined`, writes nothing. For a missing file, the text `initial` is new, so the function makes the file.
 * - An edit of the same path in `transform` waits for its own end, so it is an error with the code `ERR_FS_NESTED_EDIT`.
 *   This is also true when `transform` does not wait for it. Start such an edit after the end of this one.
 * - Two paths of the same file share the lock, also when the case of the letters is not the same on Windows or macOS.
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
  const running = sharedState("edits", () => new AsyncLocalStorage<RunningEdit>());
  // The start of the call decides, because the outer edit can end while the key waits for the disk
  const outer = running.getStore();
  const outerKeys = activeKeys(outer);
  const key = await lockKeyOf(target);
  if (outerKeys.includes(key)) throw nestedEdit(target);
  const edit: RunningEdit = { key, outer, active: true };
  const release = await pathLock.acquire(key, { signal });
  try {
    const encoding = write.encoding ?? "utf8";
    const current = await readOrUndefined(target, encoding);
    const next = await running.run(edit, () => change(current ?? initial));
    if (next === undefined || next === current) return { changed: false, content: current };
    await writeFileAtomic(target, next, { ...write, encoding });
    return { changed: true, content: next };
  } finally {
    edit.active = false;
    release();
  }
}
