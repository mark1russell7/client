/**
 * The telemetry of the procedures `datastore.query.*`, with `captureTelemetry` of rigor-testkit. Each call gives one span and
 * one point of the duration histogram. The span of coeval is a child of it. No span, point or record holds a name, an id or
 * a value of a query or a catalog.
 */

import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, SpanKind, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { Client, createRegistry, LocalTransport, pathToMethod } from "@procedures/client";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { Catalog } from "./catalog/index.js";
import { createDatastoreModule } from "./module.js";
import { DATASTORE_ATTRIBUTES, DATASTORE_DURATION, DATASTORE_FAILURE_EVENT, DATASTORE_SCOPE } from "./telemetry.js";

/** A name and an id part that must not go into the telemetry. */
const SECRET = "secret7f3a";
/** A value of a query that must not go into the telemetry. */
const VALUE = "value9c1d";

const CATALOG: Catalog = {
  workspace: "w",
  tables: [{ id: `tbl-${SECRET}`, name: SECRET, title: SECRET, kind: "table", stored: SECRET }],
  columns: [{ id: `col-${SECRET}`, table: `tbl-${SECRET}`, name: SECRET, stored: SECRET, type: "text", order: 0 }],
  links: [],
};
const QUERY = { format: "query/1", from: { table: SECRET, as: "a" }, where: { [`a.${SECRET}`]: VALUE }, select: [{ column: `a.${SECRET}`, as: SECRET }] };
const BAD_QUERY = { ...QUERY, from: { table: `${SECRET}x`, as: "a" } };

const registry = createRegistry(
  createDatastoreModule({
    storeOf: (id) => {
      if (id === "broken") throw Object.assign(new Error(SECRET), { code: "STORE_DOWN" });
      return id === "garden" ? { system: "memory", capabilities: {} as never, catalog: CATALOG } : undefined;
    },
  }),
);
const client = new Client({ transport: new LocalTransport({ registry }) });
const call = (procedure: string, input: object): Promise<unknown> => client.call(pathToMethod(["datastore", "query", procedure]), input);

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
const ownSpans = async () => (await capture.spans()).filter((span) => span.instrumentationScope.name === DATASTORE_SCOPE);

/** The points of the duration histogram of the procedures: the attributes and the count of each one. */
async function durations() {
  const { resourceMetrics } = await capture.metricReader.collect();
  return resourceMetrics.scopeMetrics
    .flatMap((scope) => scope.metrics.filter((metric) => metric.descriptor.name === DATASTORE_DURATION).flatMap((metric) => [...metric.dataPoints]))
    .map(({ attributes, value }) => ({ attributes, count: (value as { count: number }).count }));
}

describe("the telemetry of datastore.query.*", () => {
  it.each(["bind", "name", "expand"])("gives datastore.query.%s one span inside the span of the client, and one duration point", async (procedure) => {
    const method = `datastore.query.${procedure}`;
    const stored = (await call("bind", { store: "garden", query: QUERY })) as { query: unknown };
    await capture.reset();
    await call(procedure, { store: "garden", query: procedure === "name" ? stored.query : QUERY });
    const point = { [DATASTORE_ATTRIBUTES.method]: method, [DATASTORE_ATTRIBUTES.outcome]: "ok" };
    const spans = await capture.spans();
    const own = spans.filter((span) => span.instrumentationScope.name === DATASTORE_SCOPE);
    expect(own.map(({ name, kind, attributes }) => [name, kind, attributes])).toEqual([[method, SpanKind.INTERNAL, point]]);
    const parent = spans.find((span) => span.name === method && span.kind === SpanKind.CLIENT);
    expect(own[0]?.parentSpanContext?.spanId).toBe(parent?.spanContext().spanId);
    // The span of the function of coeval is a child of the span of the procedure, in the same trace.
    const inner = spans.filter((span) => span.parentSpanContext?.spanId === own[0]?.spanContext().spanId);
    expect(inner).toHaveLength(1);
    expect(inner[0]?.spanContext().traceId).toBe(own[0]?.spanContext().traceId);
    expect(await durations()).toEqual([{ attributes: point, count: 1 }]);
  });

  it("gives a bad query the outcome problems, with the count on the span only, and no error", async () => {
    await call("bind", { catalog: CATALOG, query: BAD_QUERY });
    const [span] = await ownSpans();
    const point = { [DATASTORE_ATTRIBUTES.method]: "datastore.query.bind", [DATASTORE_ATTRIBUTES.outcome]: "problems" };
    expect(span?.attributes).toEqual({ ...point, [DATASTORE_ATTRIBUTES.problems]: 1 });
    expect(span?.status.code).not.toBe(SpanStatusCode.ERROR);
    expect(await durations()).toEqual([{ attributes: point, count: 1 }]);
    expect(await capture.logRecords()).toEqual([]);
  });

  it("gives a store that the host does not give the outcome problems and the code NOT_FOUND", async () => {
    await call("expand", { store: "shed", query: QUERY });
    const [span] = await ownSpans();
    expect(span?.attributes).toEqual({ [DATASTORE_ATTRIBUTES.method]: "datastore.query.expand", [DATASTORE_ATTRIBUTES.outcome]: "problems", [DATASTORE_ATTRIBUTES.problemCodes]: ["NOT_FOUND"] });
  });

  it("gives a failure of the host the status ERROR, the error type and one log record in the trace", async () => {
    await expect(call("name", { store: "broken", query: QUERY })).rejects.toBeDefined();
    const [span] = await ownSpans();
    const attributes = { [DATASTORE_ATTRIBUTES.method]: "datastore.query.name", [DATASTORE_ATTRIBUTES.errorType]: "STORE_DOWN", [DATASTORE_ATTRIBUTES.outcome]: "error" };
    expect(span?.status).toEqual({ code: SpanStatusCode.ERROR, message: "STORE_DOWN" });
    expect(span?.attributes).toEqual(attributes);
    expect(await durations()).toEqual([{ attributes, count: 1 }]);
    const records = (await capture.logRecords()).filter((record) => record.eventName === DATASTORE_FAILURE_EVENT);
    expect(records.map((record) => record.spanContext?.spanId)).toEqual([span?.spanContext().spanId]);
    expect(JSON.stringify([span?.events, span?.status, records.map((record) => [record.body, record.attributes])])).not.toContain(SECRET);
  });

  // The failure test above checks the span and the record of a failure. The span of the client holds the text of the error of the host.
  it("puts no name, no id and no value of a query or a catalog into the telemetry", async () => {
    const stored = (await call("bind", { store: "garden", query: QUERY })) as { query: unknown };
    expect(JSON.stringify(stored)).toContain(`col-${SECRET}`);
    await call("name", { store: "garden", query: stored.query });
    await call("expand", { catalog: CATALOG, query: QUERY });
    await call("bind", { catalog: CATALOG, query: BAD_QUERY });
    const text = JSON.stringify({
      spans: (await capture.spans()).map((span) => ({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })),
      records: (await capture.logRecords()).map((record) => ({ body: record.body, attributes: record.attributes })),
      points: await capture.metricPoints(),
    });
    expect(text).toContain("datastore.query.expand");
    expect(text).not.toContain(SECRET);
    expect(text).not.toContain(VALUE);
  });
});
