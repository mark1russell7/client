/** The tests of the reads over a store whose entries have a time: the pages, the log of one reader, and the series of a window. */

import fc from "fast-check";
import { err } from "@mark1russell7/optional";
import { rejects } from "@mark1russell7/rigor-testkit";
import { seedOf } from "@mark1russell7/rigor-generators";
import { describe, expect, it } from "vitest";
import { fakeLog } from "../../test/fake-log.js";
import { fakeSink } from "../../test/fake-sink.js";
import { EMPTY, imported, rowsOf } from "../../test/imports.js";
import { openDatastore } from "../contract/index.js";
import { eventAdapter, eventLogDraft, type LogEvent } from "../events/index.js";
import type { SinkPoint } from "../series/index.js";
import { cutEventLog, eventTypeOf, keptFor, newestEvents, pointId, pointsPage, pointValue, secondsLeft, seriesInWindow, SHORTEST_SECONDS, timeOfPointId, type CutLogOptions } from "./index.js";

const seed = (name: string) => ({ seed: seedOf(`datastore time ${name}`), numRuns: 150 });
const pointOf = (timeMs: number, host: number, metric = "load"): SinkPoint => ({ timeMs, metric, service: "shop", attributes: { host }, value: host });

/** This function reads each page of a series from the start, and stops with an error when the pages do not end. */
async function allPages(points: readonly SinkPoint[], limit: number): Promise<string[]> {
  const { call } = fakeSink(points);
  const ids: string[] = [];
  let after: string | undefined;
  for (let turn = 0; turn <= points.length; turn++) {
    const page = await pointsPage(call, { series: "load", limit, after });
    if (!page.ok) throw new Error(page.reason);
    expect(page.items.length).toBeLessThanOrEqual(limit);
    ids.push(...page.items.map(({ id }) => id));
    if (page.next === undefined) return ids;
    after = page.next;
  }
  throw new Error("the pages do not end");
}

describe("the pages of a series", () => {
  // A small range of times gives many points with one time, and a half gives a time with a part of a millisecond
  const points = fc.uniqueArray(fc.tuple(fc.nat(12), fc.nat(9)), { maxLength: 40, selector: ([half, host]) => `${half}/${host}` }).map((all) => all.map(([half, host]) => pointOf(1_000 + half / 2, host)));

  it("give each point one time, with the newest first, for each size of a page", async () => {
    await fc.assert(
      fc.asyncProperty(points, fc.integer({ min: 1, max: 9 }), async (all, limit) => {
        const newest = [...all].sort((a, b) => b.timeMs - a.timeMs).map(pointId);
        expect(await allPages(all, limit)).toEqual(newest);
      }),
      seed("pages"),
    );
  });

  it("end when two points have one id", async () => {
    expect(new Set(await allPages([pointOf(5, 1), pointOf(5, 1), pointOf(4, 1)], 1))).toEqual(new Set([pointId(pointOf(5, 1)), pointId(pointOf(4, 1))]));
  });

  it("refuse an id that is not the id of a point, and an id that the store no longer has", async () => {
    const { call, inputs } = fakeSink([pointOf(5, 1)]);
    expect(await pointsPage(call, { series: "load", limit: 2, after: "5" })).toEqual({ ok: false, reason: "bad-id" });
    expect(inputs).toEqual([]);
    expect(await pointsPage(call, { series: "load", limit: 2, after: pointId(pointOf(5, 2)) })).toEqual({ ok: false, reason: "gone" });
    expect(await pointsPage(fakeSink([]).call, { series: "load", limit: 2, after: pointId(pointOf(5, 2)) })).toEqual({ ok: false, reason: "gone" });
  });

  it("go on after a full read of 1000 points, and give a reason for a time with more points than one read", async () => {
    const long = Array.from({ length: 1_005 }, (_, at) => pointOf(9_000 - at, 1));
    const page = await pointsPage(fakeSink(long).call, { series: "load", limit: 999, after: pointId(long[2]!) });
    // The read holds 1000 points: the point before the id, the point of the id, and 998 after it. More points are in the store
    expect(page).toMatchObject({ ok: true, next: pointId(long[1_000]!) });

    const crowd = Array.from({ length: 1_001 }, (_, host) => pointOf(5, host));
    const { call } = fakeSink([...crowd, pointOf(4, 1)]);
    for (const host of [999, 1_000]) expect(await pointsPage(call, { series: "load", limit: 9, after: pointId(crowd[host]!) })).toEqual({ ok: false, reason: "crowded" });
    expect(await pointsPage(fakeSink(long).call, { series: "load", limit: 9, after: pointId(pointOf(9_000, 2)) })).toEqual({ ok: false, reason: "gone" });
  });

  it("have an id with the time of the point, and the id does not change with the order of the labels", () => {
    const point: SinkPoint = { timeMs: 1.5, metric: "load", service: "shop", attributes: { a: 1, b: 2 }, value: 3 };
    expect(pointId({ ...point, attributes: { b: 2, a: 1 } })).toBe(pointId(point));
    expect(pointId({ ...point, service: "other" })).not.toBe(pointId(point));
    fc.assert(fc.property(fc.integer({ min: -9e12, max: 9e12 }), fc.nat(), (half, host) => void expect(timeOfPointId(pointId(pointOf(half / 2, host)))).toBe(half / 2)), seed("ids"));
    expect(["", "5", "x-0123456789ab", "5-0123456789AB", "5-0123456789abc"].map(timeOfPointId)).toEqual(Array(5).fill(undefined));
  });

  it("give the time as an ISO text, the value and the labels with the service", () => {
    expect(pointValue({ timeMs: 0, metric: "load", service: "shop", attributes: { host: "a", service: "wrong" }, value: null })).toEqual({ time: "1970-01-01T00:00:00.000Z", value: null, labels: { host: "a", service: "shop" } });
  });
});

