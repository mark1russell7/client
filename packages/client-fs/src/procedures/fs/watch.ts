/**
 * fs.watch procedure (roadmap R44)
 *
 * The changes of a file or folder, as a stream: one item for each change that the platform reports. The platform decides the
 * details: a change can give two items, and some platforms give no file name.
 *
 * - The stream stops when the reader stops or when the signal of the call aborts.
 * - The watch of a file is a watch of its folder, with the name of the file. So the stream goes on after another file takes
 *   the name: `fs.write`, `fs.write.json`, `editFile()` and most editors replace a file with a rename.
 * - When the watched folder goes away, no more changes can come. The stream then ends with the code `ERR_FS_WATCH_GONE`.
 */

import { on } from "node:events";
import { watch, type BigIntStats } from "node:fs";
import { realpath, stat } from "node:fs/promises";
import { basename, dirname } from "node:path";
import type { ProcedurePath } from "@procedures/client";
import { endAtStop } from "../../stop.js";
import type { FsWatchInput, FsWatchOutput } from "../../types.js";

/** The path of the procedure, for its errors. */
const WATCH: ProcedurePath = ["fs", "watch"];

/** The error code of a stream whose watched folder went away. */
export const WATCH_GONE = "ERR_FS_WATCH_GONE";

/** True for the error of an aborted call. */
export function isAbort(error: unknown): boolean {
  return (error as { name?: string } | null)?.name === "AbortError";
}

/** The marks of one folder. A new folder can get the number of the old one, so the time of its birth is a mark too. */
const marksOf = ({ dev, ino, birthtimeNs }: BigIntStats): string => `${dev}:${ino}:${birthtimeNs}`;

/** The marks of the folder that is at a path now, or undefined when the system does not give them. */
async function folderAt(path: string): Promise<string | undefined> {
  return stat(path, { bigint: true }).then(marksOf, () => undefined);
}

/** True for two names of one entry. On Windows, the case of the letters is not significant. */
const isSameName = (left: string, right: string): boolean => (process.platform === "win32" ? left.toLowerCase() === right.toLowerCase() : left === right);

/** This function gives the error of a stream whose watched folder went away. */
function gone(path: string, cause?: unknown): Error {
  const message = `fs.watch: the folder of the watch of ${JSON.stringify(path)} went away. Start the watch again when the path exists.`;
  return Object.assign(new Error(message, cause === undefined ? {} : { cause }), { code: WATCH_GONE, path });
}

/**
 * This function opens a watcher of a file or folder, and gives its changes as a stream. The watcher is open when the promise
 * has its value, and not at the first read of the stream. The stream closes the watcher when it ends.
 */
export async function openWatch(input: FsWatchInput, signal?: AbortSignal): Promise<AsyncGenerator<FsWatchOutput, void, undefined>> {
  // A signal that has already stopped gives a stream with no item, and no watcher opens
  const none = (async function* () {})();
  if (signal?.aborted === true) return none;
  const real = await realpath(input.path);
  const isFolder = (await stat(real)).isDirectory();
  const folder = isFolder ? real : dirname(real);
  /** The name in the folder that the stream is about. Without it, each name of the folder is a change. */
  const only = isFolder ? undefined : basename(real);
  const marks = await folderAt(folder);
  if ((signal as AbortSignal | undefined)?.aborted === true) return none;
  const watcher = watch(folder, { recursive: isFolder && input.recursive === true, ...(signal ? { signal } : {}) });
  // The listener starts with the watcher, so a change before the first read waits in its queue
  const changes = on(watcher, "change", { close: ["close"], ...(signal ? { signal } : {}) });
  return (async function* () {
    try {
      for await (const [eventType, file] of changes) {
        if (signal?.aborted === true) return;
        const filename = file === undefined || file === null ? null : String(file);
        const event = eventType === "change" ? "change" : "rename";
        const isOther = only !== undefined && filename !== null && !isSameName(filename, only);
        // The system tells the end of the watched folder with the name of the folder, or with the names in it
        const canBeEnd = event === "rename" && (!isOther || filename === basename(folder));
        const isEnd = canBeEnd && (await folderAt(folder)) !== marks;
        if (!isOther && !(isEnd && filename === basename(folder))) yield { event, filename: only === undefined ? filename : basename(input.path) };
        if (isEnd) throw gone(input.path);
      }
    } catch (error) {
      // The abort of the call ends the stream without an error
      if (isAbort(error)) return;
      // Windows gives an error for a folder that went away
      if ((error as NodeJS.ErrnoException).code !== WATCH_GONE && (await folderAt(folder)) !== marks) throw gone(input.path, error);
      throw error;
    } finally {
      watcher.close();
    }
  })();
}

/**
 * The changes of a file or folder, as a stream
 */
export async function* fsWatch(input: FsWatchInput, signal?: AbortSignal): AsyncGenerator<FsWatchOutput, void, undefined> {
  let changes: AsyncGenerator<FsWatchOutput, void, undefined>;
  try {
    changes = await endAtStop(signal, WATCH, () => openWatch(input, signal));
  } catch (error) {
    // The stop of the call ends the stream without an error, also before its first change
    if (signal?.aborted === true) return;
    throw error;
  }
  yield* changes;
}
