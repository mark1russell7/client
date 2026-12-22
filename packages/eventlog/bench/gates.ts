/**
 * The two gates of the log that read a clock. Only CI starts them, because a shared computer makes a time unreliable.
 *
 * - **Speed.** The cost of an append and of one follow step does not grow with the count of events of the log. The claim
 *   on the growth of a cost of `@mark1russell7/rigor-bench` reads it: the ratio inside each job, from 1,000 to 16,000 events.
 * - **Lag.** No block of the event loop is longer than the limit while the log appends and a follow reads. The watch of
 *   `@mark1russell7/lag` reads it.
 *
 * With `--flip`, each gate gets a broken arm: a read of the full log at each step and at each append, and a block of the
 * event loop. The script then ends well only when each gate fails. Thus each run shows that the gates can fail.
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setImmediate as turn } from "node:timers/promises";
import { parseArgs } from "node:util";
import { watchEventLoop } from "@mark1russell7/lag/node";
import { growthVerdict } from "@mark1russell7/rigor-bench";
import { median } from "@mark1russell7/rigor-statistics";
import { openDatabase } from "@mark1russell7/sqlite";
import { buildEvent, decodeCatalogEntry, followStep, openLog, type EventEnvelope, type Log } from "../dist/index.js";

const SIZES = [1_000, 16_000];
const CALLS = 40;
/** The most growth of a cost for each 10 times more events. A constant cost grows 1 time, and a linear cost 10 times. */
const MAX_GROWTH = 3;
const BLOCK_LIMIT_MS = 250;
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

const folder = mkdtempSync(join(tmpdir(), "eventlog-gates-"));
const points: { job: string; size: number; value: number }[] = [];
const appends: { job: string; size: number; value: number }[] = [];
let longest = 0;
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

  const db = openDatabase(join(folder, "lag.db"));
  const log = openLog({ db, catalog: [entry], now: Date.now });
  const watch = watchEventLoop({ limitMs: BLOCK_LIMIT_MS });
  await turn();
  let cursor = log.head();
  for (let round = 0; round < 200; round += 1) {
    log.append(events(10), appender);
    const result = followStep(log, { topic: { types: ["*"] }, cursor, readable: "all" });
    if (result.kind === "events") cursor = result.cursor;
    if (flip && round === 100) {
      const until = performance.now() + 2 * BLOCK_LIMIT_MS;
      while (performance.now() < until);
    }
    await new Promise((resolve) => setTimeout(resolve, 2));
  }
  longest = watch.span().longestMs;
  watch.stop();
  db.close();
} finally {
  rmSync(folder, { recursive: true, force: true });
}

const follow = growthVerdict(points, { maxGrowth: MAX_GROWTH });
const append = growthVerdict(appends, { maxGrowth: MAX_GROWTH });
const lagPasses = longest <= BLOCK_LIMIT_MS;
process.stdout.write(
  `follow step: ${follow.outcome} (${follow.steps.map((one) => `${one.median.toFixed(2)}x`).join(", ")})\n` +
    `append: ${append.outcome} (${append.steps.map((one) => `${one.median.toFixed(2)}x`).join(", ")})\n` +
    `longest block of the event loop: ${longest.toFixed(0)} ms, limit ${String(BLOCK_LIMIT_MS)} ms\n`,
);
const passes = follow.outcome === "within" && append.outcome === "within" && lagPasses;
const caught = follow.outcome === "beyond" && append.outcome === "beyond" && !lagPasses;
process.exitCode = (flip ? caught : passes) ? 0 : 1;
