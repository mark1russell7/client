/**
 * The tests of a live query over each backend of the event log. The host and the reader are the same code for each
 * backend, and only the address changes. `EVENTLOG_NATS_PORT`, `EVENTLOG_REDIS_PORT` and `EVENTLOG_KAFKA_PORT` add the
 * real brokers. With no such port, the broker in the memory of the test shows a log that the source awaits.
 */

import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { random, seedOf } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { Client, createRegistry, LocalTransport, pathToMethod } from "@procedures/client";
import { buildEvent, createDoorbell, createMemoryBroker, documentChangedEntry, documentChangedFact, openBrokerLog, type EventBackend, type JsonValue } from "@procedures/eventlog";
import { openEventBackend, type OpenEventBackend } from "@procedures/eventlog/brokers";
import { afterEach, describe, expect, it } from "vitest";
import { applyLiveMessage, asyncLiveOpening, emptyLiveState, liveQueryProcedures, liveRows, liveSince, streamStrategy, type LiveMessage, type LiveState } from "../contract/live/index.js";
import { eventBackendLiveSource, type EventBackendLiveSourceOptions } from "./index.js";

const DAY_MS = 86_400_000;
const START = Date.parse("2026-12-30T09:00:00.000Z");
const ENTRY = documentChangedEntry({ producers: [{ id: "site", sources: ["/example/site"] }], started: "2026-12-30", retention: { maxAgeDays: 1 } });

const stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const stop of stops.splice(0).reverse()) await stop();
});

type Cells = Readonly<Record<string, JsonValue>>;

/** The address of a new log on each backend. The setting of an app is one of these texts. */
const ADDRESSES: ReadonlyMap<string, () => string> = new Map([
  ["memory", () => "memory:"],
  [
    "sqlite",
    () => {
      const folder = mkdtempSync(join(tmpdir(), "datastore-backend-"));
      stops.push(() => rmSync(folder, { recursive: true, force: true }));
      return `sqlite:${join(folder, "log.db")}`;
    },
  ],
  ...["nats", "redis", "kafka"].flatMap((name): [string, () => string][] => {
    const port = process.env[`EVENTLOG_${name.toUpperCase()}_PORT`];
    return port === undefined ? [] : [[name, () => `${name}://127.0.0.1:${port}/live-${randomUUID()}`]];
  }),
]);

/** This function opens the backend of an address. */
async function openAddress(address: string): Promise<OpenEventBackend> {
  const backend = await openEventBackend({ address, catalog: [ENTRY], now: () => START, allowWeaker: true });
  stops.push(() => backend.close());
  return backend;
}

/** This function opens a log on a broker in memory. Each of its calls awaits, as a call of a broker of the network. */
async function openMemoryBroker(now = (): number => START): Promise<OpenEventBackend> {
  const doorbell = createDoorbell();
  const log = await openBrokerLog({ broker: createMemoryBroker(), catalog: [ENTRY], now, allowWeaker: true, onAppend: doorbell.ring });
  return { log, doorbell, close: () => Promise.resolve() };
}

/** The rows of the host. They stay when the log moves. */
type Rows = Map<string, Cells>;

const isOpen = (cells: Cells | undefined): cells is Cells => cells?.["status"] === "open";

/** This function gives the query "the open asks" over a backend. */
const sourceOf = ({ log, doorbell }: Pick<OpenEventBackend, "log" | "doorbell">, rows: Rows, options: Partial<EventBackendLiveSourceOptions> = {}): ReturnType<typeof eventBackendLiveSource> =>
  eventBackendLiveSource({
    log,
    doorbell,
    table: "asks",
    readable: "all",
    rows: () => [...rows].filter(([, cells]) => isOpen(cells)),
    row: (id) => (isOpen(rows.get(id)) ? rows.get(id) : undefined),
    ...options,
  });

/** This function writes a row, or removes it with `null`, and then appends its event. */
async function write({ log }: { readonly log: EventBackend }, rows: Rows, id: string, cells: Cells | null, time = START): Promise<void> {
  const before = rows.get(id);
  if (cells === null) rows.delete(id);
  else rows.set(id, cells);
  const event = buildEvent(ENTRY, documentChangedFact({ table: "asks", id, before, ...(cells === null ? {} : { after: cells }) }, { source: "/example/site", workspace: "alpha", time: new Date(time).toISOString() }));
  if (event.tag === "err") throw new Error(JSON.stringify(event.error));
  expect((await log.append([event.value], { producer: "site", authtype: "service", authid: "site" })).map(({ kind }) => kind)).toEqual(["added"]);
}

