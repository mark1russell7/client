/**
 * fs.hash procedure (roadmap R44)
 *
 * The hash of a file. The procedure reads the file in parts, so a large file does not fill the
 * memory, and an abort stops the read between two parts.
 */

import type { ProcedurePath } from "@procedures/client";
import { createHash } from "node:crypto";
import type { FileHandle } from "node:fs/promises";
import type { FsHashInput, FsHashOutput } from "../../types.js";
import { endAtStop, throwIfStopped, type StopContext } from "../../stop.js";
import { withCallPath } from "../../path-error.js";
import { openRegularFile } from "./open-file.js";

/** The path of the procedure, for its errors. */
export const HASH: ProcedurePath = ["fs", "hash"];

/** The size in bytes of one part of the file. */
const PART_BYTES = 256 * 1024;

/** This function gives the hash of an open file, and closes the file. A file with more bytes than `maxBytes` is an error. */
export async function hashOpenFile(handle: FileHandle, input: FsHashInput, signal?: AbortSignal): Promise<FsHashOutput> {
  try {
    const algorithm = input.algorithm ?? "sha256";
    const hash = createHash(algorithm);
    const part = Buffer.allocUnsafe(PART_BYTES);
    let size = 0;
    const check = (bytes: number): void => {
      if (input.maxBytes === undefined || bytes <= input.maxBytes) return;
      const message = `fs.hash: the file has more than ${String(input.maxBytes)} bytes, the limit of this hash.`;
      throw Object.assign(new RangeError(message), { code: "ERR_FS_FILE_TOO_LARGE", path: input.path });
    };
    check((await handle.stat()).size);
    for (;;) {
      throwIfStopped(signal, HASH);
      const { bytesRead } = await handle.read(part, 0, PART_BYTES, null);
      if (bytesRead === 0) break;
      size += bytesRead;
      // The file can grow, and a file of the system has no size
      check(size);
      hash.update(part.subarray(0, bytesRead));
    }
    return { path: input.path, algorithm, hash: hash.digest("hex"), size };
  } catch (error) {
    throw withCallPath(error, input.path);
  } finally {
    await handle.close();
  }
}

/**
 * The hash of a file
 */
export function fsHash(input: FsHashInput, ctx?: StopContext): Promise<FsHashOutput> {
  return endAtStop(ctx?.signal, HASH, async () => hashOpenFile(await openRegularFile(input.path, HASH), input, ctx?.signal));
}
