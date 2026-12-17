/**
 * The speed gate of `applyChanges` and `diffCatalogs`, for 20 changes. It has two parts, and each one must pass:
 *
 * - The growth: from 100 to 1,000 columns, the time of a call grows less than `MAX_GROWTH` times. The ratio is inside each
 *   job, so the speed of a runner does not change it. A linear cost grows 10 times, and a cost of n x n 100 times.
 * - The budget: at 1,000 columns, the median time of a call is `BUDGET_MS` or less. It finds a call that is slower at each size.
 *
 * An outcome that is not a pass fails the check. A `no read` tells that the run has too little data.
 */

import { budgetVerdict, growthVerdict, type BudgetVerdict, type GrowthVerdict, type PairedTime } from "@mark1russell7/rigor-bench";
import { BUDGET_SIZE, CHANGE_CASES, OPERATIONS, parseCase, type Operation } from "./change-cases.js";

/** The largest growth of a call for 10 times more columns. It is two times a linear cost, and one fifth of a cost of n x n. */
export const MAX_GROWTH = 20;

/**
 * The largest median time of a call at 1,000 columns, in milliseconds. It is a claim and not a measurement: a person who
 * waits less than one second keeps the thought.
 */
export const BUDGET_MS = 1_000;

/** The largest difference between the medians of two children of the same build, in milliseconds. A larger one is noise. */
export const MAX_DIFFERENCE_MS = 100;

/** The fewest jobs of a gate. With fewer jobs, one runner can decide the growth. */
export const MIN_JOBS = 5;

/** The file of one job. The two sides of a record are two children of the same build. */
export interface ChangeJob {
  readonly job: string;
  readonly env: { readonly cpu: string };
  readonly records: readonly PairedTime[];
  /** The cases that the job skipped, as `freshRun` gives them. */
  readonly skipped: readonly { readonly case: string; readonly reason: string }[];
}

/** The verdict of the gate. The readings are there when the run has all its data. */
export interface ChangeSpeed {
  readonly outcome: "pass" | "block" | "no read";
  /** The reasons of an outcome that is not a pass. */
  readonly reasons: readonly string[];
  readonly growth?: Readonly<Record<Operation, GrowthVerdict>>;
  readonly budget?: BudgetVerdict;
}

/** The reason of a skip of a child over its time limit. */
const OVER_LIMIT = /^took more than \d+ ms$/;

/** This function gives the verdict of the gate over the jobs of one run. */
export function changeSpeed(jobs: readonly ChangeJob[]): ChangeSpeed {
  const skips = jobs.flatMap(({ job, skipped }) => skipped.map((skip) => ({ ...skip, words: `${skip.case} (job ${job}): ${skip.reason}` })));
  if (skips.length > 0) return { outcome: skips.some(({ reason }) => OVER_LIMIT.test(reason)) ? "block" : "no read", reasons: skips.map(({ words }) => words) };
  const count = new Set(jobs.map(({ job }) => job)).size;
  if (count < MIN_JOBS) return { outcome: "no read", reasons: [`the gate needs ${MIN_JOBS} jobs or more, and the run has ${count}`] };
  const absent = jobs.flatMap(({ job, records }) => CHANGE_CASES.filter((id) => !records.some((record) => record.case === id)).map((id) => `no record of ${id} (job ${job})`));
  if (absent.length > 0) return { outcome: "no read", reasons: absent };

  const records = jobs.flatMap(({ job, records: own }) => own.map((record) => ({ job, record, ...parseCase(record.case) })));
  const growthOf = (operation: Operation): GrowthVerdict =>
    growthVerdict(
      records.filter((item) => item.operation === operation).flatMap(({ job, record, columns }) => [record.a, record.b].map((value) => ({ job, size: columns, value }))),
      { maxGrowth: MAX_GROWTH },
    );
  const growth = { apply: growthOf("apply"), diff: growthOf("diff") };
  const side = (arm: "a" | "b") => records.filter(({ columns }) => columns === BUDGET_SIZE).map(({ record }) => ({ case: record.case, round: record.round, value: record[arm] }));
  const budget = budgetVerdict(side("a"), side("b"), { limit: BUDGET_MS, maxDifference: MAX_DIFFERENCE_MS });
  const readings = [
    ...OPERATIONS.flatMap((operation) =>
      growth[operation].steps.map(({ outcome, median, low, high, from, to }) => ({ outcome, words: `${operation} grows ${median.toFixed(1)}x (${low.toFixed(1)} to ${high.toFixed(1)}) from ${from} to ${to} columns, limit ${MAX_GROWTH}x` })),
    ),
    { outcome: budget.outcome, words: `budget of ${BUDGET_MS} ms: ${budget.reason}` },
  ];
  const reasonsOf = (outcome: (typeof readings)[number]["outcome"]): string[] => readings.filter((reading) => reading.outcome === outcome).map(({ words }) => words);
  const beyond = reasonsOf("beyond");
  const open = reasonsOf("cannot decide");
  return { outcome: beyond.length > 0 ? "block" : open.length > 0 ? "no read" : "pass", reasons: beyond.length > 0 ? beyond : open, growth, budget };
}
