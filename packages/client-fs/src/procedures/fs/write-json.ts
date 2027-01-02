/**
 * fs.write.json procedure (roadmap R44)
 *
 * Write a value as a JSON file. The procedure writes a file next to the target, then renames it,
 * so a reader sees the old file or the whole new file, never a half-written one. With the mode `create`, an
 * existing name gives `EEXIST`.
 */

import { resolve } from "node:path";
import { writeFileAtomic } from "@mark1russell7/files/atomic";
import { realPathOf } from "../../root.js";
import type { FsWriteJsonInput, FsWriteJsonOutput } from "../../types.js";
import { withCallPath } from "../../path-error.js";
import { endAtStop, type StopContext } from "../../stop.js";
import { createFile } from "./write.js";

/** The path of the procedure, for its errors. */
const WRITE_JSON = ["fs", "write", "json"];

/** This function writes a value as a JSON file. The atomic write has no stop: the file is the old file or the new file. */
export async function writeJsonFile(input: FsWriteJsonInput, signal?: AbortSignal): Promise<FsWriteJsonOutput> {
  const text = JSON.stringify(input.value ?? null, null, input.indent ?? 2);
  if (text === undefined) throw new Error("fs.write.json: the value has no JSON form");
  const bytes = Buffer.from(`${text}\n`, "utf8");
  try {
    if (input.mode === "create") await createFile(input.path, bytes, WRITE_JSON, signal);
    // writeFileAtomic flushes the file, tries the rename again on Windows and removes the temporary file after a failure
    // A link to a file that does not exist stays a link, and the file is made where it leads
    else await writeFileAtomic(await realPathOf(resolve(input.path)), bytes);
  } catch (error) {
    throw withCallPath(error, input.path);
  }
  return { path: input.path, bytesWritten: bytes.length };
}

/**
 * Write a value as a JSON file, with a rename at the end
 */
export function fsWriteJson(input: FsWriteJsonInput, ctx?: StopContext): Promise<FsWriteJsonOutput> {
  return endAtStop(ctx?.signal, WRITE_JSON, () => writeJsonFile(input, ctx?.signal));
}
