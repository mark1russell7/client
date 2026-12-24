/**
 * The speed gate and the capacity laws of `workflow.renameJob`, `workflow.takeOutput` and `workflow.check`. The gate has
 * two parts for each procedure, and each one must pass:
 *
 * - The growth: for 10 times more jobs, the time of a call grows less than `MAX_GROWTH` times, in each step between two
 *   sizes. The ratio is inside each job, so the speed of a runner does not change it. A linear cost grows 10 times or less,
 *   and a cost of n x n 100 times.
 * - The budget: at 200 jobs, the median time of a call is `BUDGET_MS` or less. It finds a call that is slower at each size.
 *
 * An outcome that is not a pass fails the check. A `no read` tells that the run has too little data.
 *
 * A capacity law gives the CPU time of one call over the count of the jobs, with its interval.
 */

import { fitLaw, FORMS, LAW_FORMAT, lawValue, type Law, type Run } from "@mark1russell7/capacity";
import { readLaw } from "@mark1russell7/capacity/schema";
import { budgetRecordCases, budgetVerdict, growthVerdict, type BudgetVerdict, type GateRecordCase, type GrowthVerdict, type PairedTime } from "@mark1russell7/rigor-bench";
import { median, sd } from "@mark1russell7/rigor-statistics";
import { BUDGET_SIZE, CASES, OPERATIONS, parseCase, REGISTRY_SIZE, SIZES, type BenchOperation } from "./speed-cases.js";

/** The largest growth of a call for 10 times more jobs: 2.5 times a linear cost, and a quarter of a cost of n x n. */
export const MAX_GROWTH = 25;

/**
 * The largest median time of a call at 200 jobs, in milliseconds. A person sees an answer in less than 100 ms as
 * immediate. `renameJob` reads no catalog: a call that makes the catalog of `REGISTRY_SIZE` procedures is over its budget.
 */
export const BUDGET_MS: Readonly<Record<BenchOperation, number>> = { renameJob: 5, takeOutput: 10, check: 20 };

/** The largest difference between the medians of two children of the same build, as a share of the budget. */
export const MAX_DIFFERENCE_SHARE = 0.2;

/** The fewest jobs of a gate. With fewer jobs, one runner can decide the growth. */
export const MIN_JOBS = 5;

/** The runs of the bootstrap of a fit. A law needs 40 replicates. */
const REPLICATES = 200;

/** A case that a job skipped, as `freshRun` gives it. */
export interface Skip {
  readonly case: string;
  readonly reason: string;
}

/** A record of one round: the two sides are two children of the same build, each with its CPU time. */
export type SpeedRecord = PairedTime & {
  readonly fields?: { readonly a: { readonly extra?: Readonly<Record<string, unknown>> }; readonly b: { readonly extra?: Readonly<Record<string, unknown>> } };
};

/** The file of one job. */
export interface SpeedJob {
  readonly job: string;
  readonly env: { readonly cpu: string; readonly node: string };
  readonly records: readonly SpeedRecord[];
  readonly skipped: readonly Skip[];
  /** True for a run of the flip test. It is not evidence of a law. */
  readonly eager?: boolean;
}

export type SpeedOutcome = "pass" | "block" | "no read";

/** The reading of one procedure. */
export interface OperationReading {
  readonly growth: GrowthVerdict;
  readonly budget: BudgetVerdict;
}

/** The verdict of the gate, with the reading of each procedure. */
export interface Speed {
  readonly outcome: SpeedOutcome;
  /** The words of an outcome that is not a pass. */
  readonly reason: string | undefined;
  readonly readings: Readonly<Record<BenchOperation, OperationReading>> | undefined;
}

/** The reason of a skip of a child over its time limit. */
const OVER_LIMIT = /^took more than \d+ ms$/;

/** This function gives the records of each job with the operation and the count of jobs of their case. */
const recordsOf = (jobs: readonly SpeedJob[]) => jobs.flatMap(({ job, records }) => records.map((record) => ({ job, record, ...parseCase(record.case) })));

/** This function gives the verdict of the gate over the jobs of one run. */
export function speedVerdict(jobs: readonly SpeedJob[]): Speed {
  const none = (outcome: SpeedOutcome, reason: string): Speed => ({ outcome, reason, readings: undefined });
  const skips = jobs.flatMap(({ job, skipped }) => skipped.map((skip) => ({ job, ...skip })));
  const list = (some: typeof skips): string => some.map((skip) => `${skip.case} (job ${skip.job}): ${skip.reason}`).join("; ");
  const late = skips.filter(({ reason }) => OVER_LIMIT.test(reason));
  if (late.length > 0) return none("block", `a child did not end in time: ${list(late)}`);
  if (skips.length > 0) return none("no read", `a job skipped a case: ${list(skips)}`);
  const count = new Set(jobs.map(({ job }) => job)).size;
  if (count < MIN_JOBS) return none("no read", `the gate needs ${MIN_JOBS} jobs or more, and the run has ${count}`);
  const absent = jobs.flatMap(({ job, records }) => CASES.filter((id) => !records.some((record) => record.case === id)).map((id) => `${id} (job ${job})`));
  if (absent.length > 0) return none("no read", `a job has no record of a case: ${absent.join(", ")}`);

  const records = recordsOf(jobs);
  const readingOf = (operation: BenchOperation): OperationReading => {
    const own = records.filter((item) => item.operation === operation);
    const rounds = own.flatMap(({ job, record, jobs: size }) => [record.a, record.b].map((value) => ({ job, size, value })));
    const side = (arm: "a" | "b") => own.filter((item) => item.jobs === BUDGET_SIZE).map(({ record }) => ({ case: record.case, round: record.round, value: record[arm] }));
    const limit = BUDGET_MS[operation];
    return { growth: growthVerdict(rounds, { maxGrowth: MAX_GROWTH }), budget: budgetVerdict(side("a"), side("b"), { limit, maxDifference: limit * MAX_DIFFERENCE_SHARE }) };
  };
  const readings = Object.fromEntries(OPERATIONS.map((operation) => [operation, readingOf(operation)])) as Record<BenchOperation, OperationReading>;

  const words = (outcome: GrowthVerdict["outcome"]): string[] =>
    OPERATIONS.flatMap((operation) => [
      ...readings[operation].growth.steps.filter((step) => step.outcome === outcome).map((step) => `workflow.${operation} grows ${step.median.toFixed(1)}x (${step.low.toFixed(1)} to ${step.high.toFixed(1)}) from ${step.from} to ${step.to} jobs, limit ${MAX_GROWTH}x`),
      ...(readings[operation].budget.outcome === outcome ? [`workflow.${operation}, budget of ${BUDGET_MS[operation]} ms: ${readings[operation].budget.reason}`] : []),
    ]);
  const beyond = words("beyond");
  if (beyond.length > 0) return { outcome: "block", reason: beyond.join("; "), readings };
  const open = words("cannot decide");
  if (open.length > 0) return { outcome: "no read", reason: open.join("; "), readings };
  return { outcome: "pass", reason: undefined, readings };
}

