/**
 * The gate row of the partition store (roadmap CLI-96): a limit of the p99 for each case and CPU model. The statistic of a
 * job is the median over its children of the p99 of the arm `partition`. The file `partition-limits.json` freezes each limit by
 * the rule `MODEL_LIMIT_RULE` of `rigor-bench`: the mean plus 3 standard deviations of 5 jobs or more on one CPU model.
 * A nightly reads only the candidates, and only a commit changes the file. A tighter limit is free, and a looser limit needs a reason.
 */

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  UNKNOWN_MODEL,
  checkModelLimits,
  modelLimitRead,
  type ModelLimitRead,
  type ModelLimitsFile,
  type ModelRead,
} from "@mark1russell7/rigor-bench";
import { median } from "@mark1russell7/rigor-statistics";
import { DEFAULT_BOUND, boundOf, type PairRead } from "./partition-pairs.js";
import type { TenantCount } from "./tenant-cases.js";

/** The cases of the gate row: the stated limit of a partition, 200 writes a second, with two and four processes. */
export const PARTITION_GATE_CASES: readonly string[] = ["200-p2", "200-p4"];

/** The case and the bounds of the writes in flight that the gate row also reads, beside the default bound of each case. */
export const PARTITION_BOUND_CASE = "200-p2";
export const PARTITION_BOUNDS: readonly number[] = [2, 16];

/** The rounds of each job of the gate row. A job with another count of children gives no read, because its statistic has another spread. */
export const PARTITION_GATE_ROUNDS = 3;

/** The measure of the file of limits. A change of this text needs a new `ruleReason` in the file. */
export const PARTITION_MEASURE = `the median over the ${PARTITION_GATE_ROUNDS} children of one job of the p99 ms of the arm partition`;

/** One job of the bench: the CPU model of its runner and the counts of its children. */
export interface PartitionJob {
  /** The name of the file of the job, for a fault. */
  readonly file: string;
  readonly cpu: string;
  readonly counts: readonly TenantCount[];
}

/** The reads of the jobs, and the jobs that give no read. */
export interface PartitionReads {
  readonly reads: readonly ModelRead[];
  /** The words of each job and case that gives no read. */
  readonly faults: readonly string[];
}

/**
 * This function gives one read for each job and case: the median of the p99 of its children of the arm `partition`.
 * A child with another bound of the writes in flight than the default gives no read, because its p99 is another measure.
 */
export function partitionReads(jobs: readonly PartitionJob[], rounds = PARTITION_GATE_ROUNDS): PartitionReads {
  const reads: ModelRead[] = [];
  const faults: string[] = [];
  for (const job of jobs) {
    const all = job.counts.filter((row) => row.arm === "partition");
    const own = all.filter((row) => boundOf(row) === DEFAULT_BOUND);
    if (own.length < all.length) faults.push(`${job.file}: ${all.length - own.length} children do not have the default bound of ${DEFAULT_BOUND} writes in flight`);
    const model = job.cpu.trim() === "" ? UNKNOWN_MODEL : job.cpu.trim();
    for (const name of [...new Set(own.map((row) => row.case))].sort()) {
      const children = own.filter((row) => row.case === name).map((row) => row.p99Ms);
      if (children.length !== rounds) {
        faults.push(`${job.file}: the case ${name} has ${children.length} children of the arm partition, not ${rounds}`);
        continue;
      }
      reads.push({ case: name, model, value: Number(median(children).toFixed(3)) });
    }
  }
  return { reads, faults };
}

/**
 * This function reads the jobs of the folders. A job is a file `<name>.json` with the field `env.cpu`, and its children
 * are in the file `<name>.json.counts.jsonl`. The other JSON files of a folder, for example a report, stay out.
 */
export function loadPartitionJobs(folders: readonly string[]): PartitionJob[] {
  return folders.flatMap((folder) => {
    const names = readdirSync(folder);
    return names
      .filter((name) => name.endsWith(".json") && names.includes(`${name}.counts.jsonl`))
      .sort()
      .map((name) => {
        const job = JSON.parse(readFileSync(join(folder, name), "utf8")) as { env?: { cpu?: string } };
        const counts = readFileSync(join(folder, `${name}.counts.jsonl`), "utf8")
          .split("\n")
          .filter((line) => line.trim() !== "")
          .map((line) => JSON.parse(line) as TenantCount);
        return { file: join(folder, name), cpu: job.env?.cpu ?? "", counts };
      });
  });
}

/** The outcome of the gate row. `no read` is not a pass. */
export type PartitionOutcome = "pass" | "block" | "no read";

/** The exit code of each outcome, as the speed gate of the store has them. */
export const PARTITION_EXIT: Readonly<Record<PartitionOutcome, 0 | 1 | 2>> = { pass: 0, block: 1, "no read": 2 };

/** The reading of one rung of the ladder of the report of the suite `tenant-partition`. */
export interface LadderRung {
  readonly case: string;
  /** The outcome of the rung: "provisional pass", "fail" or "no reading". */
  readonly outcome: string;
}

/** The read of one case of the gate row. */
export interface PartitionCase {
  readonly case: string;
  /** The outcome of the rung of the report, or "missing" when the report has no rung for this case. */
  readonly absolute: string;
  readonly reads: readonly ModelLimitRead[];
  /** The reads of the arm partition against the control of its own job, at the default bound. */
  readonly pairs: readonly PairRead[];
  readonly outcome: PartitionOutcome;
  readonly note: string;
}

