/**
 * One job of the store bench: `--kind <gate|laws> --job <n> --rounds <n> --out <file> [--slow <factor>]`. Each child is a
 * fresh process, and each case has two children of the same build. The job writes the records and the cases that it skipped.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { parseArgs } from "node:util";
import { benchEnv, freshRun } from "@mark1russell7/rigor-bench/fresh";
import { CASES, KINDS } from "./store-cases.js";

/** The longest time of one child in milliseconds. */
const CHILD_LIMIT_MS = 60_000;

/** The flags of a child: a call for a collection, and a young heap of 256 MB in each half. */
const HEAP_FLAGS = ["--expose-gc", "--min-semi-space-size=256", "--max-semi-space-size=256"];

const { values } = parseArgs({ options: { kind: { type: "string" }, job: { type: "string" }, rounds: { type: "string" }, out: { type: "string" }, slow: { type: "string", default: "1" } } });
const kind = KINDS.find((name) => name === values.kind);
const job = Number(values.job);
const rounds = Number(values.rounds);
if (kind === undefined || !Number.isInteger(job) || !Number.isInteger(rounds) || values.out === undefined) throw new RangeError("this job needs --kind, --job, --rounds and --out");

const run = await freshRun({
  base: { id: "store", command: [process.execPath, ...HEAP_FLAGS, "--import", "tsx", "bench/store-arm.ts", "--slow", values.slow] },
  candidates: [],
  cases: CASES[kind],
  rounds,
  roundOffset: (job - 1) * rounds,
  job: String(job),
  timeoutMs: CHILD_LIMIT_MS,
  overLimit: "skip",
});

mkdirSync(dirname(values.out), { recursive: true });
writeFileSync(values.out, `${JSON.stringify({ job: String(job), env: benchEnv(), records: run.pairs["store~aa"], skipped: run.skipped })}\n`);
