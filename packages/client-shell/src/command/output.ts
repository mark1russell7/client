/**
 * Collect the output of a stream as bytes, with a limit.
 *
 * The collector decodes the bytes once at the end, so a multibyte character split across two
 * chunks stays whole (BUGS-2026-07 L4). Past the limit, it keeps the first bytes ("head") or the
 * last bytes ("tail"), so a program that prints without end cannot fill the memory.
 *
 * A program can write its output in very small parts. A `Buffer` for each part needs much more memory than its bytes, so the
 * collector copies small parts into blocks. Thus the limit of the bytes is also a limit of the memory.
 */

import { constants } from "node:buffer";
import { byteLimitFault } from "./byte-limit.js";

/** The default limit of each output stream. */
export const DEFAULT_MAX_OUTPUT_BYTES: number = 64 * 1024 * 1024;

/** The size of the first block of small parts. Each new block is two times larger, up to `BLOCK_BYTES`. */
const FIRST_BLOCK_BYTES = 1024;
/** The largest block of small parts. A part of this size or more is not copied. */
const BLOCK_BYTES = 64 * 1024;

/** The options of an `OutputCollector` that a test can set. */
export interface OutputCollectorOptions {
  /** The most characters of a text (default: the longest string of Node). A longer text has the bytes that fit. */
  readonly maxTextLength?: number | undefined;
}

/** This function gives the most bytes whose text has `length` characters or fewer, in this encoding. */
function bytesOfText(length: number, encoding: BufferEncoding): number {
  if (encoding === "hex") return Math.floor(length / 2);
  // Three bytes are four characters
  if (encoding === "base64" || encoding === "base64url") return Math.floor(length / 4) * 3;
  return length;
}

const isUtf8 = (encoding: BufferEncoding): boolean => /^utf-?8$/i.test(encoding);

/** This function gives the bytes with no part of a UTF-8 character at the start. A cut can leave up to 3 bytes of one. */
function withoutCutStart(data: Buffer): Buffer {
  let start = 0;
  while (start < data.length && start < 3 && (data[start]! & 0xc0) === 0x80) start++;
  return data.subarray(start);
}

/** This function gives the bytes with no part of a UTF-8 character at the end. */
function withoutCutEnd(data: Buffer): Buffer {
  for (let back = 1; back <= 3 && back <= data.length; back++) {
    const byte = data[data.length - back]!;
    if ((byte & 0xc0) === 0x80) continue;
    const size = byte >= 0xf0 ? 4 : byte >= 0xe0 ? 3 : byte >= 0xc0 ? 2 : 1;
    return size > back ? data.subarray(0, data.length - back) : data;
  }
  return data;
}

/** The collector of one output stream. A limit that is negative or `NaN` is a `RangeError`. */
export class OutputCollector {
  private readonly limit: number;
  private readonly keep: "head" | "tail";
  private readonly maxTextLength: number;

  private chunks: Buffer[] = [];
  /** The block that takes the small parts, with its used bytes. It comes after each chunk. */
  private block: Buffer | undefined;
  private blockFrom = 0;
  private blockTo = 0;
  private bytes = 0;
  truncated = false;

  constructor(
    limit: number = DEFAULT_MAX_OUTPUT_BYTES,
    keep: "head" | "tail" = "head",
    options: OutputCollectorOptions = {},
  ) {
    const fault = byteLimitFault("limit", limit);
    if (fault !== undefined) throw new RangeError(fault);
    this.limit = Math.floor(limit);
    this.keep = keep;
    this.maxTextLength = options.maxTextLength ?? constants.MAX_STRING_LENGTH;
  }

  add(chunk: Buffer): void {
    if (this.keep === "head") {
      const room = this.limit - this.bytes;
      if (chunk.length > room) this.truncated = true;
      if (room > 0) this.store(chunk.length > room ? chunk.subarray(0, room) : chunk);
      return;
    }
    this.store(chunk);
    // Drop whole chunks from the start while the rest is above the limit, then cut the first one
    while (this.bytes > this.limit) {
      const excess = this.bytes - this.limit;
      const first = this.chunks[0];
      this.truncated = true;
      if (first === undefined) {
        this.blockFrom += excess;
        this.bytes -= excess;
      } else if (first.length <= excess) {
        this.chunks.shift();
        this.bytes -= first.length;
      } else {
        this.chunks[0] = first.subarray(excess);
        this.bytes -= excess;
      }
    }
  }

  private store(part: Buffer): void {
    if (part.length === 0) return;
    this.bytes += part.length;
    if (part.length >= BLOCK_BYTES) {
      this.seal();
      this.chunks.push(part);
      return;
    }
    if (this.block === undefined || this.blockTo + part.length > this.block.length) {
      const size = this.block === undefined ? FIRST_BLOCK_BYTES : Math.min(BLOCK_BYTES, this.block.length * 2);
      this.seal();
      this.block = Buffer.allocUnsafeSlow(Math.max(size, part.length));
    }
    part.copy(this.block, this.blockTo);
    this.blockTo += part.length;
  }

  /** This method puts the used bytes of the block after the chunks. */
  private seal(): void {
    if (this.block !== undefined && this.blockTo > this.blockFrom) this.chunks.push(this.block.subarray(this.blockFrom, this.blockTo));
    this.block = undefined;
    this.blockFrom = 0;
    this.blockTo = 0;
  }

  /** This method gives the collected bytes of a UTF-8 output, with no part of a character at a cut of the start. */
  wholeStart(): Buffer {
    return this.truncated && this.keep === "tail" ? withoutCutStart(this.buffer()) : this.buffer();
  }

  /** This method gives the collected bytes, as the program wrote them. A cut can be in the middle of a character. */
  buffer(): Buffer {
    return Buffer.concat(this.block === undefined ? this.chunks : [...this.chunks, this.block.subarray(this.blockFrom, this.blockTo)]);
  }

  /**
   * This method gives the collected bytes as a text. A UTF-8 text has no part of a character at a cut. A string of Node has
   * a longest length. When the text is longer, the method gives the part that fits, and `truncated` is true.
   */
  text(encoding: BufferEncoding = "utf8"): string {
    let data = this.buffer();
    const most = bytesOfText(this.maxTextLength, encoding);
    if (data.length > most) {
      this.truncated = true;
      data = this.keep === "head" ? data.subarray(0, most) : data.subarray(data.length - most);
    }
    if (this.truncated && isUtf8(encoding)) data = this.keep === "head" ? withoutCutEnd(data) : withoutCutStart(data);
    return data.toString(encoding);
  }
}
