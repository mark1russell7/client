/**
 * The telemetry of the procedures `datastore.*`, with `captureTelemetry` of rigor-testkit. Each call gives one span and
 * one point of the duration histogram. A failure gives the status ERROR, `error.type` and a log record with the trace
 * link. No span, point or record holds a name or an id of a catalog.
 */

import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, SeverityNumber, SpanKind, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { Client, createRegistry, invokePath, LocalTransport, pathToMethod } from "@procedures/client";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { Catalog, SchemaChange } from "./catalog/index.js";
import { datastoreModule } from "./module.js";
import { DATASTORE_ATTRIBUTES, DATASTORE_DURATION, DATASTORE_DURATION_BUCKETS, DATASTORE_FAILURE_EVENT, DATASTORE_REFUSAL_EVENT, DATASTORE_SCOPE, datastoreTelemetry, observed } from "./telemetry.js";

/** A value that must not go into the telemetry. */
const SECRET = "secret7f3a";

const METHOD = "datastore.catalog.check";
const registry = createRegistry(datastoreModule);
const check = (catalog: Catalog) => invokePath(METHOD.split("."), { catalog }, { registry });

const VALID: Catalog = {
  workspace: SECRET,
  tables: [{ id: `tbl-${SECRET}`, name: SECRET, title: SECRET, kind: "table", stored: SECRET }],
  columns: [{ id: `col-${SECRET}`, table: `tbl-${SECRET}`, name: SECRET, stored: SECRET, type: "text", order: 0 }],
  links: [],
};
/** Two columns with one name and one stored name, and a column in a table that is not there. */
const BROKEN: Catalog = {
  ...VALID,
  columns: [...VALID.columns, { ...(VALID.columns[0] as Catalog["columns"][number]), id: "col-0000000002" }, { id: "col-0000000003", table: SECRET, name: SECRET, stored: "c", type: "text", order: 1 }],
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
const ownSpans = async () => (await capture.spans()).filter((span) => span.instrumentationScope.name === DATASTORE_SCOPE);

/** The points of the duration histogram: the attributes, the count and the boundaries of each one. */
async function durations() {
  const { resourceMetrics } = await capture.metricReader.collect();
  return resourceMetrics.scopeMetrics
    .flatMap((scope) => scope.metrics.filter((metric) => metric.descriptor.name === DATASTORE_DURATION).flatMap((metric) => [...metric.dataPoints]))
    .map(({ attributes, value }) => {
      const { count, sum, buckets } = value as { count: number; sum: number; buckets: { boundaries: number[] } };
      return { attributes, count, sum, boundaries: buckets.boundaries };
    });
}

describe("the telemetry of datastore.catalog.check", () => {
  it("gives a span and a duration point for each call, so the count gives the rate", async () => {
    for (let i = 0; i < 3; i++) await check(VALID);
    const attributes = { [DATASTORE_ATTRIBUTES.method]: METHOD, [DATASTORE_ATTRIBUTES.outcome]: "ok" };
    const spans = await ownSpans();
    expect(spans.map(({ name, kind }) => [name, kind])).toEqual(Array.from({ length: 3 }, () => [METHOD, SpanKind.INTERNAL]));
    expect(spans[0]?.attributes).toEqual({ ...attributes, [DATASTORE_ATTRIBUTES.problems]: 0, [DATASTORE_ATTRIBUTES.rules]: [] });
    const points = await durations();
    expect(points).toEqual([{ attributes, count: 3, sum: expect.any(Number), boundaries: [...DATASTORE_DURATION_BUCKETS] }]);
    // Three small checks take less than 10 seconds, so the unit is the second.
    expect(points[0]?.sum).toBeGreaterThan(0);
    expect(points[0]?.sum).toBeLessThan(10);
  });

  it("puts the span inside the span of the client", async () => {
    await new Client({ transport: new LocalTransport({ registry }) }).call(pathToMethod(METHOD.split(".")), { catalog: VALID });
    const parent = (await capture.spans()).find((span) => span.name === METHOD && span.kind === SpanKind.CLIENT);
    const [own] = await ownSpans();
    expect(parent).toBeDefined();
    expect(own?.spanContext().traceId).toBe(parent?.spanContext().traceId);
    expect(own?.parentSpanContext?.spanId).toBe(parent?.spanContext().spanId);
  });

  it("gives a broken catalog the outcome problems, with the count and each rule one time, and no error", async () => {
    await check(BROKEN);
    const [span] = await ownSpans();
    const point = { [DATASTORE_ATTRIBUTES.method]: METHOD, [DATASTORE_ATTRIBUTES.outcome]: "problems" };
    expect(span?.attributes).toEqual({ ...point, [DATASTORE_ATTRIBUTES.problems]: 3, [DATASTORE_ATTRIBUTES.rules]: ["C2", "C3", "C4"] });
    expect(span?.status.code).not.toBe(SpanStatusCode.ERROR);
    expect((await durations()).map(({ attributes }) => attributes)).toEqual([point]);
    expect(await capture.logRecords()).toEqual([]);
  });

  describe("of datastore.catalog.change", () => {
    const CHANGE = "datastore.catalog.change";
    const table = `tbl-${SECRET}`;
    const change = (catalog: Catalog, ...changes: SchemaChange[]) => invokePath(CHANGE.split("."), { catalog, changes }, { registry });
    const rename: SchemaChange = { op: "rename-table", table, name: `${SECRET}2` };

    it("has the count and the kinds of the changes", async () => {
      await change(VALID, rename, rename, { op: "drop-table", table });
      const [span] = await ownSpans();
      const point = { [DATASTORE_ATTRIBUTES.method]: CHANGE, [DATASTORE_ATTRIBUTES.outcome]: "ok" };
      expect([span?.name, span?.kind]).toEqual([CHANGE, SpanKind.INTERNAL]);
      expect(span?.attributes).toEqual({ ...point, [DATASTORE_ATTRIBUTES.changes]: 3, [DATASTORE_ATTRIBUTES.changeKinds]: ["rename-table", "drop-table"] });
      expect((await durations()).map(({ attributes, count }) => [attributes, count])).toEqual([[point, 1]]);
    });

    it("has the codes and the rules of the problems, with the outcome problems and no error", async () => {
      await change(VALID, { op: "add-table", id: table, name: SECRET, title: SECRET });
      const [span] = await ownSpans();
      const point = { [DATASTORE_ATTRIBUTES.method]: CHANGE, [DATASTORE_ATTRIBUTES.outcome]: "problems" };
      expect(span?.attributes).toEqual({
        ...point,
        [DATASTORE_ATTRIBUTES.changes]: 1,
        [DATASTORE_ATTRIBUTES.changeKinds]: ["add-table"],
        [DATASTORE_ATTRIBUTES.problems]: 2,
        [DATASTORE_ATTRIBUTES.problemCodes]: ["BROKEN_RULE"],
        [DATASTORE_ATTRIBUTES.rules]: ["C1", "C2"],
      });
      expect(span?.status.code).not.toBe(SpanStatusCode.ERROR);
      expect((await durations()).map(({ attributes }) => attributes)).toEqual([point]);
      expect(await capture.logRecords()).toEqual([]);
    });

    it("holds no name and no id of a catalog", async () => {
      await change(VALID, rename);
      await change(VALID, { op: "drop-column", column: `col-${SECRET}` }, { op: "drop-column", column: `col-${SECRET}` });
      await change(BROKEN, rename);
      const text = JSON.stringify({ spans: (await ownSpans()).map(({ name, attributes, events, status }) => ({ name, attributes, events, status })), points: await capture.metricPoints() });
      expect(text).toContain("NO_RECORD");
      expect(text).not.toContain(SECRET);
    });
  });

  it("gives datastore.catalog.needs a span with the count of the changes and the codes, and no name", async () => {
    const NEEDS = "datastore.catalog.needs";
    const needs = (input: object) => invokePath(NEEDS.split("."), { catalog: VALID, ...input }, { registry });
    const change = (table: string) => [{ op: "rename-table", table, name: `${SECRET}2` }];
    await needs({ changes: change(`tbl-${SECRET}`) });
    await needs({ changes: change("tbl-0000000009") });
    await needs({ changes: change(`tbl-${SECRET}`), store: SECRET });
    const spans = await ownSpans();
    const { changes, method, outcome, problemCodes } = DATASTORE_ATTRIBUTES;
    expect(spans.map(({ name, kind, attributes }) => [name, kind, attributes])).toEqual([
      [NEEDS, SpanKind.INTERNAL, { [method]: NEEDS, [outcome]: "ok", [changes]: 1 }],
      [NEEDS, SpanKind.INTERNAL, { [method]: NEEDS, [outcome]: "problems", [changes]: 1, [problemCodes]: ["NO_RECORD"] }],
      [NEEDS, SpanKind.INTERNAL, { [method]: NEEDS, [outcome]: "problems", [changes]: 1, [problemCodes]: ["NOT_FOUND"] }],
    ]);
    const points = await durations();
    expect(points.map(({ attributes, count }) => [attributes[outcome], count])).toEqual([["ok", 1], ["problems", 2]]);
    expect(JSON.stringify([points, spans.map(({ attributes, events, status }) => [attributes, events, status])])).not.toContain(SECRET);
  });

  it.each([
    ["the code of the error", Object.assign(new Error(SECRET), { code: "NO_STORE" }), "NO_STORE"],
    ["the class of the error", new RangeError(SECRET), "RangeError"],
    ["_OTHER for a thrown text", SECRET, "_OTHER"],
    ["_OTHER for a thrown null", null, "_OTHER"],
  ])("gives a failure the status ERROR, %s and one log record in the trace", async (_name, thrown, type) => {
    const call = observed(
      METHOD,
      () => {
        throw thrown;
      },
      () => ({ outcome: "ok" }),
    );
    await expect(call).rejects.toBe(thrown);
    const [span] = await ownSpans();
    const attributes = { [DATASTORE_ATTRIBUTES.method]: METHOD, [DATASTORE_ATTRIBUTES.errorType]: type, [DATASTORE_ATTRIBUTES.outcome]: "error" };
    expect(span?.status).toEqual({ code: SpanStatusCode.ERROR, message: type });
    expect(span?.attributes).toEqual(attributes);
    expect((await durations()).map((point) => [point.attributes, point.count])).toEqual([[attributes, 1]]);
    const records = (await capture.logRecords()).filter((record) => record.eventName === DATASTORE_FAILURE_EVENT);
    expect(records).toHaveLength(1);
    expect(records[0]?.spanContext?.spanId).toBe(span?.spanContext().spanId);
    expect(records[0]?.attributes).toEqual(attributes);
    expect(JSON.stringify([span?.events, span?.status, records[0]?.body])).not.toContain(SECRET);
  });

  it("puts no name and no id of a catalog into the telemetry", async () => {
    await check(VALID);
    await check(BROKEN);
    const text = JSON.stringify({
      spans: (await capture.spans()).map((span) => ({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })),
      records: (await capture.logRecords()).map((record) => ({ body: record.body, attributes: record.attributes })),
      points: await capture.metricPoints(),
    });
    expect(text).toContain(METHOD);
    expect(text).not.toContain(SECRET);
  });
});

describe("the telemetry of an operation of an open datastore", () => {
  it("gives an answer with the outcome refused a WARN record in the trace, and no error status", async () => {
    const { operation } = datastoreTelemetry("memory", () => false);
    const answer = await operation("change", async () => "answer", () => ({ outcome: "refused", spanAttributes: { [DATASTORE_ATTRIBUTES.refusals]: 2 } }));
    expect(answer).toBe("answer");
    const [span] = await ownSpans();
    const attributes = { [DATASTORE_ATTRIBUTES.system]: "memory", [DATASTORE_ATTRIBUTES.operation]: "change", [DATASTORE_ATTRIBUTES.outcome]: "refused", [DATASTORE_ATTRIBUTES.refusals]: 2 };
    expect([span?.name, span?.status.code, span?.attributes]).toEqual(["datastore.change", SpanStatusCode.UNSET, attributes]);
    const records = await capture.logRecords();
    expect(records.map(({ eventName, severityNumber, body, attributes: own }) => [eventName, severityNumber, body, own])).toEqual([
      [DATASTORE_REFUSAL_EVENT, SeverityNumber.WARN, "The operation change of the datastore was refused", attributes],
    ]);
    expect(records[0]?.spanContext?.spanId).toBe(span?.spanContext().spanId);
  });
});

describe("the telemetry of datastore.catalog.fromRows", () => {
  const FROM = "datastore.catalog.fromRows";
  const call = (rows: unknown) => new Client({ transport: new LocalTransport({ registry }) }).call(pathToMethod(FROM.split(".")), { workspace: SECRET, rows });

  it("gives a span with the counts of the catalog, or with the problems, and no name", async () => {
    const table = { id: "tbl-plants0000", cells: { name: SECRET, title: SECRET, kind: "table", stored: SECRET, by: SECRET, at: SECRET } };
    await call({ "catalog-tables": [table] });
    await call({ "catalog-tables": [table, table] });
    const spans = await ownSpans();
    expect(spans.map(({ name, attributes }) => [name, attributes[DATASTORE_ATTRIBUTES.outcome], attributes[DATASTORE_ATTRIBUTES.tables], attributes[DATASTORE_ATTRIBUTES.problemCodes]])).toEqual([
      [FROM, "ok", 1, undefined],
      [FROM, "problems", undefined, ["BROKEN_RULE"]],
    ]);
    expect(spans[1]?.status.code).toBe(SpanStatusCode.UNSET);
    expect(JSON.stringify(spans.map(({ attributes, events }) => [attributes, events]))).not.toContain(SECRET);
  });
});

describe("the telemetry of the move of the schema documents", () => {
  const FROM = "datastore.catalog.fromSchemas";
  const TO = "datastore.catalog.toSchemas";
  const document = { kind: "table-schema", table: SECRET, title: SECRET, workspace: SECRET, fields: [{ name: SECRET, type: "text" }, { name: "to", type: "ref", table: SECRET, onDelete: "refuse" }], by: SECRET, at: SECRET };
  const call = (method: string, input: unknown) => new Client({ transport: new LocalTransport({ registry }) }).call(pathToMethod(method.split(".")), input);
  const countsOf = (documents: number, tables: number, columns: number, links: number, codes: readonly string[]) => ({
    [DATASTORE_ATTRIBUTES.documents]: documents,
    [DATASTORE_ATTRIBUTES.tables]: tables,
    [DATASTORE_ATTRIBUTES.columns]: columns,
    [DATASTORE_ATTRIBUTES.links]: links,
    [DATASTORE_ATTRIBUTES.refusals]: codes.length,
    [DATASTORE_ATTRIBUTES.codes]: [...new Set(codes)],
  });

  it("gives each direction a span with the counts, inside the span of the client, and a duration point", async () => {
    const { catalog } = (await call(FROM, { workspace: SECRET, documents: [document] })) as { catalog: Catalog };
    await call(TO, { catalog });
    const spans = await ownSpans();
    const all = await capture.spans();
    expect(spans.map(({ name }) => name)).toEqual([FROM, TO]);
    for (const span of spans) {
      const parent = all.find(({ name, kind }) => name === span.name && kind === SpanKind.CLIENT);
      expect(span.parentSpanContext?.spanId).toBe(parent?.spanContext().spanId);
      expect(span.attributes).toEqual({ [DATASTORE_ATTRIBUTES.method]: span.name, [DATASTORE_ATTRIBUTES.outcome]: "ok", ...countsOf(1, 1, 2, 1, []) });
    }
    expect((await durations()).map(({ attributes, count }) => [attributes, count])).toEqual([FROM, TO].map((method) => [{ [DATASTORE_ATTRIBUTES.method]: method, [DATASTORE_ATTRIBUTES.outcome]: "ok" }, 1]));
    expect(await capture.logRecords()).toEqual([]);
  });

  it("changes the names of a formula with coeval: one span for each formula, inside the span of the move, with no name", async () => {
    const fields = [{ name: SECRET, type: "number" }, { name: "twice", type: "formula", result: "number", program: { tag: "ref", path: [SECRET] } }];
    const { catalog } = (await call(FROM, { workspace: SECRET, documents: [{ ...document, fields }] })) as { catalog: Catalog };
    await call(TO, { catalog });
    const all = await capture.spans();
    const own = await ownSpans();
    const spellings = all.filter(({ name }) => name.startsWith("coeval.query."));
    expect(spellings.map(({ name, parentSpanContext }) => [name, own.find((span) => span.spanContext().spanId === parentSpanContext?.spanId)?.name])).toEqual([
      ["coeval.query.bind_program", FROM],
      ["coeval.query.name_program", TO],
    ]);
    expect(JSON.stringify(spellings.map(({ attributes }) => attributes))).not.toContain(SECRET);
  });

  it("gives a refused move the outcome refused, no error, and one WARN record in the trace with the codes", async () => {
    await call(FROM, { workspace: SECRET, documents: [{ ...document, [SECRET]: 1, more: 2 }] });
    const [span] = await ownSpans();
    const point = { [DATASTORE_ATTRIBUTES.method]: FROM, [DATASTORE_ATTRIBUTES.outcome]: "refused" };
    const attributes = { ...point, ...countsOf(1, 0, 0, 0, ["UNKNOWN_FIELD", "UNKNOWN_FIELD"]) };
    expect(span?.attributes).toEqual(attributes);
    expect(span?.status.code).not.toBe(SpanStatusCode.ERROR);
    expect((await durations()).map((one) => one.attributes)).toEqual([point]);
    const records = await capture.logRecords();
    expect(records.map(({ eventName, severityNumber, body }) => [eventName, severityNumber, body])).toEqual([[DATASTORE_REFUSAL_EVENT, SeverityNumber.WARN, `The procedure ${FROM} was refused`]]);
    expect(records[0]?.attributes).toEqual(attributes);
    expect(records[0]?.spanContext?.spanId).toBe(span?.spanContext().spanId);
  });

  it("puts no name of a document into the telemetry", async () => {
    const { catalog } = (await call(FROM, { workspace: SECRET, documents: [document] })) as { catalog: Catalog };
    await call(FROM, { workspace: "other", documents: [document, { ...document, [SECRET]: SECRET }] });
    await call(TO, { catalog: { ...catalog, tables: catalog.tables.map((table) => ({ ...table, name: `${SECRET}2` })) } });
    const telemetry = JSON.stringify([(await capture.spans()).map(({ name, attributes, events, status }) => ({ name, attributes, events, status })), (await capture.logRecords()).map(({ body, attributes }) => ({ body, attributes })), await capture.metricPoints()]);
    expect(telemetry).toContain("OTHER_WORKSPACE");
    expect(telemetry).toContain("NO_PLACE");
    expect(telemetry).not.toContain(SECRET);
  });
});
