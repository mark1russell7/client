/**
 * The cases of the slow partition bench. The case `slow-<n>` has `n` slow partitions
 * in `PARTITIONS` partitions on one source, and the materializer knows them from the start. In the case `new-<n>`, the views of
 * `n` partitions become slow after the start.
 */

import { quantile } from "@mark1russell7/rigor-statistics";

/** The partitions of each case. */
export const PARTITIONS = 1000;

/** The slow partitions of the cases. The number 32 is the limit of the passes at one time. */
const SLOW_COUNTS = [0, 1, 32, 100] as const;

/** The time of a pass of a slow partition. */
export const SLOW_MS = 5_000;

/**
 * The time of the run of a known slow view at the start. It is over the limit of a slow view (1 s), so the materializer knows the view.
 * The start runs one view at a time, so 100 views of `SLOW_MS` make a start of more than 8 minutes.
 */
export const START_SLOW_MS = 1_200;

/** The least cap of one child, in seconds. The start of `slow-100` alone runs 100 views of `START_SLOW_MS`. */
const LEAST_CAP_S = 240;

/** The most rounds of one CI job. One round of all cases is approximately 25 minutes, and the job has 60 minutes. */
const MOST_ROUNDS = 1;

/** This function refuses the inputs with which a job loses its cases: the default inputs of the workflow are for the shorter suites. */
export function checkSlowInputs(rounds: number, capSeconds: number): void {
  if (rounds > MOST_ROUNDS) throw new RangeError(`the suite slow needs rounds ${MOST_ROUNDS}, not ${rounds}: use more jobs`);
  if (!(capSeconds >= LEAST_CAP_S)) throw new RangeError(`the suite slow needs cap_seconds ${LEAST_CAP_S} or more, not ${capSeconds}`);
}

/** The changes in normal partitions, one each `PROBE_EVERY_MS`, and the time that they cover. */
export const PROBES = 40;

/** The time between two changes in normal partitions. */
export const PROBE_EVERY_MS = 500;

/** The partitions that become slow in the cases `new-<n>`: as many as the places of the passes, and more. */
const NEW_COUNTS = [32, 100] as const;

/** The cases with known slow partitions. */
export const SLOW_CASES: readonly string[] = SLOW_COUNTS.map((count) => `slow-${count}`);

/** This function reads the slow partitions of a case. */
export function parseSlowCase(id: string): number {
  const count = Number(id.replace("slow-", ""));
  if (!SLOW_CASES.includes(id)) throw new RangeError(`this case is not known: ${id}`);
  return count;
}

/** The cases with partitions that become slow. */
export const NEW_CASES: readonly string[] = NEW_COUNTS.map((count) => `new-${count}`);

/** All cases of the timed bench. */
export const TIMED_CASES: readonly string[] = [...SLOW_CASES, ...NEW_CASES];

/** This function reads a case of the timed bench: the count of the slow partitions, and `true` when they become slow after the start. */
export function parseTimedCase(id: string): { readonly slow: number; readonly isNew: boolean } {
  return NEW_CASES.includes(id) ? { slow: Number(id.replace("new-", "")), isNew: true } : { slow: parseSlowCase(id), isNew: false };
}

/**
 * This function gives the stages that make a pass of a view slow. The sleep runs on the server, so
 * the pass holds its place and its connection, as a large collection does, with almost no use of the
 * processor. The guard of the store refuses `$function`, so the guard of the bench adds these stages
 * after its own scope.
 */
export function slowStages(sleepMs: number): object[] {
  return [{ $limit: 1 }, { $set: { slept: { $function: { body: `function() { sleep(${String(sleepMs)}); return 1; }`, args: [], lang: "js" } } } }];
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
  return TIMED_CASES.filter((id) => id !== "slow-0").map((id) => {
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
