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
 * - The delay is the time from an append to a live follow, at 50 appends a second. It has the pause of 100 ms that a follow
 *   makes between two reads. On a broker, the follow has its own
 *   connection, as a second process has. The cost is the CPU time of this process for one event. The two have no gate.
 * - A broker takes part when the environment has its port: `EVENTLOG_NATS_PORT`, `EVENTLOG_REDIS_PORT` or
 *   `EVENTLOG_KAFKA_PORT`. Its log is weaker than one on two hosts: NATS and Kafka write to a file and sync it later, and
 *   Redis syncs at each write.
 *
 * With `--flip`, each append also waits 4 seconds, and the script ends well only when the gate fails. `--out=<file>` writes the points as JSON.
 * They are the input of the fit of a capacity law: `@mark1russell7/capacity` holds the law, not this script.
 *
 * Start it with `node --import tsx bench/backends.ts`.
 */

import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { cpus, tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { median, quantile } from "@mark1russell7/rigor-statistics";
import { openDatabase } from "@mark1russell7/sqlite";
import { Client } from "@procedures/client";
import { HttpTransport } from "@procedures/client/client";
import { buildEvent, createDoorbell, decodeCatalogEntry, followEvents, openLog, openMemoryLog, openReplica, openReplicatedLog, type Doorbell, type EventBackend, type EventEnvelope, type EventTypeEntry } from "../src/index.js";
import { openEventBackend } from "../src/brokers.js";
import { replicaPort, replicaProcedures } from "../src/procedures.js";
import { serve } from "../test/host.js";

const PRODUCERS = 32;
const ROUND_MS = 1_500;
/** The counts of events of one append. */
const GROUPS = [1, 10];
/** A peak second has this many times the mean rate of a day. */
const PEAK = 10;
/** The appends of the delay measure, and the time between two of them. */
const DELAYS = 300;
const DELAY_STEP_MS = 20;
const PRODUCER = { producer: "gate", authtype: "service", authid: "gate" } as const;
const SCALES = [100_000, 1_000_000, 10_000_000, 100_000_000];
const { flip = false, out } = parseArgs({ options: { flip: { type: "boolean" }, out: { type: "string" } } }).values;
const ROUNDS = flip ? 1 : 5;

const rateOf = (scale: number): number => (scale / 86_400) * PEAK;

function entryOf(durability: "memory" | "file" | "sync" | "replica"): EventTypeEntry {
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

/** An open backend: the log of the producers, and the log and the doorbell of the live follow. */
interface Opened {
  readonly log: EventBackend;
  readonly entry: EventTypeEntry;
  readonly follow: { readonly log: EventBackend; readonly doorbell: Doorbell };
}

/** This function opens a log on a broker, with a second connection for the follow. */
const onBroker = (scheme: string, port: string, durability: "memory" | "file" | "sync") => async (): Promise<Opened> => {
  const entry = entryOf(durability);
  const address = `${scheme}://127.0.0.1:${port}/bench-${randomUUID()}`;
  const open = async (): ReturnType<typeof openEventBackend> => {
    const opened = await openEventBackend({ address, catalog: [entry], now: Date.now, dailyBytes });
    stops.push(() => opened.close());
    return opened;
  };
  return { entry, log: (await open()).log, follow: await open() };
};
const { EVENTLOG_NATS_PORT: natsPort, EVENTLOG_REDIS_PORT: redisPort, EVENTLOG_KAFKA_PORT: kafkaPort } = process.env;

const backends: Readonly<Record<string, () => Promise<Opened>>> = {
  memory: async () => {
    const entry = entryOf("memory");
    const doorbell = createDoorbell();
    const log = openMemoryLog({ catalog: [entry], now: Date.now, dailyBytes, onAppend: doorbell.ring });
    return { entry, log, follow: { log, doorbell } };
  },
  sqlite: async () => {
    const entry = entryOf("sync");
    const doorbell = createDoorbell();
    const log = openLog({ db: file("one.db"), catalog: [entry], now: Date.now, dailyBytes, onAppend: doorbell.ring });
    return { entry, log, follow: { log, doorbell } };
  },
  "sqlite-replicated": async () => {
    const entry = entryOf("replica");
    const shared = { catalog: [entry], now: Date.now };
    const replica = openReplica({ db: file("replica.db"), ...shared }, "gate-log");
    const web = await serve(replicaProcedures({ replica, callerOf: () => ({ readable: "all", admin: true }) }));
    stops.push(() => web.stop());
    const client = new Client(new HttpTransport({ baseUrl: `http://127.0.0.1:${String(web.port)}/api` }));
    const doorbell = createDoorbell();
    const log = openReplicatedLog({ db: file("primary.db"), ...shared, dailyBytes, onAppend: doorbell.ring, newLogId: () => "gate-log", replica: replicaPort(client) });
    return { entry, log, follow: { log, doorbell } };
  },
  ...(natsPort === undefined ? {} : { nats: onBroker("nats", natsPort, "memory") }),
  ...(redisPort === undefined ? {} : { redis: onBroker("redis", redisPort, "sync") }),
  ...(kafkaPort === undefined ? {} : { kafka: onBroker("kafka", kafkaPort, "file") }),
};

/** This function gives the time from each append to the follow, in ms. */
async function delaysOf({ log, entry, follow }: Opened): Promise<readonly number[]> {
  const sent = new Map<string, number>();
  const delays: number[] = [];
  const stop = new AbortController();
  const cursor = await log.head();
  const reading = (async (): Promise<void> => {
    for await (const item of followEvents({ ...follow, topic: { types: ["*"] }, readable: () => "all", cursor, signal: stop.signal })) {
      if (item.kind !== "events") continue;
      for (const event of item.events) delays.push(performance.now() - sent.get(event.id)!);
      if (delays.length >= DELAYS) return;
    }
  })();
  for (let n = 0; n < DELAYS; n += 1) {
    await new Promise((resolve) => setTimeout(resolve, DELAY_STEP_MS));
    const event = eventOf(entry);
    sent.set(event.id, performance.now());
    const [result] = await log.append([event], PRODUCER);
    if (result!.kind !== "added") throw new Error(JSON.stringify(result));
  }
  const late = setTimeout(() => stop.abort(), 30_000);
  await reading;
  clearTimeout(late);
  if (delays.length < DELAYS) throw new Error(`The follow got ${String(delays.length)} of ${String(DELAYS)} events in 30 seconds.`);
  return delays;
}

const delayRecords: { readonly backend: string; readonly p50Ms: number; readonly p99Ms: number }[] = [];
const records: { readonly backend: string; readonly group: number; readonly rates: readonly number[]; readonly rate: number; readonly p99Ms: number; readonly cpuUs: number; readonly scale: number }[] = [];
try {
  for (const [backend, open] of Object.entries(backends)) {
    const opened = await open();
    const { log, entry } = opened;
    for (const group of GROUPS) {
      const rates: number[] = [];
      const times: number[] = [];
      const cpuTimes: number[] = [];
      // The first round warms the code, and it does not count.
      for (let round = 0; round <= ROUNDS; round += 1) {
        const started = performance.now();
        const cpu = process.cpuUsage();
        let count = 0;
        const producer = async (): Promise<void> => {
          while (performance.now() - started < ROUND_MS) {
            const before = performance.now();
            const [result] = await log.append(Array.from({ length: group }, () => eventOf(entry)), PRODUCER);
            if (result!.kind !== "added") throw new Error(`${backend}: ${JSON.stringify(result)}`);
            if (flip) await new Promise((resolve) => setTimeout(resolve, 4_000));
            count += group;
            if (round > 0) times.push(performance.now() - before);
          }
        };
        await Promise.all(Array.from({ length: PRODUCERS }, producer));
        if (round === 0) continue;
        rates.push((count * 1_000) / (performance.now() - started));
        const { user, system } = process.cpuUsage(cpu);
        cpuTimes.push((user + system) / count);
      }
      const rate = median(rates);
      records.push({ backend, group, rates, rate, p99Ms: quantile(times, 0.99), cpuUs: median(cpuTimes), scale: SCALES.filter((scale) => rate >= rateOf(scale)).at(-1) ?? 0 });
      const last = records.at(-1)!;
      process.stdout.write(`${backend.padEnd(18)} ${String(group).padStart(2)} for each append: ${rate.toFixed(0).padStart(7)} events/s, p99 ${last.p99Ms.toFixed(1)} ms, ${last.cpuUs.toFixed(0)} us of CPU for an event, up to ${last.scale.toLocaleString("en-US")} events of a day\n`);
    }
    if (flip) continue;
    const delays = await delaysOf(opened);
    const [p50Ms, p99Ms] = [quantile(delays, 0.5), quantile(delays, 0.99)];
    delayRecords.push({ backend, p50Ms, p99Ms });
    process.stdout.write(`${backend.padEnd(18)} from an append to a live follow: p50 ${p50Ms.toFixed(1)} ms, p99 ${p99Ms.toFixed(1)} ms\n`);
  }
} finally {
  for (const stop of stops.reverse()) await stop();
}

if (out !== undefined) writeFileSync(out, `${JSON.stringify({ cpu: cpus()[0]?.model, node: process.version, producers: PRODUCERS, peak: PEAK, roundMs: ROUND_MS, flip, records, delays: delayRecords }, null, 2)}\n`);
const holds = records.filter((one) => one.backend.startsWith("sqlite") && one.group === 10).every((one) => one.rate >= rateOf(1_000_000));
process.stdout.write(`the backends on SQLite ${holds ? "hold" : "do not hold"} 1,000,000 events of a day\n`);
process.exitCode = holds !== flip ? 0 : 1;
