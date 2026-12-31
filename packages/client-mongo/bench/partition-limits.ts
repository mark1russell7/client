/**
 * The verdict of the gate row of the partition store, over the reads of `partition-pairs.ts`. The file `partition-limits.json`
 * freezes the largest ratio of the p99 for each case, by the rule of `partition-power.ts`. The nightly reads only a proposal,
 * and only a commit changes the file. A smaller limit is free. A larger limit, or a larger slowdown that the
 * gate finds, needs a new reason in the file.
 */

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DISK_LIMIT_MS, DEFAULT_BOUND, P99_PLAN, PARTITION_GATE_CASES, pairOf, type PairJob, type PairLimit, type PairOutcome, type PairRead, type PairRound, type PairSource } from "./partition-pairs.js";

/** The case and the bounds of the writes in flight that the gate row also reads, beside the default bound of each case. */
export const PARTITION_BOUND_CASE = "200-p2";
export const PARTITION_BOUNDS: readonly number[] = [2, 16];

/** The form of the record of one job. */
export const PARTITION_FORM = "partition-pairs/1";

/** The form of the file of the limits. */
export const LIMITS_FORM = "partition-limits/1";

/** The measure of the file of the limits. A change of this text needs a new freeze, because the limits hold for one measure only. */
export const PARTITION_MEASURE = `the median p99 of the head over the median p99 of the base in one job, over ${P99_PLAN.need} rounds or more with a sync of the journal of at most ${DISK_LIMIT_MS} ms in each child of the base`;

/** The limit of one case, with the facts of its rule. */
export interface PartitionLimit extends PairLimit {
  /** The largest ratio that does not block. */
  readonly limit: number;
  /** The smallest slowdown of the head that the gate finds in at least 95 % of the jobs, with the noise of all runners together. A runner with more noise gives no read. */
  readonly finds: number;
  /** The share of the jobs with the same store in both arms that the limit blocks. */
  readonly falseBlocks: number;
  /** The count of the children that give the noise. */
  readonly children: number;
}

/** The file of the frozen limits. */
export interface PartitionLimitsFile {
  readonly form: typeof LIMITS_FORM;
  readonly measure: string;
  readonly rule: string;
  /** The commit and the date of the freeze, and the runs in CI that gave the records. */
  readonly commit: string;
  readonly date: string;
  readonly runs: readonly string[];
  /** The reason of the limits. A larger limit needs another text here. */
  readonly reason: string;
  readonly cases: Readonly<Record<string, PartitionLimit>>;
}

/** The sentence of a gate with no file of the limits. */
export const NO_LIMITS = "The file bench/partition-limits.json is not there, so the gate has no limit: write it with node --import tsx bench/partition-candidates.ts --records bench/partition-records.json --jobs <folder of a run> --out candidates.json --freeze --commit <sha> --date <day> --run <id> --reason <text>.";

/** This function reads a file of the limits, or gives null when it is absent. The default is the frozen file. */
export const readLimits = (path: string | URL = new URL("partition-limits.json", import.meta.url)): PartitionLimitsFile | null =>
  existsSync(path) ? (JSON.parse(readFileSync(path, "utf8")) as PartitionLimitsFile) : null;

/** This function gives the faults of a file of limits. A file with a fault cannot decide. */
export function limitFaults(file: PartitionLimitsFile): string[] {
  const faults: string[] = [];
  if (file.form !== LIMITS_FORM) faults.push(`the form is ${String(file.form)}, not ${LIMITS_FORM}`);
  if (file.measure !== PARTITION_MEASURE) faults.push(`the measure is "${file.measure}", not "${PARTITION_MEASURE}"`);
  if (!/^[0-9a-f]{40}$/.test(file.commit ?? "")) faults.push("the commit is not a full hash");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(file.date ?? "")) faults.push("the date is not a day");
  if (!Array.isArray(file.runs) || file.runs.length === 0) faults.push("the file names no run");
  if (typeof file.reason !== "string" || file.reason.trim() === "") faults.push("the file has no reason");
  for (const name of PARTITION_GATE_CASES) {
    const entry = file.cases?.[name];
    if (entry === undefined) faults.push(`the case ${name} has no limit`);
    else if (!(entry.limit > 1 && entry.finds > entry.limit && entry.falseBlocks >= 0 && entry.falseBlocks < 1)) faults.push(`the case ${name} has a limit that cannot decide: ${JSON.stringify(entry)}`);
  }
  return faults;
}

