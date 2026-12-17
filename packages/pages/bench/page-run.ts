/**
 * One job of the speed gate of the pages: `--job <n> --rounds <n> --out <file> [--slow <factor>]`. Each child is a fresh
 * process. The job writes the records of its A/A pair (two children of the same build) and the cases that it skipped.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { parseArgs } from "node:util";
import { benchEnv, freshRun } from "@mark1russell7/rigor-bench/fresh";
import { CHILD_LIMIT_MS, PAGE_CASES } from "./page-cases.js";

const { values } = parseArgs({ options: { job: { type: "string" }, rounds: { type: "string" }, out: { type: "string" }, slow: { type: "string", default: "1" } } });
const job = Number(values.job);
const rounds = Number(values.rounds);
if (!Number.isInteger(job) || !Number.isInteger(rounds) || values.out === undefined) throw new RangeError("this job needs --job, --rounds and --out");

const run = await freshRun({
  base: { id: "page", command: [process.execPath, "--import", "tsx", "bench/page-arm.ts", "--slow", values.slow] },
  candidates: [],
  cases: PAGE_CASES,
  rounds,
  roundOffset: (job - 1) * rounds,
  job: String(job),
  timeoutMs: CHILD_LIMIT_MS,
  overLimit: "skip",
});

mkdirSync(dirname(values.out), { recursive: true });
writeFileSync(values.out, `${JSON.stringify({ job: String(job), env: benchEnv(), records: run.pairs["page~aa"], skipped: run.skipped })}\n`);
