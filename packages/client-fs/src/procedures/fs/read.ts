/**
 * The procedure `fs.read` reads a file, or a part of a file, as text.
 *
 * - `offset` and `length` give a part of the file in bytes. Without them, the procedure reads the
 *   whole file.
 * - `maxBytes` is the largest count of bytes that the procedure loads. The default is 16 MiB. A
 *   larger part gives the error `ERR_FS_FILE_TOO_LARGE`. The error comes before the read. For a file
 *   of the system with no size, it comes when the count goes over the limit.
 * - A pipe, a socket and a device give the error `ERR_FS_NOT_A_FILE` at once (`open-file.ts`).
 * - With `allowMissing`, a file that does not exist gives `content: null` and `stats: null`, and no error.
 * - The stats are those of the open file, so they belong to the content also when another file takes the name.
 * - The abort of the signal stops the read between two pieces.
 */

import type { FileHandle } from "node:fs/promises";
import type { ProcedurePath } from "@procedures/client";
import type * as z from "zod";
import { READ_DEFAULTS, withDefaults } from "../../defaults.js";
import type { MissingFileOutput, ReadInput, ReadInputSchema, ReadOutput } from "../../types.js";
import { endAtStop, throwIfStopped, type StopContext } from "../../stop.js";
import { withCallPath } from "../../path-error.js";
import { openIfPresent, openRegularFile } from "./open-file.js";
import { statOutput } from "./stat.js";

/** The path of the procedure, for its errors. */
export const READ: ProcedurePath = ["fs", "read"];

/** The largest count of bytes that a read loads when the input gives no `maxBytes`: 16 MiB. */
export const DEFAULT_MAX_BYTES: number = 16 * 1024 * 1024;

/** The largest piece in bytes of one read of the file. */
const CHUNK_BYTES = 1024 * 1024;

/** The piece in bytes for a part whose size is not known: a file of the system with no size, or a file that grows. */
const UNKNOWN_SIZE_BYTES = 64 * 1024;

/** This function gives the error of a part over the limit `maxBytes`. */
function tooLarge(path: string, maxBytes: number): RangeError {
  const message = `fs.read: the part of ${JSON.stringify(path)} to read has more than ${String(maxBytes)} bytes, the limit of this read. Give offset and length for a smaller part, or a larger maxBytes if the host permits it.`;
  return Object.assign(new RangeError(message), { code: "ERR_FS_FILE_TOO_LARGE", path });
}

/**
 * This function reads the part of an open file. It stops at the end of the file, at `length`, or with
 * an error when the count goes over `maxBytes`. It looks at the signal before each piece.
 *
 * `size` is the size of the part before the read. A buffer is as large as the bytes that stay, and one byte
 * more that finds the end. The reads fill one buffer before the next, because a read can give few bytes.
 */
async function readPart(handle: FileHandle, path: string, part: { offset: number; length: number | undefined; size: number }, maxBytes: number, look: () => void): Promise<Buffer> {
  const { offset, size } = part;
  const want = part.length ?? Number.POSITIVE_INFINITY;
  const chunks: Buffer[] = [];
  let total = 0;
  let isEnd = false;
  while (!isEnd && total < want) {
    const left = size - total;
    const chunk = Buffer.allocUnsafe(Math.min(CHUNK_BYTES, want - total, left > 0 ? left + 1 : UNKNOWN_SIZE_BYTES));
    let filled = 0;
    while (!isEnd && filled < chunk.length) {
      look();
      const { bytesRead } = await handle.read(chunk, filled, chunk.length - filled, offset === 0 ? null : offset + total);
      isEnd = bytesRead === 0;
      filled += bytesRead;
      total += bytesRead;
      if (total > maxBytes) throw tooLarge(path, maxBytes);
    }
    chunks.push(chunk.subarray(0, filled));
  }
  const [first] = chunks;
  return first !== undefined && chunks.length === 1 ? first : Buffer.concat(chunks, total);
}

/** This function opens the file of a read, after the check of the encoding. */
export async function openForRead(path: string, encoding: string): Promise<FileHandle> {
  if (!Buffer.isEncoding(encoding)) {
    const message = `fs.read: ${JSON.stringify(encoding)} is not an encoding of Node.js`;
    throw Object.assign(new TypeError(message), { code: "ERR_INVALID_ARG_VALUE" });
  }
  return openRegularFile(path, READ);
}

/** This function reads the part of an open file that the input gives, and closes the file. */
export async function readOpenFile(handle: FileHandle, input: ReadInput, signal?: AbortSignal, procedure: ProcedurePath = READ): Promise<ReadOutput> {
  const { path, encoding, offset = 0, length, maxBytes = DEFAULT_MAX_BYTES } = input;
  try {
    const { size } = await handle.stat();
    // The size of the file gives the size of the part before the read
    const part = Math.max(0, Math.min(size - offset, length ?? Number.POSITIVE_INFINITY));
    if (part > maxBytes) throw tooLarge(path, maxBytes);
    const bytes = await readPart(handle, path, { offset, length, size: part }, maxBytes, () => throwIfStopped(signal, procedure));
    return { content: bytes.toString(encoding as BufferEncoding), path, stats: statOutput(path, await handle.stat()) };
  } catch (error) {
    throw withCallPath(error, path);
  } finally {
    await handle.close();
  }
}

/** This function gives the output of a read with `allowMissing` when the file does not exist. */
export function missingFile(path: string): MissingFileOutput {
  return { path, content: null, stats: null };
}

/**
 * This function reads a file, or the part that `offset` and `length` give, and decodes it with
 * `encoding`. It loads `maxBytes` at most, or 16 MiB when the input gives no `maxBytes`.
 */
export function read(input: z.input<typeof ReadInputSchema> & { allowMissing?: false | undefined }, ctx?: StopContext): Promise<ReadOutput>;
export function read(input: z.input<typeof ReadInputSchema>, ctx?: StopContext): Promise<ReadOutput | MissingFileOutput>;
export function read(input: z.input<typeof ReadInputSchema>, ctx?: StopContext): Promise<ReadOutput | MissingFileOutput> {
  const full = withDefaults<ReadInput, keyof typeof READ_DEFAULTS>(READ_DEFAULTS, input);
  return endAtStop(ctx?.signal, READ, async () => {
    const handle = await openIfPresent(() => openForRead(full.path, full.encoding), full.allowMissing);
    return handle === undefined ? missingFile(full.path) : readOpenFile(handle, full, ctx?.signal);
  });
}
