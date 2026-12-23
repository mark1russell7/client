/**
 * The verdict of the lag gate over repeated reads. One read cannot tell a block of the code from a wait for the disk of the
 * runner: an append puts its commit on the disk, and a busy disk holds that commit for some hundreds of milliseconds.
 *
 * The code of the log does the same work in each read, so a block of the code comes back in each read. Thus the gate has two rules:
 *
 * - **Work.** No read has a block with more CPU time than the limit. One such block in one read is sufficient to fail.
 * - **Wait.** The median of the longest blocks of the reads is not over the limit.
 */

import { median } from "@mark1russell7/rigor-statistics";

/** One read of the event loop: its longest gap, and its blocks over the limit. `LoopSpan` of `@mark1russell7/lag` has this form. */
export interface LagRead {
  readonly longestMs: number;
  readonly blocks: readonly { readonly durationMs: number; readonly cpuMs?: number | undefined }[];
}

/** The verdict, with the two values that the limit holds. */
export interface LagVerdict {
  readonly pass: boolean;
  /** The most CPU time of one block, over all reads. A block with no CPU time counts with its full time. */
  readonly workMs: number;
  /** The median of the longest gaps. */
  readonly medianMs: number;
}

/** The least count of reads. With fewer, one or two waits of the disk decide the median. */
export const LEAST_READS = 5;

/** This function gives the verdict of the reads. Too few reads are an error, because they are no proof. */
export function lagVerdict(reads: readonly LagRead[], limitMs: number): LagVerdict {
  if (reads.length < LEAST_READS) throw new RangeError(`The lag gate needs ${String(LEAST_READS)} reads or more, not ${String(reads.length)}.`);
  const workMs = Math.max(0, ...reads.flatMap(({ blocks }) => blocks.map(({ durationMs, cpuMs }) => cpuMs ?? durationMs)));
  const medianMs = median(reads.map(({ longestMs }) => longestMs));
  return { pass: workMs <= limitMs && medianMs <= limitMs, workMs, medianMs };
}
