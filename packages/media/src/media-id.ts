/**
 * The id of a file from its bytes in parts. The entry `./upload` exports it.
 *
 * `crypto.subtle.digest` of a browser takes the whole file at once, so a large file fills the memory of the page. This
 * helper reads one part at a time and keeps only the state of the hash.
 */

import { createSha256 } from "@mark1russell7/rigor-generators";
import { MAX_READ_BYTES } from "./media-store.js";
import type { ByteRange } from "./ranges.js";

/** The default most bytes of one part of a hash: 512 KiB. A browser hashes such a part in a few milliseconds. */
export const DEFAULT_HASH_CHUNK_BYTES: number = 512 * 1024;

/** The options of `mediaIdOf()`. */
export interface MediaIdOptions {
  /** The size of the file in bytes. */
  readonly size: number;
  /** The most bytes of one part: 1 byte to 4 MiB. The default is `DEFAULT_HASH_CHUNK_BYTES`, 512 KiB. */
  readonly chunkBytes?: number | undefined;
  /** This signal stops the hash before the next part. The helper then throws the reason of the signal. */
  readonly signal?: { readonly aborted: boolean; readonly reason?: unknown } | undefined;
  /** This function gets the number of hashed bytes after each part. */
  readonly onProgress?: ((hashed: number) => void) | undefined;
}

/**
 * This function gives the id of a file, the SHA-256 of its bytes in 64 lowercase hex characters. It reads the parts one
 * after the other, and it holds one part at a time. A browser gives the part with `file.slice(start, end).arrayBuffer()`.
 * It throws a `RangeError` for a wrong option and for a part with a wrong number of bytes.
 */
export async function mediaIdOf(read: (range: ByteRange) => Uint8Array | Promise<Uint8Array>, options: MediaIdOptions): Promise<string> {
  const { size, signal, onProgress } = options;
  const chunkBytes = options.chunkBytes ?? DEFAULT_HASH_CHUNK_BYTES;
  if (!Number.isSafeInteger(size) || size < 0) throw new RangeError(`mediaIdOf: size is a safe integer from 0, not ${String(size)}`);
  if (!Number.isSafeInteger(chunkBytes) || chunkBytes < 1 || chunkBytes > MAX_READ_BYTES) {
    throw new RangeError(`mediaIdOf: chunkBytes is a safe integer from 1 to ${MAX_READ_BYTES}, not ${String(chunkBytes)}`);
  }
  const hash = createSha256();
  for (let start = 0; start < size; start += chunkBytes) {
    if (signal?.aborted === true) throw signal.reason ?? new Error("mediaIdOf: the signal stopped the hash");
    const range: ByteRange = { start, end: Math.min(start + chunkBytes, size) };
    const bytes = await read(range);
    if (bytes.length !== range.end - range.start) {
      throw new RangeError(`mediaIdOf: the part from ${range.start} to ${range.end} has ${bytes.length} bytes`);
    }
    hash.update(bytes);
    onProgress?.(range.end);
  }
  return hash.digest();
}