const eventOf = (index: number, { type, workspace }: { readonly type: string; readonly workspace: string }): LogEvent => ({ id: `e${index}`, type, workspace, time: "2026-01-01T00:00:00.000Z", source: "/t", data: { n: index } });
const plans = fc.array(fc.record({ type: fc.constantFrom("order.paid", "order.sent", "note"), workspace: fc.constantFrom("north", "south") }), { maxLength: 30 });
/** This function gives a log with the events of a plan. */
function logOf(plan: readonly { readonly type: string; readonly workspace: string }[]): ReturnType<typeof fakeLog> {
  const log = fakeLog();
  log.events.push(...plan.map((one, index) => eventOf(index, one)));
  return log;
}

describe("the newest events of a log", () => {
  /** This function reads the last events before the event that the test refuses first. */
  const lastOf = (events: readonly LogEvent[]) => async (limit: number, takes: (event: LogEvent) => boolean) => events.filter(takes).slice(-limit);

  it("come in pages, with each event one time", async () => {
    await fc.assert(
      fc.asyncProperty(plans, fc.integer({ min: 1, max: 7 }), async (plan, limit) => {
        const { events } = logOf(plan);
        const found: LogEvent[] = [];
        for (let after: string | undefined, turn = 0; turn <= events.length; turn++) {
          const page = await newestEvents(lastOf(events), { limit, after });
          if (!page.ok) throw new Error(page.reason);
          found.push(...page.items);
          if (page.next === undefined) break;
          after = page.next;
        }
        expect(found).toEqual([...events].reverse());
      }),
      seed("newest"),
    );
  });

  it("have no page after an event that the log no longer has", async () => {
    expect(await newestEvents(lastOf(logOf([{ type: "note", workspace: "north" }]).events), { limit: 1, after: "e7" })).toEqual({ ok: false, reason: "gone" });
  });
});