/** This function applies messages to a reader, and gives their types. */
function take(reader: LiveState, messages: readonly LiveMessage[]): readonly string[] {
  for (const message of messages) applyLiveMessage(reader, message);
  return messages.map(({ type }) => type);
}

const idsOf = (reader: LiveState): readonly string[] => liveRows(reader).map(({ id }) => id).sort();

const MOVES = [...ADDRESSES.keys()].flatMap((from) => [...ADDRESSES.keys()].filter((to) => to !== from).map((to) => [from, to] as const));

describe.each(MOVES)("a live query that moves from %s to %s", (from, to) => {
  it("goes on with a change of the address only", async () => {
    const rows: Rows = new Map();
    let backend = await openAddress(ADDRESSES.get(from)!());
    const registry = createRegistry();
    for (const procedure of liveQueryProcedures({ path: ["asks", "live"], sourceOf: () => sourceOf(backend, rows) })) registry.register(procedure);
    const strategy = streamStrategy(new Client(new LocalTransport({ registry })), ["asks", "live"], "local");
    const reader = emptyLiveState();

    /** This function reads one stream until the reader has some rows. A write comes while the stream is open. */
    const follow = async (wanted: readonly string[], change: () => Promise<void>): Promise<readonly string[]> => {
      const types: string[] = [];
      const end = new AbortController();
      for await (const message of strategy.open(liveSince(reader), end.signal, reader.log)) {
        types.push(...take(reader, [message]));
        if (message.type === "caught-up") await change();
        if (JSON.stringify(idsOf(reader)) === JSON.stringify(wanted)) break;
      }
      end.abort();
      return types;
    };

    await write(backend, rows, "a1", { status: "open" });
    expect(await follow(["a1", "a2"], () => write(backend, rows, "a2", { status: "open" }))).toEqual(["snapshot", "caught-up", "changes"]);

    // The setting changes. The rows, the procedures and the reader stay as they are.
    await write(backend, rows, "a1", { status: "done" });
    backend = await openAddress(ADDRESSES.get(to)!());
    // The new log has more events than the position of the reader, and no event of the write to a1. Only the name of the log tells the difference.
    for (const [step, status] of ["open", "done", "open", "done"].entries()) await write(backend, rows, "a4", { status, step });
    expect(await follow(["a3"], async () => {
      await write(backend, rows, "a2", { status: "done" });
      await write(backend, rows, "a3", { status: "open" });
    })).toEqual(expect.arrayContaining(["reset", "snapshot", "caught-up", "changes"]));
    expect(reader.log).toBe(backend.log.id);
  }, 60_000);
});

describe.each([...ADDRESSES.keys(), "broker in memory"])("a live query over the backend %s", (name) => {
  const open = (): Promise<OpenEventBackend> => (name === "broker in memory" ? openMemoryBroker() : openAddress(ADDRESSES.get(name)!()));

  it("ends each reader with the rows of the query, for each order of writes and reads", async () => {
    for (const run of [1, 2, 3, 4, 5]) {
      const draw = random(seedOf(`a live query over a backend ${String(run)}`));
      const rows: Rows = new Map();
      const backend = await open();
      const readers = [emptyLiveState(), emptyLiveState()];
      for (let step = 0; step < 25; step += 1) {
        const id = `a${String(draw.below(4))}`;
        const kind = draw.next();
        const reader = readers[step % 2]!;
        if (kind < 0.35) take(reader, await asyncLiveOpening(sourceOf(backend, rows), liveSince(reader), reader.log));
        else if (kind < 0.5 && rows.has(id)) await write(backend, rows, id, null, START + step);
        else await write(backend, rows, id, { status: kind < 0.8 ? "open" : "done", step }, START + step);
      }
      for (const reader of readers) {
        take(reader, await asyncLiveOpening(sourceOf(backend, rows), liveSince(reader), reader.log));
        expect(liveRows(reader).map(({ id, values }) => [id, values]).sort()).toEqual([...rows].filter(([, cells]) => isOpen(cells)).sort());
      }
    }
  }, 60_000);
});

