// The retention switches on each backend, against a small model: which events a sweep keeps, the positions after it, the
// answer to a late copy, and the move to a backup store.
import { fakeClock } from "@mark1russell7/algebra/clock";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  archiveLoop,
  archiveStep,
  buildEvent,
  openMemoryLog,
  parseEvent,
  type ArchiveSource,
  type ConformanceAdapter,
  type EventBackend,
  type EventEnvelope,
  type EventTypeEntry,
} from "./index.js";
import { memoryAdapter, replicatedAdapter, sqliteAdapter } from "../test/backends.js";
import { DAY_MS, SITE, START, testLog } from "../test/logs.js";
import { ENTRY, FACT, valueOf } from "../test/samples.js";

const KEPT = 5;
const entryWith = (retention: Record<string, unknown>): EventTypeEntry => ({ ...ENTRY, options: { retention } as never });
const MODES: Readonly<Record<string, EventTypeEntry>> = {
  keep: ENTRY,
  age: entryWith({ option: "age", params: { days: 1 } }),
  count: entryWith({ option: "count", params: { events: KEPT } }),
  latest: entryWith({ option: "latest" }),
  archive: entryWith({ option: "archive", params: { days: 1 } }),
};

/** This function gives an event of a subject. The version makes the id. The subject 0 is no subject. */
function event(subject: number, version: number, time: number): EventEnvelope {
  const { subject: _, ...fact } = FACT;
  return valueOf(buildEvent(ENTRY, { ...fact, ...(subject === 0 ? {} : { subject: `document/${String(subject)}` }), time: new Date(time).toISOString(), data: { id: String(subject), version } }));
}

interface Row {
  readonly event: EventEnvelope;
  readonly at: number;
}

/** The rows that a full sweep keeps. The last row of the log stays in each mode, so the head has its event. */
function keptBy(mode: string, rows: readonly Row[], now: number): readonly Row[] {
  if (mode === "count") return rows.slice(-KEPT);
  if (mode === "latest") return rows.filter((row, index) => !rows.slice(index + 1).some((later) => row.event.subject !== undefined && later.event.subject === row.event.subject));
  if (mode === "age" || mode === "archive") return rows.filter((row, index) => row.at > now - DAY_MS || index === rows.length - 1);
  return rows;
}

async function live(backend: EventBackend): Promise<string[]> {
  const page = await backend.read({ topic: { types: ["*"] }, readable: "all", limit: 1000 });
  if (page.tag === "err") throw new Error("the log does not know the cursor");
  return page.value.events.map((one) => one.id);
}

const PLAN = fc.array(fc.oneof({ weight: 5, arbitrary: fc.record({ subject: fc.integer({ min: 0, max: 4 }) }) }, { weight: 2, arbitrary: fc.record({ days: fc.integer({ min: 1, max: 3 }) }) }, { weight: 2, arbitrary: fc.record({ limit: fc.option(fc.integer({ min: 1, max: 4 }), { nil: undefined }) }) }), {
  maxLength: 25,
});

/** This function does one plan and compares the log with the model after each full sweep. */
async function check(adapter: ConformanceAdapter, mode: string, plan: readonly ({ readonly subject: number } | { readonly days: number } | { readonly limit: number | undefined })[]): Promise<void> {
  const clock = { now: START };
  const durability = adapter.support.durability.at(-1)!;
  const switches = durability === "memory" ? { delivery: { option: "at-most-once" }, retry: { option: "none" }, failure: { option: "skip" }, durability: { option: durability } } : { durability: { option: durability } };
  const entry = { ...ENTRY, options: { ...MODES[mode]!.options, ...switches } as never };
  const target = await adapter.open({ catalog: [entry], now: () => clock.now });
  const stored: string[] = [];
  const store = {
    put: async (bytes: Uint8Array): Promise<string> => {
      for (const line of new TextDecoder().decode(bytes).trimEnd().split("\n")) stored.push(valueOf(parseEvent(line)).id);
      return "a-blob";
    },
  };
  try {
    const backend = target.backend();
    const rows: Row[] = [];
    let expected: readonly string[] = [];
    for (const step of [...plan, { limit: undefined }]) {
      if ("days" in step) clock.now += step.days * DAY_MS;
      else if ("subject" in step) {
        const one = { event: event(step.subject, rows.length + 1, clock.now), at: clock.now };
        rows.push(one);
        const [result] = await backend.append([one.event], SITE);
        expect(result).toMatchObject({ kind: "added", sequence: String(rows.length).padStart(16, "0") });
      } else {
        expected = keptBy(mode, rows, clock.now).map((row) => row.event.id);
        while ((await backend.sweep({ limit: step.limit })).more);
        if (mode === "archive") while ((await archiveStep(backend as unknown as ArchiveSource, store, { limit: step.limit })).length > 0);
        expect(await live(backend)).toEqual(expected);
      }
    }
    if (mode === "archive") expect([...stored, ...expected].sort()).toEqual(rows.map((row) => row.event.id).sort());
    // A late copy of an event is in the log no second time, in each mode.
    for (const row of rows) expect((await backend.append([row.event], SITE))[0]!.kind).not.toBe("added");
    expect(await live(backend)).toEqual(expected);
  } finally {
    await target.close();
  }
}

