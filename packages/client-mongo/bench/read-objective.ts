/**
 * The objectives of a burst of change reads, from the counts of the read benches.
 *
 * - In round trips: the p95 of a query of the same pool in the burst, over the round trip. The share of the pool controls it
 *   when the connections wait on the network.
 * - Over the quiet time: the p95 of a query over its quiet p95, for the same pool and for another client of the server. At a
 *   short round trip, the work of the server sets both, and each client pays it.
 *
 * The gain of the limit compares the arm with no limit and the arm `after` in the same job, for the same pool, for the other
 * client and for the time of the burst.
 *
 * The quiet p95 is the median of the arm `before` in the same job and case. That arm reads one item at a time.
 */

import type { GateRecordCase } from "@mark1russell7/rigor-bench";
import { median } from "@mark1russell7/rigor-statistics";
import type { ReadCount } from "./read-cases.js";

/** The objective of the limit of change reads: the p95 of other queries of the pool in a burst, in round trips. */
export const OBJECTIVE_ROUND_TRIPS = 1.5;

/** The objective of one arm and one case. */
export interface ObjectiveRow {
  readonly arm: string;
  readonly case: string;
  readonly roundTripMs: number;
  readonly p95Ms: number;
  /** The median p95 of the same pool in round trips, and the worst child. */
  readonly ratio: number;
  readonly worst: number;
  /** The p95 of the same pool over its quiet p95: the median and the worst child. The value is `null` when no job has the arm `before`. */
  readonly quiet: number | null;
  readonly quietWorst: number | null;
  /** The p95 of another client over its quiet p95: the median and the worst child. */
  readonly otherQuiet: number | null;
  readonly otherQuietWorst: number | null;
  /** True when the median stays within `OBJECTIVE_ROUND_TRIPS`. */
  readonly holds: boolean;
}

const round = (value: number, digits: number): number => Number(value.toFixed(digits));

/** This function reads the delay of a run in milliseconds. A delay can have a fraction: 0.5 and 1.6 are short round trips. */
export function parseDelay(text: string): number {
  if (!/^\d{1,3}(\.\d{1,3})?$/.test(text)) throw new RangeError(`--delay must be a number of milliseconds from 0 to 999.999, not ${text}`);
  return Number(text);
}

