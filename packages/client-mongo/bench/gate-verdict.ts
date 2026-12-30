/**
 * The verdict of the speed gate of the store (roadmap CLI-94), as data. The claim of the gate is "the head is not slower
 * than the base by more than the limit of the case". `notSlowerVerdict` of `rigor-bench` reads it with a sign test over the pairs of each
 * job, so a stall of the runner counts as one pair. Each of 2 jobs needs the bound. A case with no outcome gets one second look, and
 * the rule of that look is `secondRounds` of `rigor-bench`: two times the rounds, only after a no read.
 */

import { notSlowerVerdict, SECOND_READ_FACTOR, secondRounds, type GateOutcome, type GateRecordCase, type JobRecords, type NotSlowerVerdict } from "@mark1russell7/rigor-bench";
import { wilson } from "@mark1russell7/rigor-statistics";

/** The read cases of the gate. A read is on one `Db` object, with no transaction. */
export const READ_CASES: readonly string[] = ["first-1", "none-1", "one-1"];

/** The write cases of the gate, on the default connection and in transactions. */
export const WRITE_CASES: readonly string[] = ["one-10", "many-1", "part-1"];

/** The rounds of the first look, in each job. */
export const STORE_ROUNDS = 12;

/** The looks of the gate, in rounds of each job. The level of the family has an equal share at each look. The second look is the budget of a job. */
export const STORE_LOOKS: readonly number[] = [STORE_ROUNDS, STORE_ROUNDS * SECOND_READ_FACTOR];

/** The level of the family of the cases of the gate, the default of `notSlowerVerdict`. */
const STORE_LEVEL = 0.05;

/** The exit code of a gate that reads "no read". It differs from a block, so nobody reads a loud run as a slower head. */
export const NO_READ_EXIT = 2;

/** The exit code of a gate that reads "block". */
export const BLOCK_EXIT = 1;

/** The inputs of `storeGate` other than the records. */
export interface StoreGateInput {
  /** The largest ratio of the head over the base that the claim permits, for each case. */
  readonly limits: Readonly<Record<string, number>>;
  /** The cases that the gate reads and prints, and that have no part in its outcome or its level. */
  readonly reportOnly: readonly string[];
  /** The failed writes of the head. */
  readonly failures: number;
  /** The try number of the CI run. A rerun is a further look that the level does not count, so the text states it. */
  readonly attempt: number;
}

/** The result of the gate, with the text that the job prints. */
export interface StoreGate {
  readonly outcome: GateOutcome;
  readonly exitCode: 0 | typeof BLOCK_EXIT | typeof NO_READ_EXIT;
  readonly text: string;
  readonly verdict: NotSlowerVerdict;
  /** The read of each report-only case, alone. It has no effect on the outcome. */
  readonly reported: NotSlowerVerdict["cases"];
  /** The cases that take the next look. The list is empty when the verdict is final. */
  readonly more: readonly string[];
}

/** This function joins the files of the jobs by the label of the job, because a job with a second look has two files. */
export function joinJobs(files: readonly JobRecords[]): JobRecords[] {
  const out = new Map<string, { candidate: JobRecords["candidate"]; aa: JobRecords["aa"] }>();
  for (const file of files) {
    const known = out.get(file.job);
    out.set(file.job, { candidate: [...(known?.candidate ?? []), ...file.candidate], aa: [...(known?.aa ?? []), ...file.aa] });
  }
  return [...out].map(([job, records]) => ({ job, ...records }));
}

/** The file of the limits of the gate. */
export interface GateLimit {
  readonly limits: Readonly<Record<string, number>>;
  /** The slowdown that the gate holds on each case, stated before the runs. A smaller slowdown can pass. */
  readonly slowdowns: Readonly<Record<string, number>>;
  readonly reportOnly: readonly string[];
  readonly formula: string;
  readonly runs: readonly string[];
  /** The flip runs read so far: for each case, the slowdown of the flip and its outcome. */
  readonly flips?: readonly FlipRecord[];
  /** The flip runs of an earlier measure of a case. They are the history of the case, and no claim counts them. */
  readonly earlierFlips?: readonly FlipRecord[];
}

