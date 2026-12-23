/**
 * One job of the live bench: `--kind <gate|laws> --job <n> --out <file> [--slow <ms>]`. Each child is a fresh process, and
 * each case has two children of the same build. The job writes the records and the cases that it skipped.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { parseArgs } from "node:util";
import { benchEnv, freshRun } from "@mark1russell7/rigor-bench/fresh";
import { CASES, KINDS, type CaseKind } from "./live-cases.js";

/** The least window of a child in seconds. For the gate, 5 jobs of two children give more than the 368 writes that a p99 needs. */
const SECONDS: Readonly<Record<CaseKind, number>> = { gate: 33, laws: 12 };
/** The longest time of one child in milliseconds. */
const CHILD_LIMIT_MS = 120_000;

const { values } = parseArgs({ options: { kind: { type: "string" }, job: { type: "string" }, out: { type: "string" }, slow: { type: "string", default: "0" } } });
const kind = KINDS.find((name) => name === values.kind);
const job = Number(values.job);
if (kind === undefined || !Number.isInteger(job) || values.out === undefined) throw new RangeError("this job needs --kind, --job and --out");

const run = await freshRun({
  base: { id: "live", command: [process.execPath, "--expose-gc", "--import", "tsx", "bench/live-arm.ts", "--seconds", String(SECONDS[kind]), "--slow", values.slow] },
  candidates: [],
  cases: CASES[kind],
  rounds: 1,
  roundOffset: job - 1,
  job: String(job),
  timeoutMs: CHILD_LIMIT_MS,
  overLimit: "skip",
});

mkdirSync(dirname(values.out), { recursive: true });
writeFileSync(values.out, `${JSON.stringify({ job: String(job), env: benchEnv(), records: run.pairs["live~aa"], skipped: run.skipped })}\n`);
