/**
 * The telemetry of the procedures of the comments, with `captureTelemetry` of rigor-testkit. Each procedure gives a span
 * with its name and one point of the duration histogram for each call. Each call of the host gives a child span and a
 * point. A failure gives the status ERROR, `error.type` and a log record with the trace link. No span, point or record
 * holds a text, a person or an id of a target.
 */

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { context, SpanKind, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry, invokePath, outputValue, pathToKey, tracingInterceptor } from "@procedures/client";
import type { WorkspaceModel } from "@procedures/access/workspaces";
import { as, commentDoc, memoryStore, MODEL, testHost } from "../test/comments.js";
import { createCommentsModule, createCommentsProcedures } from "./module.js";
import { COMMENTS_ATTRIBUTES, COMMENTS_DURATION, COMMENTS_FAILURE_EVENT, COMMENTS_HOST_DURATION, COMMENTS_HOST_SPAN, COMMENTS_SCOPE } from "./telemetry.js";

/** A value that must not go into the telemetry: a text, a person, a reaction, and the id of the target. */
const SECRET = "secret-7f3a91";
const TARGET = { kind: "page", id: SECRET };

/** The model of the tests, with a person whose id is the secret. */
const model: WorkspaceModel = {
  ...MODEL,
  people: [...MODEL.people, { id: SECRET, title: SECRET, identities: [SECRET] }],
  workspaces: MODEL.workspaces.map((workspace) => ({ ...workspace, members: [...workspace.members, { person: SECRET, role: "member" as const }] })),
};

/** One valid input for each procedure. A new procedure with no input here fails the first test. */
const SAMPLES: Readonly<Record<string, object>> = {
  "comments.list": { target: TARGET, history: true },
  "comments.add": { target: TARGET, text: `${SECRET} @ana`, sendId: SECRET },
  "comments.edit": { target: TARGET, id: "c0", text: `${SECRET} 2`, base: 1 },
  "comments.resolve": { target: TARGET, thread: "c0", resolved: true },
  "comments.react": { target: TARGET, id: "c0", reaction: SECRET, on: true },
  "comments.markRead": { target: TARGET, threads: [{ thread: "c0", last: "c0", count: 1 }] },
};

const host = (options: Parameters<typeof testHost>[0] = {}) =>
  testHost({ store: memoryStore(commentDoc("c0", { target: TARGET, by: SECRET, text: SECRET })), target: () => ({ workspace: "garden" }), workspaces: model, ...options });
const callOn = (on: ReturnType<typeof host>, key: string) => on.call(key.split(".")[1]!, SAMPLES[key], SECRET);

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

/** The spans of this package. */
const ownSpans = async () => (await capture.spans()).filter((span) => span.instrumentationScope.name === COMMENTS_SCOPE);

const keyOf = (attributes: Record<string, unknown>): string => JSON.stringify(attributes, Object.keys(attributes).sort());

/** The count of the points of the two histograms for each set of attributes. A collection takes the points, so a second one has none. */
async function counts(): Promise<{ readonly calls: Record<string, number>; readonly host: Record<string, number> }> {
  const { resourceMetrics } = await capture.metricReader.collect();
  const of = (name: string): Record<string, number> => {
    const points = resourceMetrics.scopeMetrics.flatMap(({ metrics }) => metrics.filter(({ descriptor }) => descriptor.name === name)).flatMap(({ dataPoints }) => dataPoints as readonly { attributes: Record<string, unknown>; value: unknown }[]);
    return Object.fromEntries(points.map(({ attributes, value }) => [keyOf(attributes), (value as { count: number }).count]));
  };
  return { calls: of(COMMENTS_DURATION), host: of(COMMENTS_HOST_DURATION) };
}

const callKey = (method: string, outcome: string, errorType?: string): string =>
  keyOf({ [COMMENTS_ATTRIBUTES.method]: method, [COMMENTS_ATTRIBUTES.outcome]: outcome, ...(errorType === undefined ? {} : { [COMMENTS_ATTRIBUTES.errorType]: errorType }) });
const hostKey = (operation: string, outcome: string, errorType?: string): string =>
  keyOf({ [COMMENTS_ATTRIBUTES.hostOperation]: operation, [COMMENTS_ATTRIBUTES.outcome]: outcome, ...(errorType === undefined ? {} : { [COMMENTS_ATTRIBUTES.errorType]: errorType }) });

