/**
 * The two gates of the log that read a clock. Only CI starts them, because a shared computer makes a time unreliable.
 *
 * - **Speed.** The cost of an append and of one follow step does not grow with the count of events of the log. The claim
 *   on the growth of a cost of `@mark1russell7/rigor-bench` reads it: the ratio inside each job, from 1,000 to 16,000 events.
 * - **Lag.** No block of the event loop is longer than the limit while the log appends and a follow reads. The watch of
 *   `@mark1russell7/lag` reads it in wall-clock time. Each read has three arms with the same events and the same commits:
 *   - **Thread**, the log of `openLogThread`, which a server uses. Each block over the limit fails, in each read.
 *   - **Direct**, the log of `openLog` on the event loop. Each block over the limit fails in the first read. The code of an
 *     append is the same in each read, so a block with more CPU time than the limit fails in each read.
 *   - **Control**, bare SQLite on the event loop. It has no rule.
 *   The other reads of the direct arm and the control are evidence. They tell a block of the code from a wait for the disk.
 *
 * With `--flip`, each gate gets a broken arm: a read of the full log at each step and at each append, and blocks of the event
 * loop, each in one read only. One block works and one block waits with no work. The script then ends well only when each
 * rule fails. Thus each run shows that the gates can fail.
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
import { openLogThread } from "../dist/thread.js";
import { lagVerdict, type LagVerdict } from "./lag-verdict.ts";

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
async function watched(round: (index: number) => unknown): Promise<LoopSpan> {
  const watch = watchEventLoop({ limitMs: BLOCK_LIMIT_MS });
  await turn();
  for (let index = 0; index < 200; index += 1) {
    await round(index);
    await new Promise((resolve) => setTimeout(resolve, 2));
  }
  const span = watch.span();
  watch.stop();
  return span;
}

type Broken = "work" | "wait" | undefined;

/** This function blocks the event loop for two limits in one round of a broken arm: with work, or with a wait. */
function breakLoop(broken: Broken, round: number): void {
  if (round !== 100) return;
  if (broken === "work") {
    const until = performance.now() + 2 * BLOCK_LIMIT_MS;
    while (performance.now() < until);
  }
  if (broken === "wait") Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2 * BLOCK_LIMIT_MS);
}

/** One read of the thread arm: the log in a thread appends, and the loop reads the new events. */
async function threadOf(path: string, broken: Broken): Promise<LoopSpan> {
  const log = await openLogThread({ path, catalog: [entry], now: Date.now });
  let cursor = await log.head();
  const span = await watched(async (round) => {
    await log.append(events(10), appender);
    const page = await log.read({ topic: { types: ["*"] }, cursor, readable: "all" });
    if (page.tag === "err" || page.value.events.length !== 10) throw new Error("The read after an append did not give its 10 events.");
    cursor = page.value.next;
    breakLoop(broken, round);
  });
  await log.close();
  return span;
}

/** One read of the direct arm: the log appends on the event loop, and a follow reads. */
async function directOf(path: string, broken: Broken): Promise<LoopSpan> {
  const db = openDatabase(path);
  const log = openLog({ db, catalog: [entry], now: Date.now });
  let cursor = log.head();
  const span = await watched((round) => {
    log.append(events(10), appender);
    const result = followStep(log, { topic: { types: ["*"] }, cursor, readable: "all" });
    if (result.kind === "events") cursor = result.cursor;
    breakLoop(broken, round);
  });
  db.close();
  return span;
}

/** One read of the control: the same count of events and of commits, with no code of the log. Its blocks are waits for the disk. */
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
function spanLine({ longestMs, blocks }: LoopSpan): string {
  const cpu = blocks.map((block) => (block.cpuMs === undefined ? "no read" : `${block.cpuMs.toFixed(0)} ms`));
  return `${longestMs.toFixed(0)} ms${cpu.length > 0 ? ` (CPU ${cpu.join(", ")})` : ""}`;
}

const folder = mkdtempSync(join(tmpdir(), "eventlog-gates-"));
const points: { job: string; size: number; value: number }[] = [];
const appends: { job: string; size: number; value: number }[] = [];
const threads: LoopSpan[] = [];
const directs: LoopSpan[] = [];
const controls: LoopSpan[] = [];
/** The reads of the second broken arm of the thread. */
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
    const file = (arm: string): string => join(folder, `${arm}-${String(read)}.db`);
    const arms = [
      async () => threads.push(await threadOf(file("thread"), flip && read === 2 ? "work" : undefined)),
      // The first read proves the rule of the wall-clock time, and the last one proves the rule of the CPU time
      async () => directs.push(await directOf(file("direct"), !flip ? undefined : read === 1 ? "wait" : read === LAG_READS ? "work" : undefined)),
      async () => controls.push(await controlOf(file("control"))),
    ];
    // The order of the arms turns, so a disk that gets slower is not always in the same arm
    for (let arm = 0; arm < arms.length; arm += 1) await arms[(read + arm) % arms.length]!();
    if (flip) waits.push(await threadOf(file("wait"), read === 3 ? "wait" : undefined));
  }
} finally {
  rmSync(folder, { recursive: true, force: true });
}

const follow = growthVerdict(points, { maxGrowth: MAX_GROWTH });
const append = growthVerdict(appends, { maxGrowth: MAX_GROWTH });
const thread = lagVerdict(threads, BLOCK_LIMIT_MS);
const wait = flip ? lagVerdict(waits, BLOCK_LIMIT_MS) : undefined;
const direct = lagVerdict(directs, BLOCK_LIMIT_MS);
const directWall = directs[0]!.longestMs <= BLOCK_LIMIT_MS;
const directWork = direct.workMs <= BLOCK_LIMIT_MS;
const rows = threads.map((read, index) => `  read ${String(index + 1)}: thread ${spanLine(read)}, direct ${spanLine(directs[index]!)}, control ${spanLine(controls[index]!)}${flip ? `, wait ${spanLine(waits[index]!)}` : ""}\n`);
const word = (pass: boolean): string => (pass ? "within" : "beyond");
const evidence = ({ longestMs, medianMs, workMs }: LagVerdict): string => `longest ${longestMs.toFixed(0)} ms, median ${medianMs.toFixed(0)} ms, most work in one block over the limit ${workMs.toFixed(0)} ms`;
process.stdout.write(
  `follow step: ${follow.outcome} (${follow.steps.map((one) => `${one.median.toFixed(2)}x`).join(", ")})\n` +
    `append: ${append.outcome} (${append.steps.map((one) => `${one.median.toFixed(2)}x`).join(", ")})\n` +
    `longest block of the event loop, limit ${String(BLOCK_LIMIT_MS)} ms:\n${rows.join("")}` +
    `  thread, each read: ${word(thread.pass)}, ${evidence(thread)}\n` +
    `  direct, first read: ${word(directWall)}; its work, each read: ${word(directWork)}; ${evidence(direct)}\n` +
    (wait === undefined ? "" : `  thread with one wait: ${word(wait.pass)}, ${evidence(wait)}\n`),
);
const passes = follow.outcome === "within" && append.outcome === "within" && thread.pass && directWall && directWork;
const caught = follow.outcome === "beyond" && append.outcome === "beyond" && !thread.pass && wait?.pass === false && !directWall && !directWork;
process.exitCode = (flip ? caught : passes) ? 0 : 1;
