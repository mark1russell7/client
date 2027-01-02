/** The telemetry of the uploads of a client: one span, one point and the count of the bytes, with no name, id or token. */

import { blobStore, memoryBytes } from "@mark1russell7/backup";
import { sha256Hex } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, SpanStatusCode, trace } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { IDBFactory } from "fake-indexeddb";
import { afterAll, afterEach, beforeAll, expect, it } from "vitest";
import { createOwnerToken } from "./media-store.js";
import { createMediaModule } from "./module.js";
import { indexedDbUploadJournal, memoryUploadJournal, resumeUploads, uploadKept, type OpenMediaUpload } from "./resume.js";
import { mediaStore } from "./store.js";
import { MEDIA_ATTRIBUTES, MEDIA_FAILURE_EVENT, MEDIA_JOURNAL_EVENT, MEDIA_SCOPE, MEDIA_UPLOAD_BYTES, MEDIA_UPLOAD_DURATION } from "./telemetry.js";
import { addMedia } from "./transfer.js";
import { uploadMedia, type MediaCall } from "./upload.js";

const BYTES = new TextEncoder().encode("secret9c4e plan of the shelter");
const ID = sha256Hex(BYTES);
const TOKEN = createOwnerToken();
const DOCUMENT = addMedia({ $media: {}, $data: { file: null } }, { path: "/file", type: "image/png", size: BYTES.length, sha256: ID });
const FILES = [{ id: ID, source: new Blob([BYTES]) }];
const OPEN: OpenMediaUpload = { name: "shelf9c4e", token: TOKEN, document: DOCUMENT, files: FILES, stored: true, at: Date.now() };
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

function host(): MediaCall {
  const registry = createRegistry(createMediaModule({ store: mediaStore(blobStore(memoryBytes())) }));
  return async (path, input) => outputValue(await invokePath([...path], input, { registry }), [...path]);
}

const uploads = async () => (await capture.spans()).filter(({ instrumentationScope, name }) => instrumentationScope.name === MEDIA_SCOPE && name === "media.upload");

/** This function reads the metrics one time, because a read of the capture starts the metrics again. It gives the attributes of the points of each metric. */
async function readPoints(): Promise<(name: string) => unknown[]> {
  const { resourceMetrics } = await capture.metricReader.collect();
  const found = resourceMetrics.scopeMetrics.flatMap(({ metrics }) => metrics);
  return (name) => found.filter(({ descriptor }) => descriptor.name === name).flatMap(({ dataPoints }) => dataPoints.map(({ attributes }) => attributes));
}

/** Each text of the telemetry, for the check that no private value is in it. */
async function everyText(points: (name: string) => unknown[]): Promise<string> {
  const spans = (await uploads()).map(({ attributes, events, status }) => ({ attributes, events, status }));
  const records = (await capture.logRecords()).map(({ body, attributes }) => ({ body, attributes }));
  return JSON.stringify([spans, records, points(MEDIA_UPLOAD_DURATION), points(MEDIA_UPLOAD_BYTES)]);
}

const base = (start: string) => ({ [MEDIA_ATTRIBUTES.method]: "media.upload", [MEDIA_ATTRIBUTES.uploadStart]: start });

it("has one span and one point for a new upload and for an upload that goes on", async () => {
  const call = host();
  const journal = memoryUploadJournal();
  await uploadKept(call, { journal, name: OPEN.name, document: DOCUMENT, files: FILES, token: TOKEN });
  await journal.put(OPEN);
  await resumeUploads(call, { journal });
  const ok = { [MEDIA_ATTRIBUTES.outcome]: "ok" };
  expect((await uploads()).map(({ attributes }) => attributes)).toEqual([
    { ...base("put"), ...ok, [MEDIA_ATTRIBUTES.bytes]: BYTES.length, [MEDIA_ATTRIBUTES.uploadRetries]: 0 },
    { ...base("status"), ...ok, [MEDIA_ATTRIBUTES.bytes]: 0, [MEDIA_ATTRIBUTES.uploadRetries]: 0 },
  ]);
  const points = await readPoints();
  expect(points(MEDIA_UPLOAD_DURATION)).toEqual([
    { ...base("put"), ...ok },
    { ...base("status"), ...ok },
  ]);
  expect(points(MEDIA_UPLOAD_BYTES)).toEqual([base("put")]);
  const text = await everyText(points);
  for (const secret of ["9c4e", ID, TOKEN]) expect(text).not.toContain(secret);
});

