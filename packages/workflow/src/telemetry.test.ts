/**
 * The telemetry of the procedures `workflow.*`, with `captureTelemetry` of rigor-testkit. Each procedure gives one span
 * and one point of the duration histogram for each call. A failure gives the status ERROR, `error.type` and a log
 * record with the trace link. No span, point or record holds a value of a document.
 */

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { context, SpanKind, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { applyOperation } from "@mark1russell7/workflow";
import { Client, createRegistry, invokePath, LocalTransport, outputValue, pathToKey, pathToMethod } from "@procedures/client";
import { ACCEPTED, CATALOG, CHOICES_AT, DOC } from "../test/fixtures.js";
import { createWorkflowModule, createWorkflowProcedures } from "./module.js";
import { WORKFLOW_ATTRIBUTES, WORKFLOW_DURATION, WORKFLOW_FAILURE_EVENT, WORKFLOW_SCOPE } from "./telemetry.js";

/** A value that must not go into the telemetry. */
const SECRET = "secret-7f3a91";

const named = applyOperation(DOC, { op: "setName", name: SECRET });
if (!named.ok) throw new Error(named.why);

const registry = createRegistry(createWorkflowModule({ catalog: CATALOG }));
const call = async (key: string, input: unknown, host = registry): Promise<unknown> => outputValue(await invokePath(key.split("."), input, { registry: host }));

/** One input for each procedure that gives the outcome `ok`. */
const SAMPLES: Readonly<Record<string, unknown>> = {
  "workflow.create": {},
  "workflow.check": { doc: named.doc },
  "workflow.outputChoices": { doc: named.doc, at: CHOICES_AT },
  ...Object.fromEntries(Object.values(ACCEPTED).map(({ op, ...fields }) => [`workflow.${op}`, { doc: named.doc, ...fields }])),
};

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
const ownSpans = async () => (await capture.spans()).filter((span) => span.instrumentationScope.name === WORKFLOW_SCOPE);

const keyOf = (attributes: Record<string, unknown>): string => JSON.stringify(attributes, Object.keys(attributes).sort());

/** The count of the points of the duration histogram for each set of attributes. */
async function durationCounts(): Promise<Map<string, number>> {
  const { resourceMetrics } = await capture.metricReader.collect();
  const points = resourceMetrics.scopeMetrics.flatMap((scope) => scope.metrics.filter((metric) => metric.descriptor.name === WORKFLOW_DURATION).flatMap((metric) => [...metric.dataPoints]));
  return new Map(points.map((point) => [keyOf(point.attributes), (point.value as { count: number }).count]));
}

describe("the telemetry of the procedures workflow.*", () => {
  it("gives a span and a duration point for each procedure", async () => {
    const keys = createWorkflowProcedures().map((procedure) => pathToKey(procedure.path));
    for (const key of keys) {
      expect(SAMPLES[key], `a sample input of ${key}`).toBeDefined();
      await call(key, SAMPLES[key]);
    }
    const spans = await ownSpans();
    const counts = await durationCounts();
    for (const key of keys) {
      const attributes = { [WORKFLOW_ATTRIBUTES.method]: key, [WORKFLOW_ATTRIBUTES.outcome]: "ok" };
      const own = spans.filter((span) => span.name === key);
      expect(own, `the span of ${key}`).toHaveLength(1);
      expect(own[0]?.kind).toBe(SpanKind.INTERNAL);
      expect(own[0]?.attributes).toMatchObject(attributes);
      expect(counts.get(keyOf(attributes)), `the duration points of ${key}`).toBe(1);
    }
  });

  it("counts each call, so the count gives the rate", async () => {
    for (let i = 0; i < 3; i++) await call("workflow.setName", { doc: DOC, name: "a" });
    expect((await durationCounts()).get(keyOf({ [WORKFLOW_ATTRIBUTES.method]: "workflow.setName", [WORKFLOW_ATTRIBUTES.outcome]: "ok" }))).toBe(3);
  });

  it("puts the span inside the span of the client", async () => {
    await new Client({ transport: new LocalTransport({ registry }) }).call(pathToMethod(["workflow", "addJob"]), { doc: DOC });
    const parent = (await capture.spans()).find((span) => span.name === "workflow.addJob" && span.kind === SpanKind.CLIENT);
    const [own] = await ownSpans();
    expect(parent).toBeDefined();
    expect(own?.spanContext().traceId).toBe(parent?.spanContext().traceId);
    expect(own?.parentSpanContext?.spanId).toBe(parent?.spanContext().spanId);
  });

  it("gives a refusal the outcome refused, and a bad document the outcome problems, with no error", async () => {
    await call("workflow.removeJob", { doc: DOC, job: "none" });
    await call("workflow.check", { doc: {} });
    const spans = await ownSpans();
    expect(spans.map((span) => span.attributes[WORKFLOW_ATTRIBUTES.outcome])).toEqual(["refused", "problems"]);
    expect(spans[1]?.attributes[WORKFLOW_ATTRIBUTES.issues]).toBe(1);
    for (const span of spans) expect(span.status.code).not.toBe(SpanStatusCode.ERROR);
    expect(await capture.logRecords()).toEqual([]);
  });

  it.each([
    ["the code of the error", Object.assign(new Error(SECRET), { code: "NO_CATALOG" }), "NO_CATALOG"],
    ["the class of the error", new RangeError(SECRET), "RangeError"],
    ["_OTHER for a thrown text", SECRET, "_OTHER"],
  ])("gives a failure the status ERROR, %s and one log record in the trace", async (_name, thrown, type) => {
    const broken = createRegistry(
      createWorkflowModule({
        catalog: () => {
          throw thrown;
        },
      }),
    );
    await expect(call("workflow.create", {}, broken)).rejects.toBeDefined();
    const [span] = await ownSpans();
    const attributes = { [WORKFLOW_ATTRIBUTES.method]: "workflow.create", [WORKFLOW_ATTRIBUTES.errorType]: type, [WORKFLOW_ATTRIBUTES.outcome]: "error" };
    expect(span?.status.code).toBe(SpanStatusCode.ERROR);
    expect(span?.attributes).toEqual(attributes);
    expect((await durationCounts()).get(keyOf(attributes))).toBe(1);
    const records = (await capture.logRecords()).filter((record) => record.eventName === WORKFLOW_FAILURE_EVENT);
    expect(records).toHaveLength(1);
    expect(records[0]?.spanContext?.spanId).toBe(span?.spanContext().spanId);
    expect(records[0]?.attributes).toEqual(attributes);
    expect(JSON.stringify([span?.events, span?.status, records[0]?.body])).not.toContain(SECRET);
  });

  it("puts no value of a document into the telemetry", async () => {
    for (const [key, input] of Object.entries(SAMPLES)) await call(key, input);
    const text = JSON.stringify({
      spans: (await capture.spans()).map((span) => ({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })),
      records: (await capture.logRecords()).map((record) => ({ body: record.body, attributes: record.attributes })),
      points: await capture.metricPoints(),
    });
    expect(text).not.toContain(SECRET);
  });
});
