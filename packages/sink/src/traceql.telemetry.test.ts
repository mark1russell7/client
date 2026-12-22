/**
 * The telemetry of the procedure `sink.traceql`. A host call gives one server span with the RPC attributes, and one
 * point of the call duration metric. A query that the sink refuses gives a span with the status error. No span and no
 * point holds the text of the query or a hidden service.
 */

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { context, SpanKind, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry, invokePath, outputValue, tracingInterceptor } from "@procedures/client";
import type { SinkFetch } from "./call.js";
import { createSinkModule } from "./module.js";

/** A hidden service and a word of the query. The test checks that no signal holds them. */
const HIDDEN = "secret-payroll-7919";
const WORD = "checkout-7919";
const QUERY = `{ name = "${WORD}" }`;

const answer = { traces: [], scannedSpans: 0, scannedTraces: 0, complete: true };

describe("the telemetry of sink.traceql", () => {
  const capture = captureTelemetry();
  let unregister: () => void = () => undefined;

  beforeAll(() => {
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    unregister = capture.register();
  });

  beforeEach(async () => {
    await capture.reset();
  });

  afterAll(async () => {
    unregister();
    await capture.shutdown();
    context.disable();
  });

  /** This function calls `sink.traceql` as a host does, with the tracing interceptor and the given fetch. */
  const call = async (fetch: SinkFetch, input: unknown): Promise<unknown> => {
    const registry = createRegistry(createSinkModule({ fetch }));
    const interceptors = [tracingInterceptor({ onSpan: () => undefined })];
    return outputValue(await invokePath(["sink", "traceql"], input, { registry, interceptors }), ["sink", "traceql"]);
  };

  /** This function gives the server spans of `sink.traceql`. */
  const ownSpans = async () =>
    (await capture.spans()).filter((span) => span.instrumentationScope.name === "@procedures/client" && span.kind === SpanKind.SERVER && span.name === "sink.traceql");

  it("gives one server span and one duration point for a call, with no text of the query and no hidden service", async () => {
    const fetch: SinkFetch = async () => ({ status: 200, text: async () => JSON.stringify(answer) });
    expect(await call(fetch, { query: QUERY, hidden: [HIDDEN] })).toEqual(answer);

    const spans = await ownSpans();
    expect(spans).toHaveLength(1);
    expect(spans[0]?.attributes).toMatchObject({ "rpc.method": "sink.traceql", "rpc.system.name": "procedures" });
    expect(spans[0]?.status.code).not.toBe(SpanStatusCode.ERROR);

    const points = (await capture.metricPoints()).filter((point) => point.name === "rpc.server.call.duration");
    expect(points.some((point) => point.attributes["rpc.method"] === "sink.traceql" && point.attributes["error.type"] === undefined)).toBe(true);

    const signals = JSON.stringify({
      spans: (await capture.spans()).map((span) => ({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })),
      points: await capture.metricPoints(),
    });
    expect(signals).not.toContain(HIDDEN);
    expect(signals).not.toContain(WORD);
  });

  it("gives a span with the status error and a point with the error type when the sink refuses the query", async () => {
    const body = JSON.stringify({ problems: ["the sink does not support the operator >> (at position 2)"], position: 2 });
    const fetch: SinkFetch = async () => ({ status: 400, text: async () => body });
    await expect(call(fetch, { query: "{} >> {}" })).rejects.toMatchObject({ name: "SinkQueryError", position: 2 });

    const spans = await ownSpans();
    expect(spans).toHaveLength(1);
    expect(spans[0]?.status.code).toBe(SpanStatusCode.ERROR);
    expect(spans[0]?.attributes["error.type"]).toBe("SinkQueryError");

    const points = (await capture.metricPoints()).filter((point) => point.name === "rpc.server.call.duration" && point.attributes["rpc.method"] === "sink.traceql");
    expect(points.some((point) => point.attributes["error.type"] === "SinkQueryError")).toBe(true);
  });
});
