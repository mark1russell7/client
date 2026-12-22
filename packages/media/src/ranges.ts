/**
 * The byte ranges of a file that a store has, and the chunk plan of the bytes that it does not have.
 *
 * Chunks go in parallel, so they arrive in any order. Thus the store keeps a set of ranges, not one count. A range is
 * half-open: `start` is the first byte, and `end` is the byte after the last. A range set is in its normal form when
 * its ranges are sorted, not empty, and have a gap between each two. Each function here gives the normal form.
 *
 * The set is the range set of integers of `@mark1russell7/collections`. This file adds the rule of bytes: no byte is before 0.
 */

import * as integers from "@mark1russell7/collections";

/** A half-open range of bytes: from `start` to `end - 1`. */
export interface ByteRange {
  readonly start: number;
  readonly end: number;
}

/** This function tells if a value is a range with two safe integers and `0 <= start <= end`. */
export function isByteRange(value: unknown): value is ByteRange {
  return integers.isIntegerRange(value) && value.start >= 0;
}

/** This function gives the list again. It throws a `RangeError` when a range of the list is not a byte range. */
function byteRanges(set: readonly ByteRange[]): readonly ByteRange[] {
  for (const range of set) {
    if (!isByteRange(range)) {
      throw new RangeError(`The range ${JSON.stringify(range)} is not a byte range: it needs safe integers with 0 <= start <= end`);
    }
  }
  return set;
}

/** This function gives the range of each byte of a file. */
function fileRange(size: number): ByteRange {
  if (!Number.isSafeInteger(size) || size < 0) throw new RangeError(`The size ${size} is not a safe integer of 0 or more`);
  return { start: 0, end: size };
}

/** This function gives the normal form of a list of ranges. The ranges that touch or overlap become one range. */
export function normalizeRanges(ranges: readonly ByteRange[]): ByteRange[] {
  return integers.normalizeRanges(byteRanges(ranges));
}

/** This function adds one range to a range set, and gives the normal form. */
export function addRange(ranges: readonly ByteRange[], range: ByteRange): ByteRange[] {
  return normalizeRanges([...ranges, range]);
}

/** This function gives the number of bytes in a range set. An overlap counts once. */
export function rangeBytes(ranges: readonly ByteRange[]): number {
  return integers.rangeLength(byteRanges(ranges));
}

/** This function gives the ranges of `0` to `size` that are not in the range set. A byte at `size` or after is ignored. */
export function missingRanges(size: number, ranges: readonly ByteRange[]): ByteRange[] {
  return integers.missingRanges(fileRange(size), byteRanges(ranges));
}

/**
 * This function gives the chunks that send the missing bytes of a file. Each chunk is in one cell of the grid of
 * `chunkSize`, so a chunk after a cut has the same bounds as before the cut. Each chunk has `chunkSize` bytes or fewer.
 */
export function planChunks(size: number, chunkSize: number, received: readonly ByteRange[] = []): ByteRange[] {
  return integers.planChunks(fileRange(size), chunkSize, byteRanges(received));
}
