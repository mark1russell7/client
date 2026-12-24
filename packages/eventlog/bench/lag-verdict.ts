/**
 * The verdict of the lag gate over repeated reads. Each read is one fresh process, with a witness process next to it.
 *
 * - **The limit.** A block of the event loop over the limit fails. The time is the wall-clock time, because a caller waits
 *   that long. A wait for the disk counts as much as work of the code.
 * - **The stall of the host.** The witness is a second process that commits to the same disk and runs no code of the log.
 *   When the host stops, the two processes stop at the same time. The part of a block that the witness shares is not a cost of
 *   the code, so the verdict subtracts it. The CPU time of a block always counts, because only the code uses it.
 * - **A lone wait.** The host can also stop one process and not its witness. Thus a wait that the witness does not share fails
 *   when it comes in a second read. Each read does the same work, so a wait of the code comes back. A block of work fails in
 *   one read.
 * - **The base.** Code that floods the disk can stop the witness too. Thus a block that the witness explains fails when it
 *   comes back in most of the reads, and the two equal arms of the base do not show it.
 */

import { median } from "@mark1russell7/rigor-statistics";

/** A time in which a process did not run. The start is in milliseconds of the wall clock, so two processes can compare it. */
export interface Stall {
  readonly startedAt: number;
  readonly durationMs: number;
}

/** A block of the event loop over the limit. */
export interface LagBlock {
  readonly durationMs: number;
  readonly cpuMs?: number | undefined;
  /** The part of the block in which the witness did not run. A read with no witness has no value, and the full time counts. */
  readonly stallMs?: number | undefined;
}

/** One read of the event loop: its longest gap, and its blocks over the limit. */
export interface LagRead {
  readonly longestMs: number;
  readonly blocks: readonly LagBlock[];
}

/** The verdict, with its evidence. */
export interface LagVerdict {
  readonly pass: boolean;
  /** The longest time that counts for the code, over all reads. The limit holds this value. */
  readonly chargedMs: number;
  /** The count of the reads with a block over the limit that the witness explains. */
  readonly stalled: number;
  /** The count of the reads with a wait over the limit that the witness does not explain. Two such reads fail. */
  readonly waits: number;
  /** Evidence: the longest gap of all reads, with the stalls of the host. */
  readonly longestMs: number;
  /** Evidence: the median of the longest gaps. */
  readonly medianMs: number;
  /** Evidence: the most CPU time of one block, over all reads. A block with no CPU time counts with its full time. */
  readonly workMs: number;
}

/** The longest block of the event loop, in milliseconds. */
export const BLOCK_LIMIT_MS = 250;

/** The least count of reads. With fewer, a rare block stays hidden too easily. */
export const LEAST_READS = 5;

/** This function gives the time of a block that the stalls cover. The stalls of one process do not overlap. */
export function stallOf(block: Stall, stalls: readonly Stall[]): number {
  const end = block.startedAt + block.durationMs;
  return stalls.reduce((sum, stall) => sum + Math.max(0, Math.min(end, stall.startedAt + stall.durationMs) - Math.max(block.startedAt, stall.startedAt)), 0);
}

/** The time of a block that counts for the code. */
const charged = ({ durationMs, cpuMs = 0, stallMs = 0 }: LagBlock): number => Math.max(durationMs - stallMs, cpuMs);

/** The CPU time of a block. A block with no CPU time counts with its full time. */
const work = ({ durationMs, cpuMs }: LagBlock): number => cpuMs ?? durationMs;

/** This function counts the reads with a block over the limit. */
const over = (reads: readonly LagRead[], limitMs: number): number => reads.filter(({ longestMs }) => longestMs > limitMs).length;

/**
 * This function gives the verdict of the reads of one arm. The base has the reads of each of its two equal arms.
 * Too few reads are an error, because they are no proof.
 */
export function lagVerdict(reads: readonly LagRead[], limitMs: number, base: readonly (readonly LagRead[])[] = []): LagVerdict {
  if (reads.length < LEAST_READS) throw new RangeError(`The lag gate needs ${String(LEAST_READS)} reads or more, not ${String(reads.length)}.`);
  const longest = reads.map(({ longestMs }) => longestMs);
  const timeOf = ({ longestMs, blocks }: LagRead, time: (block: LagBlock) => number): number => (longestMs > limitMs && blocks.length > 0 ? Math.max(...blocks.map(time)) : longestMs);
  const full = reads.map((read) => timeOf(read, charged));
  const worked = reads.map((read) => timeOf(read, work));
  const waits = full.filter((time, index) => time > limitMs && worked[index]! <= limitMs).length;
  const times = waits > 1 ? full : full.map((time, index) => (time > limitMs ? worked[index]! : time));
  const stalled = full.filter((time, index) => time <= limitMs && longest[index]! > limitMs).length;
  const comesBack = stalled * 2 > reads.length && !base.some((arm) => over(arm, limitMs) * 2 > arm.length);
  const chargedMs = Math.max(...times);
  return {
    pass: chargedMs <= limitMs && !comesBack,
    chargedMs,
    stalled,
    waits,
    longestMs: Math.max(...longest),
    medianMs: median(longest),
    workMs: Math.max(0, ...reads.flatMap(({ blocks }) => blocks.map(work))),
  };
}