/** One case of one flip run: a head slower by `factor` against the limits of the gate. */
export interface FlipRecord {
  readonly run: string;
  readonly case: string;
  readonly factor: number;
  /** True when the gate held the slower head: a block, or for a case that only reports, a read beyond the limit. */
  readonly blocked: boolean;
  /** The look of the block, in rounds of each job. */
  readonly look?: number;
}

/** The fewest flip runs that a claim needs. */
export const LEAST_FLIP_RUNS = 2;

/** The claim of one case, from its flip runs. */
export interface CaseClaim {
  readonly case: string;
  /** The smallest slowdown that each counted run held, or `null` when no slowdown has the runs. */
  readonly claim: number | null;
  /** The runs that held the claim, and the runs that count at the claim. */
  readonly k: number;
  readonly n: number;
  /** The 95 % Wilson lower bound of the block rate. It is reported, not gated: n of n gives n/(n+3.84). */
  readonly wilsonLow: number;
  /** The record of each counted run: its slowdown, and the look of its block or "miss". */
  readonly record: string;
  /** Each miss at a slowdown larger than a block of another run. Such a miss breaks the assumption of the counting. */
  readonly breaks: readonly string[];
}

/**
 * This function gives the claim of a case from its flip runs. A run counts at a slowdown `x` when its flip was `x`,
 * when it held a smaller flip, or when it missed a larger flip. A larger slowdown is easier to hold. So a block below
 * `x` tells a block at `x`, and a miss above `x` tells a miss at `x`. This counting assumes that the detection rises
 * with the slowdown. The field `breaks` shows each run that does not agree. The claim is the smallest slowdown whose counted
 * runs all held, with `LEAST_FLIP_RUNS` or more runs. A later miss moves the claim to the next slowdown that holds.
 */
export function caseClaim(flips: readonly FlipRecord[], name: string): CaseClaim {
  const own = flips.filter((flip) => flip.case === name);
  const counted = (x: number): FlipRecord[] => own.filter((flip) => flip.factor === x || (flip.blocked && flip.factor < x) || (!flip.blocked && flip.factor > x));
  const factors = [...new Set(own.map((flip) => flip.factor))].sort((a, b) => a - b);
  const claim = factors.find((x) => {
    const runs = counted(x);
    return runs.length >= LEAST_FLIP_RUNS && runs.every((flip) => flip.blocked);
  });
  const shown = claim ?? factors.at(-1);
  const runs = shown === undefined ? [] : counted(shown);
  const k = runs.filter((flip) => flip.blocked).length;
  return {
    case: name,
    claim: claim ?? null,
    k,
    n: runs.length,
    wilsonLow: Number(wilson(k, runs.length).low.toFixed(3)),
    record: runs.map((flip) => `${flip.run} at ${String(flip.factor)}: ${flip.blocked ? `look ${String(flip.look ?? "-")}` : "miss"}`).join(", "),
    breaks: own.flatMap((miss) => (miss.blocked ? [] : own.filter((held) => held.blocked && held.factor < miss.factor).map((held) => `${miss.run} missed ${String(miss.factor)}, ${held.run} held ${String(held.factor)}`))),
  };
}

/** This function gives the margin of a case. A case with no limit stops the read, because no limit is not a pass. */
function marginOf(limits: Readonly<Record<string, number>>): (name: string) => number {
  return (name) => {
    const limit = limits[name];
    if (limit === undefined) throw new RangeError(`the case ${name} has no limit`);
    return Math.log(limit);
  };
}

/** This function gives the records of the jobs for the named cases. */
function ofCases(jobs: readonly JobRecords[], names: readonly string[]): JobRecords[] {
  return jobs.map((job) => ({ job: job.job, candidate: job.candidate.filter((row) => names.includes(row.case)), aa: job.aa.filter((row) => names.includes(row.case)) }));
}

