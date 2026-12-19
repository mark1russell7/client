/** The telemetry of `media.ref.read`: one span and one point for each call, with no id of a document or a file, no path and no byte. */

import { blobStore, memoryBytes } from "@mark1russell7/backup";
import { sha256Hex } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { afterAll, afterEach, beforeAll, expect, it } from "vitest";
import { createMediaModule } from "./module.js";
import { mediaRefValue } from "./reference.js";
import { mediaStore } from "./store.js";
import { MEDIA_ATTRIBUTES, MEDIA_DURATION, MEDIA_FAILURE_EVENT, MEDIA_SCOPE } from "./telemetry.js";
import { addMedia } from "./transfer.js";

const METHOD = "media.ref.read";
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

const spans = async () => (await capture.spans()).filter(({ instrumentationScope }) => instrumentationScope.name === MEDIA_SCOPE);

async function setup(page: () => unknown) {
  const store = mediaStore(blobStore(memoryBytes()));
  const { token } = await store.putDocument("upload9c4e", addMedia({ $media: {}, $data: { file: null } }, { path: "/file", type: "image/png", size: BYTES.length, sha256: ID }));
  await store.putChunk(ID, 0, BYTES, token);
  const registry = createRegistry(createMediaModule({ store, holders: { page } }));
  return async (input: Record<string, unknown>) => outputValue(await invokePath(METHOD.split("."), input, { registry }), METHOD.split("."));
}

it("has the kind of the holder, the outcome, the code of a refusal and the count of the bytes", async () => {
  const read = await setup(() => ({ blocks: { hero9c4e: { props: { image: mediaRefValue(ID) } } } }));
  await capture.reset();
  await read({ kind: "page", holder: "page9c4e", path: "/blocks/hero9c4e/props/image", length: 6 });
  await read({ kind: "page", holder: "page9c4e", path: "/blocks/gone9c4e" });
  await read({ kind: "comment9c4e", holder: "page9c4e", path: "/blocks/hero9c4e/props/image" });
  const found = await spans();
  const base = (holder: string, outcome: string) => ({ [MEDIA_ATTRIBUTES.method]: METHOD, [MEDIA_ATTRIBUTES.holder]: holder, [MEDIA_ATTRIBUTES.outcome]: outcome });
  expect(found.map(({ name, attributes }) => [name, attributes])).toEqual([
    [METHOD, { ...base("page", "ok"), [MEDIA_ATTRIBUTES.bytes]: 6 }],
    [METHOD, { ...base("page", "refused"), [MEDIA_ATTRIBUTES.code]: "NOT_FOUND" }],
    [METHOD, { ...base("_OTHER", "refused"), [MEDIA_ATTRIBUTES.code]: "NOT_FOUND" }],
  ]);
  expect(found.map(({ status }) => status.code)).toEqual([SpanStatusCode.UNSET, SpanStatusCode.UNSET, SpanStatusCode.UNSET]);
  const { resourceMetrics } = await capture.metricReader.collect();
  const points = resourceMetrics.scopeMetrics.flatMap(({ metrics }) => metrics.filter(({ descriptor }) => descriptor.name === MEDIA_DURATION).flatMap(({ dataPoints }) => dataPoints.map(({ attributes }) => attributes)));
  expect(points).toEqual([base("page", "ok"), { ...base("page", "refused"), [MEDIA_ATTRIBUTES.code]: "NOT_FOUND" }, { ...base("_OTHER", "refused"), [MEDIA_ATTRIBUTES.code]: "NOT_FOUND" }]);
  const text = JSON.stringify([found.map(({ attributes, events, status }) => ({ attributes, events, status })), points, (await capture.logRecords()).map(({ body, attributes }) => ({ body, attributes }))]);
  for (const secret of ["9c4e", ID]) expect(text).not.toContain(secret);
});

it("gives an error of a holder to the caller, with the status ERROR and one log record in the trace", async () => {
  const read = await setup(() => Promise.reject(Object.assign(new Error("secret9c4e"), { code: "NO_PAGES" })));
  await capture.reset();
  await expect(read({ kind: "page", holder: "page9c4e", path: "/blocks/hero9c4e/props/image" })).rejects.toThrow();
  const [span] = await spans();
  expect([span?.status.code, span?.attributes[MEDIA_ATTRIBUTES.errorType], span?.attributes[MEDIA_ATTRIBUTES.outcome]]).toEqual([SpanStatusCode.ERROR, "NO_PAGES", "error"]);
  const records = (await capture.logRecords()).filter(({ eventName }) => eventName === MEDIA_FAILURE_EVENT);
  expect(records.map(({ spanContext, severityText }) => [spanContext?.traceId, severityText])).toEqual([[span?.spanContext().traceId, "ERROR"]]);
  expect(JSON.stringify(records.map(({ body, attributes }) => ({ body, attributes })))).not.toContain("9c4e");
});
