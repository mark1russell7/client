/**
 * The telemetry of the MongoDB adapter, with `captureTelemetry` of rigor-testkit.
 *
 * - A line of a change watcher is a log record of the datastore in the context of the caller, with its level and the class
 *   of its error. The record has no text of the watcher, because that text names the collection. This part needs no server.
 * - On a real server (`MONGO_TEST_URL`), each call to the store is a CLIENT span with `db.system.name` `mongodb`. A broken
 *   unique index is a refusal, not an error. No signal holds a stored name or a value of a row.
 */

import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, SeverityNumber, SpanKind, SpanStatusCode, trace } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { MongoClient } from "mongodb";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { openDatastore } from "../contract/index.js";
import { CONTRACT_CATALOG, row } from "../testing/fixtures.js";
import { DATASTORE_ATTRIBUTES, DATASTORE_SCOPE, DATASTORE_WATCH_EVENT } from "../telemetry.js";
import { mongoAdapter, watchLogger } from "./index.js";

/** A value of a row that must not go into the telemetry. */
const VALUE = "value7c1d";

const url = process.env["MONGO_TEST_URL"];
const live = url !== undefined && url !== "";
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

describe("the logger of a change watcher", () => {
  it("gives each line a log record with its level, the class of its error and the trace of the caller, and no text of the watcher", async () => {
    const tracer = trace.getTracer("test");
    let traceId = "";
    tracer.startActiveSpan("caller", (span) => {
      traceId = span.spanContext().traceId;
      watchLogger().log("warn", "The stream of s-people failed", { collection: "s-people", attempt: 2, error: Object.assign(new Error("lost s-people"), { code: "ChangeStreamHistoryLost" }) });
      span.end();
    });
    const records = (await capture.logRecords()).filter((record) => record.instrumentationScope.name === DATASTORE_SCOPE);
    expect(records).toHaveLength(1);
    const [record] = records;
    expect(record!.eventName).toBe(DATASTORE_WATCH_EVENT);
    expect(record!.severityNumber).toBe(SeverityNumber.WARN);
    expect(record!.attributes).toMatchObject({ [DATASTORE_ATTRIBUTES.system]: "mongodb", [DATASTORE_ATTRIBUTES.errorType]: "ChangeStreamHistoryLost", "procedures.datastore.watch.attempt": 2 });
    expect(record!.spanContext?.traceId).toBe(traceId);
    expect(JSON.stringify([record!.body, record!.attributes])).not.toContain("s-people");
  });
});

describe.runIf(live)("a datastore on the MongoDB adapter", () => {
  it("gives each call to the store a CLIENT span of mongodb, and a broken unique index the outcome refused", async () => {
    const client = await new MongoClient(url!).connect();
    const database = `ds_telemetry_${Date.now().toString(36)}`;
    try {
      const store = openDatastore({ catalog: CONTRACT_CATALOG, adapter: await mongoAdapter({ client, database, catalog: CONTRACT_CATALOG }) });
      await store.collection("people").set("p1", row("p1", { name: VALUE }));
      await store.collection("badges").set("b1", row("b1", { code: VALUE, person: "p1" }));
      // A second badge of the same person breaks the unique index of the link from one to one.
      await expect(store.collection("badges").set("b2", row("b2", { code: VALUE, person: "p1" }))).rejects.toMatchObject({ code: "BAD_ROWS" });
      await store.close();

      const spans = (await capture.spans()).filter((span) => span.instrumentationScope.name === DATASTORE_SCOPE);
      const writes = spans.filter((span) => span.kind === SpanKind.CLIENT && span.attributes[DATASTORE_ATTRIBUTES.storeOperation] === "write");
      expect(writes.map((span) => span.attributes[DATASTORE_ATTRIBUTES.system])).toEqual(["mongodb", "mongodb", "mongodb"]);
      const refused = spans.filter((span) => span.attributes[DATASTORE_ATTRIBUTES.outcome] === "refused");
      expect(refused.length).toBeGreaterThan(0);
      expect(refused.every((span) => span.status.code !== SpanStatusCode.ERROR)).toBe(true);
      const text = JSON.stringify([spans.map(({ name, attributes, events }) => ({ name, attributes, events })), await capture.logRecords()]);
      expect(text).not.toContain(VALUE);
      expect(text).not.toContain("s-people");
      expect(text).not.toContain("s-badges");
    } finally {
      await client.db(database).dropDatabase().catch(() => undefined);
      await client.close();
    }
  });
});