/** This function gives the words of each change from one file of limits to the next, and the changes that the rule refuses. */
export function limitMoves(before: PartitionLimitsFile, after: PartitionLimitsFile): { changes: string[]; refused: string[] } {
  const changes: string[] = [];
  const refused: string[] = [];
  const sameReason = after.reason === before.reason;
  for (const [name, { limit, finds }] of Object.entries(after.cases)) {
    const old = before.cases[name];
    if (old === undefined) continue;
    if (limit !== old.limit) changes.push(`${name}: from ${old.limit} to ${limit}`);
    if (limit > old.limit && sameReason) refused.push(`${name}: the limit goes up from ${old.limit} to ${limit} with no new reason`);
    // A pass excludes only this slowdown, so a larger value makes the gate pass more
    const words = `${name}: the smallest slowdown that the gate finds`;
    if (finds !== old.finds) changes.push(`${words} from ${old.finds} to ${finds}`);
    if (finds > old.finds && sameReason) refused.push(`${words} goes up from ${old.finds} to ${finds} with no new reason`);
  }
  return { changes, refused };
}

/** The records of one or more folders. */
export interface PartitionRecords {
  readonly jobs: readonly PairJob[];
  /** The files with the form of the jobs from before the pair of head and base. They give no read. */
  readonly old: readonly string[];
}

/**
 * This function reads the jobs of the folders. A job is a JSON file of the form `partition-pairs/1`. The other JSON files of a
 * folder, for example a report, stay out. A folder that has no job, or that is absent, is an error, because a gate or a
 * report over no job looks like a result.
 */
export function loadPartitionJobs(folders: readonly string[]): PartitionRecords {
  const jobs: PairJob[] = [];
  const old: string[] = [];
  for (const folder of folders) {
    const names = existsSync(folder) ? readdirSync(folder).sort() : [];
    const before = jobs.length + old.length;
    for (const name of names.filter((entry) => entry.endsWith(".json"))) {
      const file = join(folder, name);
      const value = JSON.parse(readFileSync(file, "utf8")) as { form?: string; case: string; at: string; source: PairSource; env: { cpu: string }; rounds: PairRound[]; failed?: string[]; droppedAborts?: number };
      if (value.form === PARTITION_FORM) jobs.push({ file, case: value.case, cpu: value.env.cpu.trim() || "unknown", at: value.at, source: value.source, rounds: value.rounds, failed: value.failed ?? [], droppedAborts: value.droppedAborts ?? 0 });
      else if (names.includes(`${name}.counts.jsonl`)) old.push(file);
    }
    if (jobs.length + old.length === before) throw new RangeError(`the folder ${folder} has no job of the gate row: a job is a JSON file of the form ${PARTITION_FORM}`);
  }
  return { jobs, old };
}

/** The verdict of one case at one bound. */
export interface PartitionCase {
  readonly case: string;
  readonly bound: number;
  readonly reads: readonly PairRead[];
  readonly outcome: PairOutcome;
  readonly note: string;
}

