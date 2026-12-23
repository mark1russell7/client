/**
 * The verdict of the lag gate over repeated reads.
 *
 * - **The rule.** Each block of the event loop over the limit fails, in each read. The time is the wall-clock time, because
 *   a caller waits that long. A wait for the disk counts as much as work of the code.
 * - **The evidence.** The median of the reads and the most CPU time of one block have no part in the rule. They tell the
 *   reader of a red gate if the block comes back, and if it is work or a wait.
 */

import { median } from "@mark1russell7/rigor-statistics";

/** One read of the event loop: its longest gap, and its blocks over the limit. `LoopSpan` of `@mark1russell7/lag` has this form. */
export interface LagRead {
  readonly longestMs: number;
  readonly blocks: readonly { readonly durationMs: number; readonly cpuMs?: number | undefined }[];
}

/** The verdict, with its evidence. */
export interface LagVerdict {
  readonly pass: boolean;
  /** The longest gap of all reads. The limit holds this value. */
  readonly longestMs: number;
  /** Evidence: the median of the longest gaps. */
  readonly medianMs: number;
  /** Evidence: the most CPU time of one block, over all reads. A block with no CPU time counts with its full time. */
  readonly workMs: number;
}

/** The least count of reads. With fewer, a rare block stays hidden too easily. */
export const LEAST_READS = 5;

/** This function gives the verdict of the reads. Too few reads are an error, because they are no proof. */
export function lagVerdict(reads: readonly LagRead[], limitMs: number): LagVerdict {
  if (reads.length < LEAST_READS) throw new RangeError(`The lag gate needs ${String(LEAST_READS)} reads or more, not ${String(reads.length)}.`);
  const longest = reads.map(({ longestMs }) => longestMs);
  const longestMs = Math.max(...longest);
  const workMs = Math.max(0, ...reads.flatMap(({ blocks }) => blocks.map(({ durationMs, cpuMs }) => cpuMs ?? durationMs)));
  return { pass: longestMs <= limitMs, longestMs, medianMs: median(longest), workMs };
}
