/**
 * The telemetry of the method `path` and of the calls of a graph container, with `captureTelemetry` of rigor-testkit. A path is an operation, and its call to the store is a CLIENT span.
 * A question with too many paths is a refusal, not an error. No signal holds a stored name, an id or a value of a row.
 */

import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, SpanKind, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { CONTRACT_CATALOG, row } from "../testing/fixtures.js";
import { openDatastore } from "../contract/index.js";
import { GRAPH_CATALOG } from "../testing/graph-proofs.js";
import { DATASTORE_ATTRIBUTES, DATASTORE_SCOPE } from "../telemetry.js";
import { graphAdapter, sqliteGraph } from "./index.js";

/** A value of a row that must not go into the telemetry. */
const VALUE = "value5e2b";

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

describe("a path of the graph adapter", () => {
  it("is an operation with one CLIENT span of the store, and a question with too many paths has the outcome refused", async () => {
    const adapter = await graphAdapter({ catalog: CONTRACT_CATALOG, store: sqliteGraph() });
    await adapter.write([
      { type: "set", collection: "s-people", id: VALUE, row: row(VALUE, { name: VALUE }) },
      { type: "set", collection: "s-tasks", id: "t1", row: row("t1", { owner: VALUE }) },
    ]);
    const steps = [{ link: "lnk-owned00000", toward: "right" }] as const;
    expect(await adapter.path({ from: [VALUE], steps })).toHaveLength(1);
    await expect(adapter.path({ steps }, { maxPaths: 0 })).rejects.toMatchObject({ code: "TOO_MANY_ROWS" });
    await adapter.close();

    const spans = (await capture.spans()).filter((span) => span.instrumentationScope.name === DATASTORE_SCOPE);
    const found = spans.map(({ kind, name, attributes }) => [kind, name, attributes[DATASTORE_ATTRIBUTES.system], attributes[DATASTORE_ATTRIBUTES.outcome]]);
    const client = [SpanKind.CLIENT, "path", "sqlite", undefined];
    expect(found).toEqual([client, [SpanKind.INTERNAL, "datastore.path", "sqlite", "ok"], client, [SpanKind.INTERNAL, "datastore.path", "sqlite", "refused"]]);
    expect(spans[0]!.parentSpanContext?.spanId).toBe(spans[1]!.spanContext().spanId);
    expect(spans.every((span) => span.status.code !== SpanStatusCode.ERROR)).toBe(true);
    const records = await capture.logRecords();
    expect(records.map(({ severityText }) => severityText)).toEqual(["WARN"]);
    const text = JSON.stringify([spans.map(({ name, attributes, events }) => ({ name, attributes, events })), records]);
    expect(text).not.toContain(VALUE);
    expect(text).not.toContain("s-people");
    expect(text).not.toContain("lnk-owned00000");
  });
});

describe("the calls of a graph container", () => {
  it("are operations with one CLIENT span of the store and the id of the container. A refused write has no span of the store", async () => {
    const store = openDatastore({ catalog: GRAPH_CATALOG, adapter: await graphAdapter({ catalog: GRAPH_CATALOG, store: sqliteGraph() }) });
    const persons = store.graph("family").nodes("person");
    await persons.set(VALUE, { s_name: VALUE });
    await expect(persons.set("b", { s_name: 1 })).rejects.toMatchObject({ code: "BAD_ROWS" });
    expect(await persons.list()).toHaveLength(1);
    expect(await persons.delete(VALUE)).toBe(true);
    expect(await persons.delete(VALUE)).toBe(false);
    await store.close();

    const spans = (await capture.spans()).filter((span) => span.instrumentationScope.name === DATASTORE_SCOPE);
    const ofStore = spans.filter(({ kind }) => kind === SpanKind.CLIENT);
    expect(ofStore.map(({ name, attributes }) => [name, attributes[DATASTORE_ATTRIBUTES.table]])).toEqual(["graph.set", "graph.list", "graph.delete", "graph.delete"].map((name) => [expect.stringContaining(name), "ctr-family0000"]));
    const writes = spans.filter(({ name }) => name === "datastore.write");
    expect(writes.map(({ attributes }) => [attributes[DATASTORE_ATTRIBUTES.outcome], attributes[DATASTORE_ATTRIBUTES.rows]])).toEqual([["ok", 1], ["refused", undefined], ["ok", 1], ["ok", 0]]);
    expect(spans.every((span) => span.status.code !== SpanStatusCode.ERROR)).toBe(true);
    const records = await capture.logRecords();
    expect(records.map(({ severityText }) => severityText)).toEqual(["WARN"]);
    const text = JSON.stringify([spans.map(({ name, attributes, events }) => ({ name, attributes, events })), records]);
    for (const secret of [VALUE, "s-family", "s_name", "person"]) expect(text).not.toContain(secret);
  });
});
