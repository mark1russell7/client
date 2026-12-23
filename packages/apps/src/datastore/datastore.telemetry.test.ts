/**
 * The telemetry of the store of the apps on a datastore, with `captureTelemetry` of rigor-testkit. Each call of the
 * store is a span `apps.store`, and each operation of the datastore in the call is a child span of it. No signal
 * holds the name, the title or a value of an app.
 */

import { describe, expect, it } from "vitest";
import { SpanStatusCode } from "@opentelemetry/api";
import { DATASTORE_SCOPE } from "@procedures/datastore";
import { appDatastore } from "../../test/app-datastore.js";
import { appWith, titled } from "../../test/apps.js";
import { captureOfFile, textOfSignals } from "../../test/capture.js";
import { testHost } from "../../test/engine.js";
import { APPS_FAILURE_EVENT, APPS_STORE_SPAN } from "../telemetry.js";
import { datastoreAppStore } from "./index.js";

/** A value that must not go into the telemetry. */
const SECRET = "secret-7f3a91";
const APP = appWith(SECRET);

const { capture, appSpans } = captureOfFile();

describe("the telemetry of the store of the apps on a datastore", () => {
  it("puts each operation of the datastore under the span of its call of the store", async () => {
    const host = testHost({ store: datastoreAppStore(appDatastore()) });
    await host.call("save", { manifest: APP });
    await capture.reset();
    expect(await host.call("save", { manifest: titled("Parts", APP), rev: 1 })).toMatchObject({ ok: true, version: 2 });
    expect(await host.call("history", { name: SECRET })).toMatchObject({ ok: true, head: 2 });

    const stores = new Map((await appSpans()).filter(({ name }) => name === APPS_STORE_SPAN).map((span) => [span.spanContext().spanId, span]));
    expect([...stores.values()].map((span) => span.attributes["apps.store.operation"]).sort()).toEqual(["app", "app", "commit", "proposals", "versions"]);
    const spans = await capture.spans();
    const inside = spans.filter((span) => span.instrumentationScope.name === DATASTORE_SCOPE);
    expect(inside.length).toBeGreaterThan(5);
    for (const span of inside) {
      // A span of the datastore is a child of a store span, or of a datastore span under a store span
      let parent = span.parentSpanContext?.spanId;
      while (parent !== undefined && !stores.has(parent)) parent = spans.find((other) => other.spanContext().spanId === parent)?.parentSpanContext?.spanId;
      expect(parent, `the store span above ${span.name}`).toBeDefined();
    }
    // The commit writes one batch of the datastore
    const commit = [...stores.values()].find((span) => span.attributes["apps.store.operation"] === "commit")!;
    expect(inside.filter((span) => span.parentSpanContext?.spanId === commit.spanContext().spanId).map((span) => span.name)).toContain("datastore.write");
    expect(await textOfSignals(capture)).not.toContain(SECRET);
  });

  it("gives the status ERROR and a log record with the trace link when the datastore fails, with no value of the app", async () => {
    const failing = {
      ...appDatastore(),
      collection: () => {
        throw new TypeError(SECRET);
      },
    };
    await expect(testHost({ store: datastoreAppStore(failing) }).call("read", { name: SECRET })).rejects.toMatchObject({ code: "STORE_FAILED" });
    const store = (await appSpans()).find(({ name }) => name === APPS_STORE_SPAN);
    expect([store?.status.code, store?.attributes["error.type"]]).toEqual([SpanStatusCode.ERROR, "TypeError"]);
    const records = await capture.logRecords();
    expect(records.find((record) => record.spanContext?.spanId === store?.spanContext().spanId)?.eventName).toBe(APPS_FAILURE_EVENT);
    expect(await textOfSignals(capture)).not.toContain(SECRET);
  });
});
