/** The write of many work files as one step: all of them change, or none. */

import { resolve } from "node:path";
import { putEntry, readEntry, sameEntry, type WorkEntry } from "./entries.js";

/** One write: the path, the entry that the plan read, and the new entry. Null is no file. */
export interface WorkWrite {
  readonly path: string;
  readonly before: WorkEntry | null;
  readonly after: WorkEntry | null;
}

/** The error of a write that failed, when the function could not put each written file back. The cause is the first error. */
export class WorkFilesError extends Error {
  /** The paths that have their new text. Each other path is as before. */
  readonly changed: readonly string[];

  constructor(changed: readonly string[], options?: ErrorOptions) {
    super(`The write of the work files failed, and these files keep their new text: ${changed.join(", ")}`, options);
    this.name = "WorkFilesError";
    this.changed = changed;
  }
}

/** This function puts the written files back, the last one first. The last write is the one that failed. It gives the paths that it could not put back. */
function putBack(root: string, done: readonly WorkWrite[]): string[] {
  const left: string[] = [];
  for (const [i, write] of done.toReversed().entries()) {
    try {
      const now = readEntry(root, write.path) ?? null;
      // A file with a newer text of another process keeps that text. The last write can stop after the removal of a link
      if (sameEntry(write.after, now) || (i === 0 && now === null)) putEntry(resolve(root, write.path), write.before);
    } catch {
      left.unshift(write.path);
    }
  }
  return left;
}

/**
 * This function writes all the entries. Before each write, it reads the file again: another process can write it after the plan
 * read it. Such a file does not change. With `skip`, the function gives its path and goes on. With `throw`, it is a failure.
 * After a failure, the function puts the written files back and throws the error.
 */
export function writeAll(root: string, writes: readonly WorkWrite[], whenChanged: "skip" | "throw"): string[] {
  const done: WorkWrite[] = [];
  const skipped: string[] = [];
  try {
    for (const write of writes) {
      const now = readEntry(root, write.path);
      if (now === undefined || !sameEntry(now, write.before)) {
        if (whenChanged === "throw") throw new Error(`Another process changed ${write.path} during the call`);
        skipped.push(write.path);
        continue;
      }
      done.push(write);
      putEntry(resolve(root, write.path), write.after);
    }
  } catch (error) {
    const left = putBack(root, done);
    if (left.length > 0) throw new WorkFilesError(left, { cause: error });
    throw error;
  }
  return skipped;
}