/** This function gives the gate cases with a limit at or over the stated slowdown, or with no stated slowdown. The gate does not hold these cases. */
export function overStated(gate: Pick<GateLimit, "limits" | "slowdowns" | "reportOnly">): string[] {
  return [...READ_CASES, ...WRITE_CASES].filter((name) => {
    if (gate.reportOnly.includes(name)) return false;
    const limit = gate.limits[name];
    const slowdown = gate.slowdowns[name];
    return limit === undefined || slowdown === undefined || limit >= slowdown;
  });
}

/** This function gives the verdict of the claim at one limit for all cases, with the looks of the gate. */
function verdictAt(jobs: readonly JobRecords[], limit: number): NotSlowerVerdict {
  return notSlowerVerdict(jobs, { margin: Math.log(limit), looks: STORE_LOOKS });
}

/**
 * This function gives the gate of the jobs.
 * - The result is "block" when a case reads "slower" or when a write of the head fails.
 * - The result is "no read" when a case has no outcome, or when a case of the gate has no records. It is not a pass.
 * - The result is "pass" when each case of the gate reads "not slower".
 */
export function storeGate(jobs: readonly JobRecords[], input: StoreGateInput): StoreGate {
  const gated = [...READ_CASES, ...WRITE_CASES].filter((name) => !input.reportOnly.includes(name));
  const verdict = notSlowerVerdict(ofCases(jobs, gated), { margin: marginOf(input.limits), looks: STORE_LOOKS });
  const reported = input.reportOnly.length === 0 ? [] : notSlowerVerdict(ofCases(jobs, input.reportOnly), { margin: marginOf(input.limits), looks: STORE_LOOKS }).cases;
  const read = new Set(verdict.cases.map((entry) => entry.case));
  const absent = gated.filter((name) => !read.has(name));
  const more = verdict.more.map((entry) => entry.case);
  const attempt = `Attempt ${input.attempt}.`;
  if (input.failures > 0) return { outcome: "block", exitCode: BLOCK_EXIT, text: `BLOCK: ${input.failures} writes of the head failed. ${attempt}`, verdict, reported, more: [] };
  if (verdict.outcome === "block") return { outcome: "block", exitCode: BLOCK_EXIT, text: `BLOCK: ${verdict.reason} ${attempt}`, verdict, reported, more: [] };
  if (absent.length > 0) return { outcome: "no read", exitCode: NO_READ_EXIT, text: `NO READ: the cases ${absent.join(", ")} have no records. This is not a block and not a pass. ${attempt}`, verdict, reported, more: [] };
  if (verdict.outcome === "no read") return { outcome: "no read", exitCode: NO_READ_EXIT, text: `NO READ: ${verdict.reason} This is not a block and not a pass. ${attempt}`, verdict, reported, more };
  return { outcome: "pass", exitCode: 0, text: `PASS: ${verdict.reason} ${attempt}`, verdict, reported, more: [] };
}

/**
 * This function gives the cases of the gate record. The value of a case is the largest median ratio of its jobs, because
 * each job needs the bound. A gated case with no record is a no read, and the failed writes of the head are a case with the limit 0.
 */
export function storeRecordCases({ verdict }: StoreGate, input: Pick<StoreGateInput, "limits" | "reportOnly" | "failures">): GateRecordCase[] {
  const gated = [...READ_CASES, ...WRITE_CASES].filter((name) => !input.reportOnly.includes(name));
  return [
    ...gated.map((name) => {
      const read = verdict.cases.find((entry) => entry.case === name);
      const centres = (read?.jobs ?? []).flatMap(({ centre }) => (centre === undefined ? [] : [Math.exp(centre)]));
      const limit = input.limits[name];
      return { case: name, outcome: read?.outcome ?? "no read", ...(centres.length > 0 && { value: Math.max(...centres) }), ...(limit !== undefined && { limit }), unit: "ratio" };
    }),
    { case: "failed writes", outcome: input.failures > 0 ? "beyond" : "within", value: input.failures, limit: 0, unit: "writes" },
  ];
}

