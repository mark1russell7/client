/**
 * The speed gate of `applyChanges` and `diffCatalogs`, for 20 changes. It has two parts, and each one must pass:
 *
 * - The growth: from 100 to 1,000 columns, the time of a call grows less than `MAX_GROWTH` times. The ratio is inside each
 *   job, so the speed of a runner does not change it. A linear cost grows 10 times, and a cost of n x n 100 times.
 * - The budget: at 1,000 columns, the median time of a call is `BUDGET_MS` or less. It finds a call that is slower at each size.
 *
 * An outcome that is not a pass fails the check. A `no read` tells that the run has too little data.
 */

import { budgetRecordCases, budgetVerdict, growthVerdict, type BudgetVerdict, type GateRecordCase, type GrowthVerdict } from "@mark1russell7/rigor-bench";
import { BUDGET_SIZE, CHANGE_CASES, OPERATIONS, parseCase, type Operation } from "./change-cases.js";
import { dataFaults, unreadCases, type JobFile } from "./runs.js";

/** The largest growth of a call for 10 times more columns. It is two times a linear cost, and one fifth of a cost of n x n. */
export const MAX_GROWTH = 20;

/**
 * The largest median time of a call at 1,000 columns, in milliseconds. It is a claim and not a measurement: a person who
 * waits less than one second keeps the thought.
 */
export const BUDGET_MS = 1_000;

/** The largest difference between the medians of two children of the same build, in milliseconds. A larger one is noise. */
export const MAX_DIFFERENCE_MS = 100;

/** The file of one job. The two sides of a record are two children of the same build. */
export type ChangeJob = JobFile;

/** The verdict of the gate. The readings are there when the run has all its data. */
export interface ChangeSpeed {
  readonly outcome: "pass" | "block" | "no read";
  /** The reasons of an outcome that is not a pass. */
  readonly reasons: readonly string[];
  readonly growth?: Readonly<Record<Operation, GrowthVerdict>>;
  readonly budget?: BudgetVerdict;
}

/** This function gives the verdict of the gate over the jobs of one run. */
export function changeSpeed(jobs: readonly ChangeJob[]): ChangeSpeed {
  const faults = dataFaults(CHANGE_CASES, jobs);
  if (faults !== undefined) return faults;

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

/** This function gives the cases of the gate record: each step of the growth and the budget, with the value and the limit. */
export function changeRecordCases({ outcome, growth, budget }: ChangeSpeed): GateRecordCase[] {
  if (growth === undefined || budget === undefined) return unreadCases(CHANGE_CASES, outcome);
  const steps = OPERATIONS.flatMap((operation) => growth[operation].steps.map(({ outcome, median, low, high, from, to }) => ({ case: `${operation} ${from} to ${to} columns`, outcome, value: median, low, high, limit: MAX_GROWTH, unit: "ratio" })));
  return [...steps, ...budgetRecordCases(budget, "ms")];
}