/**
 * This function gives the cases of the gate record: each step of the growth and each budget, with the value and the limit.
 * A run with no reading gives each case of the bench with the outcome of the gate.
 */
export function speedRecordCases({ outcome, readings }: Speed): GateRecordCase[] {
  if (readings === undefined) return CASES.map((id) => ({ case: id, outcome: outcome === "block" ? "beyond" : outcome }));
  return OPERATIONS.flatMap((operation) => [
    ...readings[operation].growth.steps.map(({ outcome, median, low, high, from, to }) => ({ case: `${operation} ${from} to ${to} jobs`, outcome, value: median, low, high, limit: MAX_GROWTH, unit: "ratio" })),
    ...budgetRecordCases(readings[operation].budget, "ms"),
  ]);
}

/** The id of a law is lower-case words. */
const kebab = (operation: BenchOperation): string => operation.replace(/[A-Z]/gu, (letter) => `-${letter.toLowerCase()}`);

/** This function gives the law of the CPU time of one call of a procedure, or each problem that `readLaw` finds in it. */
export function lawOf(operation: BenchOperation, jobs: readonly SpeedJob[], run: Run): { readonly law: Law } | { readonly problems: readonly string[] } {
  const points = recordsOf(jobs)
    .filter((item) => item.operation === operation)
    .flatMap(({ record, jobs: size }) =>
      (["a", "b"] as const).map((arm) => {
        const value = record.fields?.[arm].extra?.["cpuMs"];
        if (typeof value !== "number" || !(value > 0)) throw new Error(`the child of the case ${record.case} gave no cpuMs`);
        return { size, value, round: record.round };
      }),
    );
  const fit = fitLaw(
    { x: points.map((point) => point.size), y: points.map((point) => point.value) },
    { forms: FORMS.filter((form) => ["linear", "power", "hinge"].includes(form.id)), binding: { variable: "jobs" }, residual: "relative", bootstrapGroups: points.map((point) => point.round), runs: REPLICATES, seed: 1 },
  );
  if (fit.tag !== "ok") return { problems: [fit.error] };
  const largest = points.filter((point) => point.size === BUDGET_SIZE).map((point) => point.value);
  const cpu = jobs[0]!.env.cpu;
  const read = readLaw({
    format: LAW_FORMAT,
    id: `client/workflow.${kebab(operation)}/cpu`,
    title: `The CPU time of one call of workflow.${operation}, by the count of the jobs of the workflow`,
    subject: "client",
    measure: { id: "cpu", unit: "{core}·ms/{call}" },
    variables: [{ id: "jobs", unit: "{job}", min: SIZES[0], max: SIZES.at(-1)!, scale: "log" }],
    conditions: {
      "node.version": jobs[0]!.env.node,
      "cpu.model": cpu,
      "workflow.steps": "2 for each job",
      "workflow.needs": "chains of 5 jobs",
      "registry.procedures": operation === "renameJob" ? `${REGISTRY_SIZE}, no catalog` : "a fixed catalog of 2",
    },
    form: fit.value.form,
    constants: fit.value.constants,
    replicates: fit.value.replicates,
    fit: fit.value.fit,
    points: points.map((point) => ({ load: { jobs: point.size }, value: point.value, run: 0, job: run.date })),
    evidence: { runs: [run] },
    noise: { floor: 2 * sd(largest), cpu, runs: [run] },
  });
  return read.tag === "ok" ? { law: read.value } : { problems: read.error.map((problem) => `${problem.path}: ${problem.message}`) };
}

/** This function gives the value of a law at 200 jobs with its interval, as text. */
export function lawText(law: Law): string {
  const at = lawValue(law, { jobs: BUDGET_SIZE });
  if (at.tag !== "ok") return `${law.id}: no value at ${BUDGET_SIZE} jobs: ${JSON.stringify(at.error)}`;
  const { value, interval } = at.value;
  return `${law.id}: form ${law.form.id}, ${value.toPrecision(3)} CPU ms at ${BUDGET_SIZE} jobs (${interval.low.toPrecision(3)} to ${interval.high.toPrecision(3)})`;
}

/** This function gives the median time of each case of the run, in milliseconds. */
export function medians(jobs: readonly SpeedJob[]): Record<string, number> {
  const records = jobs.flatMap((job) => job.records);
  return Object.fromEntries(CASES.map((id) => [id, median(records.filter((record) => record.case === id).flatMap((record) => [record.a, record.b]))]));
}
