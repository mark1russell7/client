/**
 * The records behind the limits of the speed gate of the store. An artifact of a CI run stays 90 days, so `gate-records.json` keeps
 * the ratios of each pair. The limits of `gate-limit.json` come from these ratios, and a test calculates them again.
 */

import type { JobRecords, PairedTime } from "@mark1russell7/rigor-bench";
import { caseLimits } from "./gate-verdict.js";

/** The pairs of one case of one job. The entry `i` of each list is the round `i`. */
export interface PackedCase {
  /** The arm that started first in each round of the head, one letter for each round. */
  readonly first: string;
  /** The same for the second copy of the base. A fresh child of a read case turns this order against the order of the head. */
  readonly aaFirst: string;
  /** The time of the head over the time of the base. */
  readonly candidate: readonly number[];
  /** The time of the second copy of the base over the time of the base. */
  readonly aa: readonly number[];
}

/** One CI run of one source: the cases of each job. */
export interface PackedRun {
  readonly run: string;
  readonly jobs: Readonly<Record<string, Readonly<Record<string, PackedCase>>>>;
}

/** The file of the records. The run `i` of `reads` and the run `i` of `writes` make one read of the gate. */
export interface GateRecords {
  readonly why: string;
  readonly reads: readonly PackedRun[];
  readonly writes: readonly PackedRun[];
}

/** This function packs the named cases of the jobs of one run. A ratio keeps 5 decimals, which is less than the step of a limit. */
export function packRun(run: string, jobs: readonly JobRecords[], cases: readonly string[]): PackedRun {
  const ordered = (rows: readonly PairedTime[], name: string): PairedTime[] => rows.filter((row) => row.case === name).sort((a, b) => a.round - b.round);
  const ratios = (rows: readonly PairedTime[]): number[] => rows.map((row) => Number((row.b / row.a).toFixed(5)));
  const orderOf = (rows: readonly PairedTime[]): string => rows.map((row) => row.first).join("");
  const pack = (job: JobRecords, name: string): PackedCase => {
    const candidate = ordered(job.candidate, name);
    const aa = ordered(job.aa, name);
    return { first: orderOf(candidate), aaFirst: orderOf(aa), candidate: ratios(candidate), aa: ratios(aa) };
  };
  return { run, jobs: Object.fromEntries(jobs.map((job) => [job.job, Object.fromEntries(cases.map((name) => [name, pack(job, name)]))])) };
}

/** This function gives the records of the jobs of packed runs. Runs with different cases join by the label of the job. */
export function unpackRuns(...runs: readonly PackedRun[]): JobRecords[] {
  const jobs = new Map<string, { candidate: PairedTime[]; aa: PairedTime[] }>();
  for (const [job, cases] of runs.flatMap((run) => Object.entries(run.jobs))) {
    const own = jobs.get(job) ?? { candidate: [], aa: [] };
    jobs.set(job, own);
    for (const [name, packed] of Object.entries(cases)) {
      const rows = (ratios: readonly number[], order: string): PairedTime[] => ratios.map((ratio, round) => ({ case: name, round, first: order[round] === "b" ? "b" : "a", a: 1, b: ratio }));
      own.candidate.push(...rows(packed.candidate, packed.first));
      own.aa.push(...rows(packed.aa, packed.aaFirst));
    }
  }
  return [...jobs].map(([job, records]) => ({ job, ...records }));
}

/** This function gives the jobs of each read of the gate: the reads and the writes of the runs with one index. */
export function gateReads(records: GateRecords): JobRecords[][] {
  if (records.reads.length !== records.writes.length) throw new RangeError(`the records have ${records.reads.length} runs of the reads and ${records.writes.length} runs of the writes`);
  return records.reads.map((reads, index) => unpackRuns(reads, records.writes[index]!));
}

/** The worst value of the runs, the least, and the limit of the formula. */
export interface LimitOfRuns {
  readonly worst: number;
  readonly least: number;
  readonly limit: number;
}

/** This function gives the formula of the limits: the worst value over the runs plus the spread of the values. */
export function limitOf(values: readonly number[]): LimitOfRuns {
  const worst = Math.max(...values);
  const least = Math.min(...values);
  return { worst, least, limit: worst + (worst - least) };
}

/** This function gives the limit of each case from the records of the runs, at the level of the cases that the gate reads. */
export function limitsOf(runs: readonly (readonly JobRecords[])[], reportOnly: readonly string[] = []): Record<string, LimitOfRuns> {
  const least = runs.map((jobs) => caseLimits(jobs, reportOnly));
  return Object.fromEntries(Object.keys(least[0] ?? {}).map((name) => [name, limitOf(least.map((limits) => limits[name] ?? Number.POSITIVE_INFINITY))]));
}
