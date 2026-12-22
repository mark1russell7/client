/**
 * The telemetry of the procedures of the sink routes of 12-21: `sink.serviceGraph`, `sink.chartEvents` and
 * `sink.alerts`, and of `sink.traceShape`. A host call gives one server span with the RPC attributes, and one point of the call duration metric.
 * A refusal of the sink and a sink that is too old give a span with the status error and a point with the error type.
 * No span and no point holds a tag or a pattern of the input.
 */

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { context, SpanKind, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry, invokePath, outputValue, tracingInterceptor } from "@procedures/client";
import type { SinkFetch } from "./call.js";
import { createSinkModule } from "./module.js";

/** A tag and a pattern of the input. The test checks that no signal holds them. */
const TAG = "tenant-7919";
const PATTERN = "release-7919.*";

/** One good input and one good body of each procedure */
const CASES = [
  {
    name: "serviceGraph",
    needs: "0.4.21",
    input: { since: 0, until: 600_000, service: "shop" },
    body: { sinceMs: 0, untilMs: 600_000, nodes: [{ service: "shop", spans: 1, errors: 0 }], edges: [], truncated: false },
  },
  {
    name: "traceShape",
    needs: "0.4.14",
    input: { since: 0, until: 600_000, limit: 5 },
    body: { traces: 0, crossService: 0, services: [] },
  },
  {
    name: "chartEvents",
    needs: "0.4.21",
    input: { names: [PATTERN], tags: [TAG] },
    body: { annotations: [], kinds: [], truncated: false },
  },
  {
    name: "alerts",
    needs: "0.4.21",
    input: {},
    body: { rules: [], silences: [], contactPoints: [], policy: null },
  },
] as const;

describe("the telemetry of the procedures of the sink routes of 12-21", () => {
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

  /** This function calls a procedure as a host does, with the tracing interceptor and the given fetch. */
  const call = async (fetch: SinkFetch, name: string, input: unknown): Promise<unknown> => {
    const registry = createRegistry(createSinkModule({ fetch }));
    const interceptors = [tracingInterceptor({ onSpan: () => undefined })];
    return outputValue(await invokePath(["sink", name], input, { registry, interceptors }), ["sink", name]);
  };

  /** This function gives the server spans of a procedure. */
  const ownSpans = async (name: string) =>
    (await capture.spans()).filter((span) => span.instrumentationScope.name === "@procedures/client" && span.kind === SpanKind.SERVER && span.name === `sink.${name}`);

  /** This function gives the points of the call duration metric of a procedure. */
  const ownPoints = async (name: string) =>
    (await capture.metricPoints()).filter((point) => point.name === "rpc.server.call.duration" && point.attributes["rpc.method"] === `sink.${name}`);

  for (const { name, needs, input, body } of CASES) {
    it(`gives one server span and one duration point for a call of sink.${name}, with no tag and no pattern of the input`, async () => {
      const fetch: SinkFetch = async () => ({ status: 200, text: async () => JSON.stringify(body) });
      expect(await call(fetch, name, input)).toEqual(body);

      const spans = await ownSpans(name);
      expect(spans).toHaveLength(1);
      expect(spans[0]?.attributes).toMatchObject({ "rpc.method": `sink.${name}`, "rpc.system.name": "procedures" });
      expect(spans[0]?.status.code).not.toBe(SpanStatusCode.ERROR);

      const points = await ownPoints(name);
      expect(points.some((point) => point.attributes["error.type"] === undefined)).toBe(true);

      const signals = JSON.stringify({
        spans: (await capture.spans()).map((span) => ({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })),
        points: await capture.metricPoints(),
      });
      expect(signals).not.toContain(TAG);
      expect(signals).not.toContain(PATTERN);
    });

    it(`gives a span with the status error and a point with the error type when the sink refuses sink.${name}`, async () => {
      const fetch: SinkFetch = async () => ({ status: 400, text: async () => JSON.stringify({ problems: ["limit must be a whole number from 1 to 1000"] }) });
      await expect(call(fetch, name, input)).rejects.toMatchObject({ name: "SinkQueryError" });

      const spans = await ownSpans(name);
      expect(spans).toHaveLength(1);
      expect(spans[0]?.status.code).toBe(SpanStatusCode.ERROR);
      expect(spans[0]?.attributes["error.type"]).toBe("SinkQueryError");
      expect((await ownPoints(name)).some((point) => point.attributes["error.type"] === "SinkQueryError")).toBe(true);
    });

    it(`gives a span with the status error and the error type of SINK_TOO_OLD when an old sink answers sink.${name} with 404`, async () => {
      const fetch: SinkFetch = async () => ({ status: 404, text: async () => "Not Found" });
      await expect(call(fetch, name, input)).rejects.toMatchObject({ code: "SINK_TOO_OLD", needs });

      const spans = await ownSpans(name);
      expect(spans).toHaveLength(1);
      expect(spans[0]?.status.code).toBe(SpanStatusCode.ERROR);
      // The error type is the code of the error, so a dashboard tells an old sink from another failure.
      expect(spans[0]?.attributes["error.type"]).toBe("SINK_TOO_OLD");
      expect((await ownPoints(name)).some((point) => point.attributes["error.type"] === "SINK_TOO_OLD")).toBe(true);
    });
  }
});
