/**
 * The telemetry of an open datastore, with `captureTelemetry` of rigor-testkit. Each operation gives a span and a
 * duration point, and each call to the store is a child span of kind CLIENT. A refusal and a failure give a log record
 * with the trace link. No span, point or record holds a name that a person gave, the id of a row or a value.
 */

import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { err, ok } from "@mark1russell7/optional";
import { context, SeverityNumber, SpanKind, SpanStatusCode, trace } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { COLLECTION_NAMES, type Catalog } from "../catalog/index.js";
import { memoryAdapter } from "../memory/index.js";
import {
  DATASTORE_ATTRIBUTES as A,
  DATASTORE_CHANGE_EVENT,
  DATASTORE_CORE_ROWS,
  DATASTORE_DURATION_BUCKETS,
  DATASTORE_FAILURE_EVENT,
  DATASTORE_OPERATION_DURATION,
  DATASTORE_REFUSAL_EVENT,
  DATASTORE_SCOPE,
  DATASTORE_STORE_DURATION,
} from "../telemetry.js";
import { builtOn, CAPABILITY_IDS, openDatastore, type StoreAdapter } from "./index.js";

/** A value that must not go into the telemetry. */
const SECRET = "secret7f3a";

/** The id of the table. A span of a call to the store has it. */
const TABLE = "tbl-plants0000";

const CATALOG: Catalog = {
  workspace: SECRET,
  tables: [{ id: TABLE, name: SECRET, title: SECRET, kind: "table", stored: `s-${SECRET}` }],
  columns: [{ id: `col-${SECRET}`, table: TABLE, name: "age", stored: "age", type: "number", order: 0 }],
  links: [],
};
const ROW = { id: SECRET, values: { age: 7 } };
const QUERY = { format: "query/1", from: { table: SECRET } };
const open = (more: Partial<StoreAdapter> = {}) =>
  openDatastore({
    catalog: CATALOG,
    adapter: { ...memoryAdapter(), ...more },
    changes: { apply: (catalog, [problem]: readonly string[]) => (problem === undefined ? ok(catalog) : err([problem])), problemText: (problem: string) => problem },
  });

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

const ownSpans = async () => (await capture.spans()).filter((span) => span.instrumentationScope.name === DATASTORE_SCOPE);
/** This function reads the metrics one time, and gives a function that gives the points of one metric. A second read has no points. */
async function readPoints() {
  const { resourceMetrics } = await capture.metricReader.collect();
  return (name: string) =>
    resourceMetrics.scopeMetrics.flatMap((scope) =>
      scope.metrics.filter((metric) => metric.descriptor.name === name).flatMap((metric) => metric.dataPoints.map(({ attributes, value }) => ({ attributes, value, unit: metric.descriptor.unit }))),
    );
}

