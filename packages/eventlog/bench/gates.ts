/**
 * The two gates of the log that read a clock. Only CI starts them, because a shared computer makes a time unreliable.
 *
 * - **Speed.** The cost of an append and of one follow step does not grow with the count of events of the log. The claim
 *   on the growth of a cost of `@mark1russell7/rigor-bench` reads it: the ratio inside each job, from 1,000 to 16,000 events.
 * - **Lag.** No block of the event loop is longer than the limit while the log appends and a follow reads. `freshArms` of
 *   `@mark1russell7/rigor-bench` starts each read in a fresh process (`lag-child.ts`), and turns the order of the arms each round.
 *   Two arms run the log, and two equal arms run bare SQLite. The two equal arms are the A/A pair, thus their difference is the
 *   noise of the computer. `lag-verdict.ts` has the rule.
 *
 * With `--flip`, each gate gets broken arms: a read of the full log at each step and at each append, and planted blocks of the
 * event loop. One block works, and one block waits with no work. The script then ends well only when each rule fails.
 * Thus each run shows that the gates can fail.
 *
 * With `--lag`, only the lag gate runs. With `--repeat=<count>`, the lag gate runs that count of times, and the script ends well
 * only when each run gives the same good verdict.
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { growthVerdict } from "@mark1russell7/rigor-bench";
import { freshArms } from "@mark1russell7/rigor-bench/fresh";
import { median } from "@mark1russell7/rigor-statistics";
import { openDatabase } from "@mark1russell7/sqlite";
import { followStep, openLog, type Log } from "../dist/index.js";
import { appender, entry, events } from "./gate-events.ts";
import { BLOCK_LIMIT_MS, lagVerdict, LEAST_READS, type LagRead } from "./lag-verdict.ts";

const SIZES = [1_000, 16_000];
const CALLS = 40;
/** The most growth of a cost for each 10 times more events. A constant cost grows 1 time, and a linear cost 10 times. */
const MAX_GROWTH = 3;

const { flip = false, lag = false, repeat = "1" } = parseArgs({ options: { flip: { type: "boolean" }, lag: { type: "boolean" }, repeat: { type: "string" } } }).values;
/**
 * The interval of 5 values is their full range, so one slow write to the disk gave no verdict. From 9 values, it leaves
 * out the lowest and the highest one. The broken arm is slow and its growth is large, so 6 jobs are sufficient.
 */
const JOBS = flip ? 6 : 11;
/** The rounds of the lag gate. Each round has one read of each arm. A planted block comes in each read, so 5 rounds are sufficient. */
const LAG_ROUNDS = flip ? LEAST_READS : 8;

/** The median time of one call of `run`, over `CALLS` calls. */
function timeOf(run: () => void): number {
  const times = Array.from({ length: CALLS }, () => {
    const started = performance.now();
    run();
    return performance.now() - started;
  });
  return median(times);
}

/** One follow step near the head. The broken arm reads the full log. */
function step(log: Log, cursor: string): void {
  if (!flip) {
    followStep(log, { topic: { types: ["*"] }, cursor, readable: "all", limit: 100 });
    return;
  }
  let next: string | undefined;
  for (;;) {
    const page = log.read({ topic: { types: ["*"] }, cursor: next, readable: "all", limit: 1000 });
    if (page.tag === "err" || page.value.events.length < 1000) return;
    next = page.value.next;
  }
}