describe("a log with only the events that a reader sees", () => {
  const TYPES = ["order.paid", "order.sent"];
  const catalog = imported(EMPTY, eventLogDraft({ name: "shop", title: "The shop", types: TYPES.map((type) => ({ type, versions: [{ schema: { properties: { n: { type: "integer" } } } }] })) }));
  const north = ({ workspace }: LogEvent): boolean => workspace === "north";
  const cut = (log: ReturnType<typeof fakeLog>, more: Partial<CutLogOptions> = {}) => cutEventLog(log, { types: TYPES, sees: north, mostPages: 100, ...more });

  it("gives a query the same rows as a filter of the full log, for each size of a page", async () => {
    await fc.assert(
      fc.asyncProperty(plans, fc.integer({ min: 1, max: 5 }), async (plan, pageSize) => {
        const log = logOf(plan);
        const store = openDatastore({ catalog, adapter: eventAdapter({ log: cut(log), readable: "all", pageSize }) });
        const ids = async (table: string) => (await rowsOf(store, { from: { table }, select: [{ column: `${table}._id`, as: "id" }] })).map((row) => (row as { id: string }).id);
        const seen = (types: readonly string[]) => log.events.filter((event) => north(event) && types.includes(event.type)).map(({ id }) => id);
        expect((await ids("shop")).sort()).toEqual(seen(TYPES).sort());
        expect((await ids("order-paid")).sort()).toEqual(seen(["order.paid"]).sort());
      }),
      { ...seed("cut"), numRuns: 60 },
    );
  });

  it("gives an event by its id only when the reader sees it", async () => {
    const log = logOf([{ type: "order.paid", workspace: "north" }, { type: "order.paid", workspace: "south" }, { type: "note", workspace: "north" }]);
    expect(await Promise.all(["e0", "e1", "e2", "e3"].map((id) => cut(log).get(id)))).toEqual([log.events[0], undefined, undefined, undefined]);
    expect(await cutEventLog(log, { types: TYPES, mostPages: 1 }).get("e1")).toEqual(log.events[1]);
  });

  it("reads no page for a type that the reader does not see, and knows the prefix of a type", async () => {
    const log = logOf([{ type: "order.paid", workspace: "north" }]);
    const read = (types: string[], cursor?: string) => cut(log).read({ topic: { types }, limit: 5, readable: "all", ...(cursor === undefined ? {} : { cursor }) });
    expect(await read(["note"], "7")).toEqual({ tag: "ok", value: { events: [], next: "7" } });
    expect(await read(["note"])).toEqual({ tag: "ok", value: { events: [], next: "" } });
    expect(log.requests).toEqual([]);
    expect(await read(["order.*"])).toMatchObject({ value: { events: [{ id: "e0" }] } });
    expect(log.requests.map(({ topic }) => topic.types)).toEqual([TYPES]);
  });

  it("stops after its most pages with a reason, and lets the host go on after each page", async () => {
    const log = logOf(Array.from({ length: 9 }, () => ({ type: "order.paid", workspace: "south" })));
    let turns = 0;
    const source = cut(log, { mostPages: 3, turn: async () => void turns++ });
    const error = await rejects(async () => source.read({ topic: { types: ["*"] }, limit: 2, readable: "all" }), "a read of too many pages");
    expect(error).toMatchObject({ code: "TOO_MANY_ROWS", capability: "event-rows", message: expect.stringContaining("more than 6 events") });
    expect([log.requests.length, turns]).toEqual([3, 3]);
  });

  it("gives the refusal of the log, and refuses the positions of the readers", async () => {
    const refusal = err("CURSOR_UNKNOWN");
    const source = cutEventLog({ ...fakeLog(), read: () => refusal }, { types: TYPES, mostPages: 1 });
    expect(await source.read({ topic: { types: ["*"] }, limit: 1, readable: "all" })).toEqual(refusal);
    expect(await rejects(async () => source.positions(), "the positions")).toMatchObject({ code: "NO_CAPABILITY", capability: "event-rows" });
  });
});

describe("an entry of a catalog of event types", () => {
  it("gives the type for the draft of a log", () => {
    const schema = { type: "object" };
    expect(eventTypeOf({ type: "a", versions: [{ version: 1, schema }, 4], retention: { maxAgeDays: 7 } })).toEqual({ type: "a", versions: [{ schema }], retention: { maxAgeDays: 7 } });
    for (const retention of [undefined, "keep", { maxAgeDays: "7" }]) expect(eventTypeOf({ type: "a", versions: [], retention })).toEqual({ type: "a", versions: [], retention: "keep" });
  });

  it("gives nothing for each other value", () => {
    fc.assert(fc.property(fc.jsonValue(), (value) => void expect(eventTypeOf(value)).toBeUndefined()), seed("types"));
    expect([eventTypeOf({ type: 1, versions: [] }), eventTypeOf({ type: "a" })]).toEqual([undefined, undefined]);
  });
});