describe("the telemetry of an open datastore", () => {
  it("gives an operation a span with its calls to the store inside, and a duration point for each", async () => {
    const store = open();
    await store.write([{ type: "set", table: SECRET, id: SECRET, row: ROW }, { type: "delete", table: SECRET, id: "other" }]);
    const spans = await ownSpans();
    const write = spans.find(({ name }) => name === "datastore.write")!;
    const call = spans.find(({ name }) => name === `write ${TABLE}`)!;
    const operation = { [A.system]: "memory", [A.operation]: "write", [A.outcome]: "ok" };
    expect([write.kind, write.attributes]).toEqual([SpanKind.INTERNAL, { ...operation, [A.rows]: 1 }]);
    expect([call.kind, call.attributes]).toEqual([SpanKind.CLIENT, { [A.system]: "memory", [A.storeOperation]: "write", [A.table]: TABLE, [A.batchSize]: 2 }]);
    expect(call.parentSpanContext?.spanId).toBe(write.spanContext().spanId);
    const points = await readPoints();
    expect(points(DATASTORE_OPERATION_DURATION)).toEqual([{ attributes: operation, unit: "s", value: expect.objectContaining({ count: 1, buckets: expect.objectContaining({ boundaries: [...DATASTORE_DURATION_BUCKETS] }) }) }]);
    expect(points(DATASTORE_STORE_DURATION).map(({ attributes }) => attributes)).toEqual([{ [A.system]: "memory", [A.storeOperation]: "write" }]);
  });

  it("names each call to the store by its operation and the id of its table, and a call for many tables by its operation", async () => {
    const second = { ...CATALOG.tables[0]!, id: "tbl-pots000000", name: `${SECRET}-2`, stored: `s-${SECRET}-2` };
    const catalog = { ...CATALOG, tables: [...CATALOG.tables, second] };
    const adapter = memoryAdapter();
    const { filter, link } = adapter.capabilities;
    const capabilities = { ...adapter.capabilities, filter: { ...filter, level: "store" as const }, link: { ...link, level: "store" as const } };
    const store = openDatastore({ catalog, adapter: { ...adapter, capabilities, run: async () => [] }, changes: { apply: () => ok(catalog), problemText: String } });
    const names = async (run: () => Promise<unknown>): Promise<string[]> => {
      await capture.reset();
      await run();
      const spans = (await ownSpans()).filter(({ kind }) => kind === SpanKind.CLIENT);
      for (const { name, attributes } of spans) expect([attributes[A.system], name]).toEqual(["memory", [attributes[A.storeOperation], attributes[A.table]].filter(Boolean).join(" ")]);
      return spans.map(({ name }) => name);
    };
    const rows = store.collection(SECRET);
    expect(await names(() => rows.set(SECRET, ROW))).toEqual([`write ${TABLE}`]);
    expect(await names(() => rows.getAll())).toEqual([`getAll ${TABLE}`]);
    expect(await names(() => rows.patch!(SECRET, { $set: { "values.age": 8 } }))).toEqual([`get ${TABLE}`, `write ${TABLE}`]);
    expect(await names(() => store.query(QUERY))).toEqual([`query ${TABLE}`]);
    const pair = { left: `${SECRET}.age`, right: "pots.age" };
    const other = { ...CATALOG.columns[0]!, id: "col-potsage000", table: second.id };
    const joined = openDatastore({ catalog: { ...catalog, columns: [...CATALOG.columns, other] }, adapter: { ...adapter, capabilities, run: async () => [] } });
    expect(await names(() => joined.query({ ...QUERY, joins: [{ table: second.name, as: "pots", on: [pair] }] }))).toEqual(["query"]);
    expect(await names(() => store.write([{ type: "clear", table: SECRET }, { type: "clear", table: second.name }]))).toEqual(["write"]);
    expect(await names(() => store.change([]))).toEqual([...COLLECTION_NAMES.map((collection) => `getAll catalog-${collection}`), "write"]);
  });

  it("gives a call after the close the code of the error", async () => {
    const store = open();
    await store.close();
    await expect(store.write([])).rejects.toMatchObject({ code: "DATASTORE_CLOSED" });
    const span = (await ownSpans()).find(({ name }) => name === "datastore.write")!;
    expect(span.attributes).toMatchObject({ [A.outcome]: "error", [A.errorType]: "DATASTORE_CLOSED" });
    expect((await capture.logRecords()).map(({ eventName, spanContext }) => [eventName, spanContext?.spanId])).toEqual([[DATASTORE_FAILURE_EVENT, span.spanContext().spanId]]);
  });

  it("counts the rows that the core reads for a query", async () => {
    const store = open();
    await store.collection(SECRET).set(SECRET, ROW);
    await store.query(QUERY);
    expect((await readPoints())(DATASTORE_CORE_ROWS)).toEqual([{ attributes: { [A.system]: "memory" }, value: 1, unit: "{row}" }]);
    expect((await ownSpans()).find(({ name }) => name === "datastore.query")?.attributes).toMatchObject({ [A.outcome]: "ok", [A.rows]: 1 });
  });

  it("gives a bad query and a refused change of the language the outcome problems, and no log record", async () => {
    const store = open();
    await store.query({ ...QUERY, from: { table: "other" } });
    await store.change([SECRET]);
    expect((await ownSpans()).map(({ name, attributes }) => [name, attributes[A.outcome]])).toEqual([["datastore.query", "problems"], ["datastore.change", "problems"]]);
    expect(await capture.logRecords()).toEqual([]);
  });

  it("gives a change of the catalog a log record in its trace", async () => {
    await open().change([]);
    const [record] = await capture.logRecords();
    const span = (await ownSpans()).find(({ name }) => name === "datastore.change")!;
    expect(record).toMatchObject({ eventName: DATASTORE_CHANGE_EVENT, severityNumber: SeverityNumber.INFO, attributes: { [A.system]: "memory", [A.rows]: 2 } });
    expect(record?.spanContext?.spanId).toBe(span.spanContext().spanId);
  });

  it.each<[string, Partial<StoreAdapter>, string | undefined, () => Parameters<ReturnType<typeof open>["write"]>[0], string]>([
    ["a bad row", {}, undefined, () => [{ type: "set", table: SECRET, id: SECRET, row: { id: SECRET, values: { age: SECRET } } }], "BAD_ROWS"],
    ["an old version", {}, undefined, () => [{ type: "set", table: SECRET, id: SECRET, row: ROW, expectedVersion: SECRET }], "VERSION_CONFLICT"],
    [
      "a capability that is not there",
      { capabilities: { ...memoryAdapter().capabilities, ...Object.fromEntries(CAPABILITY_IDS.filter((id) => builtOn(id).includes("one-container")).map((id) => [id, { level: "none", how: "A test.", evidence: "product" }])) } },
      "one-container",
      () => [{ type: "clear", table: SECRET }, { type: "clear", table: SECRET }],
      "NO_CAPABILITY",
    ],
  ])("gives the refusal of %s the severity WARN, the code and the trace link, and no error status", async (_name, more, capability, batch, code) => {
    await expect(open(more).write(batch())).rejects.toMatchObject({ code });
    const span = (await ownSpans()).find(({ name }) => name === "datastore.write")!;
    const attributes = { [A.system]: "memory", [A.operation]: "write", [A.outcome]: "refused", [A.errorType]: code };
    expect(span.attributes).toEqual({ ...attributes, ...(capability && { [A.capability]: capability }) });
    expect(span.status.code).not.toBe(SpanStatusCode.ERROR);
    const records = await capture.logRecords();
    expect(records.map(({ eventName, severityNumber }) => [eventName, severityNumber])).toEqual([[DATASTORE_REFUSAL_EVENT, SeverityNumber.WARN]]);
    expect(records[0]?.spanContext?.spanId).toBe(span.spanContext().spanId);
    expect((await readPoints())(DATASTORE_OPERATION_DURATION).map((point) => point.attributes)).toEqual([attributes]);
  });

  it("gives a span to each call of the keys and the files, with the id of the container and no name", async () => {
    const containers = [
      { title: SECRET, name: `keys-${SECRET}`, id: "ctr-keys000000", shape: "key" as const, stored: `k-${SECRET}` },
      { title: SECRET, name: `files-${SECRET}`, id: "ctr-files00000", shape: "file" as const, stored: `f-${SECRET}`, types: ["text/plain"] },
    ];
    const store = openDatastore({ catalog: { ...CATALOG, containers }, adapter: memoryAdapter() });
    const [keys, files] = [store.keySpace(`keys-${SECRET}`), store.bucket(`files-${SECRET}`)];
    await keys.set(SECRET, SECRET);
    await keys.get(SECRET);
    await keys.delete("no such key");
    await expect(files.put(SECRET, new Uint8Array(1), { type: "image/png" })).rejects.toMatchObject({ code: "BAD_ROWS" });
    const spans = await ownSpans();
    const [write, removal, refusal] = spans.filter(({ name }) => name === "datastore.write");
    // A write has the operation and the call to the store, and a read has only the call.
    expect(spans.filter(({ kind }) => kind === SpanKind.CLIENT).map(({ name, attributes, parentSpanContext }) => [name, attributes[A.table], parentSpanContext?.spanId])).toEqual([
      ["key.set ctr-keys000000", "ctr-keys000000", write!.spanContext().spanId],
      ["key.get ctr-keys000000", "ctr-keys000000", undefined],
      ["key.delete ctr-keys000000", "ctr-keys000000", removal!.spanContext().spanId],
    ]);
    expect([write, removal, refusal].map((span) => [span!.attributes[A.outcome], span!.attributes[A.rows]])).toEqual([["ok", 1], ["ok", 0], ["refused", undefined]]);
    const records = await capture.logRecords();
    expect(records.map(({ eventName }) => eventName)).toEqual([DATASTORE_REFUSAL_EVENT]);
    const words = JSON.stringify([spans.map(({ name, attributes, events, status }) => [name, attributes, events, status]), records.map(({ body, attributes }) => [body, attributes]), DATASTORE_STORE_DURATION, (await readPoints())(DATASTORE_STORE_DURATION)]);
    expect(words).not.toContain(SECRET);
  });

  it("gives a read of the definitions a span with the count of the containers, and a refusal with no reader", async () => {
    const container = { shape: "table" as const, stored: SECRET, declared: true, fields: [], keys: [], indexes: [], links: [] };
    expect((await open({ definitions: async () => ({ system: "memory", declared: true, containers: [container] }) }).definitions()).containers).toEqual([container]);
    await expect(open().definitions()).rejects.toMatchObject({ code: "NO_DEFINITIONS", retryable: false });
    const spans = await ownSpans();
    const [read, refusal] = spans.filter(({ name }) => name === "datastore.definitions");
    expect(read!.attributes).toEqual({ [A.system]: "memory", [A.operation]: "definitions", [A.outcome]: "ok", [A.containers]: 1 });
    expect(spans.find(({ kind }) => kind === SpanKind.CLIENT)).toMatchObject({ name: "definitions", parentSpanContext: { spanId: read!.spanContext().spanId } });
    expect(refusal!.attributes).toMatchObject({ [A.outcome]: "refused", [A.errorType]: "NO_DEFINITIONS" });
    expect((await capture.logRecords()).map(({ eventName }) => eventName)).toEqual([DATASTORE_REFUSAL_EVENT]);
    expect(JSON.stringify(spans.map(({ name, attributes }) => [name, attributes]))).not.toContain(SECRET);
  });

  it("gives a failure of the store one log record, from the operation or from the read", async () => {
    const broken = async (): Promise<never> => {
      throw new RangeError(SECRET);
    };
    const store = open({ write: broken });
    await expect(store.collection(SECRET).clear()).rejects.toThrow(RangeError);
    const adapter = memoryAdapter();
    const reads = open({ collection: (stored) => Object.assign(Object.create(adapter.collection(stored)) as ReturnType<StoreAdapter["collection"]>, { get: broken }) });
    await expect(reads.collection(SECRET).get(SECRET)).rejects.toThrow(RangeError);
    const spans = await ownSpans();
    expect(spans.map(({ name, status }) => [name, status.code]).sort()).toEqual([["datastore.write", SpanStatusCode.ERROR], [`get ${TABLE}`, SpanStatusCode.ERROR], [`write ${TABLE}`, SpanStatusCode.ERROR]]);
    const records = await capture.logRecords();
    expect(records.map(({ eventName, body }) => [eventName, body])).toEqual([
      [DATASTORE_FAILURE_EVENT, "The operation write of the datastore failed: RangeError"],
      [DATASTORE_FAILURE_EVENT, "The call get of the store failed: RangeError"],
    ]);
  });

  it("takes the trace of the caller through the queue to the adapter", async () => {
    const adapter = memoryAdapter();
    const seen: (string | undefined)[] = [];
    const store = open({
      write: async (batch, options) => {
        seen.push(trace.getActiveSpan()?.spanContext().traceId);
        return adapter.write(batch, options);
      },
    });
    const tracer = trace.getTracer("test");
    const callers = await Promise.all(
      [1, 2].map((age) =>
        tracer.startActiveSpan("caller", async (span) => {
          await store.collection(SECRET).set(`${SECRET}${age}`, { id: `${SECRET}${age}`, values: { age } });
          span.end();
          return span.spanContext().traceId;
        }),
      ),
    );
    expect(new Set(callers).size).toBe(2);
    expect(seen).toEqual(callers);
  });

  it("puts no name that a person gave, no id of a row and no value into the telemetry", async () => {
    const store = open();
    await store.collection(SECRET).set(SECRET, ROW);
    await store.collection(SECRET).getAll();
    await store.query({ ...QUERY, where: { [`${SECRET}.age`]: 7 } });
    await store.change([]);
    await expect(store.collection(SECRET).set(SECRET, { ...ROW, values: { [SECRET]: 1 } })).rejects.toThrow();
    const text = JSON.stringify({
      spans: (await capture.spans()).map(({ name, attributes, events, status }) => ({ name, attributes, events, status })),
      records: (await capture.logRecords()).map(({ body, attributes }) => ({ body, attributes })),
      points: await capture.metricPoints(),
    });
    expect(text).toContain("datastore.query");
    expect(text).toContain(`getAll ${TABLE}`);
    expect(text).not.toContain(SECRET);
  });
});
