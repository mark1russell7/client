/**
 * The speed gate of each cell of the matrix of the switches. Only CI starts it, because a shared computer makes a time
 * unreliable.
 *
 * - The matrix is the one of the tests (`test/matrix.ts`): each pair of values that the rules permit is in a cell.
 * - The claim of each cell: the cost of one event of a subscription does not grow with the count of events that wait. The
 *   cost is the time from the first read to the last event, divided by the count of events.
 * - The growth claim of `@mark1russell7/rigor-bench` reads the ratio inside each job, from 400 to 8,000 events.
 * - The log is one SQLite file, and the log on two hosts for the durability `replica`.
 *
 * With `--flip`, each 10 events also cost one read of the full log. The script then does two cells of the shard, and it
 * ends well only when the two fail. `--shard=1/4` does the first quarter of the cells. `--out=<file>` writes the times as JSON.
 *
 * Start it with `node --import tsx bench/matrix.ts`, because it uses the sources and the helpers of the tests.
 */

import { writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { growthVerdict } from "@mark1russell7/rigor-bench";
import { median } from "@mark1russell7/rigor-statistics";
import { openDatabase } from "@mark1russell7/sqlite";
import { buildEvent, decodeCatalogEntry, openSubscription, optionsId, optionsSettings, type EventBackend, type EventEnvelope, type EventTypeEntry } from "../src/index.js";
import { replicatedAdapter, sqliteAdapter } from "../test/backends.js";
import { cellName, cellOptions, matrixCells } from "../test/matrix.js";

/** The most growth of a cost for each 10 times more events. A constant cost grows 1 time, and a linear cost 10 times. */
const MAX_GROWTH = 3;
const { flip = false, shard: part = "1/1", out } = parseArgs({ options: { flip: { type: "boolean" }, shard: { type: "string" }, out: { type: "string" } } }).values;
/** The broken arm grows fast, so it needs no large size. */
const SIZES = flip ? [200, 2_000] : [400, 8_000];
/**
 * The interval of 6 jobs goes from the lowest job to the highest, so one slow job hides the fault of the broken arm.
 * With 14 jobs, the interval leaves out the jobs at its two ends.
 */
const JOBS = flip ? 14 : 6;
const [shard = 1, shards = 1] = part.split("/").map(Number);

function entryOf(cell: Parameters<typeof cellOptions>[0]): EventTypeEntry {
  const entry = decodeCatalogEntry({
    type: "gate.sample",
    title: "A sample",
    description: "A sample event of the gates.",
    owner: "gates",
    key: ["data.n"],
    versions: [{ version: 1, started: "2026-01-02", schema: { type: "object", required: ["n"] } }],
    scope: { rule: "workspace" },
    producers: [{ id: "gate", sources: ["/gate"] }],
    options: cellOptions(cell),
  });
  if (entry.tag === "err") throw new Error(JSON.stringify(entry.error));
  return entry.value;
}

function eventOf(entry: EventTypeEntry, n: number, time: number): EventEnvelope {
  const built = buildEvent(entry, { source: "/gate", schemaversion: 1, time: new Date(time).toISOString(), workspace: `space-${String(n % 4)}`, subject: `subject/${String(n % 50)}`, data: { n } });
  if (built.tag === "err") throw new Error(JSON.stringify(built.error));
  return built.value;
}

/** The time of one event, in ms, for a new subscription with `size` events in the log. */
async function eventTime(cell: Parameters<typeof cellOptions>[0], size: number): Promise<number> {
  const entry = entryOf(cell);
  const adapter = optionsSettings(entry.options).durability === "replica" ? replicatedAdapter() : sqliteAdapter;
  let now = Date.parse("2026-03-04T05:06:07.089Z");
  const target = await adapter.open({ catalog: [entry], now: () => now });
  const db = openDatabase(":memory:");
  try {
    const log = target.backend();
    for (let n = 0; n < size; n += 100) await log.append(Array.from({ length: 100 }, (_, index) => eventOf(entry, n + index, now)), { producer: "gate", authtype: "service", authid: "gate" });
    // The delay of a cell ends, and its expiry does not.
    now += 25;
    const subscription = openSubscription(db, { log, catalog: [entry], consumer: "gate", topic: { types: ["*"] }, readable: "all", handle: () => undefined, now: () => now });
    const started = performance.now();
    await subscription.drain();
    if (flip) for (let n = 0; n < size; n += 10) await readAll(log);
    const spent = performance.now() - started;
    const { done, dropped } = subscription.totals();
    // A group that is not full waits, so a small rest is good.
    if (done + dropped < size - 10) throw new Error(`${cellName(cell)}: the drain did ${String(done + dropped)} of ${String(size)} events`);
    return spent / size;
  } finally {
    db.close();
    await target.close();
  }
}

/** This function reads the full log, for the broken arm. */
async function readAll(log: EventBackend): Promise<void> {
  for (let cursor: string | undefined; ; ) {
    const page = await log.read({ topic: { types: ["*"] }, readable: "all", cursor, limit: 1_000 });
    if (page.tag === "err" || page.value.next === page.value.head) return;
    cursor = page.value.next;
  }
}

const cells = matrixCells().filter((_, index) => index % shards === shard - 1).slice(0, flip ? 2 : undefined);
const records: { readonly cell: string; readonly config: string; readonly outcome: string; readonly growth: number; readonly ms: readonly number[] }[] = [];
for (const cell of cells) {
  const rounds: { job: string; size: number; value: number }[] = [];
  // Each job turns the order of the sizes, so a drift of the runner goes to each size.
  for (let job = 0; job < JOBS; job += 1) for (const size of job % 2 === 0 ? SIZES : [...SIZES].reverse()) rounds.push({ job: String(job), size, value: await eventTime(cell, size) });
  const { outcome, steps } = growthVerdict(rounds, { maxGrowth: MAX_GROWTH });
  records.push({ cell: cellName(cell), config: optionsId(cellOptions(cell)), outcome, growth: steps[0]!.median, ms: SIZES.map((size) => median(rounds.filter((one) => one.size === size).map((one) => one.value))) });
  const last = records.at(-1)!;
  process.stdout.write(`${last.outcome.padEnd(13)} ${last.growth.toFixed(2)}x  ${last.ms.map((ms) => `${ms.toFixed(3)} ms`).join(" to ")}  ${last.cell}\n`);
}

if (out !== undefined) writeFileSync(out, `${JSON.stringify({ sizes: SIZES, jobs: JOBS, maxGrowth: MAX_GROWTH, flip, records }, null, 2)}\n`);
const expected = flip ? "beyond" : "within";
const wrong = records.filter((one) => one.outcome !== expected);
process.stdout.write(`${String(records.length)} cells, ${String(wrong.length)} not ${expected}\n`);
process.exitCode = records.length > 0 && wrong.length === 0 ? 0 : 1;
