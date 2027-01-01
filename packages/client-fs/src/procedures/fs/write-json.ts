/**
 * fs.write.json procedure (roadmap R44)
 *
 * Write a value as a JSON file. The procedure writes a file next to the target, then renames it,
 * so a reader sees the old file or the whole new file, never a half-written one.
 */

import { writeFileAtomic } from "@mark1russell7/files/atomic";
import type { FsWriteJsonInput, FsWriteJsonOutput } from "../../types.js";
import { withCallPath } from "../../path-error.js";
import { endAtStop, type StopContext } from "../../stop.js";

/** This function writes a value as a JSON file. The atomic write has no stop: the file is the old file or the new file. */
export async function writeJsonFile(input: FsWriteJsonInput): Promise<FsWriteJsonOutput> {
  const text = JSON.stringify(input.value ?? null, null, input.indent ?? 2);
  if (text === undefined) throw new Error("fs.write.json: the value has no JSON form");
  const content = `${text}\n`;
  // writeFileAtomic flushes the file, tries the rename again on Windows and removes the temporary file after a failure
  try {
    await writeFileAtomic(input.path, content, { encoding: "utf8" });
  } catch (error) {
    throw withCallPath(error, input.path);
  }
  return { path: input.path, bytesWritten: Buffer.byteLength(content, "utf8") };
}

/**
 * Write a value as a JSON file, with a rename at the end
 */
export function fsWriteJson(input: FsWriteJsonInput, ctx?: StopContext): Promise<FsWriteJsonOutput> {
  return endAtStop(ctx?.signal, ["fs", "write", "json"], () => writeJsonFile(input));
}
