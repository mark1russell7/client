/**
 * The speed gate against the drivers. The claim: the extra time of a call through the datastore is `LIMIT_MS` or less. The gate has a read,
 * a write and a page of a list, on SQLite and on MongoDB.
 *
 * - The extra time of a round is the time of the arm minus the time of the driver. The two are from the same round on the same runner.
 * - The arm `again` is a second child of the same build. A large difference between the two is noise, and the gate gives `no read`.
 * - The arm `planted` has a delay in each call. The gate must see it in each case, or it gives `no read`: such a gate is blind.
 *
 * An outcome that is not a pass fails the check.
 */

import { budgetRecordCases, budgetVerdict, type BudgetVerdict, type GateRecordCase, type PairedTime } from "@mark1russell7/rigor-bench";
import { ARMS, LIMIT_MS, STORE_CASES, type StoreArm } from "./driver-cases.js";
import { unreadCases } from "./runs.js";

/** The fewest jobs of a gate. With fewer jobs, one runner can decide it. */
export const MIN_JOBS = 3;

/** The arms that the gate compares with the driver. */
type Candidate = Exclude<StoreArm, "plain">;
const CANDIDATES = ARMS.filter((arm): arm is Candidate => arm !== "plain");

/** The file of one job. Arm `a` of each record is the driver. */
export interface StoreJob {
  readonly job: string;
  readonly env: { readonly cpu: string };
  readonly pairs: Readonly<Record<string, readonly PairedTime[]>>;
  /** The cases that the job skipped, as `freshRun` gives them. */
  readonly skipped: readonly { readonly case: string; readonly reason: string }[];
}

/** The reading of one case: the verdict of the extra time, and the verdict of the planted delay. */
export interface StoreReading {
  readonly case: string;
  readonly limit: number;
  readonly own: BudgetVerdict;
  readonly planted: BudgetVerdict;
}

/** The verdict of the gate. The readings are there when the run has all its data. */
export interface StoreSpeed {
  readonly outcome: "pass" | "block" | "no read";
  /** The reasons of an outcome that is not a pass. */
  readonly reasons: readonly string[];
  readonly readings: readonly StoreReading[];
}

/** The reason of a skip of a child over its time limit. */
const OVER_LIMIT = /^took more than \d+ ms$/;

/** This function gives the verdict of the gate over the jobs of one run. */
export function storeSpeed(jobs: readonly StoreJob[]): StoreSpeed {
  const skips = jobs.flatMap(({ job, skipped }) => skipped.map((skip) => ({ ...skip, words: `${skip.case} (job ${job}): ${skip.reason}` })));
  if (skips.length > 0) return { outcome: skips.some(({ reason }) => OVER_LIMIT.test(reason)) ? "block" : "no read", reasons: skips.map(({ words }) => words), readings: [] };
  const count = new Set(jobs.map(({ job }) => job)).size;
  if (count < MIN_JOBS) return { outcome: "no read", reasons: [`the gate needs ${MIN_JOBS} jobs or more, and the run has ${count}`], readings: [] };
  const absent = jobs.flatMap(({ job, pairs }) =>
    CANDIDATES.flatMap((arm) => STORE_CASES.filter((id) => pairs[arm]?.some((record) => record.case === id) !== true).map((id) => `no record of ${id} of the arm ${arm} (job ${job})`)),
  );
  if (absent.length > 0) return { outcome: "no read", reasons: absent, readings: [] };

  const readings = STORE_CASES.map((id): StoreReading => {
    const limit = LIMIT_MS[id]!;
    // A round where the driver was slower has no extra time.
    const extra = (arm: Candidate) => jobs.flatMap(({ pairs }) => pairs[arm]!.filter((record) => record.case === id).map(({ round, a, b }) => ({ case: id, round, value: Math.max(0, b - a) })));
    const options = { limit, maxDifference: limit / 2 };
    return { case: id, limit, own: budgetVerdict(extra("datastore"), extra("again"), options), planted: budgetVerdict(extra("planted"), extra("planted"), options) };
  });
  const beyond = readings.filter(({ own }) => own.outcome === "beyond").map(({ case: id, own }) => `${id}: ${own.reason}`);
  if (beyond.length > 0) return { outcome: "block", reasons: beyond, readings };
  const open = readings.filter(({ own }) => own.outcome !== "within").map(({ case: id, own }) => `${id}: ${own.reason}`);
  const blind = readings.filter(({ planted }) => planted.outcome !== "beyond").map(({ case: id, planted }) => `${id}: the gate did not see the planted delay. ${planted.reason}`);
  return { outcome: open.length + blind.length > 0 ? "no read" : "pass", reasons: [...open, ...blind], readings };
}

/**
 * This function gives the cases of the gate record: the extra time of each case, with its interval and the limit. A case
 * where the gate did not see the planted delay is a no read, except when the case is a block.
 */
export function driverRecordCases({ outcome, readings }: StoreSpeed): GateRecordCase[] {
  if (readings.length === 0) return unreadCases(STORE_CASES, outcome);
  return readings.flatMap(({ own, planted }) => budgetRecordCases(own, "ms").map((read) => (read.outcome === "within" && planted.outcome !== "beyond" ? { ...read, outcome: "cannot decide" } : read)));
}
