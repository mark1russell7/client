/**
 * The block ratio of a paired write child. The child sends its bursts in blocks of the order A B B A. A slow period of
 * the runner that is longer than a block falls on both arms of the block, so it does not move the ratio of that block. The
 * median over the blocks then drops a block with a stall in it. The ratio of the medians of the two arms has neither of
 * these: a slow period over a part of the child moves the medians of the arms by different amounts.
 *
 * A record keeps the form of `PairedTime`: `a` is the median burst of the base, and `b` is `a` times the block ratio.
 * This file is local until `pairedChild` of rigor-bench gives the block ratio.
 */

import { childTimes, pairedChildOrder, type ChildRecords, type ChildSource } from "@mark1russell7/rigor-bench";
import { median } from "@mark1russell7/rigor-statistics";

/** The samples of one arm in one block: A B B A gives two of each arm. */
const ARM_SAMPLES = 2;

/** The order of the samples of a child, as `pairedChildOrder` gives it. */
type ChildOrder = ReturnType<typeof pairedChildOrder>;

/** This function gives the log ratio B over A of each block, from the times of each arm in their order. */
export function blockLogRatios(a: readonly number[], b: readonly number[]): number[] {
  if (a.length !== b.length || a.length === 0 || a.length % ARM_SAMPLES !== 0) throw new RangeError(`the arms of the blocks have ${a.length} and ${b.length} samples`);
  const sum = (times: readonly number[], block: number): number => times[block * ARM_SAMPLES]! + times[block * ARM_SAMPLES + 1]!;
  return Array.from({ length: a.length / ARM_SAMPLES }, (_, block) => Math.log(sum(b, block) / sum(a, block)));
}

/** This function gives the records of a child whose `b` holds the median of the block ratios, from the order and the times of its samples. */
export function blockRecords(records: ChildRecords, order: ChildOrder, times: readonly number[]): ChildRecords {
  const { candidate, aa } = childTimes(order, times);
  const ratioOf = (a: readonly number[], b: readonly number[]): number => Math.exp(median(blockLogRatios(a, b)));
  return {
    candidate: { ...records.candidate, b: records.candidate.a * ratioOf(candidate.base, candidate.candidate) },
    aa: { ...records.aa, b: records.aa.a * ratioOf(aa.base, aa.copy) },
  };
}

/** This function gives the times of a child in the order of its samples, from the counted bursts of each source in their order. */
export function timesInOrder(order: ChildOrder, bursts: Readonly<Record<ChildSource, readonly number[]>>): number[] {
  const next: Record<ChildSource, number> = { base: 0, candidate: 0, copy: 0 };
  const times = order.map(({ source }) => {
    const time = bursts[source][next[source]++];
    if (time === undefined) throw new RangeError(`the source ${source} has fewer bursts than the order of the child`);
    return time;
  });
  for (const source of Object.keys(next) as ChildSource[]) {
    if (bursts[source].length !== next[source]) throw new RangeError(`the source ${source} has ${bursts[source].length} bursts, and the order has ${next[source]}`);
  }
  return times;
}
