/**
 * One job of the gate row of the partition store: `--job <n> --rounds <n> --cap <seconds> --out <file> --case <id>`. The job
 * starts the head, the base and the A/A arm in turn, each in a fresh process, and turns the order each round. The option
 * `--rounds` is the count of the rounds of one step. After each step, the job reads which rounds count.
 *
 * The first try has 12 rounds at the default bound. When fewer than 12 rounds count, the job takes a second try of at most
 * 12 more rounds. The job also takes all 24 rounds when the noise of the runner gave no read. One warm-up child of the base
 * and one of the head come first. They are not in the record, because the first child of a runner has a slow disk in many
 * jobs. The variable `TENANT_WRITES_IN_FLIGHT` gives another bound of the writes in flight.
 *
 * When a child stops with an error or takes longer than its cap, the job drops its step and starts the step again. After two
 * such children of one side, the job ends and its record names them. The record also keeps the aborts of the head from the
 * dropped steps, because one abort blocks. When no round came to its end, the job itself has a
 * fault, and it leaves no record. The job starts no step after `JOB_MINUTES`, and it then reads the rounds that it has.
 *
 * The folder `base/src` has the source of the base commit. When it is absent, the job copies the source of this tree there,
 * and the record tells it. The job writes its record only at its end.
 */

import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";
import { benchEnv, freshRun, startProcess, type BenchEnv, type FreshRun, type StartChild } from "@mark1russell7/rigor-bench/fresh";
import { PARTITION_FORM, readLimits } from "./partition-limits.js";
import { BASE_ARM, DEFAULT_BOUND, FAILED_CHILDREN, HEAD_ARM, abortsOf, nextRounds, pairOf, planOfBound, type PairLimit, type PairRound, type PairSource } from "./partition-pairs.js";
import { writesInFlightOf, type TenantCount } from "./tenant-cases.js";

/** The file in the folder `base` that tells that the folder is a copy of the source of this tree. */
const COPY_MARK = "same-source";

/** This function makes the source of the base arm ready in one package folder, and tells which source it is. */
export function prepareBase(root: string): PairSource {
  const base = join(root, "base");
  if (existsSync(join(base, "src")) && !existsSync(join(base, COPY_MARK))) return "base commit";
  rmSync(base, { recursive: true, force: true });
  cpSync(join(root, "src"), join(base, "src"), { recursive: true });
  writeFileSync(join(base, COPY_MARK), "This folder is a copy of the folder src of this tree.\n");
  return "same source";
}

/**
 * The minutes after which a job starts no more steps. The limit of the job in the workflow is 45 minutes. The slowest of the
 * 12 jobs of the frozen limits took 25 minutes for 47 children, with its start. That is 32 seconds for a child at most, so
 * 32 minutes, one more step of 9 children with two stalls of 90 seconds and the start of the job stay under the 45 minutes.
 * A slow head cannot use this time alone: with a cap of 90 seconds and a base of 32 seconds, 12 rounds take 31 minutes.
 */
export const JOB_MINUTES = 32;

/** The options of one job. */
export interface PartitionJobOptions {
  readonly job: number;
  readonly case: string;
  /** The rounds of one step. */
  readonly step: number;
  readonly capSeconds: number;
  readonly out: string;
  readonly source: PairSource;
  readonly bound: number;
  /** The limit of the case. With `null`, the job does not read its noise. */
  readonly limits: PairLimit | null;
  /** The start of a child. A test gives its own start, and the default is a fresh process. */
  readonly start?: StartChild;
  readonly env?: BenchEnv;
  /** The clock of the job in ms. */
  readonly now?: () => number;
}

