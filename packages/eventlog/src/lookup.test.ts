// The lookup of a log: the three keys, the pages, the limits, the restart of the index and the signals.
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { describe, expect, it } from "vitest";
import { EVENTLOG_ATTRIBUTES, LOOKUP_LIMIT, OPERATION_ATTRIBUTE, OPERATION_DURATION, OPERATION_FAILURE_EVENT, openLookup, type EventBackend, type EventEnvelope } from "./index.js";
import { DAY_MS, SHORT_ENTRY, SITE, doc, testLog } from "../test/logs.js";
import { ENTRY } from "../test/samples.js";

const traceId = (n: number): string => (n + 1).toString(16).padStart(32, "0");
const traced = (n: number, trace: number): EventEnvelope => ({ ...doc(n), traceparent: `00-${traceId(trace)}-b7ad6b7169203331-01` });
const range = (from: number, to: number): number[] => Array.from({ length: to - from }, (_, at) => from + at);
const idsOf = (events: readonly EventEnvelope[]): string[] => events.map((event) => event.id);

describe("openLookup", () => {
  it("gives the event of an id, the events of a trace and the last events of a type, the newest first", async () => {
    const { log } = testLog();
    // The two events of trace 1 are in two pages of the index.
    log.append([traced(0, 1), ...range(1, 400).map((n) => traced(n, 1000 + n)), traced(400, 1)], SITE);
    const lookup = openLookup({ log });
    expect(await lookup.find({ event: doc(7).id })).toMatchObject({ events: [{ id: doc(7).id }], indexed: 0 });
    expect(idsOf((await lookup.find({ trace: traceId(1) })).events)).toEqual([doc(400).id, doc(0).id]);
    const last = await lookup.find({ type: ENTRY.type });
    expect(idsOf(last.events)).toEqual(range(401 - LOOKUP_LIMIT, 401).reverse().map((n) => doc(n).id));
    expect(last).toMatchObject({ indexed: 401, complete: true });
    for (const key of [{ event: "e1-unknown" }, { trace: traceId(5) }, { type: "example.unknown" }]) expect((await lookup.find(key)).events).toEqual([]);
  });

  it("reads each new event one time, also for two calls at one time", async () => {
    const { log } = testLog();
    log.append([traced(1, 1)], SITE);
    const lookup = openLookup({ log });
    const [first, second] = await Promise.all([lookup.find({ trace: traceId(1) }), lookup.find({ type: ENTRY.type })]);
    expect([first.indexed, second.indexed]).toEqual([1, 1]);
    log.append([traced(2, 1)], SITE);
    expect(await lookup.find({ trace: traceId(1) })).toMatchObject({ indexed: 2, events: [{ id: doc(2).id }, { id: doc(1).id }] });
  });

  it("drops the trace with the oldest last event, and tells it", async () => {
    const { log } = testLog();
    log.append([traced(1, 1), traced(2, 2), traced(3, 1), traced(4, 3)], SITE);
    const lookup = openLookup({ log, maxTraces: 2 });
    // The page of trace 1 is the page of trace 2, so only the order of the first events counts.
    const dropped = await lookup.find({ trace: traceId(1) });
    expect(dropped).toMatchObject({ events: [], complete: false });
    expect(idsOf((await lookup.find({ trace: traceId(3) })).events)).toEqual([doc(4).id]);
  });

  it("gives each event one time after a prune", async () => {
    const { log, clock } = testLog({ catalog: [SHORT_ENTRY] });
    log.append(range(0, 200).map((n) => traced(n, 1)), SITE);
    clock.now += 2 * DAY_MS;
    log.append(range(200, 210).map((n) => traced(n, 1)), SITE);
    const lookup = openLookup({ log });
    await lookup.find({ trace: traceId(1) });
    log.sweep();
    expect(idsOf((await lookup.find({ trace: traceId(1) })).events)).toEqual(range(200, 210).reverse().map((n) => doc(n).id));
  });

  it("starts the index again when the log does not know its cursor", async () => {
    const first = testLog().log;
    const second = testLog().log;
    first.append([traced(1, 1), traced(2, 2)], SITE);
    second.append([traced(3, 1)], SITE);
    let log: Pick<EventBackend, "get" | "read"> = first;
    const lookup = openLookup({ log: { get: (id) => log.get(id), read: (request) => log.read(request) } });
    expect((await lookup.find({ trace: traceId(1) })).indexed).toBe(2);
    log = second;
    expect(await lookup.find({ trace: traceId(1) })).toMatchObject({ indexed: 1, events: [{ id: doc(3).id }] });
  });

  it("finds an event with no trace by its type and by its id", async () => {
    const { log } = testLog();
    const { traceparent: _none, ...untraced } = doc(1);
    log.append([untraced, traced(2, 1)], SITE);
    const lookup = openLookup({ log });
    expect(idsOf((await lookup.find({ type: ENTRY.type })).events)).toEqual([doc(2).id, doc(1).id]);
    expect(idsOf((await lookup.find({ trace: traceId(1) })).events)).toEqual([doc(2).id]);
    expect(await lookup.find({ event: doc(1).id })).toMatchObject({ events: [{ id: doc(1).id }] });
  });

  it("leaves out a page that the log no longer gives, and keeps the events of the other pages", async () => {
    const { log } = testLog();
    log.append(range(0, 201).map((n) => traced(n, 1)), SITE);
    // The first read of each page fills the index. The log then does not know the cursor of the second page.
    let reads = 0;
    const read: EventBackend["read"] = (request) => {
      reads += 1;
      return reads > 2 && request.cursor !== undefined ? ({ tag: "err", error: "CURSOR_UNKNOWN" } as never) : log.read(request);
    };
    const lookup = openLookup({ log: { get: (id) => log.get(id), read } });
    const found = await lookup.find({ trace: traceId(1) });
    expect(idsOf(found.events)).toEqual(range(200 - LOOKUP_LIMIT, 200).reverse().map((n) => doc(n).id));
    expect(found).toMatchObject({ indexed: 201, complete: true });
  });

  it("gives the error of a log that has no first page, and operates again after it", async () => {
    const { log } = testLog();
    log.append([traced(1, 1)], SITE);
    let broken = true;
    const read: EventBackend["read"] = (request) => (broken ? ({ tag: "err", error: "CURSOR_UNKNOWN" } as never) : log.read(request));
    const lookup = openLookup({ log: { get: (id) => log.get(id), read } });
    const capture = captureTelemetry();
    const unregister = capture.register();
    try {
      await expect(lookup.find({ trace: traceId(1) })).rejects.toThrow("first page");
      broken = false;
      expect((await lookup.find({ trace: traceId(1) })).events).toHaveLength(1);
      const spans = (await capture.spans()).filter((span) => span.name === "eventlog.lookup");
      expect(spans).toHaveLength(2);
      const points = (await capture.metricPoints()).filter((point) => point.name === OPERATION_DURATION && point.attributes[OPERATION_ATTRIBUTE] === "lookup");
      expect(points.map((point) => point.attributes[EVENTLOG_ATTRIBUTES.outcome]).sort()).toEqual(["error", "ok"]);
      const failures = (await capture.logRecords()).filter((record) => record.eventName === OPERATION_FAILURE_EVENT);
      expect(failures.map((record) => record.spanContext?.spanId)).toEqual([spans[0]?.spanContext().spanId]);
      expect(JSON.stringify(spans.map((span) => span.attributes))).not.toContain(traceId(1));
    } finally {
      unregister();
      await capture.shutdown();
    }
  });
});
