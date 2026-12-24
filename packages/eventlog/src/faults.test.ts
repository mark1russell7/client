// The fault suite: the plans of rigor-chaos, applied by rigor-proxy, between a producer, the host of the log and a
// consumer over HTTP. The host, the producer and the consumer each restart. A restore from a snapshot gives the same
// reads up to the snapshot. No test here reads a time of a run.
import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { faultPlan } from "@mark1russell7/rigor-chaos";
import { startFaultProxy } from "@mark1russell7/rigor-proxy";
import { openDatabase, snapshot } from "@mark1russell7/sqlite";
import { afterEach, describe, expect, it } from "vitest";
import { followStep, openLog, openOutbox, openProcessed, type EventEnvelope } from "./index.js";
import { clientOf, startHost } from "../test/host.js";
import { ENTRY } from "../test/samples.js";
import { START, doc, idsOf } from "../test/logs.js";

const EVENTS = 60;
const folders: string[] = [];
/** The parts that a test started, each with its name. */
const stops: { readonly name: string; readonly stop: () => unknown }[] = [];
/** The time for all the stops of a test. It is shorter than the time limit of a hook, so this error comes first. */
const STOPS_MS = 9000;

/**
 * This function stops the parts, the newest first. When the stops pass the limit, it throws with the time of each part,
 * so the error names the part that hangs or that blocks the thread (for example a close that waits for the disk).
 */
async function stopAll(parts: typeof stops, limitMs: number): Promise<void> {
  const times: string[] = [];
  const start = performance.now();
  let open = "";
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error([...times, `${open}: did not stop in ${String(limitMs)} ms`].join(", ")));
    }, limitMs);
  });
  const all = async (): Promise<void> => {
    for (const part of parts.splice(0).reverse()) {
      open = part.name;
      const from = performance.now();
      await part.stop();
      times.push(`${part.name}: ${String(Math.round(performance.now() - from))} ms`);
    }
    if (performance.now() - start > limitMs) throw new Error(`The stops passed ${String(limitMs)} ms. ${times.join(", ")}`);
  };
  try {
    await Promise.race([all(), late]);
  } finally {
    clearTimeout(timer);
  }
}

afterEach(async () => {
  await stopAll(stops, STOPS_MS);
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true });
});

function folder(): string {
  const path = mkdtempSync(join(tmpdir(), "eventlog-faults-"));
  folders.push(path);
  return path;
}

/** This function does a step until it gives true. A step that fails starts again. */
async function until(step: () => Promise<boolean>): Promise<number> {
  let failures = 0;
  for (let tries = 0; tries < 500; tries += 1) {
    try {
      if (await step()) return failures;
    } catch {
      failures += 1;
    }
  }
  throw new Error("the step did not end");
}

describe.each([1, 2, 3])("the fault suite with the seed %i", (seed) => {
  it("gives the consumer each event one time, with restarts of the producer, the log and the consumer", async () => {
    const path = folder();
    const files = { log: join(path, "log.db"), outbox: join(path, "outbox.db"), consumer: join(path, "consumer.db") };
    let host = await startHost(files.log);
    stops.push({ name: "the host", stop: () => host.stop() });
    const plan = faultPlan({ connections: 40, perConnection: 2, kinds: { delay: 2, cut: 2, reset: 2, split: 2, duplicate: 1, reorder: 1, stall: 1 }, within: { frame: 6 } }, seed);
    const proxy = await startFaultProxy({ target: { port: host.port }, plan, protocol: "http" });
    stops.push({ name: "the fault proxy", stop: () => proxy.close() });
    const restartHost = async (): Promise<void> => {
      const { port } = host;
      await host.stop();
      host = await startHost(files.log, port);
    };

    let failures = 0;
    let producerDb = openDatabase(files.outbox);
    let outbox = openOutbox(producerDb);
    stops.push({ name: "the database of the producer", stop: () => producerDb.close() });
    const events = Array.from({ length: EVENTS }, (_, index) => doc(index + 1));
    for (const [index, event] of events.entries()) {
      outbox.put([event]);
      if (index % 3 !== 2) continue;
      if (index === 20) await restartHost();
      if (index === 40) {
        producerDb.close();
        producerDb = openDatabase(files.outbox);
        outbox = openOutbox(producerDb);
      }
      const client = clientOf(proxy.port);
      failures += await until(async () => !(await outbox.flush(client.send, { limit: 2 })).more);
    }
    expect(outbox.pending()).toBe(0);
    expect(outbox.deadLetters()).toEqual([]);
    expect(idsOf(host.log)).toEqual(events.map((event) => event.id));

    const seen: string[] = [];
    let consumerDb = openDatabase(files.consumer);
    stops.push({ name: "the database of the consumer", stop: () => consumerDb.close() });
    let rounds = 0;
    failures += await until(async () => {
      rounds += 1;
      if (rounds === 4) {
        await restartHost();
        consumerDb.close();
        consumerDb = openDatabase(files.consumer);
      }
      const client = clientOf(proxy.port);
      const processed = openProcessed(consumerDb, { now: () => START });
      const { positions } = await client.call<{ positions: { cursor: string }[] }>("positions", { consumer: "indexer" });
      const page = await client.call<{ events: EventEnvelope[]; next: string; head: string }>("read", { topic: { types: ["*"] }, cursor: positions[0]?.cursor, limit: 7 });
      for (const event of page.events) processed.once("indexer", event.id, () => seen.push(event.id));
      await client.call("ack", { consumer: "indexer", cursor: page.next });
      return page.next === page.head;
    });
    expect(seen).toEqual(events.map((event) => event.id));
    expect(proxy.records.length).toBeGreaterThan(0);
    expect(failures).toBeGreaterThan(0);
  }, 120_000);
});

describe("a restore of the log from a snapshot", () => {
  it("gives the same reads up to the snapshot, and a reset to a cursor after it", () => {
    const path = folder();
    const db = openDatabase(join(path, "log.db"));
    stops.push({ name: "the database of the log", stop: () => db.close() });
    const log = openLog({ db, catalog: [ENTRY], now: () => START });
    const appender = { producer: "site", authtype: "service", authid: "site" };
    log.append([doc(1), doc(2)], appender);
    snapshot(db, join(path, "snapshot.db"));
    const before = idsOf(log);
    log.append([doc(3)], appender);
    const after = log.head();
    copyFileSync(join(path, "snapshot.db"), join(path, "restored.db"));
    const restored = openDatabase(join(path, "restored.db"));
    stops.push({ name: "the restored database", stop: () => restored.close() });
    const copy = openLog({ db: restored, catalog: [ENTRY], now: () => START });
    expect(idsOf(copy)).toEqual(before);
    expect(followStep(copy, { topic: { types: ["*"] }, cursor: after, readable: "all" })).toMatchObject({ kind: "reset", reason: "CURSOR_UNKNOWN" });
  });
});

describe("the stops of a test", () => {
  it("fail with the name of the part that does not stop", async () => {
    const never = { name: "a part that hangs", stop: () => new Promise(() => undefined) };
    await expect(stopAll([never, { name: "a part that stops", stop: () => undefined }], 20)).rejects.toThrow(
      /^a part that stops: \d+ ms, a part that hangs: did not stop in 20 ms$/,
    );
  });

  it("fail with the time of the part that blocks the thread", async () => {
    const lock = new Int32Array(new SharedArrayBuffer(4));
    const blocks = { name: "a part that blocks", stop: () => Atomics.wait(lock, 0, 0, 40) };
    await expect(stopAll([blocks], 20)).rejects.toThrow(/^The stops passed 20 ms\. a part that blocks: \d+ ms$/);
  });
});
