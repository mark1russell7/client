/**
 * The telemetry of a datastore on the SQLite adapter, with `captureTelemetry` of rigor-testkit. Each call to the store is a
 * CLIENT span with `db.system.name` `sqlite`. A broken foreign key is a refusal, not an error. No signal holds a stored
 * name or a value of a row.
 */

import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, SpanKind, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { openDatastore } from "../contract/index.js";
import { CONTRACT_CATALOG, row } from "../testing/fixtures.js";
import { DATASTORE_ATTRIBUTES, DATASTORE_SCOPE } from "../telemetry.js";
import { sqliteAdapter } from "./index.js";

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

describe("a datastore on the SQLite adapter", () => {
  it("gives each call to the store a CLIENT span of sqlite, and a broken foreign key the outcome refused", async () => {
    const store = openDatastore({ catalog: CONTRACT_CATALOG, adapter: sqliteAdapter({ catalog: CONTRACT_CATALOG }) });
    await store.collection("people").set("p1", row("p1", { name: VALUE }));
    // The task points to a person that is not there. SQLite finds it at the commit.
    await expect(store.write([{ type: "set", table: "tasks", id: "t1", row: row("t1", { title: VALUE, owner: "nobody" }) }])).rejects.toMatchObject({ code: "BAD_ROWS" });
    await store.close();

    const spans = (await capture.spans()).filter((span) => span.instrumentationScope.name === DATASTORE_SCOPE);
    const writes = spans.filter((span) => span.kind === SpanKind.CLIENT && span.attributes[DATASTORE_ATTRIBUTES.storeOperation] === "write");
    expect(writes.map((span) => span.attributes[DATASTORE_ATTRIBUTES.system])).toEqual(["sqlite", "sqlite"]);
    const refused = spans.filter((span) => span.attributes[DATASTORE_ATTRIBUTES.outcome] === "refused");
    expect(refused.length).toBeGreaterThan(0);
    expect(refused.every((span) => span.status.code !== SpanStatusCode.ERROR)).toBe(true);
    const text = JSON.stringify([spans.map(({ name, attributes, events }) => ({ name, attributes, events })), await capture.logRecords()]);
    expect(text).not.toContain(VALUE);
    expect(text).not.toContain("s-people");
    expect(text).not.toContain("s-tasks");
  });
});