describe("the telemetry of the procedures", () => {
  it("gives a span and a duration point for each call of each procedure", async () => {
    const keys = createCommentsProcedures().map((procedure) => pathToKey(procedure.path));
    expect(keys).toEqual(Object.keys(SAMPLES));
    for (const key of keys) expect(await callOn(host(), key), key).toMatchObject({ ok: true });
    await callOn(host(), "comments.list");
    const spans = await ownSpans();
    const { calls } = await counts();
    for (const key of keys) {
      const named = spans.filter((span) => span.name === key);
      const count = key === "comments.list" ? 2 : 1;
      expect(named, `the spans of ${key}`).toHaveLength(count);
      expect(named[0]).toMatchObject({ kind: SpanKind.INTERNAL, attributes: { [COMMENTS_ATTRIBUTES.method]: key, [COMMENTS_ATTRIBUTES.outcome]: "ok" } });
      expect(calls[callKey(key, "ok")], `the duration points of ${key}`).toBe(count);
    }
  });

  it("puts the span in the trace of the host span of the call", async () => {
    const registry = createRegistry(createCommentsModule());
    await outputValue(await invokePath(["comments", "list"], SAMPLES["comments.list"], { registry, principal: as("ana"), interceptors: [tracingInterceptor({ onSpan: () => undefined })] }));
    const server = (await capture.spans()).find((span) => span.instrumentationScope.name === "@procedures/client" && span.name === "comments.list");
    const [own] = await ownSpans();
    expect(server).toBeDefined();
    expect(own?.parentSpanContext?.spanId).toBe(server?.spanContext().spanId);
  });

  it("gives a child span and a point for each call of the host", async () => {
    await callOn(host({ workspaces: () => model }), "comments.add");
    const spans = await ownSpans();
    const call = spans.find((span) => span.name === "comments.add");
    const children = spans.filter((span) => span.name === COMMENTS_HOST_SPAN);
    const operations = ["commit", "notify", "onEvent", "target", "workspaces"];
    expect(children.map((span) => span.attributes[COMMENTS_ATTRIBUTES.hostOperation]).sort()).toEqual(operations);
    for (const child of children) expect(child.parentSpanContext?.spanId).toBe(call?.spanContext().spanId);
    expect((await counts()).host).toEqual(Object.fromEntries(operations.map((operation) => [hostKey(operation, "ok"), 1])));
    expect(call?.attributes).toMatchObject({ "procedures.comments.mentions": 1, "procedures.comments.repeated": false });
  });

  it("gives the outcome refused with the code for a refused call, with no error", async () => {
    await testHost().call("add", { target: TARGET, text: "Hello" }, "ana");
    const span = (await ownSpans()).find(({ name }) => name === "comments.add");
    expect(span?.attributes).toMatchObject({ [COMMENTS_ATTRIBUTES.outcome]: "refused", [COMMENTS_ATTRIBUTES.code]: "NOT_FOUND" });
    expect(span?.status.code).not.toBe(SpanStatusCode.ERROR);
    expect((await counts()).calls).toEqual({ [callKey("comments.add", "refused")]: 1 });
    expect(await capture.logRecords()).toEqual([]);
  });

  it("gives the status ERROR, error.type and a log record with the trace link when the host fails, for each procedure", async () => {
    for (const key of Object.keys(SAMPLES)) {
      await expect(callOn(host({ target: () => Promise.reject(new TypeError(SECRET)) }), key)).rejects.toMatchObject({ code: "HOST_FAILED" });
      const spans = await ownSpans();
      const [call, child] = [spans.find((span) => span.name === key), spans.find((span) => span.name === COMMENTS_HOST_SPAN)];
      expect([call?.status.code, call?.attributes[COMMENTS_ATTRIBUTES.errorType]]).toEqual([SpanStatusCode.ERROR, "HOST_FAILED"]);
      // The span of the host has the class of the first error
      expect([child?.status.code, child?.attributes[COMMENTS_ATTRIBUTES.errorType]]).toEqual([SpanStatusCode.ERROR, "TypeError"]);
      const records = await capture.logRecords();
      expect(records.map((record) => [record.eventName, record.attributes, record.spanContext?.spanId])).toEqual([
        [COMMENTS_FAILURE_EVENT, { [COMMENTS_ATTRIBUTES.hostOperation]: "target", [COMMENTS_ATTRIBUTES.errorType]: "TypeError" }, child?.spanContext().spanId],
        [COMMENTS_FAILURE_EVENT, { [COMMENTS_ATTRIBUTES.method]: key, [COMMENTS_ATTRIBUTES.errorType]: "HOST_FAILED" }, call?.spanContext().spanId],
      ]);
      expect(await counts()).toEqual({ calls: { [callKey(key, "error", "HOST_FAILED")]: 1 }, host: { [hostKey("target", "error", "TypeError")]: 1 } });
      expect(JSON.stringify([spans.map((span) => [span.attributes, span.events, span.status]), records.map(({ body, attributes }) => [body, attributes])])).not.toContain(SECRET);
      await capture.reset();
    }
  });

  it("gives a log record for a notice and an event that fail, and the call stays ok", async () => {
    const fail = () => Promise.reject(new TypeError(SECRET));
    expect(await callOn(host({ notify: fail, onEvent: fail }), "comments.add")).toMatchObject({ ok: true });
    const call = (await ownSpans()).find((span) => span.name === "comments.add");
    expect(call?.attributes[COMMENTS_ATTRIBUTES.outcome]).toBe("ok");
    const records = await capture.logRecords();
    expect(records.map((record) => record.attributes[COMMENTS_ATTRIBUTES.hostOperation]).sort()).toEqual(["notify", "onEvent"]);
    for (const record of records) expect(record.spanContext?.traceId).toBe(call?.spanContext().traceId);
    expect((await counts()).host).toMatchObject({ [hostKey("notify", "error", "TypeError")]: 1, [hostKey("onEvent", "error", "TypeError")]: 1 });
  });

  it("puts no text, no person and no id of a target into the telemetry", async () => {
    for (const key of Object.keys(SAMPLES)) expect(await callOn(host(), key)).toMatchObject({ ok: true });
    const text = JSON.stringify({
      spans: (await capture.spans()).map(({ name, attributes, events, status }) => ({ name, attributes, events, status })),
      records: (await capture.logRecords()).map(({ body, attributes }) => ({ body, attributes })),
      points: await capture.metricPoints(),
    });
    expect(text).not.toContain(SECRET);
  });
});