it("has the error of a failed upload in the span, the point and one log record of the trace", async () => {
  const journal = memoryUploadJournal();
  await journal.put(OPEN);
  const down: MediaCall = () => Promise.reject(Object.assign(new Error("secret9c4e"), { code: "UNAUTHORIZED" }));
  expect(await resumeUploads(down, { journal })).toMatchObject([{ state: "open" }]);
  const [span] = await uploads();
  expect([span?.status.code, span?.attributes[MEDIA_ATTRIBUTES.errorType]]).toEqual([SpanStatusCode.ERROR, "UNAUTHORIZED"]);
  const points = await readPoints();
  expect(points(MEDIA_UPLOAD_DURATION)).toEqual([{ ...base("status"), [MEDIA_ATTRIBUTES.outcome]: "error", [MEDIA_ATTRIBUTES.errorType]: "UNAUTHORIZED" }]);
  const records = (await capture.logRecords()).filter(({ eventName }) => eventName === MEDIA_FAILURE_EVENT);
  expect(records.map(({ spanContext }) => spanContext?.traceId)).toEqual([span?.spanContext().traceId]);
  expect(await everyText(points)).not.toContain("9c4e");
});

it("has the bytes and the new tries of a failed upload, and no series for a code that no package has", async () => {
  const call = host();
  let chunks = 0;
  const failing: MediaCall = async (path, input) => {
    if (path[1] === "chunk" && (chunks += 1) === 2) throw new Error("cut");
    if (chunks === 3) throw Object.assign(new Error("no"), { code: "text-of-a-caller", retryable: false });
    return call(path, input);
  };
  const failed = uploadMedia(failing, { name: OPEN.name, document: DOCUMENT, bytesOf: (_, { start, end }) => BYTES.subarray(start, end), chunkBytes: 10, backoff: { base: 0 } });
  await expect(failed).rejects.toMatchObject({ code: "text-of-a-caller" });
  const [span] = await uploads();
  expect(span?.attributes).toEqual({
    ...base("put"),
    [MEDIA_ATTRIBUTES.outcome]: "error",
    [MEDIA_ATTRIBUTES.errorType]: "text-of-a-caller",
    [MEDIA_ATTRIBUTES.bytes]: 10,
    [MEDIA_ATTRIBUTES.uploadRetries]: 1,
  });
  expect((await readPoints())(MEDIA_UPLOAD_DURATION)).toEqual([{ ...base("put"), [MEDIA_ATTRIBUTES.outcome]: "error", [MEDIA_ATTRIBUTES.errorType]: "_OTHER" }]);
});

it("has one log record with the count of the records that a journal could not read", async () => {
  const journal = indexedDbUploadJournal({ indexedDB: new IDBFactory() });
  for (const name of ["one9c4e", "two9c4e"]) await journal.put({ ...OPEN, name, at: "now" } as unknown as OpenMediaUpload);
  await journal.list();
  await journal.list();
  const records = (await capture.logRecords()).filter(({ eventName }) => eventName === MEDIA_JOURNAL_EVENT);
  expect(records.map(({ attributes }) => attributes)).toEqual([{ [MEDIA_ATTRIBUTES.journalStep]: "list", [MEDIA_ATTRIBUTES.errorType]: "UNREADABLE", [MEDIA_ATTRIBUTES.damaged]: 2 }]);
  expect(await everyText(await readPoints())).not.toContain("9c4e");
});

it("has no error for a stop", async () => {
  const journal = memoryUploadJournal();
  await journal.put(OPEN);
  const stop = new AbortController();
  const call: MediaCall = () => {
    stop.abort();
    return Promise.reject(new Error("cut"));
  };
  await resumeUploads(call, { journal, signal: stop.signal });
  const [span] = await uploads();
  expect([span?.status.code, span?.attributes[MEDIA_ATTRIBUTES.outcome]]).toEqual([SpanStatusCode.UNSET, "stopped"]);
  expect((await capture.logRecords()).filter(({ eventName }) => eventName === MEDIA_FAILURE_EVENT)).toEqual([]);
});

it("has a log record in the trace of the caller for each failed step of the journal", async () => {
  const full = (): Promise<never> => Promise.reject(new Error("full9c4e"));
  await trace.getTracer("test").startActiveSpan("page", async (parent) => {
    await uploadKept(host(), { journal: { put: full, list: full, remove: full, clear: full }, name: OPEN.name, document: DOCUMENT, files: FILES });
    parent.end();
    const records = (await capture.logRecords()).filter(({ eventName }) => eventName === MEDIA_JOURNAL_EVENT);
    expect(records.map(({ attributes }) => attributes?.[MEDIA_ATTRIBUTES.journalStep])).toEqual(["put", "stored", "remove"]);
    expect(new Set(records.map(({ spanContext }) => spanContext?.traceId))).toEqual(new Set([parent.spanContext().traceId]));
    expect(await everyText(await readPoints())).not.toContain("9c4e");
  });
});
