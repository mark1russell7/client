/**
 * The telemetry of the procedures of the catalog, with `captureTelemetry` of rigor-testkit. Each procedure gives a span
 * with its name and one point of the duration histogram for each call. A failure gives the status ERROR, `error.type`
 * and a log record with the trace link. No span, point or record holds a value of the props or the rows.
 */

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { context, SpanKind, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { ok } from "@mark1russell7/optional";
import { createRegistry, invokePath, outputValue, pathToKey, tracingInterceptor } from "@procedures/client";
import { CATALOG } from "../test/catalog.js";
import { createPagesModule, createPagesProcedures } from "./module.js";
import { PAGES_ATTRIBUTES, PAGES_DURATION, PAGES_FAILURE_EVENT, PAGES_SCOPE } from "./telemetry.js";

/** A value that must not go into the telemetry. */
const SECRET = "secret-7f3a91";

const options = { catalog: CATALOG, adapters: { memory: { read: () => [{ name: SECRET }] } }, runStep: () => ok([]) };
const registry = createRegistry(createPagesModule(options));
const call = async (key: string, input: unknown): Promise<unknown> => outputValue(await invokePath(key.split("."), input, { registry }));

/** One valid input for each procedure. A new procedure with no input here fails the first test. */
const SAMPLES: Readonly<Record<string, unknown>> = {
  "components.list": { place: "reply" },
  "components.describe": { id: "table" },
  "components.rank": { rows: { rows: [{ name: SECRET }] }, words: ["table", SECRET] },
  "components.validate": { id: "chart.time-series", props: { title: SECRET }, rows: { points: [{ time: "2026-12-01", value: 1 }, { time: "2026-12-02", value: 2 }] } },
  "components.draw": { id: "table", props: { columns: [SECRET] }, binding: { source: { kind: "memory", name: "items" }, shape: "table", map: { rows: { fields: {} } } } },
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

/** The count of the points of the duration histogram for each set of attributes, as JSON with sorted keys. */
async function durationCounts(): Promise<Map<string, number>> {
  const { resourceMetrics } = await capture.metricReader.collect();
  const counts = new Map<string, number>();
  for (const scope of resourceMetrics.scopeMetrics) {
    for (const metric of scope.metrics) {
      if (metric.descriptor.name !== PAGES_DURATION) continue;
      for (const point of metric.dataPoints as readonly { attributes: Record<string, unknown>; value: unknown }[]) {
        counts.set(keyOf(point.attributes), (point.value as { count: number }).count);
      }
    }
  }
  return counts;
}

const keyOf = (attributes: Record<string, unknown>): string => JSON.stringify(attributes, Object.keys(attributes).sort());

describe("the telemetry of the procedures of the catalog", () => {
  it("gives a span and a duration point for each procedure", async () => {
    const keys = createPagesProcedures(options).map((procedure) => pathToKey(procedure.path));
    expect(keys).toHaveLength(5);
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