/** A normal run has one seed, so its coverage is the same at each start. A long search has a new seed at each start. */
const LONG: string | undefined = process.env["CONFORMANCE_RUNS"];
const SEARCH = LONG === undefined ? { numRuns: 40, seed: 1221 } : { numRuns: Number(LONG) };

/** A plan with each kind of step: a type with no old event, a sweep with a limit, and an old event of each subject. */
const EACH = [{ limit: undefined }, ...[0, 0, 1, 1, 2, 3, 1].map((subject) => ({ subject })), { days: 2 }, { limit: 1 }, { subject: 1 }, { days: 3 }, { limit: undefined }];

describe.each([memoryAdapter, sqliteAdapter, replicatedAdapter()].map((adapter) => [adapter.support.name, adapter] as const))("the retention of the backend %s", (_, adapter) => {
  it.each(adapter.support.retention)("keeps the events that the model keeps, with the mode %s", async (mode) => {
    await fc.assert(fc.asyncProperty(PLAN, (plan) => check(adapter, mode, plan)), { ...SEARCH, examples: [[EACH]] });
  }, 600_000);
});

describe("the move to a backup store", () => {
  const old = (count: number): ReturnType<typeof testLog> => {
    const system = testLog({ catalog: [MODES["archive"]!] });
    const events = Array.from({ length: count }, (_, index) => event(index + 1, 1, START));
    while (events.length > 0) system.log.append(events.splice(0, 100), SITE);
    system.clock.now += 2 * DAY_MS;
    return system;
  };

  it("keeps the events when the store fails, and puts the same bytes at the next step", async () => {
    const { log } = old(3);
    const puts: string[] = [];
    let fails = true;
    const store = {
      put: async (bytes: Uint8Array) => {
        puts.push(new TextDecoder().decode(bytes));
        if (fails) throw new Error("the store is away");
        return "b1";
      },
    };
    await expect(archiveStep(log, store)).rejects.toThrow("the store is away");
    expect(await live(log)).toHaveLength(3);
    fails = false;
    expect(await archiveStep(log, store)).toEqual([{ type: ENTRY.type, through: new Date(START).toISOString(), count: 2, blob: "b1" }]);
    expect(puts[1]).toBe(puts[0]);
    expect(await live(log)).toHaveLength(1);
  });

  it("gives no batch of a type with a different retention", () => {
    const { log, clock } = testLog({ catalog: [MODES["age"]!] });
    log.append([event(1, 1, START), event(2, 1, START)], SITE);
    clock.now += 9 * DAY_MS;
    expect(log.archivable()).toEqual([]);
  });

  it("puts nothing for a batch of redacted events", async () => {
    const { log } = old(2);
    log.redact(event(1, 1, START).id, "a test");
    expect(await archiveStep(log, { put: () => Promise.reject(new Error("no put")) })).toMatchObject([{ count: 0, blob: undefined }]);
  });

  it("moves each old event in one start of the loop", async () => {
    const { log } = old(1_200);
    let bytes = 0;
    const timer = fakeClock();
    const mover = archiveLoop(log, { put: async (part) => String((bytes += part.length)) }, { clock: timer });
    mover.start();
    await timer.advance(2 * DAY_MS);
    await mover.stop();
    expect(await live(log)).toHaveLength(1);
    expect(bytes).toBeGreaterThan(0);
  });
});

