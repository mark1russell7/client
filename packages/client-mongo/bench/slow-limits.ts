/**
 * The limits of the slow partition bench. A read is the 95th percentile of a case over the case with no slow partition, in the
 * worst job of one CI run. Both cases of a read ran on the same runner, so one limit holds for each CPU model. The rule of a
 * limit is `MODEL_LIMIT_RULE` of `rigor-bench`: the mean plus 3 standard deviations of 5 runs or more.
 */

import { existsSync, readFileSync } from "node:fs";
import { candidateLimits, checkModelLimits, freezeLimits, modelLimitRead, type ModelLimitRead, type ModelLimitsFile, type ModelRead } from "@mark1russell7/rigor-bench";
import { TIMED_CASES, type SlowRatio } from "./slow-cases.js";

/** The measure of the file of limits. */
export const SLOW_MEASURE = "the p95 of a change in a normal partition over the p95 with no slow partition, in the worst job of a run";

/** The name in the place of the CPU model. */
const EACH_MODEL = "each model";

/** The cases of a limit: each case with a slow partition. */
const LIMIT_CASES: readonly string[] = TIMED_CASES.filter((id) => id !== "slow-0");

/** The cases in which the slow passes can hold all places. The tree with no slow places must break the limit there. */
const HELD_CASES: readonly string[] = ["slow-32", "slow-100", "new-32", "new-100"];

/** The part of a report of `slow-report.ts` that a limit reads. */
export interface SlowReport {
  /** The id of the CI run. */
  readonly run: string;
  readonly overQuiet: ReadonlyArray<{ readonly job: string; readonly arm: "before" | "after"; readonly ratios: readonly SlowRatio[] }>;
}

/** This function gives one read for each case: the worst job of the run. A case with a job that has no ratio gives no read. */
export function slowReads({ overQuiet }: SlowReport, arm: "before" | "after"): ModelRead[] {
  const jobs = overQuiet.filter((entry) => entry.arm === arm);
  return LIMIT_CASES.flatMap((id) => {
    const ratios = jobs.map((job) => job.ratios.find((entry) => entry.case === id)?.ratio ?? null);
    const known = ratios.filter((ratio) => ratio !== null);
    return known.length === 0 || known.length < ratios.length ? [] : [{ case: id, model: EACH_MODEL, value: Math.max(...known) }];
  });
}

/**
 * This function makes the file of limits from the reports of 5 CI runs or more, one for each run. It refuses a case with too few runs.
 * It also refuses a limit that a run of the tree with no slow places does not break, because that limit does not see the fault.
 */
export function slowLimits(reports: readonly SlowReport[], stamp: { readonly commit: string; readonly date: string }): ModelLimitsFile {
  const runs = new Set(reports.map((report) => report.run));
  if (runs.has("") || runs.size !== reports.length) throw new RangeError("each report needs its own run id: two jobs of one run are one read");
  const candidates = candidateLimits(reports.flatMap((report) => slowReads(report, "after")));
  const before = reports.flatMap((report) => slowReads(report, "before"));
  for (const id of LIMIT_CASES) {
    const own = candidates.find((candidate) => candidate.case === id);
    if (own?.limit == null) throw new RangeError(`${id}: no limit (${own?.status ?? "no reads"}, ${own?.values.length ?? 0} runs)`);
    if (!HELD_CASES.includes(id)) continue;
    const faults = before.filter((read) => read.case === id).map((read) => read.value);
    if (faults.length < reports.length || Math.min(...faults) <= own.limit) throw new RangeError(`${id}: the limit ${own.limit} does not see the fault: the reads with no slow places are ${faults.join(", ") || "missing"}`);
  }
  return freezeLimits(SLOW_MEASURE, candidates, stamp);
}

/** This function reads the frozen limits. It gives `undefined` before the first freeze. */
export function readSlowLimits(file = new URL("slow-limits.json", import.meta.url)): ModelLimitsFile | undefined {
  return existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as ModelLimitsFile) : undefined;
}

/** The read of one run against the limits. Exit code 1 is a case beyond its limit, and 2 is a case with no read. */
export interface SlowVerdict {
  readonly exitCode: 0 | 1 | 2;
  readonly reads: readonly ModelLimitRead[];
  /** The cases with no read. This is not a pass. */
  readonly missing: readonly string[];
}

/** This function reads the tree of a run against the limits. */
export function slowVerdict(limits: ModelLimitsFile, report: SlowReport): SlowVerdict {
  const faults = checkModelLimits(limits);
  if (faults.length > 0) throw new RangeError(`the file of the slow limits has faults: ${faults.join("; ")}`);
  const reads = slowReads(report, "after").map((read) => modelLimitRead(limits, read));
  const missing = LIMIT_CASES.filter((id) => !reads.some((read) => read.case === id && read.outcome !== "no read"));
  return { exitCode: reads.some((read) => read.outcome === "beyond") ? 1 : missing.length > 0 ? 2 : 0, reads, missing };
}