/**
 * This function gives the jobs and cases that do not reach the last look. Records that stop before the last look cannot show what that look reads.
 * So `passingLimit` over these records gives an upper bound, and not a limit for the gate.
 */
export function shortOfLastLook(jobs: readonly JobRecords[]): string[] {
  const last = STORE_LOOKS[STORE_LOOKS.length - 1] ?? 0;
  return jobs.flatMap((job) => {
    const pairs = new Map<string, number>();
    for (const row of job.candidate) pairs.set(row.case, (pairs.get(row.case) ?? 0) + 1);
    return [...READ_CASES, ...WRITE_CASES].filter((name) => (pairs.get(name) ?? 0) < last).map((name) => `job ${job.job}, ${name}: ${pairs.get(name) ?? 0} of ${last} rounds`);
  });
}

/** The second look of the gate: the work that each job adds to its first look. */
export interface SecondLook {
  readonly cases: readonly string[];
  /** The first round of the look, after the rounds of the first look. */
  readonly from: number;
  /** The rounds that the look adds. */
  readonly rounds: number;
}

/**
 * This function gives the second look after a first look, or undefined when the first look is the verdict. `secondRounds` of
 * `rigor-bench` has the rule. The jobs of the two looks are different processes, so the gate cannot use `readTwice`. The verdict reads the
 * rounds of the two looks together. Thus the look adds only the rounds that the first look does not have.
 */
export function secondLook({ outcome, more }: Pick<StoreGate, "outcome" | "more">): SecondLook | undefined {
  const rounds = secondRounds(outcome, STORE_ROUNDS);
  return rounds === undefined || more.length === 0 ? undefined : { cases: more, from: STORE_ROUNDS, rounds: rounds - STORE_ROUNDS };
}

/** One try of the gate on a pull request, from its report. */
export interface GateAttempt {
  readonly pr: string;
  readonly run: string;
  readonly attempt: number;
  readonly outcome: GateOutcome;
}

/** The count of the reruns of one pull request. A pass after a no read is a pass that a rerun can buy, so the count keeps it apart. */
export interface RerunCount {
  readonly pr: string;
  readonly noReads: number;
  readonly rerunsAfterNoRead: number;
  readonly passesAfterNoRead: number;
}

/** This function counts the no reads and the reruns that follow them, for each pull request. A rerun is a further look that the level does not count. */
export function rerunCounts(attempts: readonly GateAttempt[]): RerunCount[] {
  const byPr = new Map<string, GateAttempt[]>();
  for (const row of attempts) byPr.set(row.pr, [...(byPr.get(row.pr) ?? []), row]);
  return [...byPr].map(([pr, rows]) => {
    const later = rows.filter((row) => rows.some((other) => other.run === row.run && other.attempt === row.attempt - 1 && other.outcome === "no read"));
    return {
      pr,
      noReads: rows.filter((row) => row.outcome === "no read").length,
      rerunsAfterNoRead: later.length,
      passesAfterNoRead: later.filter((row) => row.outcome === "pass").length,
    };
  });
}

/** The ratio over which a round counts as a slow round. */
export const SLOW_RATIO = 1.25;

/** The slow rounds of one case. The sign test drops the size of a round, so the report keeps the slow rounds apart. */
export interface SlowRounds {
  readonly case: string;
  readonly rounds: number;
  /** The rounds whose head took more than `SLOW_RATIO` times the base, with the A/A pair of the round taken out. */
  readonly slow: number;
  /** The ratio of each slow round, the largest first. */
  readonly ratios: readonly number[];
}

