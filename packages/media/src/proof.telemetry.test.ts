/** The telemetry of the first step of a store with `proof: "bytes"`: one span, and a log record for a document that it cannot read. */

import { blobStore, memoryBytes } from "@mark1russell7/backup";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { afterAll, afterEach, beforeAll, expect, it } from "vitest";
import { mediaStore } from "./store.js";
import { MEDIA_ATTRIBUTES, MEDIA_FAILURE_EVENT } from "./telemetry.js";

const capture = captureTelemetry();
let unregister: () => void = () => undefined;

beforeAll(() => {
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  unregister = capture.register();
});
afterEach(() => capture.reset());
afterAll(async () => {
  unregister();
  await capture.shutdown();
  context.disable();
});

it("has one span for each store, and no failure", async () => {
  const store = mediaStore(blobStore(memoryBytes()), { proof: "bytes" });
  await Promise.all([store.open("a"), store.open("b")]);
  await store.sweep(0);
  expect((await capture.spans()).map(({ name, attributes }) => [name, attributes])).toEqual(
    ["media.proof", "media.proof.sweep"].map((name) => [name, { [MEDIA_ATTRIBUTES.method]: name, [MEDIA_ATTRIBUTES.outcome]: "ok" }]),
  );
  expect(await capture.logRecords()).toEqual([]);
});

it.each(["media.proof", "media.proof.sweep"])("has the code of a document that %s cannot read, and not its name", async (step) => {
  const blobs = blobStore(memoryBytes());
  const store = mediaStore(blobs, { proof: "bytes" });
  if (step === "media.proof.sweep") {
    await store.open("other");
    await blobs.refs.put("media/proved/file/owner", new Uint8Array(0));
  }
  await blobs.refs.put("media/docs/secret9c4e", new TextEncoder().encode("{"));
  if (step === "media.proof") expect(await store.open("other")).toBeUndefined();
  else expect(await store.sweep(0)).toEqual({ uploads: 0, parts: 0, stamped: 0 });
  const span = (await capture.spans()).at(-1);
  expect(span).toMatchObject({ name: step, status: { code: SpanStatusCode.ERROR }, attributes: { [MEDIA_ATTRIBUTES.errorType]: "DAMAGED" } });
  const records = await capture.logRecords();
  expect(records).toMatchObject([{ eventName: MEDIA_FAILURE_EVENT, severityText: "ERROR", spanContext: { traceId: span!.spanContext().traceId } }]);
  const text = JSON.stringify([span!.attributes, span!.events, span!.status, records.map(({ body, attributes }) => [body, attributes])]);
  expect(text).not.toContain("9c4e");
});
