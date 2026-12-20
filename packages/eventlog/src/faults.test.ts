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
const stops: (() => unknown)[] = [];

afterEach(async () => {
  for (const stop of stops.splice(0).reverse()) await stop();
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
    stops.push(() => host.stop());
    const plan = faultPlan({ connections: 40, perConnection: 2, kinds: { delay: 2, cut: 2, reset: 2, split: 2, duplicate: 1, reorder: 1, stall: 1 }, within: { frame: 6 } }, seed);
    const proxy = await startFaultProxy({ target: { port: host.port }, plan, protocol: "http" });
    stops.push(() => proxy.close());
    const restartHost = async (): Promise<void> => {
      const { port } = host;
      await host.stop();
      host = await startHost(files.log, port);
    };

    let failures = 0;
    let producerDb = openDatabase(files.outbox);
    let outbox = openOutbox(producerDb);
    stops.push(() => producerDb.close());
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
    stops.push(() => consumerDb.close());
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
    stops.push(() => db.close());
    const log = openLog({ db, catalog: [ENTRY], now: () => START });
    const appender = { producer: "site", authtype: "service", authid: "site" };
    log.append([doc(1), doc(2)], appender);
    snapshot(db, join(path, "snapshot.db"));
    const before = idsOf(log);
    log.append([doc(3)], appender);
    const after = log.head();
    copyFileSync(join(path, "snapshot.db"), join(path, "restored.db"));
    const restored = openDatabase(join(path, "restored.db"));
    stops.push(() => restored.close());
    const copy = openLog({ db: restored, catalog: [ENTRY], now: () => START });
    expect(idsOf(copy)).toEqual(before);
    expect(followStep(copy, { topic: { types: ["*"] }, cursor: after, readable: "all" })).toMatchObject({ kind: "reset", reason: "CURSOR_UNKNOWN" });
  });
});