/** The verdict of the gate row. */
export interface PartitionGate {
  readonly outcome: PairOutcome;
  /** The exit code: 0 for a pass and for a runner that gives no read, 1 for a block, and 2 for a fault of the gate. */
  readonly exitCode: 0 | 1 | 2;
  readonly cases: readonly PartitionCase[];
  /** The faults of the gate itself: a missing job, a missing file of limits or a job with the wrong base. */
  readonly faults: readonly string[];
  /** The notes of the reads with no outcome because of the runner. Each is a warning, and not an error. */
  readonly warnings: readonly string[];
  /** The cases that a job on one more runner can decide. */
  readonly rerun: readonly string[];
  readonly text: string;
}

/** The records that the gate row reads. */
export interface PartitionGateInput {
  /** The file of the frozen limits, or null when the tree has no such file. */
  readonly limits: PartitionLimitsFile | null;
  readonly jobs: readonly PairJob[];
  /** The jobs at the other bounds, or null when the gate got no such jobs. */
  readonly bounds?: readonly PairJob[] | null;
}

/** This function joins the reads of one case: a block blocks, one pass passes, and else there is no read. */
function joined(name: string, bound: number, reads: readonly PairRead[]): PartitionCase {
  const of = (outcome: PairOutcome): readonly PairRead[] => reads.filter((read) => read.outcome === outcome);
  const outcome: PairOutcome = of("block").length > 0 ? "block" : of("pass").length > 0 ? "pass" : "no read";
  return { case: name, bound, reads, outcome, note: of(outcome).map((read) => `${read.note}.`).join(" ") };
}

/**
 * This function gives the verdict of the gate row.
 * - A read that blocks makes the gate block.
 * - A case with no job, a job with the wrong base and an absent file of limits are faults. A fault is red, because no runner makes it.
 * - A runner with no steady disk, with a late driver or with too much noise gives `no read`. This is a warning, and it is not red.
 */
export function partitionGate({ limits, jobs, bounds = null }: PartitionGateInput): PartitionGate {
  const faults = limits === null ? [NO_LIMITS] : limitFaults(limits).map((fault) => `The file of the limits has a fault: ${fault}.`);
  const valid = faults.length === 0;
  const read = (own: readonly PairJob[]): PairRead[] => own.map((job) => pairOf(job, valid ? limits!.cases[job.case]! : null));
  const reads = read(jobs);
  const atBounds = bounds === null ? [] : read(bounds);
  const cases = [
    ...PARTITION_GATE_CASES.map((name) => joined(name, DEFAULT_BOUND, reads.filter((entry) => entry.case === name && entry.bound === DEFAULT_BOUND))),
    ...(bounds === null ? [] : PARTITION_BOUNDS.map((bound) => joined(PARTITION_BOUND_CASE, bound, atBounds.filter((entry) => entry.case === PARTITION_BOUND_CASE && entry.bound === bound)))),
  ];
  for (const entry of cases) if (entry.reads.length === 0) faults.push(`The gate has no job of ${entry.case} at ${entry.bound} writes in flight.`);
  for (const job of [...jobs, ...(bounds ?? [])]) if (job.source !== "base commit") faults.push(`${job.file} compares the store of this tree with itself, not with its base commit.`);
  const warnings = [...reads, ...atBounds].filter((entry) => entry.outcome === "no read").map((entry) => `${entry.note}.`);
  const outcome: PairOutcome = cases.some((entry) => entry.outcome === "block") ? "block" : faults.length > 0 || cases.some((entry) => entry.outcome === "no read") ? "no read" : "pass";
  const total = reads.length + atBounds.length;
  const count = `${warnings.length} of ${total} jobs gave no read because of their runner.`;
  return {
    outcome,
    exitCode: outcome === "block" ? 1 : faults.length > 0 ? 2 : 0,
    cases,
    faults,
    warnings,
    rerun: cases.filter((entry) => entry.bound === DEFAULT_BOUND && entry.outcome === "no read" && entry.reads.length > 0).map((entry) => entry.case),
    text: [`The partition gate: ${outcome}.`, ...faults, count, ...cases.map((entry) => entry.note)].filter((part) => part !== "").join(" "),
  };
}