/** This function runs the speed gate. The value is `true` when the growth of each cost has the outcome. */
function speedGate(outcome: "within" | "beyond"): boolean {
  const folder = mkdtempSync(join(tmpdir(), "eventlog-gates-"));
  const points: { job: string; size: number; value: number }[] = [];
  const appends: { job: string; size: number; value: number }[] = [];
  try {
    for (let job = 1; job <= JOBS; job += 1) {
      for (const size of SIZES) {
        const db = openDatabase(join(folder, `${String(job)}-${String(size)}.db`));
        const log = openLog({ db, catalog: [entry], now: Date.now, dailyBytes: () => Number.MAX_SAFE_INTEGER });
        for (let written = 0; written < size - 100; written += 500) log.append(events(Math.min(500, size - 100 - written)), appender);
        const cursor = log.head();
        log.append(events(100), appender);
        points.push({ job: String(job), size, value: timeOf(() => step(log, cursor)) });
        const batches = Array.from({ length: CALLS }, () => events(10));
        const append = (): void => {
          if (flip) step(log, cursor);
          log.append(batches.pop()!, appender);
        };
        appends.push({ job: String(job), size, value: timeOf(append) });
        db.close();
      }
    }
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
  const verdicts = { "follow step": growthVerdict(points, { maxGrowth: MAX_GROWTH }), append: growthVerdict(appends, { maxGrowth: MAX_GROWTH }) };
  for (const [name, { outcome: got, steps }] of Object.entries(verdicts)) {
    process.stdout.write(`${name}: ${got} (${steps.map((one) => `${one.median.toFixed(2)}x`).join(", ")})\n`);
  }
  return Object.values(verdicts).every((verdict) => verdict.outcome === outcome);
}

/** The arms of the lag gate that run the log. A broken arm has a planted block in each process. */
const LOG_ARMS = (["thread", "direct"] as const).flatMap((arm) => (flip ? (["work", "wait"] as const) : (["none"] as const)).map((plant) => ({ id: plant === "none" ? arm : `${arm}, ${plant}`, arm, plant })));
/** The two equal arms of the base. */
const BASE = ["base a", "base b"] as const;

/** The longest gap of a read, with the CPU time and the stall of the host of each block over the limit. */
function readText({ longestMs, blocks }: LagRead): string {
  const parts = blocks.map(({ cpuMs, stallMs = 0 }) => `CPU ${cpuMs === undefined ? "no read" : cpuMs.toFixed(0)}, stall ${stallMs.toFixed(0)}`);
  return `${longestMs.toFixed(0)}${parts.length > 0 ? ` (${parts.join("; ")})` : ""}`;
}

/** This function runs the lag gate one time. The value has the verdict of each arm of the log. */
async function lagGate(): Promise<readonly boolean[]> {
  const child = (arm: string, plant: string): string[] => [process.execPath, fileURLToPath(new URL("lag-child.ts", import.meta.url)), `--arm=${arm}`, `--plant=${plant}`];
  const { processes } = await freshArms({
    arms: [...LOG_ARMS.map(({ id, arm, plant }) => ({ id, case: id, command: child(arm, plant) })), ...BASE.map((id) => ({ id, case: "base", command: child("base", "none") }))],
    args: () => [],
    aa: BASE,
    rounds: LAG_ROUNDS,
    timeoutMs: 60_000,
  });
  const readsOf = (id: string): LagRead[] => processes.filter(({ arm }) => arm === id).map(({ fields }) => fields!.extra!["read"] as LagRead);
  const base = BASE.map(readsOf);
  process.stdout.write(`longest block of the event loop in ms, limit ${String(BLOCK_LIMIT_MS)}, one process for each read:\n`);
  for (const [index, id] of BASE.entries()) process.stdout.write(`  ${id}: ${base[index]!.map(readText).join(", ")}\n`);
  return LOG_ARMS.map(({ id }) => {
    const reads = readsOf(id);
    const verdict = lagVerdict(reads, BLOCK_LIMIT_MS, base);
    process.stdout.write(`  ${id}: ${reads.map(readText).join(", ")}\n    ${verdict.pass ? "within" : "beyond"}: ${verdict.chargedMs.toFixed(0)} ms count for the code, the host explains ${String(verdict.stalled)} reads, ${String(verdict.waits)} reads have a wait of their own\n`);
    return verdict.pass;
  });
}

let good = lag || speedGate(flip ? "beyond" : "within");
for (let run = 1; run <= Number(repeat); run += 1) {
  const verdicts = await lagGate();
  good = verdicts.every((pass) => pass !== flip) && good;
}
process.exitCode = good ? 0 : 1;
