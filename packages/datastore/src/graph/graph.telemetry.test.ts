/**
 * The telemetry of the method `path`, with `captureTelemetry` of rigor-testkit. A path is an operation, and its call to the store is a CLIENT span.
 * A question with too many paths is a refusal, not an error. No signal holds a stored name, an id or a value of a row.
 */

import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, SpanKind, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { CONTRACT_CATALOG, row } from "../testing/fixtures.js";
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
