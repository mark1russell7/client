/**
 * The growth gate of the fan-out bench (roadmap CLI-90). The time of one publish must grow less than 24 times for each
 * 10 times more subscribers. A cost that grows as n x n grows 100 times. The gate reads the ratio inside each job, so
 * the speed of a runner does not change the verdict. A case `total` whose child did not end in its time limit blocks.
 *
 * Only the case `total` has a growth gate: the time to reach all subscribers. The growth of the case `block` is a report.
 * The block of the arm `sliced` is longer than one slice, and it grows linearly with the subscribers. Thus the block has a
 * budget for each size in `fan-out-budget.ts`.
 */

import { type GateRecordCase, type GrowthRound, type GrowthVerdict, type PairedTime, gateRecordOutcome, growthVerdict } from "@mark1russell7/rigor-bench";
import { parseCase } from "./fan-out-cases.js";

/**
 * The largest growth of the time of a publish for each 10 times more subscribers. The CPU cache changes the growth of
 * the same code. From 10,000 to 100,000 subscribers, 15 jobs with a known CPU (11-14 and 11-15) gave these values:
 *
 * - The plain arm grew 14.1 to 18.1 times on the Intel Xeon 6975P-C and 6973P-C.
 * - The plain arm grew 13.1 to 14.1 times on the other models.
 *
 * The old limit of 15 was inside this spread. Thus one job on an Intel Xeon 6975P-C gave a no read for unchanged code
 * (run 43672997903). The limit is the worst job of 8 runs (40 jobs, 11-10 to 11-15) plus the spread of these jobs:
 * 18.05 + (18.05 - 12.36) = 23.74, so 24. A cost of n x n grows 100 times, far above the limit. The runs are
 * 42750370538, 43149179338, 43359868280, 43379972726, 43612686670, 43642753736, 43651133227 and 43672997903.
 */
export const MAX_GROWTH = 24;

/**
 * The least jobs of a gate. With 3 jobs, the interval of a step is the range of the jobs, so one job decides it.
 * The run 42399340081 of 3 jobs gave an upper bound of 14.68x, near the old limit of 15. A read of fewer jobs is a no read.
 */
export const MIN_JOBS = 5;

/** A case that an arm of a job skipped, as `freshRun` gives it. */
export interface GrowthSkip {
  readonly arm: string;
  readonly case: string;
  readonly reason: string;
}

/** The records of one job, and the cases that it skipped. */
export interface GrowthJob {
  readonly job: string;
  readonly candidate: readonly PairedTime[];
  readonly skipped?: readonly GrowthSkip[];
  /** The computer of the job, as `benchEnv` gives it. A job file of an older run has no computer. */
  readonly env?: { readonly cpu: string };
}

/** The reason of a skip of a child over its time limit (`overLimit: "skip"` of `freshRun`). */
const OVER_LIMIT = /^took more than \d+ ms$/;

/** The arms of the bench: `a` is `plain`, and `b` is `sliced`. */
export type FanOutArm = "plain" | "sliced";

/** This function gives the rounds of one measure and one arm, for the growth verdict. */
export function growthRounds(jobs: readonly GrowthJob[], measure: "block" | "total", arm: FanOutArm): GrowthRound[] {
  const side = arm === "plain" ? "a" : "b";
  return jobs.flatMap(({ job, candidate }) =>
    candidate.flatMap((record) => {
      const { measure: m, subscribers } = parseCase(record.case);
      return m === measure ? [{ job, size: subscribers, value: record[side] }] : [];
    }),
  );
}

/** The outcome of the gate: `no read` is not a pass. */
export type GrowthGateOutcome = "pass" | "block" | "no read";

/** The verdicts of the gate and of the report. */
export interface FanOutGrowth {
  readonly outcome: GrowthGateOutcome;
  /** The text that tells why the gate does not pass, or undefined for a pass. */
  readonly reason: string | undefined;
  /** The cases behind an outcome that is not a pass, in sorted order. A pass has no cases. */
  readonly cases: readonly string[];
  /** The verdicts of the case `total`, or undefined when the jobs have no case `total`. */
  readonly gate: Readonly<Record<FanOutArm, GrowthVerdict>> | undefined;
  /** The verdicts of the case `block`, or undefined when the jobs have no case `block` (the run of a pull request). */
  readonly report: Readonly<Record<FanOutArm, GrowthVerdict>> | undefined;
}

