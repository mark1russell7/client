/** The time limit of each call in a complete upload: the upload goes on after a lost call, and the telemetry tells of it. */

import { blobStore, memoryBytes } from "@mark1russell7/backup";
import { fakeClock } from "@mark1russell7/algebra/clock";
import { sha256Hex } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { afterAll, afterEach, beforeAll, expect, it } from "vitest";
import { CALL_LIMIT_MS, createCallLimit } from "./call-limit.js";
import { createMediaModule } from "./module.js";
import { mediaStore } from "./store.js";
import { MEDIA_ATTRIBUTES, MEDIA_TIMEOUT_EVENT, MEDIA_UPLOAD_TIMEOUTS } from "./telemetry.js";
import { addMedia } from "./transfer.js";
import { uploadMedia, type MediaCall } from "./upload.js";

const BYTES = new TextEncoder().encode("secret9c4e plan of the shelter");
const ID = sha256Hex(BYTES);
const DOCUMENT = addMedia({ $media: {}, $data: { file: null } }, { path: "/file", type: "image/png", size: BYTES.length, sha256: ID });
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

async function timeoutPoints() {
  const { resourceMetrics } = await capture.metricReader.collect();
  const found = resourceMetrics.scopeMetrics.flatMap(({ metrics }) => metrics).filter(({ descriptor }) => descriptor.name === MEDIA_UPLOAD_TIMEOUTS);
  return found.flatMap(({ dataPoints }) => dataPoints.map(({ attributes, value }) => ({ attributes, value })));
}

it("an upload goes on after a chunk with no answer, and the point and the log record of it are in the trace of the upload", async () => {
  const registry = createRegistry(createMediaModule({ store: mediaStore(blobStore(memoryBytes())) }));
  const clock = fakeClock();
  const limited = createCallLimit({ clock });
  const sent: string[] = [];
  const call: MediaCall = (path, input) =>
    limited(path, async () => {
      sent.push(path.join("."));
      // The first chunk gets no answer and no error, as on a phone that changes its network
      if (sent.filter((name) => name === "media.chunk").length === 1 && path[1] === "chunk") return new Promise(() => undefined);
      return outputValue(await invokePath([...path], input, { registry }), [...path]);
    });
  let done = false;
  const upload = uploadMedia(call, { name: "shelf9c4e", document: DOCUMENT, bytesOf: (_id, { start, end }) => BYTES.slice(start, end), clock }).finally(() => (done = true));
  for (let turn = 0; turn < 200 && !done; turn += 1) {
    await new Promise((resolve) => setImmediate(resolve));
    if (sent.includes("media.chunk")) await clock.advance(1000);
  }
  expect(done).toBe(true);
  expect(await upload).toMatchObject({ sentBytes: BYTES.length, retries: 1 });
  expect(sent).toEqual(["media.put", "media.status", "media.chunk", "media.status", "media.chunk"]);

  const method = { [MEDIA_ATTRIBUTES.method]: "media.chunk" };
  expect(await timeoutPoints()).toEqual([{ attributes: method, value: 1 }]);
  const records = (await capture.logRecords()).filter(({ eventName }) => eventName === MEDIA_TIMEOUT_EVENT);
  expect(records.map(({ attributes, severityText }) => ({ attributes, severityText }))).toEqual([
    { attributes: { ...method, [MEDIA_ATTRIBUTES.errorType]: "timeout", [MEDIA_ATTRIBUTES.limitMs]: CALL_LIMIT_MS }, severityText: "WARN" },
  ]);
  const span = (await capture.spans()).find(({ name }) => name === "media.upload");
  expect(span).toBeDefined();
  expect(records[0]!.spanContext?.traceId).toBe(span!.spanContext().traceId);
  expect(records[0]!.spanContext?.spanId).toBe(span!.spanContext().spanId);
  const text = JSON.stringify(records.map(({ body, attributes }) => ({ body, attributes })));
  for (const secret of ["9c4e", ID]) expect(text).not.toContain(secret);
});

it("a path that is no procedure of an upload makes no new series", async () => {
  const clock = fakeClock();
  const late = createCallLimit({ clock })(["files", "person9c4e"], () => new Promise(() => undefined)).catch((error: unknown) => error);
  await clock.advance(10 * 60_000);
  expect(await late).toMatchObject({ retryable: true });
  expect(await timeoutPoints()).toEqual([{ attributes: { [MEDIA_ATTRIBUTES.method]: "_OTHER" }, value: 1 }]);
  expect(JSON.stringify((await capture.logRecords()).map(({ body, attributes }) => ({ body, attributes })))).not.toContain("9c4e");
});
