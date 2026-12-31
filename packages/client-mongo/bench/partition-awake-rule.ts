/**
 * The rule of the watch of the gate row: each case has a read in the last 7 days. A read is a pass or a block. When the
 * oldest record is younger than 7 days, a case with no read is still awake, because the nightly had fewer than 7 tries.
 * A block of the newest job is a fault of the store on `main`, because the two arms of a nightly job have that store.
 */

import type { PartitionLimitsFile } from "./partition-limits.js";
import { DEFAULT_BOUND, PARTITION_GATE_CASES, pairOf, type PairJob, type PairRead } from "./partition-pairs.js";

/** The days with no read after which the gate sleeps. */
export const AWAKE_DAYS = 7;

const DAY_MS = 86_400_000;

/** The state of one case. */
export interface AwakeRead {
  readonly case: string;
  readonly awake: boolean;
  /** This value tells if the newest job of the case blocks. */
  readonly blocks: boolean;
  readonly note: string;
}

/**
 * This function gives the state of each case of the gate row from the records of the nightly runs. The limits decide which
 * jobs have too much noise. With no file of limits (`null`), that rule is off.
 */
export function awakeOf(jobs: readonly PairJob[], limits: PartitionLimitsFile | null, now: Date, days = AWAKE_DAYS): AwakeRead[] {
  if (!(days > 0) || Number.isNaN(now.getTime())) throw new RangeError("the watch needs a time and a count of days over 0");
  const ageOf = (job: Pick<PairJob, "at" | "file">): number => {
    const age = (now.getTime() - new Date(job.at).getTime()) / DAY_MS;
    if (Number.isNaN(age)) throw new RangeError(`${job.file} has no time`);
    return age;
  };
  return PARTITION_GATE_CASES.map((name) => {
    const limit = limits?.cases[name] ?? null;
    const reads: PairRead[] = jobs.filter((job) => job.case === name).map((job) => pairOf(job, limit)).filter((read) => read.bound === DEFAULT_BOUND);
    const recent = reads.filter((read) => ageOf(read) <= days);
    const good = recent.filter((read) => read.outcome !== "no read").length;
    const newest = reads.toSorted((a, b) => ageOf(a) - ageOf(b))[0];
    const words = recent.filter((read) => read.outcome === "block").map((read) => ` A job blocks: ${read.note}.`).join("");
    const oldest = Math.max(0, ...reads.map(ageOf));
    const awake = good > 0 || (recent.length > 0 && oldest < days);
    const end = good > 0 ? "" : awake ? ` The oldest record is ${oldest.toFixed(1)} days old, so the watch waits.` : " The gate sleeps: no runner gave it a read.";
    return { case: name, awake, blocks: newest?.outcome === "block", note: `${name}: ${good} of ${recent.length} jobs gave a read in the last ${days} days.${end}${words}` };
  });
}
