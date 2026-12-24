/**
 * The speed gate of `pages.read` and `pages.draw` on a seeded page. It has two parts, and each one must pass:
 *
 * - The growth: from 5 to 50 blocks, the time of a call grows less than `MAX_GROWTH` times. The ratio is inside each job,
 *   so the speed of a runner does not change it. A linear cost grows 10 times or less, and a cost of n x n 100 times.
 * - The budget: at 50 blocks, the median time of a call is `BUDGET_MS` or less. It finds a call that is slower at each size.
 *
 * An outcome that is not a pass fails the check. A `no read` tells that the run has too little data.
 */

import { budgetRecordCases, budgetVerdict, growthVerdict, type BudgetVerdict, type GateRecordCase, type GrowthVerdict, type PairedTime } from "@mark1russell7/rigor-bench";
import { BUDGET_SIZE, OPERATIONS, PAGE_CASES, parseCase, type Operation } from "./page-cases.js";

/** The largest growth of a call for 10 times more blocks. A linear cost with a fixed part is always below it. */
export const MAX_GROWTH = 10;

/**
 * The largest median time of a call at 50 blocks, in milliseconds. It is a claim and not a measurement: a person sees an
 * answer in less than 100 ms as immediate. The page code takes 5 percent of that time or less, and the sources, the
 * network and the browser have the rest.
 */
export const BUDGET_MS = 5;

/** The largest difference between the medians of two children of the same build, in milliseconds. A larger one is noise. */
export const MAX_DIFFERENCE_MS = 1;

/** The fewest jobs of a gate. With fewer jobs, one runner can decide the growth. */
export const MIN_JOBS = 5;

/** A case that a job skipped, as `freshRun` gives it. */
export interface PageSkip {
  readonly case: string;
  readonly reason: string;
}

/** The file of one job. The two sides of a record are two children of the same build. */
export interface PageJob {
  readonly job: string;
  readonly env: { readonly cpu: string };
  readonly records: readonly PairedTime[];
  readonly skipped: readonly PageSkip[];
}

export type PageSpeedOutcome = "pass" | "block" | "no read";

/** The verdict of the gate, with the reading of each part. */
export interface PageSpeed {
  readonly outcome: PageSpeedOutcome;
  /** The words of an outcome that is not a pass. */
  readonly reason: string | undefined;
  readonly growth: Readonly<Record<Operation, GrowthVerdict>> | undefined;
  readonly budget: BudgetVerdict | undefined;
}

/** The reason of a skip of a child over its time limit. */
const OVER_LIMIT = /^took more than \d+ ms$/;

/** This function gives the verdict of the gate over the jobs of one run. */
export function pageSpeed(jobs: readonly PageJob[]): PageSpeed {
  const none = (outcome: PageSpeedOutcome, reason: string): PageSpeed => ({ outcome, reason, growth: undefined, budget: undefined });
  const skips = jobs.flatMap(({ job, skipped }) => skipped.map((skip) => ({ job, ...skip })));
  const late = skips.filter(({ reason }) => OVER_LIMIT.test(reason));
  const list = (some: typeof skips): string => some.map((skip) => `${skip.case} (job ${skip.job}): ${skip.reason}`).join("; ");
  if (late.length > 0) return none("block", `a child did not end in time: ${list(late)}`);
  if (skips.length > 0) return none("no read", `a job skipped a case: ${list(skips)}`);
  const count = new Set(jobs.map(({ job }) => job)).size;
  if (count < MIN_JOBS) return none("no read", `the gate needs ${MIN_JOBS} jobs or more, and the run has ${count}`);
  const absent = jobs.flatMap(({ job, records }) => PAGE_CASES.filter((id) => !records.some((record) => record.case === id)).map((id) => `${id} (job ${job})`));
  if (absent.length > 0) return none("no read", `a job has no record of a case: ${absent.join(", ")}`);

  const records = jobs.flatMap(({ job, records: list }) => list.map((record) => ({ job, record, ...parseCase(record.case) })));
  const growthOf = (operation: Operation): GrowthVerdict => {
    const rounds = records.filter((item) => item.operation === operation).flatMap(({ job, record, blocks }) => [record.a, record.b].map((value) => ({ job, size: blocks, value })));
    return growthVerdict(rounds, { maxGrowth: MAX_GROWTH });
  };
  const growth = Object.fromEntries(OPERATIONS.map((operation) => [operation, growthOf(operation)])) as Record<Operation, GrowthVerdict>;
  const side = (arm: "a" | "b") => records.filter(({ blocks }) => blocks === BUDGET_SIZE).map(({ record }) => ({ case: record.case, round: record.round, value: record[arm] }));
  const budget = budgetVerdict(side("a"), side("b"), { limit: BUDGET_MS, maxDifference: MAX_DIFFERENCE_MS });

  const words = (outcome: GrowthVerdict["outcome"]): string[] => [
    ...OPERATIONS.flatMap((operation) =>
      growth[operation].steps.filter((step) => step.outcome === outcome).map((step) => `pages.${operation} grows ${step.median.toFixed(1)}x (${step.low.toFixed(1)} to ${step.high.toFixed(1)}) from ${step.from} to ${step.to} blocks, limit ${MAX_GROWTH}x`),
    ),
    ...(budget.outcome === outcome ? [`budget of ${BUDGET_MS} ms: ${budget.reason}`] : []),
  ];
  const beyond = words("beyond");
  if (beyond.length > 0) return { outcome: "block", reason: beyond.join("; "), growth, budget };
  const open = words("cannot decide");
  if (open.length > 0) return { outcome: "no read", reason: open.join("; "), growth, budget };
  return { outcome: "pass", reason: undefined, growth, budget };
}

/**
 * This function gives the cases of the gate record: each step of the growth and the budget, with the value and the limit.
 * A run with no reading gives each case of the bench with the outcome of the gate.
 */
export function pageRecordCases({ outcome, growth, budget }: PageSpeed): GateRecordCase[] {
  if (growth === undefined || budget === undefined) return PAGE_CASES.map((id) => ({ case: id, outcome: outcome === "block" ? "beyond" : outcome }));
  const steps = OPERATIONS.flatMap((operation) => growth[operation].steps.map(({ outcome, median, low, high, from, to }) => ({ case: `${operation} ${from} to ${to} blocks`, outcome, value: median, low, high, limit: MAX_GROWTH, unit: "ratio" })));
  return [...steps, ...budgetRecordCases(budget, "ms")];
}
