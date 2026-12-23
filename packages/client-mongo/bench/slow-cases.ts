/**
 * The cases of the slow partition bench. The case `slow-<n>` has `n` slow partitions
 * in `PARTITIONS` partitions on one source.
 */

import { quantile } from "@mark1russell7/rigor-statistics";

/** The partitions of each case. */
export const PARTITIONS = 1000;

/** The slow partitions of the cases. The number 32 is the limit of the passes at one time. */
const SLOW_COUNTS = [0, 1, 32, 100] as const;

/** The time of a pass of a slow partition. */
export const SLOW_MS = 5_000;

/** The changes in normal partitions, one each `PROBE_EVERY_MS`, and the time that they cover. */
export const PROBES = 40;

/** The time between two changes in normal partitions. */
export const PROBE_EVERY_MS = 500;

/** All cases. */
export const SLOW_CASES: readonly string[] = SLOW_COUNTS.map((count) => `slow-${count}`);

/** This function reads the slow partitions of a case. */
export function parseSlowCase(id: string): number {
  const count = Number(id.replace("slow-", ""));
  if (!SLOW_CASES.includes(id)) throw new RangeError(`this case is not known: ${id}`);
  return count;
}

/**
 * This function gives the stages that make a pass of a view slow. The sleep runs on the server, so
 * the pass holds its place and its connection, as a large collection does, with almost no use of the
 * processor. The guard of the store refuses `$function`, so the guard of the bench adds these stages
 * after its own scope.
 */
export function slowStages(): object[] {
  return [{ $limit: 1 }, { $set: { slept: { $function: { body: `function() { sleep(${SLOW_MS}); return 1; }`, args: [], lang: "js" } } } }];
}

/** The time that a slow view can add to the 95th percentile of the changes in normal partitions, as a multiple of the case with no slow partition. */
export interface SlowRatio {
  readonly case: string;
  /** The 95th percentile of the case over the same of `slow-0`, or `null` when an arm has no changes that ended. */
  readonly ratio: number | null;
}

/**
 * This function gives the ratio of each case over the case with no slow partition, in one arm. A change with no row before the cap counts
 * with the cap, so a lost change makes the ratio larger and does not leave the figures.
 */
export function slowRatios(counts: readonly Pick<SlowCount, "case" | "probeMs" | "probesLost" | "capMs">[]): SlowRatio[] {
  const p95 = (id: string): number | undefined => {
    const times = counts.filter((row) => row.case === id).flatMap((row) => [...row.probeMs, ...Array.from({ length: row.probesLost }, () => row.capMs)]);
    return times.length === 0 ? undefined : quantile(times, 0.95);
  };
  const quiet = p95("slow-0");
  return SLOW_CASES.filter((id) => id !== "slow-0").map((id) => {
    const own = p95(id);
    return { case: id, ratio: quiet === undefined || own === undefined ? null : own / quiet };
  });
}

/** One line of the counts of a child. A time is in milliseconds. */
export interface SlowCount {
  readonly job: string;
  readonly arm: string;
  readonly case: string;
  readonly ready: boolean;
  readonly readyMs: number;
  /** The time from each change in a normal partition to the new row of its view, in the order of the changes. */
  readonly probeMs: readonly number[];
  /** The changes whose row did not come before the cap. */
  readonly probesLost: number;
  /** The cap of the child. */
  readonly capMs: number;
  /** The time from the changes in the slow partitions until no pass is in flight. */
  readonly slowEndMs: number;
  readonly blockMs: number;
  /** The warnings and the errors of the materializer in this child, as `<level>: <message>` with the count of each. */
  readonly logged: Readonly<Record<string, number>>;
}
