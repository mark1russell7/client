/**
 * The telemetry of the procedures of the catalog and of the pages, with `captureTelemetry` of rigor-testkit. Each procedure gives a span
 * with its name and one point of the duration histogram for each call. A failure gives the status ERROR, `error.type`
 * and a log record with the trace link. No span, point or record holds a value of the props or the rows.
 */

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { context, SpanKind, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { ok } from "@mark1russell7/optional";
import { createRegistry, invokePath, outputValue, pathToKey, tracingInterceptor } from "@procedures/client";
import { as, GARDEN, memoryStore, MODEL, PAGE_CATALOG, pageOf, rowsOf, testHost } from "../test/pages.js";
import { createPagesModule, createPagesProcedures } from "./module.js";
import type { PagesStoreOptions } from "./pages.js";
import { PAGES_ATTRIBUTES, PAGES_DURATION, PAGES_FAILURE_EVENT, PAGES_SCOPE, PAGES_SOURCE_SPAN, PAGES_STORE_DURATION, PAGES_STORE_SPAN } from "./telemetry.js";

/** A value that must not go into the telemetry. */
const SECRET = "secret-7f3a91";

/** A page with one block. Its binding, its argument, its rows and its title hold the secret. */
const page = pageOf("garden", "garden", {
  title: SECRET,
  layout: { block: "own" },
  blocks: { own: { view: "table", bind: "own" } },
  bindings: { own: { ...rowsOf("garden"), source: { kind: "memory", name: SECRET, args: { item: SECRET } } } },
  actions: [],
  state: {},
});

/** The pages of the samples. Each call of the tests gets a new store, so `pages.change` has the base 1. */
const pages = (): PagesStoreOptions => ({
  store: memoryStore(page),
  workspaces: MODEL,
  sources: { memory: { workspaces: () => ["garden"], read: () => ({ rows: [{ name: SECRET }] }) } },
});

const options = { catalog: PAGE_CATALOG, adapters: { memory: { read: () => [{ name: SECRET }] } }, runStep: () => ok([]) };
const call = async (key: string, input: unknown): Promise<unknown> =>
  outputValue(await invokePath(key.split("."), input, { registry: createRegistry(createPagesModule({ ...options, pages: pages() })), principal: as("ana") }));

/** One valid input for each procedure. A new procedure with no input here fails the first test. */
const SAMPLES: Readonly<Record<string, unknown>> = {
  "components.list": { place: "reply" },
  "components.describe": { id: "table" },
  "components.rank": { rows: { rows: [{ name: SECRET }] }, words: ["table", SECRET] },
  "components.validate": { id: "chart.time-series", props: { title: SECRET }, rows: { points: [{ time: "2026-12-01", value: 1 }, { time: "2026-12-02", value: 2 }] } },
  "components.draw": { id: "table", props: { columns: [SECRET] }, binding: { source: { kind: "memory", name: "items" }, shape: "table", map: { rows: { fields: {} } } } },
  "charts.check": {
    chart: {
      format: "chart/1",
      title: SECRET,
      bind: { source: { kind: "memory", name: SECRET, args: { item: SECRET } }, shape: "time-series", map: { points: { fields: { time: SECRET, value: "value" } } } },
      view: { viewer: "chart.time-series", options: { title: SECRET } },
      limits: [{ value: 1, label: SECRET }],
    },
  },
  "charts.propose": { source: { kind: "memory", name: SECRET, args: { item: SECRET } }, fields: [{ name: SECRET, kind: "time" }, { name: "value", kind: "number" }] },
  "pages.read": { id: "garden" },
  "pages.change": { id: "garden", base: 1, changes: [{ op: "title.set", title: `${SECRET} 2` }], propose: { note: SECRET } },
  "pages.draw": { id: "garden" },
};

const capture = captureTelemetry();
let unregister: () => void = () => undefined;

beforeAll(() => {
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  unregister = capture.register();
});

afterEach(async () => {
  await capture.reset();
});

afterAll(async () => {
  unregister();
  await capture.shutdown();
  context.disable();
});

/** The spans of this package. */
const pageSpans = async () => (await capture.spans()).filter((span) => span.instrumentationScope.name === PAGES_SCOPE);

/** The first span with a name. */
const spanOf = async (name: string) => (await pageSpans()).find((span) => span.name === name);

/** The count of the points of a histogram for each set of attributes, as JSON with sorted keys. */
const durationCounts = async (): Promise<Map<string, number>> => (await countsOf(PAGES_DURATION))[0]!;

/** The counts of some histograms from one collection. A collection takes the points, so a second one has none. */
async function countsOf(...names: readonly string[]): Promise<Map<string, number>[]> {
  const { resourceMetrics } = await capture.metricReader.collect();
  return names.map((name) => pointCounts(resourceMetrics, name));
}

function pointCounts(resourceMetrics: Awaited<ReturnType<typeof capture.metricReader.collect>>["resourceMetrics"], name: string): Map<string, number> {
  const counts = new Map<string, number>();
  for (const scope of resourceMetrics.scopeMetrics) {
    for (const metric of scope.metrics) {
      if (metric.descriptor.name !== name) continue;
      for (const point of metric.dataPoints as readonly { attributes: Record<string, unknown>; value: unknown }[]) {
        counts.set(keyOf(point.attributes), (point.value as { count: number }).count);
      }
    }
  }
  return counts;
}

const keyOf = (attributes: Record<string, unknown>): string => JSON.stringify(attributes, Object.keys(attributes).sort());

describe("the telemetry of the procedures", () => {
  it("gives a span and a duration point for each procedure", async () => {
    const keys = createPagesProcedures(options).map((procedure) => pathToKey(procedure.path));
    expect(keys).toHaveLength(10);
    for (const key of keys) {
      expect(SAMPLES[key], `a sample input of ${key}`).toBeDefined();
      await call(key, SAMPLES[key]);
    }
    const spans = await pageSpans();
    const counts = await durationCounts();
    for (const key of keys) {
      const named = spans.filter((span) => span.name === key);
      expect(named, `the span of ${key}`).toHaveLength(1);
      expect(named[0]?.kind).toBe(SpanKind.INTERNAL);
      expect(named[0]?.attributes[PAGES_ATTRIBUTES.method]).toBe(key);
      expect(named[0]?.attributes[PAGES_ATTRIBUTES.outcome]).toBe("ok");
      expect(counts.get(keyOf({ [PAGES_ATTRIBUTES.method]: key, [PAGES_ATTRIBUTES.outcome]: "ok" })), `the duration points of ${key}`).toBe(1);
    }
  });

  it("counts each call, so the count gives the rate", async () => {
    for (let i = 0; i < 3; i++) await call("components.list", {});
    const counts = await durationCounts();
    expect(counts.get(keyOf({ [PAGES_ATTRIBUTES.method]: "components.list", [PAGES_ATTRIBUTES.outcome]: "ok" }))).toBe(3);
  });

  it("puts the span in the trace of the host span of the call", async () => {
    const traced = createRegistry(createPagesModule(options));
    await outputValue(await invokePath(["components", "list"], {}, { registry: traced, interceptors: [tracingInterceptor({ onSpan: () => undefined })] }));
    const spans = await capture.spans();
    const server = spans.find((span) => span.instrumentationScope.name === "@procedures/client" && span.name === "components.list");
    const own = spans.find((span) => span.instrumentationScope.name === PAGES_SCOPE);
    expect(server).toBeDefined();
    expect(own?.spanContext().traceId).toBe(server?.spanContext().traceId);
    expect(own?.parentSpanContext?.spanId).toBe(server?.spanContext().spanId);
  });

  it("gives the outcome problems for a draw with problems, with no error", async () => {
    await call("components.draw", { id: "table", props: { columns: 3 } });
    const [span] = await pageSpans();
    expect(span?.attributes[PAGES_ATTRIBUTES.outcome]).toBe("problems");
    expect(span?.status.code).not.toBe(SpanStatusCode.ERROR);
    const counts = await durationCounts();
    expect(counts.get(keyOf({ [PAGES_ATTRIBUTES.method]: "components.draw", [PAGES_ATTRIBUTES.outcome]: "problems" }))).toBe(1);
  });

  it("gives the outcome problems for a bad chart, with no field of the chart", async () => {
    await call("charts.check", { chart: { format: "chart/1", title: "Cost", [SECRET]: 1 } });
    const [span] = await pageSpans();
    expect(span?.name).toBe("charts.check");
    expect(span?.attributes[PAGES_ATTRIBUTES.outcome]).toBe("problems");
    expect(span?.status.code).not.toBe(SpanStatusCode.ERROR);
    expect(JSON.stringify(span?.attributes)).not.toContain(SECRET);
    const counts = await durationCounts();
    expect(counts.get(keyOf({ [PAGES_ATTRIBUTES.method]: "charts.check", [PAGES_ATTRIBUTES.outcome]: "problems" }))).toBe(1);
  });

  it("gives the status ERROR, error.type and a log record with the trace link for a failure", async () => {
    const small = createRegistry(createPagesModule({ ...options, limits: { maxRows: 1 } }));
    await expect(invokePath(["components", "rank"], { rows: { rows: [{ a: 1 }, { a: 2 }] } }, { registry: small })).rejects.toThrow();
    const [span] = await pageSpans();
    expect(span?.status.code).toBe(SpanStatusCode.ERROR);
    expect(span?.attributes[PAGES_ATTRIBUTES.errorType]).toBe("ROW_LIMIT");
    const records = (await capture.logRecords()).filter((record) => record.eventName === PAGES_FAILURE_EVENT);
    expect(records).toHaveLength(1);
    expect(records[0]?.spanContext?.traceId).toBe(span?.spanContext().traceId);
    expect(records[0]?.attributes[PAGES_ATTRIBUTES.errorType]).toBe("ROW_LIMIT");
    const counts = await durationCounts();
    expect(counts.get(keyOf({ [PAGES_ATTRIBUTES.method]: "components.rank", [PAGES_ATTRIBUTES.errorType]: "ROW_LIMIT", [PAGES_ATTRIBUTES.outcome]: "error" }))).toBe(1);
  });

  it("puts no value of the props, the rows or the words into the telemetry", async () => {
    for (const [key, input] of Object.entries(SAMPLES)) await call(key, input);
    const text = JSON.stringify({
      spans: (await capture.spans()).map((span) => ({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })),
      records: (await capture.logRecords()).map((record) => ({ body: record.body, attributes: record.attributes })),
      points: await capture.metricPoints(),
    });
    expect(text).not.toContain(SECRET);
  });
});

describe("the telemetry of the pages", () => {
  it("gives a child span for each read of a source, with its kind and the state of its cache", async () => {
    const kept = new Map<string, { readonly output: unknown }>();
    const value = { ...GARDEN, layout: { column: [{ block: "a" }] }, blocks: { a: { view: "table", bind: "a" } }, bindings: { a: { ...rowsOf("garden"), source: { kind: "class", name: "all" } } }, actions: [] };
    const host = testHost({
      store: memoryStore(pageOf("garden", "garden", value)),
      pages: { cache: { get: (key) => kept.get(key), set: (key, entry) => kept.set(key, entry) }, sources: { class: { workspaces: () => ["garden"], cached: true, read: () => ({ rows: [{ a: 1 }] }) } } },
    });
    for (let i = 0; i < 2; i++) await host.call("pages.draw", { id: "garden" }, "ana");
    const spans = await pageSpans();
    const draws = spans.filter((span) => span.name === "pages.draw");
    const reads = spans.filter((span) => span.name === PAGES_SOURCE_SPAN);
    expect(reads.map((span) => [span.attributes[PAGES_ATTRIBUTES.sourceKind], span.attributes[PAGES_ATTRIBUTES.sourceCache], span.attributes[PAGES_ATTRIBUTES.outcome]])).toEqual([
      ["class", "miss", "ok"],
      ["class", "hit", "ok"],
    ]);
    reads.forEach((span, index) => expect(span.parentSpanContext?.spanId).toBe(draws[index]?.spanContext().spanId));
  });

  it("gives a child span and a point of the store histogram for each call of the store", async () => {
    const host = testHost();
    await host.call("pages.read", { id: "garden" }, "ana");
    await host.call("pages.change", { id: "garden", base: 1, changes: [{ op: "title.set", title: "Beds" }] }, "ana");
    const spans = await pageSpans();
    const calls = spans.filter((span) => span.name === PAGES_STORE_SPAN);
    const parents = new Map(spans.map((span) => [span.spanContext().spanId, span.name]));
    expect(calls.map((span) => [parents.get(span.parentSpanContext?.spanId ?? ""), span.attributes])).toEqual(
      [["pages.read", "page"], ["pages.read", "proposals"], ["pages.change", "page"], ["pages.change", "commit"]].map(([parent, operation]) => [
        parent,
        { [PAGES_ATTRIBUTES.storeOperation]: operation, [PAGES_ATTRIBUTES.outcome]: "ok" },
      ]),
    );
    const [counts] = (await countsOf(PAGES_STORE_DURATION)) as [Map<string, number>];
    const key = (operation: string): string => keyOf({ [PAGES_ATTRIBUTES.storeOperation]: operation, [PAGES_ATTRIBUTES.outcome]: "ok" });
    expect(Object.fromEntries(counts)).toEqual({ [key("page")]: 2, [key("proposals")]: 1, [key("commit")]: 1 });
  });

  it("gives the count of the actions with hidden arguments in the span of a read", async () => {
    for (const who of ["ana", "ben"]) await testHost().call("pages.read", { id: "garden" }, who);
    const reads = (await pageSpans()).filter((span) => span.name === "pages.read");
    expect(reads.map((span) => span.attributes["procedures.pages.hidden_arguments"])).toEqual([1, 1]);
  });

  it("gives the outcome problems with the code for a refused call, with no error", async () => {
    await testHost().call("pages.read", { id: "garden" }, "dov");
    const span = await spanOf("pages.read");
    expect(span?.attributes[PAGES_ATTRIBUTES.outcome]).toBe("problems");
    expect(span?.attributes["procedures.pages.code"]).toBe("NOT_FOUND");
    expect(await capture.logRecords()).toEqual([]);
  });

  it("gives the status ERROR, a duration point and a log record with the trace link when the store fails, for each procedure", async () => {
    const broken = { ...memoryStore(page), page: () => Promise.reject(new TypeError(SECRET)) };
    const host = testHost({ pages: { store: broken } });
    for (const key of Object.keys(SAMPLES).filter((name) => name.startsWith("pages."))) {
      await expect(host.call(key, SAMPLES[key], "ana")).rejects.toMatchObject({ code: "STORE_FAILED" });
      const [span, child] = [await spanOf(key), await spanOf(PAGES_STORE_SPAN)];
      expect([span?.status.code, span?.attributes[PAGES_ATTRIBUTES.errorType]]).toEqual([SpanStatusCode.ERROR, "STORE_FAILED"]);
      // The span of the store has the class of the first error
      expect([child?.status.code, child?.attributes[PAGES_ATTRIBUTES.errorType], child?.parentSpanContext?.spanId]).toEqual([SpanStatusCode.ERROR, "TypeError", span?.spanContext().spanId]);
      const [counts, stores] = (await countsOf(PAGES_DURATION, PAGES_STORE_DURATION)) as [Map<string, number>, Map<string, number>];
      expect(counts.get(keyOf({ [PAGES_ATTRIBUTES.method]: key, [PAGES_ATTRIBUTES.errorType]: "STORE_FAILED", [PAGES_ATTRIBUTES.outcome]: "error" })), `the error points of ${key}`).toBe(1);
      expect([...stores]).toEqual([[keyOf({ [PAGES_ATTRIBUTES.storeOperation]: "page", [PAGES_ATTRIBUTES.errorType]: "TypeError", [PAGES_ATTRIBUTES.outcome]: "error" }), 1]]);
      const records = await capture.logRecords();
      expect(records.map((record) => [record.eventName, record.attributes, record.spanContext?.spanId])).toEqual([
        [PAGES_FAILURE_EVENT, { [PAGES_ATTRIBUTES.storeOperation]: "page", [PAGES_ATTRIBUTES.errorType]: "TypeError" }, child?.spanContext().spanId],
        [PAGES_FAILURE_EVENT, { [PAGES_ATTRIBUTES.method]: key, [PAGES_ATTRIBUTES.errorType]: "STORE_FAILED" }, span?.spanContext().spanId],
      ]);
      const spans = await pageSpans();
      expect(JSON.stringify([spans.map((item) => [item.attributes, item.events, item.status]), records.map((record) => [record.body, record.attributes])])).not.toContain(SECRET);
      await capture.reset();
    }
  });

  it("gives a log record with the trace link when the host cannot tell the workspaces of a source, with no value", async () => {
    const host = testHost({ store: memoryStore(page), pages: { sources: { memory: { workspaces: () => Promise.reject(new TypeError(SECRET)), read: () => ({ rows: [] }) } } } });
    for (const key of ["pages.read", "pages.draw"]) {
      expect(await host.call(key, { id: "garden" }, "ana")).toMatchObject({ ok: true });
      const span = await spanOf(key);
      const records = await capture.logRecords();
      expect(records.map((record) => [record.eventName, record.attributes, record.spanContext?.spanId])).toEqual([
        [PAGES_FAILURE_EVENT, { [PAGES_ATTRIBUTES.sourceKind]: "memory", [PAGES_ATTRIBUTES.errorType]: "TypeError" }, span?.spanContext().spanId],
      ]);
      expect(JSON.stringify(records.map((record) => record.body))).not.toContain(SECRET);
      await capture.reset();
    }
  });

  it("gives a log record with the trace link for a failed source and for a refused output, with no value", async () => {
    const failing = testHost({ pages: { sources: { procedure: { workspaces: () => ["garden"], read: () => Promise.reject(new TypeError(SECRET)) } } } });
    await failing.call("pages.draw", { id: "garden" }, "ana");
    const spans = await pageSpans();
    const draw = spans.find((span) => span.name === "pages.draw");
    const reads = spans.filter((span) => span.name === PAGES_SOURCE_SPAN);
    expect(reads.map((span) => [span.status.code, span.attributes[PAGES_ATTRIBUTES.errorType]])).toEqual(Array(3).fill([SpanStatusCode.ERROR, "TypeError"]));
    const failed = await capture.logRecords();
    expect(failed.map((record) => record.eventName)).toEqual(Array(3).fill(PAGES_FAILURE_EVENT));
    for (const record of failed) expect(record.spanContext?.traceId).toBe(draw?.spanContext().traceId);
    expect(JSON.stringify([spans.map((span) => [span.attributes, span.events, span.status]), failed.map((record) => [record.body, record.attributes])])).not.toContain(SECRET);
    await capture.reset();

    const host = testHost();
    host.output.count = SECRET;
    await host.call("pages.draw", { id: "garden", action: { id: "count", event: {} } }, "ana");
    const records = await capture.logRecords();
    expect(records.map((record) => record.attributes[PAGES_ATTRIBUTES.errorType])).toEqual(["BAD_OUTPUT"]);
    expect(records[0]?.spanContext?.traceId).toBe((await pageSpans()).find((span) => span.name === "pages.draw")?.spanContext().traceId);
    expect(JSON.stringify(records.map((record) => [record.body, record.attributes]))).not.toContain(SECRET);
  });
});
