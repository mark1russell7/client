/**
 * The telemetry of the store of the pages on a datastore, with `captureTelemetry` of rigor-testkit. Each call of the
 * store is a span `pages.store`, and each operation of the datastore in the call is a child span of it. No span, point
 * or record holds the id, the title or a value of a page.
 */

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { context, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { DATASTORE_SCOPE } from "@procedures/datastore";
import { pageDatastore } from "../../test/page-datastore.js";
import { GARDEN, pageOf, testHost } from "../../test/pages.js";
import { PAGES_ATTRIBUTES, PAGES_FAILURE_EVENT, PAGES_SCOPE, PAGES_STORE_SPAN } from "../telemetry.js";
import { datastorePageStore } from "./index.js";

/** A value that must not go into the telemetry. */
const SECRET = "secret-7f3a91";

/** A page whose id and title hold the secret. */
const page = pageOf(`garden-${SECRET}`, "garden", { ...GARDEN, title: SECRET });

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

/** This function gives a host whose pages are in a datastore with the memory adapter. */
async function datastoreHost() {
  const datastore = await pageDatastore([page]);
  await capture.reset();
  return { datastore, host: testHost({ pages: { store: datastorePageStore(datastore) } }) };
}

/** This function gives the text of each attribute, event, status and log record, for the check of the secret. */
async function signalText(): Promise<string> {
  const spans = await capture.spans();
  const records = await capture.logRecords();
  return JSON.stringify([spans.map((span) => [span.name, span.attributes, span.events, span.status]), records.map((record) => [record.body, record.attributes])]);
}

describe("the telemetry of the store of the pages on a datastore", () => {
  it("puts each operation of the datastore under the span of its call of the store", async () => {
    const { host } = await datastoreHost();
    expect(await host.call("pages.change", { id: page.id, base: 1, changes: [{ op: "title.set", title: `${SECRET} 2` }] }, "ana")).toMatchObject({ ok: true });
    const spans = await capture.spans();
    const stores = new Map(spans.filter((span) => span.instrumentationScope.name === PAGES_SCOPE && span.name === PAGES_STORE_SPAN).map((span) => [span.spanContext().spanId, span]));
    expect([...stores.values()].map((span) => span.attributes[PAGES_ATTRIBUTES.storeOperation])).toEqual(["page", "commit"]);
    const datastoreSpans = spans.filter((span) => span.instrumentationScope.name === DATASTORE_SCOPE);
    expect(datastoreSpans.length).toBeGreaterThan(0);
    for (const span of datastoreSpans) {
      // A span of the datastore is a child of a store span, or of a datastore span under a store span
      let parent = span.parentSpanContext?.spanId;
      while (parent !== undefined && !stores.has(parent)) parent = spans.find((other) => other.spanContext().spanId === parent)?.parentSpanContext?.spanId;
      expect(parent, `the store span above ${span.name}`).toBeDefined();
    }
    // The commit writes one batch of the datastore
    const commit = [...stores.values()].find((span) => span.attributes[PAGES_ATTRIBUTES.storeOperation] === "commit")!;
    expect(datastoreSpans.filter((span) => span.parentSpanContext?.spanId === commit.spanContext().spanId).map((span) => span.name)).toContain("datastore.write");
    expect(await signalText()).not.toContain(SECRET);
  });

  it("gives the status ERROR and a log record with the trace link when the datastore fails, with no value of the page", async () => {
    const { datastore } = await datastoreHost();
    const failing = {
      ...datastore,
      collection: () => {
        throw new TypeError(SECRET);
      },
    };
    const host = testHost({ pages: { store: datastorePageStore(failing) } });
    await expect(host.call("pages.read", { id: page.id }, "ana")).rejects.toMatchObject({ code: "STORE_FAILED" });
    const store = (await capture.spans()).find((span) => span.name === PAGES_STORE_SPAN);
    expect([store?.status.code, store?.attributes[PAGES_ATTRIBUTES.errorType]]).toEqual([SpanStatusCode.ERROR, "TypeError"]);
    const records = await capture.logRecords();
    expect(records.find((record) => record.spanContext?.spanId === store?.spanContext().spanId)?.eventName).toBe(PAGES_FAILURE_EVENT);
    expect(await signalText()).not.toContain(SECRET);
  });
});