/** This function gives the slow rounds of each case of the gate over all jobs. A round is slow by the ratio of its head less the ratio of its A/A pair. */
export function slowRounds(jobs: readonly JobRecords[]): SlowRounds[] {
  return [...READ_CASES, ...WRITE_CASES].map((name) => {
    const ratios = jobs.flatMap((job) => {
      const aa = new Map(job.aa.filter((row) => row.case === name).map((row) => [row.round, row.b / row.a]));
      return job.candidate.flatMap((row) => {
        const copy = aa.get(row.round);
        return row.case !== name || copy === undefined ? [] : [row.b / row.a / copy];
      });
    });
    const slow = ratios.filter((ratio) => ratio > SLOW_RATIO).sort((a, b) => b - a);
    return { case: name, rounds: ratios.length, slow: slow.length, ratios: slow };
  });
}

/** This function gives the level of one case alone: the level of the family over the cases that the gate reads. */
export function caseLevel(reportOnly: readonly string[] = []): number {
  return STORE_LEVEL / [...READ_CASES, ...WRITE_CASES].filter((name) => !reportOnly.includes(name)).length;
}

/**
 * This function gives the smallest limit that passes one case alone, for each case of the gate. Each read uses the level of the family over the cases that the gate reads, which is the strictest level of the correction.
 * So all cases pass together at these limits in the same records. With the level of the whole family on a case alone, a run can read "no read" at its own limits.
 */
export function caseLimits(jobs: readonly JobRecords[], reportOnly: readonly string[] = []): Record<string, number> {
  const all = [...READ_CASES, ...WRITE_CASES];
  const level = caseLevel(reportOnly);
  return Object.fromEntries(all.map((name) => [name, searchLeast((limit) => notSlowerVerdict(ofCases(jobs, [name]), { margin: Math.log(limit), looks: STORE_LOOKS, level }).outcome === "pass")]));
}

/** This function gives the outcome of the cases that the gate reads, together, with a limit for each case. */
export function outcomeAtCaseLimits(jobs: readonly JobRecords[], limits: Readonly<Record<string, number>>, reportOnly: readonly string[] = []): GateOutcome {
  const gated = [...READ_CASES, ...WRITE_CASES].filter((name) => !reportOnly.includes(name));
  return notSlowerVerdict(ofCases(jobs, gated), { margin: marginOf(limits), looks: STORE_LOOKS }).outcome;
}

/**
 * This function gives the smallest slowdown of one case that blocks at the limits, with all cases in the read. It multiplies the head times of the case in same-source records.
 * This reading is arithmetic: it assumes that a fault multiplies each time of the case by one factor. Only a flip proves a slowdown.
 * The level is the level of the family. For records of one case alone, `caseLevel` gives the strictest level of the correction.
 */
export function heldSlowdown(jobs: readonly JobRecords[], name: string, limits: Readonly<Record<string, number>>, level: number = STORE_LEVEL): number {
  const slowed = (factor: number): JobRecords[] => jobs.map((job) => ({ ...job, candidate: job.candidate.map((row) => (row.case === name ? { ...row, b: row.b * factor } : row)) }));
  return searchLeast((factor) => notSlowerVerdict(slowed(factor), { margin: marginOf(limits), looks: STORE_LOOKS, level }).blocks.includes(name));
}

/** This function gives the smallest limit that passes the jobs, to a thousandth of a log. A limit comes from the worst of this value over the runs of one source, each with records of the last look. */
export function passingLimit(jobs: readonly JobRecords[]): number {
  return searchLeast((limit) => verdictAt(jobs, limit).outcome === "pass");
}

/** This function gives the smallest ratio that `holds` accepts, to a thousandth of a log, or infinity when no ratio up to 16 holds. */
function searchLeast(holds: (ratio: number) => boolean): number {
  let low = 0;
  let high = Math.log(16);
  if (!holds(Math.exp(high))) return Number.POSITIVE_INFINITY;
  while (high - low > 0.001) {
    const middle = (low + high) / 2;
    if (holds(Math.exp(middle))) high = middle;
    else low = middle;
  }
  return Math.exp(high);
}