/** This function gives the growth gate of the case `total` in each arm, and the growth of the case `block` as a report. */
export function fanOutGrowth(jobs: readonly GrowthJob[]): FanOutGrowth {
  const verdict = (measure: "block" | "total", arm: FanOutArm): GrowthVerdict => growthVerdict(growthRounds(jobs, measure, arm), { maxGrowth: MAX_GROWTH });
  // A growth needs two sizes. A measure that the jobs time at fewer sizes has no verdict.
  const sizes = (measure: "block" | "total"): number => new Set(growthRounds(jobs, measure, "plain").map((round) => round.size)).size;
  const both = (measure: "block" | "total") => (sizes(measure) < 2 ? undefined : { plain: verdict(measure, "plain"), sliced: verdict(measure, "sliced") });
  const gate = both("total");
  const report = both("block");
  // A case of the gate that did not end in time is a block. Another skip of a case of the gate leaves the gate without its data
  const skips = jobs.flatMap(({ job, skipped }) => (skipped ?? []).filter((skip) => parseCase(skip.case).measure === "total").map((skip) => ({ job, ...skip })));
  const list = (some: typeof skips): string => some.map((skip) => `${skip.case} (arm ${skip.arm}, job ${skip.job}): ${skip.reason}`).join("; ");
  const late = skips.filter((skip) => OVER_LIMIT.test(skip.reason));
  const casesOf = (ids: readonly string[]): string[] => [...new Set(ids)].sort();
  const timed = casesOf(jobs.flatMap(({ candidate }) => candidate.map((record) => record.case).filter((id) => parseCase(id).measure === "total")));
  if (late.length > 0) return { outcome: "block", reason: `a publish did not end in time: ${list(late)}`, cases: casesOf(late.map((skip) => skip.case)), gate, report };
  if (skips.length > 0) return { outcome: "no read", reason: `the jobs skipped a case of the gate: ${list(skips)}`, cases: casesOf(skips.map((skip) => skip.case)), gate, report };
  if (gate === undefined) return { outcome: "no read", reason: "the jobs time the case total at fewer than 2 sizes", cases: timed, gate, report };
  const count = new Set(jobs.map(({ job }) => job)).size;
  if (count < MIN_JOBS) return { outcome: "no read", reason: `the gate needs ${MIN_JOBS} jobs or more, and the run has ${count}`, cases: timed, gate, report };
  const steps = (Object.keys(gate) as FanOutArm[]).flatMap((arm) => gate[arm].steps.map((step) => ({ arm, step })));
  const text = (outcome: string): string =>
    steps
      .filter(({ step }) => step.outcome === outcome)
      .map(({ arm, step }) => `${arm} ${step.from} to ${step.to}: ${step.median.toFixed(1)}x (${step.low.toFixed(1)} to ${step.high.toFixed(1)}), limit ${MAX_GROWTH}x`)
      .join("; ");
  const stepCases = (outcome: string): string[] => casesOf(steps.filter(({ step }) => step.outcome === outcome).flatMap(({ step }) => [`total-${step.from}`, `total-${step.to}`]));
  if (steps.some(({ step }) => step.outcome === "beyond")) return { outcome: "block", reason: `the time of a publish grows too fast: ${text("beyond")}`, cases: stepCases("beyond"), gate, report };
  if (steps.some(({ step }) => step.outcome === "cannot decide")) return { outcome: "no read", reason: `the interval crosses the limit: ${text("cannot decide")}. Add jobs up to the budget.`, cases: stepCases("cannot decide"), gate, report };
  return { outcome: "pass", reason: undefined, cases: [], gate, report };
}

/**
 * This function gives the cases of the gate record: the growth of each step of each arm, with its interval and the limit.
 * A skip or too few jobs can decide the gate apart from the steps. Then the cases are `gated`, each with its outcome.
 */
export function growthRecordCases({ outcome, cases, gate }: FanOutGrowth, gated: readonly string[]): GateRecordCase[] {
  const steps = (Object.keys(gate ?? {}) as FanOutArm[]).flatMap((arm) =>
    (gate?.[arm].steps ?? []).map(({ outcome, median, low, high, from, to }) => ({ case: `${arm} ${from} to ${to} subscribers`, outcome, value: median, low, high, limit: MAX_GROWTH, unit: "ratio" })),
  );
  if (gateRecordOutcome(steps) === outcome) return steps;
  const word = outcome === "block" ? "beyond" : outcome;
  return gated.map((id) => ({ case: id, outcome: cases.includes(id) ? word : "within" }));
}
