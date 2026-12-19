/** The telemetry of `datastore.file.*`: one span and one point for each call, with the counts, and with no name, no id and no byte of a file. */

import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { createRegistry, invokePath } from "@procedures/client";
import { afterAll, afterEach, beforeAll, expect, it } from "vitest";
import { cellOf, garden, sourceFile } from "../../test/file-cells.js";
import { createDatastoreModule } from "../module.js";
import { DATASTORE_ATTRIBUTES, DATASTORE_DURATION, DATASTORE_FAILURE_EVENT, DATASTORE_SCOPE } from "../telemetry.js";
import { uploadCellFiles } from "./index.js";

const LIST = "datastore.file.list";
const READ = "datastore.file.read";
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

const fileSpans = async () => (await capture.spans()).filter(({ name, instrumentationScope }) => instrumentationScope.name === DATASTORE_SCOPE && name.startsWith("datastore.file."));

it("has the counts of the files and the bytes, and the code of a refusal", async () => {
  const host = garden();
  const ada = host.as("ada");
  const [name] = await uploadCellFiles(ada, { cell: cellOf("row7f3a"), files: [sourceFile("plan7f3a.txt", "text/plain", "leaf7f3a")] });
  await host.save("row7f3a", [name, "gone7f3a"]);
  await capture.reset();
  await ada(LIST.split("."), cellOf("row7f3a"));
  await ada(READ.split("."), { ...cellOf("row7f3a"), document: name, length: 3 });
  await host.as("ben")(READ.split("."), { ...cellOf("row7f3a"), document: name });
  const spans = await fileSpans();
  const point = (method: string, outcome: string) => ({ [DATASTORE_ATTRIBUTES.method]: method, [DATASTORE_ATTRIBUTES.outcome]: outcome });
  expect(spans.map(({ name: span, attributes }) => [span, attributes])).toEqual([
    [LIST, { ...point(LIST, "ok"), [DATASTORE_ATTRIBUTES.files]: 1, [DATASTORE_ATTRIBUTES.problems]: 1 }],
    [READ, { ...point(READ, "ok"), [DATASTORE_ATTRIBUTES.fileBytes]: 3 }],
    [READ, { ...point(READ, "problems"), [DATASTORE_ATTRIBUTES.problemCodes]: ["NOT_FOUND"] }],
  ]);
  const { resourceMetrics } = await capture.metricReader.collect();
  const points = resourceMetrics.scopeMetrics.flatMap(({ metrics }) => metrics.filter(({ descriptor }) => descriptor.name === DATASTORE_DURATION).flatMap(({ dataPoints }) => dataPoints.map(({ attributes }) => attributes)));
  expect(points).toEqual([point(LIST, "ok"), point(READ, "ok"), point(READ, "problems")]);
  const text = JSON.stringify([spans.map(({ attributes, events, status }) => ({ attributes, events, status })), points, await capture.logRecords().then((records) => records.map(({ body, attributes }) => ({ body, attributes })))]);
  for (const secret of ["7f3a", name!, "ada", "ben"]) expect(text).not.toContain(secret);
});

it("gives an error of the host to the caller, with the status ERROR and one log record in the trace", async () => {
  const fail = () => Promise.reject(Object.assign(new Error("secret7f3a"), { code: "NO_ROWS" }));
  const registry = createRegistry(createDatastoreModule({ files: { rowOf: fail, media: garden().media } }));
  await expect(invokePath(LIST.split("."), cellOf("r1"), { registry })).rejects.toThrow();
  const [span] = await fileSpans();
  expect([span?.status.code, span?.attributes[DATASTORE_ATTRIBUTES.errorType]]).toEqual([SpanStatusCode.ERROR, "NO_ROWS"]);
  const records = (await capture.logRecords()).filter(({ eventName }) => eventName === DATASTORE_FAILURE_EVENT);
  expect(records.map(({ spanContext }) => spanContext?.traceId)).toEqual([span?.spanContext().traceId]);
});