/** The verdict of the gate row. */
export interface PartitionGate {
  readonly outcome: PartitionOutcome;
  readonly exitCode: 0 | 1 | 2;
  readonly cases: readonly PartitionCase[];
  /** The cases with no read that one more job can give a read. The gate starts that job one time. */
  readonly rerun: readonly string[];
  /** The reads at the other bounds of the writes in flight, or null when the gate got no such jobs. */
  readonly bounds: readonly PairRead[] | null;
  readonly text: string;
}

/** The records that the gate row reads. */
export interface PartitionGateInput {
  /** The file of the frozen limits, or null when the tree has no such file. */
  readonly limits: ModelLimitsFile | null;
  readonly reads: readonly ModelRead[];
  readonly ladder: readonly LadderRung[];
  /** The pairs of the jobs of the cases. */
  readonly pairs: readonly PairRead[];
  /** The pairs of the jobs at the other bounds, or null when the gate got no such jobs. */
  readonly bounds?: readonly PairRead[] | null;
  readonly cases?: readonly string[];
}

/** This function joins the pairs of the looks of one case: a block blocks, one pass passes, and else there is no read. */
function pairOutcome(pairs: readonly PairRead[]): { outcome: PartitionOutcome; note: string } {
  const of = (outcome: PartitionOutcome): readonly PairRead[] => pairs.filter((pair) => pair.outcome === outcome);
  const outcome: PartitionOutcome = of("block").length > 0 ? "block" : of("pass").length > 0 ? "pass" : "no read";
  return { outcome, note: of(outcome).map((pair) => `${pair.note}.`).join(" ") };
}

/**
 * This function gives the verdict of the gate row. Each case needs its absolute reading and the reads against the frozen limits.
 * - A rung that fails, a read beyond the limit of its CPU model, or a pair that blocks, blocks.
 * - A case with no read within a limit, a rung with no reading, or no pair that passes, gives `no read`.
 * - With no file of limits (`null`), each case that does not block gives `no read`.
 * - With `bounds`, each bound of `PARTITION_BOUNDS` needs a pair that passes, and a pair that blocks blocks.
 * - A fault of the file of limits is an error, because a bad file cannot decide.
 */
export function partitionGate({ limits, reads, ladder, pairs, bounds = null, cases = PARTITION_GATE_CASES }: PartitionGateInput): PartitionGate {
  const faults = limits === null ? [] : checkModelLimits(limits);
  if (faults.length > 0) throw new RangeError(`partitionGate: the file of limits has faults: ${faults.join("; ")}`);
  const results = cases.map((name): PartitionCase => {
    const absolute = ladder.find((rung) => rung.case === name)?.outcome ?? "missing";
    const own = limits === null ? [] : reads.filter((read) => read.case === name).map((read) => modelLimitRead(limits, read));
    const ownPairs = pairs.filter((pair) => pair.case === name && pair.bound === DEFAULT_BOUND);
    const beyond = own.filter((read) => read.outcome === "beyond");
    const within = own.filter((read) => read.outcome === "within");
    const pair = pairOutcome(ownPairs);
    const result = (outcome: PartitionOutcome, note: string): PartitionCase => ({ case: name, absolute, reads: own, pairs: ownPairs, outcome, note });
    if (absolute === "fail") return result("block", `${name}: the rung fails its absolute reading.`);
    if (pair.outcome === "block") return result("block", pair.note);
    if (beyond.length > 0) return result("block", beyond.map((read) => `${read.note}.`).join(" "));
    if (absolute !== "provisional pass") return result("no read", `${name}: the rung has no absolute reading (${absolute}).`);
    if (pair.outcome === "no read") return result("no read", pair.note === "" ? `${name}: no job has the arm partition and the control.` : pair.note);
    if (limits === null) return result("no read", `${name}: the gate has no file of limits. ${pair.note}`);
    if (within.length === 0) {
      const models = own.length === 0 ? "no job" : own.map((read) => read.model).join(", ");
      return result("no read", `${name}: no read on a CPU model with a limit (${models}). ${pair.note}`);
    }
    return result("pass", `${within.map((read) => `${read.note}.`).join(" ")} ${pair.note}`);
  });
  const atBounds = bounds === null ? [] : PARTITION_BOUNDS.map((bound) => {
    const read = pairOutcome(bounds.filter((pair) => pair.case === PARTITION_BOUND_CASE && pair.bound === bound));
    return read.note === "" ? { ...read, note: `${PARTITION_BOUND_CASE} at ${bound} writes in flight: no job.` } : read;
  });
  const all = [...results, ...atBounds];
  const outcome: PartitionOutcome = all.some((entry) => entry.outcome === "block") ? "block" : all.some((entry) => entry.outcome === "no read") ? "no read" : "pass";
  return {
    outcome,
    exitCode: PARTITION_EXIT[outcome],
    cases: results,
    // With no file of limits, one more job cannot give a read
    rerun: limits === null ? [] : results.filter((entry) => entry.outcome === "no read").map((entry) => entry.case),
    bounds,
    text: `The partition gate: ${outcome}. ${all.map((entry) => entry.note).join(" ")}`,
  };
}