describe("the backend in memory at its edges", () => {
  const open = (options: Partial<Parameters<typeof openMemoryLog>[0]> = {}): EventBackend => openMemoryLog({ catalog: [ENTRY], now: () => START, allowWeaker: true, ...options });

  it("refuses a type that asks for a file, until the caller accepts less", () => {
    const catalog = [{ ...ENTRY, options: { durability: { option: "sync" } } as never }];
    expect(() => open({ catalog, allowWeaker: false })).toThrow(/durability sync/u);
    expect(open({ catalog }).id).toMatch(/-/u);
  });

  it("stops a producer at its budget, and rings for an added event only", async () => {
    let rings = 0;
    const log = open({ dailyBytes: () => 1_000, onAppend: () => (rings += 1) });
    const results = await log.append([1, 2, 3, 4].map((n) => event(n, 1, START)), SITE);
    expect(results.map((one) => (one.kind === "refused" ? one.code : one.kind))).toContain("BUDGET");
    expect(rings).toBe(1);
    expect((await log.append([event(1, 1, START), { type: "no.type" }], SITE)).map((one) => one.kind)).toEqual(["duplicate", "refused"]);
    expect(rings).toBe(1);
  });

  it("filters a read by the workspace, the subject and the type", async () => {
    const log = open();
    await log.append([event(1, 1, START), event(2, 1, START)], SITE);
    const ids = async (topic: object, readable: "all" | string[] = "all"): Promise<number> => {
      const page = await log.read({ topic: { types: ["*"], ...topic }, readable });
      return page.tag === "ok" ? page.value.events.length : -1;
    };
    expect([await ids({}), await ids({}, []), await ids({ workspaces: ["other"] }), await ids({ subjectPrefix: "document/2" }), await ids({ types: ["note.*"] })]).toEqual([2, 0, 0, 1, 0]);
    expect((await log.read({ topic: { types: ["*"] }, readable: "all", cursor: "x" })).tag).toBe("err");
  });

  it("keeps positions and dead letters, and clears the error of a redacted event", async () => {
    const log = open();
    await log.append([event(1, 1, START), event(2, 1, START)], SITE);
    const { id } = event(1, 1, START);
    expect(await log.position("indexer")).toBeUndefined();
    expect((await log.ack("indexer", "x")).tag).toBe("err");
    expect(() => log.ack("Not An Id!", "x")).toThrow(RangeError);
    const page = await log.read({ topic: { types: ["*"] }, readable: "all", limit: 1 });
    if (page.tag === "err") throw new Error("a bad read");
    expect(page.value.head).toBe(await log.head());
    expect(await log.ack("indexer", page.value.next)).toMatchObject({ value: { position: 1, lag: 1 } });
    expect(await log.positions()).toMatchObject([{ consumer: "indexer" }]);
    await log.deadLetters.add("consumer", "indexer", { id, error: "a quote of the body", sequence: "1" });
    await log.deadLetters.add("consumer", "indexer", { id: "e1-other", error: "x", tries: 2 });
    expect(await log.deadLetters.requestRetry("indexer", id)).toBe(true);
    expect(await log.deadLetters.requestRetry("indexer", "none")).toBe(false);
    expect(await log.redact(id, "a test")).toMatchObject({ seq: 1, reason: "a test" });
    expect(await log.redact("none", "a test")).toBeUndefined();
    expect(await log.get(id)).toBeUndefined();
    expect(await log.get("none")).toBeUndefined();
    expect(await log.get(event(2, 1, START).id)).toMatchObject({ subject: "document/2" });
    expect(await log.deadLetters.list({ kind: "consumer", actor: "indexer", limit: 1 })).toMatchObject([{ id, error: "", retry: true }]);
    expect(await log.deadLetters.remove("consumer", "indexer", id)).toBe(true);
    expect((await log.append([{ ...event(2, 1, START), subject: "document/9" }], SITE))[0]).toMatchObject({ kind: "conflict" });
    expect(await log.deadLetters.list({ kind: "producer" })).toHaveLength(1);
  });

  it("drops the oldest dead letters of an actor over the most", async () => {
    let now = START;
    const log = open({ now: () => (now += 1) });
    for (let n = 0; n < 1_002; n += 1) await log.deadLetters.add("consumer", "indexer", { id: `e${String(n)}`, error: "x" });
    const letters = await log.deadLetters.list({ limit: 5_000 });
    expect([letters.length, letters[0]!.id]).toEqual([1_000, "e2"]);
  });
});
