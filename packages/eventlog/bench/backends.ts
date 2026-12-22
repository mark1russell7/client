/**
 * The rung of each backend: the highest rate of durable appends, and the scale that the rate is enough for. Only CI starts
 * it, because a shared computer makes a time unreliable.
 *
 * - One scale is a count of events of one day. A peak second has 10 times the mean rate, so 1,000,000 events of a day need
 *   about 120 appends of one event in a second, and 10,000,000 events need about 1,160.
 * - 32 producers each append one event, wait for the answer and append again. Then they append 10 events at a time, as an
 *   outbox does. Each append waits for the durability of its backend: the memory, the disk, or the replica behind HTTP.
 * - The gate: with 10 events at a time, the log in one file and the log on two hosts hold 1,000,000 events of a day. One
 *   event at a time is one sync of the disk for each event, so its rate shows the disk of the runner.
 *
 * With `--flip`, each append also waits 4 seconds, and the script ends well only when the gate fails. `--out=<file>` writes the points as JSON.
 * They are the input of the fit of a capacity law: `@mark1russell7/capacity` holds the law, not this script.
 *
 * Start it with `node --import tsx bench/backends.ts`.
 */

import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { cpus, tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { median, quantile } from "@mark1russell7/rigor-statistics";
import { openDatabase } from "@mark1russell7/sqlite";
import { Client } from "@procedures/client";
import { HttpTransport } from "@procedures/client/client";
import { openLog, openMemoryLog, openReplica, openReplicatedLog, buildEvent, decodeCatalogEntry, type EventBackend, type EventEnvelope, type EventTypeEntry } from "../src/index.js";
import { replicaPort, replicaProcedures } from "../src/procedures.js";
import { serve } from "../test/host.js";

const PRODUCERS = 32;
const ROUND_MS = 1_500;
/** The counts of events of one append. */
const GROUPS = [1, 10];
/** A peak second has this many times the mean rate of a day. */
const PEAK = 10;
const SCALES = [100_000, 1_000_000, 10_000_000, 100_000_000];
const { flip = false, out } = parseArgs({ options: { flip: { type: "boolean" }, out: { type: "string" } } }).values;
const ROUNDS = flip ? 1 : 5;

const rateOf = (scale: number): number => (scale / 86_400) * PEAK;

function entryOf(durability: "memory" | "sync" | "replica"): EventTypeEntry {
  const weak = durability === "memory" ? { delivery: "at-most-once", retry: "none", failure: "skip" } : {};
  const entry = decodeCatalogEntry({
    type: "gate.sample",
    title: "A sample",
    description: "A sample event of the gates.",
    owner: "gates",
    key: ["data.n"],
    versions: [{ version: 1, started: "2026-01-02", schema: { type: "object", required: ["n"] } }],
    scope: { rule: "workspace" },
    producers: [{ id: "gate", sources: ["/gate"] }],
    options: { ...weak, durability },
  });
  if (entry.tag === "err") throw new Error(JSON.stringify(entry.error));
  return entry.value;
}

let made = 0;
function eventOf(entry: EventTypeEntry): EventEnvelope {
  const built = buildEvent(entry, { source: "/gate", schemaversion: 1, time: new Date().toISOString(), workspace: "gate", data: { n: (made += 1), text: "x".repeat(400) } });
  if (built.tag === "err") throw new Error(JSON.stringify(built.error));
  return built.value;
}

const folder = mkdtempSync(join(tmpdir(), "eventlog-backends-"));
const stops: (() => unknown)[] = [() => rmSync(folder, { recursive: true, force: true })];
const file = (name: string): ReturnType<typeof openDatabase> => {
  const db = openDatabase(join(folder, name));
  stops.push(() => db.close());
  return db;
};
const dailyBytes = (): number => Number.MAX_SAFE_INTEGER;

const backends: Readonly<Record<string, () => Promise<{ readonly log: EventBackend; readonly entry: EventTypeEntry }>>> = {
  memory: async () => {
    const entry = entryOf("memory");
    return { entry, log: openMemoryLog({ catalog: [entry], now: Date.now, dailyBytes }) };
  },
  sqlite: async () => {
    const entry = entryOf("sync");
    return { entry, log: openLog({ db: file("one.db"), catalog: [entry], now: Date.now, dailyBytes }) };
  },
  "sqlite-replicated": async () => {
    const entry = entryOf("replica");
    const shared = { catalog: [entry], now: Date.now };
    const replica = openReplica({ db: file("replica.db"), ...shared }, "gate-log");
    const web = await serve(replicaProcedures({ replica, callerOf: () => ({ readable: "all", admin: true }) }));
    stops.push(() => web.stop());
    const client = new Client(new HttpTransport({ baseUrl: `http://127.0.0.1:${String(web.port)}/api` }));
    return { entry, log: openReplicatedLog({ db: file("primary.db"), ...shared, dailyBytes, newLogId: () => "gate-log", replica: replicaPort(client) }) };
  },
};

const records: { readonly backend: string; readonly group: number; readonly rates: readonly number[]; readonly rate: number; readonly p99Ms: number; readonly scale: number }[] = [];
try {
  for (const [backend, open] of Object.entries(backends)) {
    const { log, entry } = await open();
    for (const group of GROUPS) {
      const rates: number[] = [];
      const times: number[] = [];
      // The first round warms the code, and it does not count.
      for (let round = 0; round <= ROUNDS; round += 1) {
        const started = performance.now();
        let count = 0;
        const producer = async (): Promise<void> => {
          while (performance.now() - started < ROUND_MS) {
            const before = performance.now();
            const [result] = await log.append(Array.from({ length: group }, () => eventOf(entry)), { producer: "gate", authtype: "service", authid: "gate" });
            if (result!.kind !== "added") throw new Error(`${backend}: ${JSON.stringify(result)}`);
            if (flip) await new Promise((resolve) => setTimeout(resolve, 4_000));
            count += group;
            if (round > 0) times.push(performance.now() - before);
          }
        };
        await Promise.all(Array.from({ length: PRODUCERS }, producer));
        if (round > 0) rates.push((count * 1_000) / (performance.now() - started));
      }
      const rate = median(rates);
      records.push({ backend, group, rates, rate, p99Ms: quantile(times, 0.99), scale: SCALES.filter((scale) => rate >= rateOf(scale)).at(-1) ?? 0 });
      const last = records.at(-1)!;
      process.stdout.write(`${backend.padEnd(18)} ${String(group).padStart(2)} for each append: ${rate.toFixed(0).padStart(7)} events/s, p99 ${last.p99Ms.toFixed(1)} ms, up to ${last.scale.toLocaleString("en-US")} events of a day\n`);
    }
  }
} finally {
  for (const stop of stops.reverse()) await stop();
}

if (out !== undefined) writeFileSync(out, `${JSON.stringify({ cpu: cpus()[0]?.model, node: process.version, producers: PRODUCERS, peak: PEAK, roundMs: ROUND_MS, flip, records }, null, 2)}\n`);
const holds = records.filter((one) => one.backend !== "memory" && one.group === 10).every((one) => one.rate >= rateOf(1_000_000));
process.stdout.write(`the durable backends ${holds ? "hold" : "do not hold"} 1,000,000 events of a day\n`);
process.exitCode = holds !== flip ? 0 : 1;
