/**
 * The telemetry, the property and the faults of the procedure `sink.stitchedTrace`.
 *
 * - A host call gives one server span with the RPC attributes, and one point of the call duration metric. A refusal gives
 *   the status error. No span and no point holds a hidden service.
 * - The sink splits `hidden` at each comma. Each list that the builder sends gives the same list back under that rule.
 *   Thus the access rule of the caller does not lose a service.
 * - A fault proxy of `rigor-proxy` cuts, resets and splits the answers. Each call gives the exact answer or an error.
 *   No call gives an answer with a part of the traces.
 */

import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { context, SpanKind, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { faultPlan } from "@mark1russell7/rigor-chaos";
import { seedOf } from "@mark1russell7/rigor-generators";
import { startFaultProxy } from "@mark1russell7/rigor-proxy";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry, invokePath, outputValue, tracingInterceptor } from "@procedures/client";
import { createHostFetch } from "@procedures/http";
import fc from "fast-check";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { sinkRequest } from "./api.js";
import type { SinkFetch } from "./call.js";
import { createSinkModule } from "./module.js";
import { MAX_TRACEQL_HIDDEN } from "./types.js";

/** A hidden service. The test checks that no signal holds it. */
const HIDDEN = "secret-payroll-7919";
const TRACE = "0af7651916cd43dd8448eb211c80319c";
const JOB = "4bf92f3577b34da6a3ce929d0e0e4736";

const spanOf = (traceId: string, spanId: string) => ({
  traceId,
  spanId,
  parentId: null,
  service: "shop",
  name: "queue add",
  kind: 1,
  startMs: 5,
  durationMs: 2,
  status: 0,
  attributes: {},
});
const answer = {
  traces: [
    { traceId: TRACE, depth: 0, spans: [spanOf(TRACE, "b7ad6b7169203331")], logs: [], truncated: false },
    { traceId: JOB, depth: 1, spans: [spanOf(JOB, "00f067aa0ba902b7")], logs: [], truncated: false },
  ],
  junctions: [{ from: { traceId: TRACE, spanId: "b7ad6b7169203331" }, to: { traceId: JOB, spanId: "00f067aa0ba902b7" }, shape: "junction", sides: "both", state: "open" }],
  callers: [],
  truncated: false,
};

/** This function starts `sink.stitchedTrace` as a host does, with the tracing interceptor and the given fetch. */
const call = async (fetch: SinkFetch, input: object): Promise<unknown> => {
  const registry = createRegistry(createSinkModule({ fetch }));
  const interceptors = [tracingInterceptor({ onSpan: () => undefined })];
  return outputValue(await invokePath(["sink", "stitchedTrace"], { id: TRACE, ...input }, { registry, interceptors }), ["sink", "stitchedTrace"]);
};

describe("the telemetry of sink.stitchedTrace", () => {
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

  const ownSpans = async () => (await capture.spans()).filter((span) => span.kind === SpanKind.SERVER && span.name === "sink.stitchedTrace");
  const ownPoints = async () => (await capture.metricPoints()).filter((point) => point.name === "rpc.server.call.duration" && point.attributes["rpc.method"] === "sink.stitchedTrace");

  it("gives one server span and one duration point for a call, with no hidden service", async () => {
    expect(await call(async () => ({ status: 200, text: async () => JSON.stringify(answer) }), { hidden: [HIDDEN] })).toEqual(answer);
    const spans = await ownSpans();
    expect(spans).toHaveLength(1);
    expect(spans[0]?.attributes).toMatchObject({ "rpc.method": "sink.stitchedTrace", "rpc.system.name": "procedures" });
    expect(spans[0]?.status.code).not.toBe(SpanStatusCode.ERROR);
    expect((await ownPoints()).some((point) => point.attributes["error.type"] === undefined)).toBe(true);
    const signals = JSON.stringify({
      spans: (await capture.spans()).map((span) => ({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })),
      points: await capture.metricPoints(),
    });
    expect(signals).not.toContain(HIDDEN);
  });

  it("gives a span with the status error and a point with the error type when the sink refuses the query", async () => {
    const body = JSON.stringify({ problems: ["hidden must be at most 100 service names, each not empty"] });
    await expect(call(async () => ({ status: 400, text: async () => body }), {})).rejects.toMatchObject({ name: "SinkQueryError" });
    const spans = await ownSpans();
    expect(spans).toHaveLength(1);
    expect(spans[0]?.status.code).toBe(SpanStatusCode.ERROR);
    expect(spans[0]?.attributes["error.type"]).toBe("SinkQueryError");
    expect((await ownPoints()).some((point) => point.attributes["error.type"] === "SinkQueryError")).toBe(true);
  });
});

describe("the access rule of sink.stitchedTrace", () => {
  it("gives the sink the same hidden services under its list rule", () => {
    const service = fc.string({ minLength: 1, maxLength: 12 }).filter((text) => !text.includes(","));
    fc.assert(
      fc.property(fc.array(service, { minLength: 1, maxLength: MAX_TRACEQL_HIDDEN }), (hidden) => {
        const query = new URL(sinkRequest({ route: "stitchedTrace", id: TRACE, hidden }).url).searchParams;
        expect(query.getAll("hidden").flatMap((list) => list.split(","))).toEqual(hidden);
      }),
      { seed: seedOf("sink stitched trace: hidden round trip"), numRuns: 200 },
    );
  });
});

describe("sink.stitchedTrace under faults", () => {
  it("gives the exact answer or an error for each call, and the answer after retries", async () => {
    const server = createServer((_req, res) => res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(answer)));
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const kinds = { delay: 1, cut: 3, reset: 2, split: 2 } as const;
    const ranges = { delayMs: [1, 20], delayForMs: [5, 50], splitGapMs: [0, 5] } as const;
    const plan = faultPlan({ connections: 12, perConnection: 1, kinds, within: { frame: 3 }, ranges }, "sink-stitched-trace-1");
    const proxy = await startFaultProxy({ target: { port: (server.address() as AddressInfo).port }, plan, protocol: "http" });
    try {
      const fetch = createHostFetch({ allow: [`127.0.0.1:${proxy.port}`], publicHosts: false });
      let good = 0;
      let failures = 0;
      for (let tries = 0; tries < 60 && good < 8; tries += 1) {
        try {
          expect(await call(fetch, { baseUrl: `http://127.0.0.1:${proxy.port}`, timeoutMs: 1_500 })).toEqual(answer);
          good += 1;
        } catch (error) {
          if (!(error instanceof Error) || error.name === "AssertionError") throw error;
          failures += 1;
        }
      }
      expect(good).toBe(8);
      expect(failures).toBeGreaterThan(0);
    } finally {
      await proxy.close();
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  }, 60_000);
});