describe("a source that awaits its log", () => {
  it("gives a reset for a position after the head, before a prune and too many events back", async () => {
    const time = { now: START };
    const backend = await openMemoryBroker(() => time.now);
    const rows: Rows = new Map();
    for (const id of ["a1", "a2", "a3"]) await write(backend, rows, id, { status: "open" });
    expect(await sourceOf(backend, rows).changesSince(9)).toEqual({ ok: false, reason: "ahead" });
    expect(await sourceOf(backend, rows, { maxEvents: 2 }).changesSince(0)).toEqual({ ok: false, reason: "too-old" });
    expect(await sourceOf(backend, rows, { maxEvents: 2 }).changesSince(1)).toMatchObject({ ok: true });

    time.now += 2 * DAY_MS;
    await write(backend, rows, "a4", { status: "open" }, time.now);
    await backend.log.sweep();
    expect(await sourceOf(backend, rows).changesSince(0)).toEqual({ ok: false, reason: "too-old" });
  });

  it("reads each page of the changes, and counts the events of all pages for the limit", async () => {
    const backend = await openMemoryBroker();
    const rows: Rows = new Map();
    for (const id of ["a1", "a2", "a3", "a4", "a5"]) await write(backend, rows, id, { status: "open" });
    let reads = 0;
    const read = (request: Parameters<EventBackend["read"]>[0]): ReturnType<EventBackend["read"]> => {
      reads += 1;
      return backend.log.read({ ...request, limit: 2 });
    };
    const paged = { doorbell: backend.doorbell, log: { id: backend.log.id, read, head: backend.log.head } as EventBackend };
    const found = await sourceOf(paged, rows).changesSince(0);
    expect(found.ok ? found.changes.rows.map(({ id, version }) => [id, version]) : found.reason).toEqual([["a1", 1], ["a2", 2], ["a3", 3], ["a4", 4], ["a5", 5]]);
    expect(reads).toBe(3);
    expect(await sourceOf(paged, rows, { maxEvents: 3 }).changesSince(0)).toEqual({ ok: false, reason: "too-old" });
  });

  it("ends the session when the log is away, and the next session continues from the position", async () => {
    const rows: Rows = new Map();
    const backend = await openMemoryBroker();
    let away = false;
    const log = {
      id: backend.log.id,
      read: backend.log.read,
      head: () => (away ? Promise.reject(new Error("the broker is away")) : backend.log.head()),
    };
    const registry = createRegistry();
    for (const procedure of liveQueryProcedures({ path: ["asks", "live"], sourceOf: () => sourceOf({ ...backend, log: log as EventBackend }, rows) })) registry.register(procedure);
    const strategy = streamStrategy(new Client(new LocalTransport({ registry })), ["asks", "live"], "local");
    const reader = emptyLiveState();
    await write(backend, rows, "a1", { status: "open" });

    const session = async (): Promise<readonly string[]> => {
      const types: string[] = [];
      for await (const message of strategy.open(liveSince(reader), new AbortController().signal, reader.log)) {
        types.push(...take(reader, [message]));
        if (message.type === "changes") break;
        away = rows.size === 1;
      }
      return types;
    };
    await expect(session()).rejects.toThrow("the broker is away");
    expect(idsOf(reader)).toEqual(["a1"]);

    away = false;
    await write(backend, rows, "a2", { status: "open" });
    expect(await session()).toEqual(["changes"]);
    expect(idsOf(reader)).toEqual(["a1", "a2"]);
  });

  it("puts the span of the log read under the span of the live read, and records a failed read", async () => {
    const capture = captureTelemetry();
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    const unregister = capture.register();
    stops.push(async () => {
      unregister();
      context.disable();
      await capture.shutdown();
    });
    const rows: Rows = new Map();
    const backend = await openMemoryBroker();
    await write(backend, rows, "secret-id", { status: "open" });
    let broken = false;
    const log = { ...backend.log, id: backend.log.id, read: (request: Parameters<EventBackend["read"]>[0]) => (broken ? Promise.reject(new TypeError("a private text")) : backend.log.read(request)) } as EventBackend;
    const registry = createRegistry();
    for (const procedure of liveQueryProcedures({ path: ["asks", "live"], sourceOf: () => sourceOf({ ...backend, log }, rows) })) registry.register(procedure);
    const client = new Client(new LocalTransport({ registry }));
    await client.call(pathToMethod(["asks", "live", "read"]), { since: 0 });
    broken = true;
    await expect(client.call(pathToMethod(["asks", "live", "read"]), { since: 0 })).rejects.toThrow();

    const spans = await capture.spans();
    const steps = spans.filter((span) => span.name === "eventlog.follow");
    expect(steps).toHaveLength(2);
    for (const step of steps) expect(spans.find((span) => span.spanContext().spanId === step.parentSpanContext?.spanId)?.name).toContain("asks.live.read");
    expect(steps.map(({ attributes }) => attributes["procedures.eventlog.outcome"])).toEqual(["events", "error"]);
    const records = await capture.logRecords();
    expect(records.filter(({ eventName }) => eventName === "procedures.eventlog.follow.failure").map(({ spanContext }) => spanContext?.spanId)).toEqual([steps[1]!.spanContext().spanId]);
    expect(JSON.stringify(steps.map(({ name, attributes, events }) => ({ name, attributes, events })))).not.toMatch(/secret-id|a private text/u);
  });
});
