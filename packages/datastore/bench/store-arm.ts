/**
 * One child of the store bench, in its own process: `--expose-gc --case <id> [--slow <factor>]`. It fills a store, does the
 * operation of the case many times, and prints the JSON line of `freshRun`. `HEAP_FLAGS` of `store-run.ts` gives the process
 * a large young heap, so one call has no collection of the garbage.
 *
 * - `ms` is the median time of one turn over its samples. In a turn, each caller does one call at the same time.
 * - `cpuMs` is the CPU time of the process for one call.
 * - `bytes` is the memory that one call gets from the heap, before a collection of the garbage.
 * - `hash` is the hash of the result of the query, or of the count of the tasks after the last call. Two children with different results stop the run.
 * - `--slow <factor>` is the flip test of the gate. At the largest count of rows, each turn waits until its time is `factor`
 *   times its real time.
 *
 * A write changes tasks that are there, so the count of the rows does not grow. The SQLite store has a file.
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PerformanceObserver } from "node:perf_hooks";
import { parseArgs } from "node:util";
import { parseSql } from "@mark1russell7/coeval/query";
import { canonicalHash, random, seedOf } from "@mark1russell7/rigor-generators";
import { median } from "@mark1russell7/rigor-statistics";
import { openDatastore } from "../src/contract/index.js";
import { memoryAdapter } from "../src/memory/index.js";
import { sqliteAdapter } from "../src/sqlite/index.js";
import { BENCH_CATALOG, BENCH_QUERY, BUDGET_ROWS, parseCase, PEOPLE, peopleWrites, taskWrites } from "./store-cases.js";

/** The least time of the calls before the first sample, and of the samples, in milliseconds. */
const WARM_MS = 300;
const SAMPLE_MS = 700;
const MIN_SAMPLES = 9;
/** The writes of one batch while the store fills. */
const FILL = 1_000;
/** The reads of the memory of one call. */
const MEMORY_READS = 7;

const { values } = parseArgs({ options: { case: { type: "string" }, slow: { type: "string", default: "1" } } });
const id = values.case ?? "";
const { operation, store: name, rows, batch, callers } = parseCase(id);
const factor = Number(values.slow);
if (!(factor >= 1)) throw new RangeError(`--slow is a number of 1 or more, not ${values.slow}`);
const slow = rows === BUDGET_ROWS ? factor : 1;
const gc = (globalThis as { gc?: () => void }).gc;
if (gc === undefined) throw new Error("this process needs --expose-gc");

const folder = mkdtempSync(join(tmpdir(), "store-bench-"));
const store = openDatastore({ catalog: BENCH_CATALOG, adapter: name === "memory" ? memoryAdapter() : sqliteAdapter({ catalog: BENCH_CATALOG, path: join(folder, "bench.db") }) });
const tasks = taskWrites(`store bench ${rows}`);
await store.write(peopleWrites());
const taskCount = rows - PEOPLE;
for (let from = 0; from < taskCount; from += FILL) await store.write(tasks(Math.min(FILL, taskCount - from), (n) => from + n));

const parsed = parseSql(BENCH_QUERY);
if (!parsed.ok) throw new Error(`the query of the bench is not good: ${JSON.stringify(parsed)}`);
const document = parsed.query;
/** This function does the query of the bench, and gives its rows. A result with a problem stops the run. */
async function readQuery(): Promise<unknown> {
  const result = await store.query(document);
  if (!result.ok) throw new Error(`the store refused the query of the bench: ${JSON.stringify(result.problems)}`);
  return result.rows;
}

const pick = random(seedOf(`store bench batches ${id}`));
/** This function gives the call of one caller. The work that makes a batch is not in the time of the call. */
function nextCall(): () => Promise<unknown> {
  if (operation === "query") return readQuery;
  if (operation === "collection") return () => store.collection("tasks").getAll();
  const first = pick.int(0, taskCount - 1);
  const writes = tasks(batch, (n) => (first + n) % taskCount);
  return () => store.write(writes);
}

/** This function does one turn, and gives its time in milliseconds. */
async function turn(): Promise<number> {
  const calls = Array.from({ length: callers }, nextCall);
  const start = performance.now();
  await Promise.all(calls.map((call) => call()));
  const end = start + (performance.now() - start) * slow;
  while (performance.now() < end);
  return performance.now() - start;
}

const count = (await store.collection("tasks").getAll()).length;
if (count !== taskCount) throw new Error(`the store has ${count} tasks, not ${taskCount}`);
for (const until = performance.now() + WARM_MS; performance.now() < until; ) await turn();

const samples: number[] = [];
const cpuBefore = process.cpuUsage();
for (const until = performance.now() + SAMPLE_MS; samples.length < MIN_SAMPLES || performance.now() < until; ) samples.push(await turn());
const { user, system } = process.cpuUsage(cpuBefore);

// A collection in the call makes the read too small, so a read with a collection is not used
const collections = new PerformanceObserver(() => undefined);
const bytes: number[] = [];
for (let tries = 0; bytes.length < MEMORY_READS && tries < MEMORY_READS * 4; tries++) {
  const call = nextCall();
  gc();
  // The entry of the forced collection comes a turn later
  await new Promise((resolve) => setTimeout(resolve, 5));
  collections.observe({ entryTypes: ["gc"] });
  const before = process.memoryUsage().heapUsed;
  await call();
  const after = process.memoryUsage().heapUsed;
  await new Promise((resolve) => setTimeout(resolve, 5));
  const collected = collections.takeRecords().length > 0;
  collections.disconnect();
  if (!collected) bytes.push(after - before);
}
if (bytes.length < MEMORY_READS) throw new Error(`each call of ${id} had a collection of the garbage, so its memory has no read`);

// The two children do a different count of writes, so only the query has a result that they share
const answer = operation === "query" ? await readQuery() : (await store.collection("tasks").getAll()).length;
await store.close();
rmSync(folder, { recursive: true, force: true });
console.log(JSON.stringify({ ms: median(samples), hash: canonicalHash(answer), cpuMs: (user + system) / 1_000 / (samples.length * callers), bytes: median(bytes) }));
