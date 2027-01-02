/**
 * The write of a file in one step, for the manifests and the lockfiles of this package. It is not public. The installed version of
 * `@mark1russell7/files` has no such function.
 */

import { randomUUID } from "node:crypto";
import { renameSync, rmSync, writeFileSync } from "node:fs";

/**
 * This function writes a text to a new file in the same folder, and then gives that file the name of the target. Thus a reader gets
 * the old text or the new text, and a write that fails leaves no part of a file. The target gets the rights of the new file.
 */
export function writeWholeFile(target: string, text: string, mode?: number): void {
  const next = `${target}.${randomUUID()}.tmp`;
  try {
    writeFileSync(next, text, { flag: "wx", ...(mode === undefined ? {} : { mode }) });
    renameSync(next, target);
  } catch (error) {
    rmSync(next, { force: true });
    throw error;
  }
}
