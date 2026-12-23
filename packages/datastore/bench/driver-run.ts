/**
 * One job of the speed gate against the drivers: `--job <n> --rounds <n> --out <file> [--plant]`. Each child is a fresh process, and one
 * child starts at a time. The job writes the records of each arm against the driver. `--plant` is the flip test: the gate must fail.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { parseArgs } from "node:util";
import { benchEnv, freshRun, type FreshArm } from "@mark1russell7/rigor-bench/fresh";
import { ARMS, CHILD_LIMIT_MS, STORE_CASES } from "./driver-cases.js";

const { values } = parseArgs({ options: { job: { type: "string" }, rounds: { type: "string" }, out: { type: "string" }, plant: { type: "boolean", default: false } } });
const job = Number(values.job);
const rounds = Number(values.rounds);
if (!Number.isInteger(job) || !Number.isInteger(rounds) || values.out === undefined) throw new RangeError("this job needs --job, --rounds and --out");

const [base, ...candidates] = ARMS.map((id): FreshArm => ({ id, command: [process.execPath, "--import", "tsx", "bench/driver-arm.ts", "--arm", id, ...(values.plant ? ["--plant"] : [])] }));
const run = await freshRun({
  base: base!,
  candidates,
  cases: STORE_CASES,
  rounds,
  roundOffset: (job - 1) * rounds,
  aa: false,
  order: "arms",
  job: String(job),
  timeoutMs: CHILD_LIMIT_MS,
  overLimit: "skip",
});

mkdirSync(dirname(values.out), { recursive: true });
writeFileSync(values.out, `${JSON.stringify({ job: String(job), env: benchEnv(), pairs: run.pairs, skipped: run.skipped })}\n`);