/** This function runs one job and writes its record. */
export async function runPartitionJob({ job, case: name, step, capSeconds, out, source, bound, limits, start = startProcess, env = benchEnv(), now = () => performance.now() }: PartitionJobOptions): Promise<void> {
  const plan = planOfBound(bound);
  const counts = `${out}.counts.jsonl`;
  mkdirSync(dirname(out), { recursive: true });
  rmSync(counts, { force: true });
  const arm = (id: string): { id: string; command: string[] } => ({
    id,
    command: [process.execPath, "--import", "tsx", "bench/tenant-arm.ts", "--arm", id, "--job", String(job), "--counts", counts],
  });
  const rounds: PairRound[] = [];
  const failed: string[] = [];
  /** This function gives the failed children of the side with the most of them. */
  const failures = (): number => {
    const head = failed.filter((id) => id === HEAD_ARM).length;
    return Math.max(head, failed.length - head);
  };
  const countLines = (): string[] => (existsSync(counts) ? readFileSync(counts, "utf8").split("\n").filter((line) => line !== "") : []);
  const end = now() + JOB_MINUTES * 60_000;
  // Each child adds one line to the file of the counts, in the order of the starts
  let read = 0;
  let droppedAborts = 0;
  let noisy = false;
  for (let count = nextRounds(rounds, plan, step); count > 0 && failures() < FAILED_CHILDREN && now() < end; count = nextRounds(rounds, plan, step, noisy)) {
    const done = rounds.length;
    const before = failed.length;
    let run: FreshRun;
    try {
      run = await freshRun({
        base: arm(BASE_ARM),
        candidates: [arm(HEAD_ARM)],
        cases: [name],
        order: "arms",
        rounds: count,
        roundOffset: done,
        warmUp: done === 0 ? 1 : 0,
        job: String(job),
        env,
        timeoutMs: capSeconds * 1000,
        start: async (command, options) => {
          const exit = await start(command, options);
          if (exit.code !== 0 || exit.timedOut === true || exit.error !== undefined) failed.push(command.includes(HEAD_ARM) ? HEAD_ARM : BASE_ARM);
          return exit;
        },
      });
    } catch (error) {
      if (failed.length === before || (rounds.length === 0 && failures() >= FAILED_CHILDREN)) throw error;
      console.log(`The job drops ${count} rounds after round ${done}: ${error instanceof Error ? error.message : String(error)}`);
      const lines = countLines();
      droppedAborts += abortsOf(lines.slice(read).map((line) => JSON.parse(line) as TenantCount).filter((count) => count.arm === HEAD_ARM));
      read = lines.length;
      continue;
    }
    const orders = run.orders ?? [];
    const lines = countLines().slice(read);
    const warm = run.warmUp?.length ?? 0;
    const started = warm + orders.reduce((sum, order) => sum + order.arms.length, 0);
    if (orders.length !== count || lines.length !== started) throw new RangeError(`the step started ${started} children in ${orders.length} rounds, and the file of the counts has ${lines.length} lines of them`);
    read += started;
    let line = warm;
    for (const [index, { arms }] of orders.entries()) rounds.push({ round: done + index, children: arms.map((id) => ({ id, count: JSON.parse(lines[line++]!) as TenantCount })) });
    noisy ||= rounds.length >= plan.first && pairOf({ file: out, case: name, cpu: env.cpu, at: "", source, rounds, droppedAborts }, limits).noRead === "noise";
  }
  if (rounds.length === 0) throw new RangeError(`the job has no round after ${JOB_MINUTES} minutes`);
  writeFileSync(out, `${JSON.stringify({ form: PARTITION_FORM, job: String(job), at: new Date().toISOString(), case: name, source, step, env, rounds, failed, droppedAborts })}\n`);
  rmSync(counts, { force: true });
}

/** This function reads the options of the command line and runs the job in the folder of the package. */
export async function partitionJob(): Promise<void> {
  const { values } = parseArgs({ options: { job: { type: "string" }, rounds: { type: "string" }, cap: { type: "string" }, out: { type: "string" }, case: { type: "string" } } });
  const job = Number(values.job);
  const step = Number(values.rounds);
  const capSeconds = Number(values.cap);
  if (!Number.isInteger(job) || !(Number.isInteger(step) && step > 0) || !(capSeconds > 0) || values.out === undefined || values.case === undefined) throw new RangeError("this job needs --job, --rounds, --cap, --out and --case");
  const source = prepareBase(process.cwd());
  const bound = writesInFlightOf(process.env["TENANT_WRITES_IN_FLIGHT"]) ?? DEFAULT_BOUND;
  console.log(`The base of the job is the ${source}.`);
  const limits = readLimits()?.cases[values.case] ?? null;
  await runPartitionJob({ job, case: values.case, step, capSeconds, out: values.out, source, bound, limits });
}
