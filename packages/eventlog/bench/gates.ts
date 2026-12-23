/**
 * The two gates of the log that read a clock. Only CI starts them, because a shared computer makes a time unreliable.
 *
 * - **Speed.** The cost of an append and of one follow step does not grow with the count of events of the log. The claim
 *   on the growth of a cost of `@mark1russell7/rigor-bench` reads it: the ratio inside each job, from 1,000 to 16,000 events.
 * - **Lag.** No block of the event loop is longer than the limit while the log appends and a follow reads. The watch of
 *   `@mark1russell7/lag` reads it, some times, and `lag-verdict.ts` gives the verdict. Each read has a control: the same
 *   events in bare SQLite, with the same count of commits. The output has each pair, so it tells a block of the code from
 *   a wait for the disk of the runner. The control has no part in the verdict.
 *
 * With `--flip`, each gate gets a broken arm: a read of the full log at each step and at each append, and two blocks of the
 * event loop. One block works, in one read only. The other block waits with no work, in each read. The script then ends
 * well only when each gate fails. Thus each run shows that the gates can fail.
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setImmediate as turn } from "node:timers/promises";
import { parseArgs } from "node:util";
import { watchEventLoop, type LoopSpan } from "@mark1russell7/lag/node";
import { growthVerdict } from "@mark1russell7/rigor-bench";
import { median } from "@mark1russell7/rigor-statistics";
import { openDatabase } from "@mark1russell7/sqlite";
import { buildEvent, decodeCatalogEntry, followStep, openLog, type EventEnvelope, type Log } from "../dist/index.js";
import { lagVerdict } from "./lag-verdict.ts";

const SIZES = [1_000, 16_000];
const CALLS = 40;
/** The most growth of a cost for each 10 times more events. A constant cost grows 1 time, and a linear cost 10 times. */
const MAX_GROWTH = 3;
const BLOCK_LIMIT_MS = 250;
/** The reads of the lag gate. The count is odd, so the median is one of the reads. */
const LAG_READS = 9;
const { flip = false } = parseArgs({ options: { flip: { type: "boolean" } } }).values;
/**
 * The interval of 5 values is their full range, so one slow write to the disk gave no verdict. From 9 values, it leaves
 * out the lowest and the highest one. The broken arm is slow and its growth is large, so 6 jobs are sufficient.
 */
const JOBS = flip ? 6 : 11;

const catalog = decodeCatalogEntry({
  type: "gate.sample",
  title: "A sample",
  description: "A sample event of the gates.",
  owner: "gates",
  key: ["data.n"],
  versions: [{ version: 1, started: "2026-01-02", schema: { type: "object", required: ["n"] } }],
  scope: { rule: "workspace" },
  producers: [{ id: "gate", sources: ["/gate"] }],
});
if (catalog.tag === "err") throw new Error(JSON.stringify(catalog.error));
const entry = catalog.value;
const appender = { producer: "gate", authtype: "service", authid: "gate" };

let made = 0;
function events(count: number): EventEnvelope[] {
  return Array.from({ length: count }, () => {
    const built = buildEvent(entry, { source: "/gate", schemaversion: 1, time: new Date().toISOString(), workspace: "gate", data: { n: (made += 1) } });
    if (built.tag === "err") throw new Error(JSON.stringify(built.error));
    return built.value;
  });
}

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

/** This function watches the event loop for 200 rounds of work, with a pause between the rounds. */
async function watched(round: (index: number) => void): Promise<LoopSpan> {
  const watch = watchEventLoop({ limitMs: BLOCK_LIMIT_MS });
  await turn();
  for (let index = 0; index < 200; index += 1) {
    round(index);
    await new Promise((resolve) => setTimeout(resolve, 2));
  }
  const span = watch.span();
  watch.stop();
  return span;
}

