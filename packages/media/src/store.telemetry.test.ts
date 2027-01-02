/** The telemetry of the store: one span and one point for each `has`, drop and sweep, and a log record for an error, with no id. */

import { fakeWallClock } from "@mark1russell7/algebra/clock";
import { blobStore, memoryBytes, type ByteStore } from "@mark1russell7/backup";
import { sha256Hex } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, SpanStatusCode, trace } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { afterAll, afterEach, beforeAll, expect, it } from "vitest";
import { mediaStore } from "./store.js";
import { MEDIA_ATTRIBUTES, MEDIA_DURATION, MEDIA_FAILURE_EVENT, MEDIA_SCOPE } from "./telemetry.js";
import { addMedia } from "./transfer.js";

const BYTES = new TextEncoder().encode("plan of the shelter, floor 2");
const ID = sha256Hex(BYTES);
const SECOND = sha256Hex(BYTES.subarray(10, 20));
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

const { method, outcome, code, chunks, errorType } = MEDIA_ATTRIBUTES;
const spans = async () => (await capture.spans()).filter(({ instrumentationScope }) => instrumentationScope.name === MEDIA_SCOPE);

/** This function reads the metrics one time, because a read of the capture starts the metrics again. */
async function points(): Promise<unknown[]> {
  const { resourceMetrics } = await capture.metricReader.collect();
  return resourceMetrics.scopeMetrics
    .flatMap(({ metrics }) => metrics)
    .filter(({ descriptor }) => descriptor.name === MEDIA_DURATION)
    .flatMap(({ dataPoints }) => dataPoints.map(({ attributes }) => attributes));
}

it("has one span and one point for each answer, and a file that is not complete is no failure", async () => {
  const source = memoryBytes();
  const store = mediaStore(blobStore(source), { chunkBytes: 10 });
  const { token } = await store.putDocument("shelf", addMedia({ $media: {}, $data: { file: null } }, { path: "/file", type: "image/png", size: BYTES.length, sha256: ID }));
  await store.putChunk(ID, 0, BYTES, token);

  const host = trace.getTracer("host").startSpan("host.check");
  expect(await context.with(trace.setSpan(context.active(), host), () => store.has(ID))).toBe(true);
  host.end();
  expect(await store.has("0".repeat(64))).toBe(false);
  await source.delete(`blobs/${SECOND.slice(0, 2)}/${SECOND}`);
  expect(await store.has(ID)).toBe(false);

  const found = await spans();
  expect(found.map(({ name, attributes, status }) => [name, attributes, status.code])).toEqual([
    ["media.has", { [method]: "media.has", [outcome]: "ok", [chunks]: 3 }, SpanStatusCode.UNSET],
    ["media.has", { [method]: "media.has", [outcome]: "refused", [code]: "NO_FILE", [chunks]: 0 }, SpanStatusCode.UNSET],
    ["media.has", { [method]: "media.has", [outcome]: "refused", [code]: "NOT_COMPLETE", [chunks]: 1 }, SpanStatusCode.UNSET],
  ]);
  expect(found[0]!.parentSpanContext?.spanId).toBe(host.spanContext().spanId);
  expect(await points()).toEqual([
    { [method]: "media.has", [outcome]: "ok" },
    { [method]: "media.has", [outcome]: "refused", [code]: "NO_FILE" },
    { [method]: "media.has", [outcome]: "refused", [code]: "NOT_COMPLETE" },
  ]);
  expect(await capture.logRecords()).toEqual([]);
});

it("has the counts of a drop and of a sweep in their spans, and a drop with a wrong token is a refusal", async () => {
  const blobs = blobStore(memoryBytes());
  const clock = fakeWallClock(1_700_000_000_000);
  const store = mediaStore(blobs, { clock });
  const document = addMedia({ $media: {}, $data: { file: null } }, { path: "/file", type: "image/png", size: BYTES.length, sha256: ID });
  const open = async (name: string) => {
    const { token } = await store.putDocument(name, document);
    await store.putChunk(ID, 0, BYTES.subarray(0, 5), token);
    await store.putChunk(ID, 10, BYTES.subarray(10, 15), token);
    return token!;
  };
  const token = await open("first9c4e");
  await expect(store.dropDocument("first9c4e", "w".repeat(32))).rejects.toMatchObject({ code: "NOT_OWNER" });
  await store.dropDocument("first9c4e", token);
  await open("second9c4e");
  await blobs.refs.put(`media/owned/${ID}/${"a".repeat(64)}/upload`, new TextEncoder().encode("{"));
  clock.advance(1000);
  await store.sweep(0);

  const { uploads, parts, damaged } = MEDIA_ATTRIBUTES;
  const found = await spans();
  expect(found.map(({ name, attributes, status }) => [name, attributes, status.code])).toEqual([
    ["media.drop", { [method]: "media.drop", [outcome]: "refused", [code]: "NOT_OWNER" }, SpanStatusCode.UNSET],
    ["media.drop", { [method]: "media.drop", [outcome]: "ok", [uploads]: 1, [parts]: 2 }, SpanStatusCode.UNSET],
    ["media.sweep", { [method]: "media.sweep", [outcome]: "ok", [uploads]: 1, [parts]: 2, [damaged]: 1 }, SpanStatusCode.UNSET],
  ]);
  const seen = await points();
  expect(seen).toEqual([
    { [method]: "media.drop", [outcome]: "refused", [code]: "NOT_OWNER" },
    { [method]: "media.drop", [outcome]: "ok" },
    { [method]: "media.sweep", [outcome]: "ok" },
  ]);
  const text = JSON.stringify([found.map(({ attributes, events }) => [attributes, events]), seen]);
  for (const secret of [ID, token, "9c4e"]) expect(text).not.toContain(secret);
});

it("has the error of the byte store in the span, the point and one log record of the trace, with no id", async () => {
  const down: ByteStore = { ...memoryBytes(), get: () => Promise.reject(new TypeError(`No disk for ${ID}`)) };
  await expect(mediaStore(blobStore(down)).has(ID)).rejects.toThrow("No disk");
  const [span] = await spans();
  expect(span).toMatchObject({ name: "media.has", status: { code: SpanStatusCode.ERROR }, attributes: { [outcome]: "error", [errorType]: "TypeError" } });
  const records = await capture.logRecords();
  expect(records).toMatchObject([{ eventName: MEDIA_FAILURE_EVENT, severityText: "ERROR", spanContext: { traceId: span!.spanContext().traceId, spanId: span!.spanContext().spanId } }]);
  const seen = await points();
  expect(seen).toEqual([{ [method]: "media.has", [outcome]: "error", [errorType]: "TypeError" }]);
  expect(JSON.stringify([span!.attributes, span!.events, span!.status, records.map(({ body, attributes }) => [body, attributes]), seen])).not.toContain(ID);
});
