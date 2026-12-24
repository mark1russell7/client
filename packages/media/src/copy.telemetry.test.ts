/** The telemetry of the second copy: one span and one point for each step, and a log record for a lost blob, with no id or name. */

import { blobStore, memoryBytes } from "@mark1russell7/backup";
import { sha256Hex } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, SpanStatusCode, trace } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { afterAll, afterEach, beforeAll, expect, it } from "vitest";
import { COPY_BROKEN, repairMedia, runMediaCopy, verifyMedia } from "./copy.js";
import { mediaStore } from "./store.js";
import { MEDIA_ATTRIBUTES, MEDIA_COPY_DURATION, MEDIA_FAILURE_EVENT, MEDIA_SCOPE } from "./telemetry.js";
import { addMedia } from "./transfer.js";

const BYTES = new TextEncoder().encode("secret9c4e plan of the shelter");
const ID = sha256Hex(BYTES);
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

async function stores() {
  const [first, second] = [blobStore(memoryBytes()), blobStore(memoryBytes())];
  const store = mediaStore(first);
  const { token } = await store.putDocument("shelf9c4e", addMedia({ $media: {}, $data: { file: null } }, { path: "/file", type: "image/png", size: BYTES.length, sha256: ID }));
  await store.putChunk(ID, 0, BYTES, token);
  return { first, second };
}

const spans = async () => (await capture.spans()).filter(({ instrumentationScope }) => instrumentationScope.name === MEDIA_SCOPE);
const { method, outcome, errorType, files, chunks, bytes, problems, copy } = MEDIA_ATTRIBUTES;

/** This function reads the metrics one time, because a read of the capture starts the metrics again. */
async function points(): Promise<unknown[]> {
  const { resourceMetrics } = await capture.metricReader.collect();
  return resourceMetrics.scopeMetrics
    .flatMap(({ metrics }) => metrics)
    .filter(({ descriptor }) => descriptor.name === MEDIA_COPY_DURATION)
    .flatMap(({ dataPoints }) => dataPoints.map(({ attributes }) => attributes));
}

it("has one span and one point for the copy and for the check", async () => {
  const { first, second } = await stores();
  await runMediaCopy(first, second);
  expect((await spans()).map(({ name, attributes }) => [name, attributes])).toEqual([
    ["media.copy", { [method]: "media.copy", [outcome]: "ok", [files]: 1, [chunks]: 1, [bytes]: BYTES.length, [problems]: 0 }],
    ["media.verify", { [method]: "media.verify", [outcome]: "ok", [files]: 1, [chunks]: 2, [problems]: 0 }],
  ]);
  expect(await points()).toEqual([
    { [method]: "media.copy", [outcome]: "ok" },
    { [method]: "media.verify", [outcome]: "ok" },
  ]);
  expect(await capture.logRecords()).toEqual([]);
});

it("has the error of a lost blob in the span, the point and one log record of the trace", async () => {
  const { first, second } = await stores();
  await runMediaCopy(first, second);
  await second.delete(ID);
  await verifyMedia(first, second);
  await repairMedia(first, second, "second");
  // The first two spans are of the round before the loss
  const [verify, repair] = (await spans()).slice(2);
  expect(verify).toMatchObject({ name: "media.verify", status: { code: SpanStatusCode.ERROR }, attributes: { [errorType]: COPY_BROKEN, [problems]: 1 } });
  expect(repair).toMatchObject({ name: "media.repair", status: { code: SpanStatusCode.UNSET }, attributes: { [copy]: "second", [files]: 1 } });
  const records = await capture.logRecords();
  expect(records).toMatchObject([{ eventName: MEDIA_FAILURE_EVENT, severityText: "ERROR", spanContext: { traceId: verify!.spanContext().traceId, spanId: verify!.spanContext().spanId } }]);
  const text = JSON.stringify([[verify, repair].map((span) => [span!.attributes, span!.events, span!.status]), records.map(({ body, attributes }) => [body, attributes]), await points()]);
  for (const secret of ["9c4e", ID]) expect(text).not.toContain(secret);
});

it("takes a stop of the caller for no failure, and the end of a time limit for a failure", async () => {
  const { first, second } = await stores();
  await expect(verifyMedia(first, second, { signal: AbortSignal.abort() })).rejects.toThrow();
  await expect(verifyMedia(first, second, { signal: AbortSignal.abort(new DOMException("late", "TimeoutError")) })).rejects.toThrow("late");
  expect((await spans()).map(({ attributes }) => attributes)).toEqual([
    { [method]: "media.verify", [outcome]: "stopped" },
    { [method]: "media.verify", [outcome]: "error", [errorType]: "TimeoutError" },
  ]);
  expect(await capture.logRecords()).toHaveLength(1);
  expect(trace.getActiveSpan()).toBeUndefined();
});