/** One read of the lag: the log appends and a follow reads. A broken arm works or waits for two limits in one round. */
async function lagOf(path: string, broken?: "work" | "wait"): Promise<LoopSpan> {
  const db = openDatabase(path);
  const log = openLog({ db, catalog: [entry], now: Date.now });
  let cursor = log.head();
  const span = await watched((round) => {
    log.append(events(10), appender);
    const result = followStep(log, { topic: { types: ["*"] }, cursor, readable: "all" });
    if (result.kind === "events") cursor = result.cursor;
    if (round !== 100) return;
    if (broken === "work") {
      const until = performance.now() + 2 * BLOCK_LIMIT_MS;
      while (performance.now() < until);
    }
    if (broken === "wait") Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2 * BLOCK_LIMIT_MS);
  });
  db.close();
  return span;
}

/** The control of a read: the same count of events and of commits, with no code of the log. Its blocks are waits for the disk. */
async function controlOf(path: string): Promise<LoopSpan> {
  const db = openDatabase(path);
  db.exec("CREATE TABLE plain (id INTEGER PRIMARY KEY, body TEXT NOT NULL)");
  const insert = db.prepare("INSERT INTO plain (body) VALUES (?)");
  const span = await watched(() => {
    db.exec("BEGIN IMMEDIATE");
    for (const event of events(10)) insert.run(JSON.stringify(event));
    db.exec("COMMIT");
  });
  db.close();
  return span;
}

/** The longest gap of a read, with the CPU time of each block over the limit. */
function textOf({ longestMs, blocks }: LoopSpan): string {
  const cpu = blocks.map((block) => (block.cpuMs === undefined ? "no read" : `${block.cpuMs.toFixed(0)} ms`));
  return `${longestMs.toFixed(0)} ms${cpu.length > 0 ? ` (CPU ${cpu.join(", ")})` : ""}`;
}

const folder = mkdtempSync(join(tmpdir(), "eventlog-gates-"));
const points: { job: string; size: number; value: number }[] = [];
const appends: { job: string; size: number; value: number }[] = [];
const reads: LoopSpan[] = [];
const controls: LoopSpan[] = [];
/** The reads of the second broken arm. */
const waits: LoopSpan[] = [];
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

  for (let read = 1; read <= LAG_READS; read += 1) {
    // The order of the pair turns, so a disk that gets slower is not always in the same arm
    for (const arm of read % 2 === 1 ? (["log", "control"] as const) : (["control", "log"] as const)) {
      if (arm === "log") reads.push(await lagOf(join(folder, `lag-${String(read)}.db`), flip && read === 1 ? "work" : undefined));
      else controls.push(await controlOf(join(folder, `control-${String(read)}.db`)));
    }
    if (flip) waits.push(await lagOf(join(folder, `wait-${String(read)}.db`), "wait"));
  }
} finally {
  rmSync(folder, { recursive: true, force: true });
}

const follow = growthVerdict(points, { maxGrowth: MAX_GROWTH });
const append = growthVerdict(appends, { maxGrowth: MAX_GROWTH });
const lag = lagVerdict(reads, BLOCK_LIMIT_MS);
const wait = flip ? lagVerdict(waits, BLOCK_LIMIT_MS) : undefined;
const pairs = reads.map((read, index) => `  read ${String(index + 1)}: log ${textOf(read)}, control ${textOf(controls[index]!)}${flip ? `, wait ${textOf(waits[index]!)}` : ""}\n`);
process.stdout.write(
  `follow step: ${follow.outcome} (${follow.steps.map((one) => `${one.median.toFixed(2)}x`).join(", ")})\n` +
    `append: ${append.outcome} (${append.steps.map((one) => `${one.median.toFixed(2)}x`).join(", ")})\n` +
    `longest block of the event loop, limit ${String(BLOCK_LIMIT_MS)} ms:\n${pairs.join("")}` +
    `  verdict: ${lag.pass ? "within" : "beyond"}, median ${lag.medianMs.toFixed(0)} ms, most work in one block ${lag.workMs.toFixed(0)} ms\n` +
    (wait === undefined ? "" : `  verdict of the wait in each read: ${wait.pass ? "within" : "beyond"}, median ${wait.medianMs.toFixed(0)} ms, most work in one block ${wait.workMs.toFixed(0)} ms\n`),
);
const passes = follow.outcome === "within" && append.outcome === "within" && lag.pass;
const caught = follow.outcome === "beyond" && append.outcome === "beyond" && !lag.pass && wait?.pass === false;
process.exitCode = (flip ? caught : passes) ? 0 : 1;
