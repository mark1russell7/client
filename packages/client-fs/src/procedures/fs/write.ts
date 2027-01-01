/**
 * write procedure
 *
 * Write content to file
 */

import { constants } from "node:fs";
import { writeFile } from "node:fs/promises";
import type * as z from "zod";
import { WRITE_DEFAULTS, withDefaults } from "../../defaults.js";
import type { WriteInput, WriteInputSchema, WriteOutput } from "../../types.js";
import { endAtStop, throwIfStopped, type StopContext } from "../../stop.js";
import { withCallPath } from "../../path-error.js";
import { NO_WAIT, refusePipe } from "./open-file.js";

/** The path of the procedure, for its errors. */
const WRITE = ["fs", "write"];

/** This function writes a file. The abort of the signal stops a long write between two parts, so the file can have a part of the content. */
export async function writeContent(input: WriteInput, signal?: AbortSignal): Promise<WriteOutput> {
  const { path, content, encoding, mode } = input;
  await refusePipe(path, WRITE);
  throwIfStopped(signal, WRITE);
  // A pipe that comes after the check does not stop the open
  const flag = constants.O_WRONLY | constants.O_CREAT | (mode === "append" ? constants.O_APPEND : constants.O_TRUNC) | NO_WAIT;
  try {
    await writeFile(path, content, { encoding: encoding as BufferEncoding, flag, ...(signal !== undefined && { signal }) });
  } catch (error) {
    throw withCallPath(error, path);
  }

  return {
    path,
    bytesWritten: Buffer.byteLength(content, encoding as BufferEncoding),
  };
}

/**
 * Write content to file
 */
export function write(input: z.input<typeof WriteInputSchema>, ctx?: StopContext): Promise<WriteOutput> {
  return endAtStop(ctx?.signal, WRITE, () => writeContent(withDefaults<WriteInput, keyof typeof WRITE_DEFAULTS>(WRITE_DEFAULTS, input), ctx?.signal));
}