/** This function gives the objective of each arm and case, except of the arm `before`. */
export function objectiveRows(counts: readonly ReadCount[]): ObjectiveRow[] {
  const groups = new Map<string, ReadCount[]>();
  for (const row of counts) {
    const key = `${row.case}|${row.arm}`;
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  /** The p95 of each child over the quiet p95 of its job and case. */
  const overQuiet = (rows: readonly ReadCount[], measure: "probeP95Ms" | "otherP95Ms"): { median: number | null; worst: number | null } => {
    const ratios = rows.flatMap((row) => {
      const before = (groups.get(`${row.case}|before`) ?? []).filter((other) => other.job === row.job).map((other) => other[measure]);
      return before.length === 0 ? [] : [row[measure] / median(before)];
    });
    return ratios.length === 0 ? { median: null, worst: null } : { median: round(median(ratios), 2), worst: round(Math.max(...ratios), 2) };
  };
  return [...groups.values()]
    .filter((rows) => rows[0]!.arm !== "before")
    .sort((a, b) => a[0]!.case.localeCompare(b[0]!.case) || a[0]!.arm.localeCompare(b[0]!.arm))
    .map((rows) => {
      const roundTripMs = round(median(rows.map((row) => row.roundTripMs)), 1);
      const p95Ms = round(median(rows.map((row) => row.probeP95Ms)), 1);
      const worst = round(Math.max(...rows.map((row) => row.probeP95Ms)), 1);
      const ratio = round(p95Ms / roundTripMs, 2);
      const same = overQuiet(rows, "probeP95Ms");
      const other = overQuiet(rows, "otherP95Ms");
      return {
        arm: rows[0]!.arm,
        case: rows[0]!.case,
        roundTripMs,
        p95Ms,
        ratio,
        worst: round(worst / roundTripMs, 2),
        quiet: same.median,
        quietWorst: same.worst,
        otherQuiet: other.median,
        otherQuietWorst: other.worst,
        holds: ratio <= OBJECTIVE_ROUND_TRIPS,
      };
    });
}

/** The arm with no useful limit: a share of 100 reads at one time, the whole pool. */
export const NO_LIMIT_ARM = "share100";

/** The count of jobs that a verdict on the gain needs. With 5 jobs, one direction in each job has a chance of 1 in 16 with no effect. */
export const GAIN_JOBS = 5;

/** A ratio over the jobs of a run: the median, the lowest job and the highest job. */
export interface JobRatio {
  readonly median: number;
  readonly lowest: number;
  readonly highest: number;
}

/** The gain of the limit of change reads in one case: a value of the arm with no limit over the value of the arm `after`, in each job. */
export interface LimitGainRow {
  readonly case: string;
  readonly jobs: number;
  /** The p95 of a query of the same pool. */
  readonly samePool: JobRatio;
  /** The p95 of a query of another client of the server. */
  readonly otherClient: JobRatio;
  /** The time of the burst. A value under 1 tells that the limit makes the burst slower. */
  readonly burst: JobRatio;
  /** The effect of the limit on the other client: `helps` or `hurts` when each of `GAIN_JOBS` jobs or more agrees, else `no read`. */
  readonly otherVerdict: "helps" | "hurts" | "no read";
}

/** This function gives the gain of the limit in each case that has both arms in one job. The two arms of a ratio come from one computer. */
export function limitGainRows(counts: readonly ReadCount[]): LimitGainRow[] {
  return [...new Set(counts.map((row) => row.case))].sort().flatMap((name) => {
    const arm = (job: string, wanted: string): ReadCount[] => counts.filter((row) => row.case === name && row.job === job && row.arm === wanted);
    const jobs = [...new Set(counts.map((row) => row.job))].filter((job) => arm(job, NO_LIMIT_ARM).length > 0 && arm(job, "after").length > 0);
    if (jobs.length === 0) return [];
    const over = (measure: "probeP95Ms" | "otherP95Ms" | "burstMs"): JobRatio => {
      const ratios = jobs.map((job) => median(arm(job, NO_LIMIT_ARM).map((row) => row[measure])) / median(arm(job, "after").map((row) => row[measure])));
      return { median: round(median(ratios), 2), lowest: round(Math.min(...ratios), 2), highest: round(Math.max(...ratios), 2) };
    };
    const otherClient = over("otherP95Ms");
    const enough = jobs.length >= GAIN_JOBS;
    const otherVerdict = enough && otherClient.lowest > 1 ? "helps" : enough && otherClient.highest < 1 ? "hurts" : "no read";
    return [{ case: name, jobs: jobs.length, samePool: over("probeP95Ms"), otherClient, burst: over("burstMs"), otherVerdict }];
  });
}

/** This function gives the line of a gain for the log of a run. */
export function limitGainLine(row: LimitGainRow): string {
  const text = (ratio: JobRatio): string => `${String(ratio.median)} (${String(ratio.lowest)} to ${String(ratio.highest)})`;
  return `gain of the limit ${row.case}, ${String(row.jobs)} jobs: same pool ${text(row.samePool)}, other client ${text(row.otherClient)}, burst time ${text(row.burst)}, other client ${row.otherVerdict}`;
}

/** This function gives the cases of the gate record: the p95 of the arm `after` in round trips, and the objective. No row gives no case, thus a no read. */
export const objectiveRecordCases = (rows: readonly ObjectiveRow[]): GateRecordCase[] =>
  rows.filter((row) => row.arm === "after").map((row) => ({ case: row.case, outcome: row.holds ? "within" : "beyond", value: row.ratio, limit: OBJECTIVE_ROUND_TRIPS, unit: "round trips" }));

/** This function gives the line of a row for the log of a run. */
export function objectiveLine(row: ObjectiveRow): string {
  const over = (value: number | null, worst: number | null): string => (value === null ? "no quiet time" : `${String(value)} x quiet (worst ${String(worst)})`);
  return `${row.arm} ${row.case}: p95 ${String(row.p95Ms)} ms, ${String(row.ratio)} round trips (worst ${String(row.worst)}), same pool ${over(row.quiet, row.quietWorst)}, other client ${over(row.otherQuiet, row.otherQuietWorst)}${row.holds ? "" : ", over the objective"}`;
}