describe("the series of a window", () => {
  /** The reads of a sink over some points. The name `*` gives the points of each metric. */
  function readsOf(points: readonly SinkPoint[]): { readonly names: (input: { readonly since: number; readonly limit: number }) => Promise<{ names: { name: string }[] }>; readonly points: (input: { readonly name: string; readonly since: number; readonly limit: number }) => Promise<{ points: SinkPoint[] }>; readonly most: () => number } {
    let [open, most] = [0, 0];
    return {
      most: () => most,
      names: async ({ since, limit }) => ({ names: [...new Set(points.filter(({ timeMs }) => timeMs >= since).map(({ metric }) => metric))].slice(0, limit).map((name) => ({ name })) }),
      points: async ({ name, since, limit }) => {
        most = Math.max(most, ++open);
        await Promise.resolve();
        open--;
        return { points: points.filter(({ metric, timeMs }) => (name === "*" || metric === name) && timeMs >= since).sort((a, b) => b.timeMs - a.timeMs).slice(0, limit) };
      },
    };
  }

  it("has each metric with a value in the window, also when the first read does not have it", async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(fc.tuple(fc.nat(20), fc.nat(30)), { maxLength: 60 }), fc.integer({ min: 31, max: 60 }), async (all, most) => {
        const points = all.map(([time, metric]) => pointOf(time, metric, `m${metric}`));
        const reads = readsOf(points);
        const names = [...new Set(points.filter(({ timeMs }) => timeMs >= 10).map(({ metric }) => metric))].sort();
        expect(await seriesInWindow(reads, { since: 10, most })).toEqual({ isWhole: true, series: names.map((name) => ({ name, labels: ["host", "service"] })) });
        expect(reads.most()).toBeLessThanOrEqual(8);
      }),
      seed("window"),
    );
  });

  it("reads each metric that the first read does not have, eight at one time", async () => {
    const points = [...Array.from({ length: 20 }, () => pointOf(99, 1, "busy")), ...Array.from({ length: 19 }, (_, at) => pointOf(20, at, `m${at}`))];
    const reads = readsOf(points);
    const { series, isWhole } = await seriesInWindow(reads, { since: 0, most: 20 });
    expect(series).toHaveLength(20);
    expect(reads.most()).toBe(8);
    // The sink gave 20 names, and a read takes 20, so it can have more
    expect(isWhole).toBe(false);
  });

  it("has the labels of older points when a full first read has few points of a metric", async () => {
    const rare = { ...pointOf(1, 1, "quiet"), attributes: { error: "x" } };
    const points = [pointOf(99, 1, "quiet"), ...Array.from({ length: 9 }, () => pointOf(50, 1, "busy")), rare];
    const reads = { ...readsOf(points), points: async (input: { readonly name: string; readonly since: number; readonly limit: number }) => readsOf(points).points(input.name === "*" ? { ...input, limit: 10 } : input) };
    expect((await seriesInWindow(reads, { since: 0, most: 10 })).series.find(({ name }) => name === "quiet")).toEqual({ name: "quiet", labels: ["error", "host", "service"] });
  });
});

describe("an answer that a host keeps for a short time", () => {
  it("shares one read until its time ends, and reads again after it", async () => {
    let [time, reads] = [0, 0];
    const kept = keptFor<number>(10, () => time);
    const read = () => kept.read(async () => ++reads);
    expect(await Promise.all([read(), read()])).toEqual([1, 1]);
    time = 9;
    expect(await read()).toBe(1);
    time = 10;
    expect(await read()).toBe(2);
  });

  it("does not keep a failed read, and a late fault does not remove a newer answer", async () => {
    let time = 0;
    const kept = keptFor<string>(10, () => time);
    await rejects(() => kept.read(async () => Promise.reject(new Error("down"))), "a failed read");
    expect(await kept.read(async () => "up")).toBe("up");
    time = 10;
    let fail = (): void => undefined;
    const slow = kept.read(() => new Promise((_, reject) => (fail = () => reject(new Error("late")))));
    time = 20;
    expect(await kept.read(async () => "new")).toBe("new");
    fail();
    await rejects(() => slow, "the slow read");
    expect(await kept.read(async () => "newer")).toBe("new");
  });

  it("uses the clock of the host when it gets none", async () => {
    const kept = keptFor<number>(60_000);
    expect([await kept.read(async () => 1), await kept.read(async () => 2)]).toEqual([1, 1]);
  });
});

it("gives the seconds that are left, and the shortest limit for an end in the past", () => {
  expect([secondsLeft(5_500, 5_000), secondsLeft(5_000, 5_000), secondsLeft(1, 5_000)]).toEqual([0.5, SHORTEST_SECONDS, SHORTEST_SECONDS]);
});
