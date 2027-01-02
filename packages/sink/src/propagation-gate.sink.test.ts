/**
 * The telemetry of the requests to the sink, and the propagation gate of rigor-testkit on the HTTP request of a query
 * and of each note write and silence write. The SDK is the one of otel-ts, as in a service, and it exports to the capture of rigor-testkit.
 *
 * Each call of a procedure is a server span of `@procedures/client`. Its request to the sink is a client span
 * `{method} {url.template}` and one value of `http.client.request.duration`. The request carries the trace context and
 * the context keys of the internal calls, so the fake sink reads the same trace and the same context id.
 */

import { appendFileSync } from "node:fs";
import type { IncomingMessage } from "node:http";
import { context, propagation, ROOT_CONTEXT, SpanKind, SpanStatusCode } from "@opentelemetry/api";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { contextValue, defineContextKeys, withContext, withInternalCall } from "@mark1russell7/otel-ts/context";
import { startNodeTelemetry } from "@mark1russell7/otel-ts/node";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { formatPropagationReport, localTransport, propagationGate, type PropagationTransport } from "@mark1russell7/rigor-testkit/propagation";
import { createHostFetch } from "@procedures/http";
import { createRegistry, invokePath, outputValue, tracingInterceptor, type ProcedurePath } from "@procedures/client";
import { defaultSinkWriteFetch, SINK_INSTRUMENTATION, SINK_REQUEST_DURATION } from "./call.js";
import { createSinkModule } from "./module.js";
import { SINK_NOW, startFakeSink, type FakeSink } from "../test/chart-events.js";

const KEY = "request.id";
const TOKEN = "gate-token";
/** A text of the input. No span and no metric holds it. */
const SECRET = "secret-note-7919";

const capture = captureTelemetry({ sdk: "external" });
let telemetry: ReturnType<typeof startNodeTelemetry> | undefined;
let sink: FakeSink;
let registry: ReturnType<typeof createRegistry>;

/** The handler of the gate for the call in progress. The fake sink starts it one time, in the context of the request. */
let handler: (() => Promise<void>) | undefined;
async function reached(req: IncomingMessage): Promise<void> {
  const run = handler;
  handler = undefined;
  if (run === undefined) return;
  await context.with(propagation.extract(ROOT_CONTEXT, req.headers), run);
}

const interceptors = [tracingInterceptor({ onSpan: () => {} })];

/** This function calls one procedure in this process, with the tracing interceptor of `@procedures/client`. */
const call = async (path: ProcedurePath, input: unknown): Promise<unknown> => outputValue(await invokePath(path, input, { registry, interceptors }), path);

beforeAll(async () => {
  defineContextKeys({ [KEY]: { cardinality: "high", propagate: "internal" } });
  telemetry = startNodeTelemetry({
    enabled: true,
    stopOnSignals: false,
    env: {},
    traceExporter: capture.spanExporter,
    logExporter: capture.logExporter,
    metricReaders: [capture.metricReader],
  });
  sink = await startFakeSink({ token: TOKEN, onRequest: reached });
  registry = createRegistry(
    createSinkModule({
      fetch: createHostFetch({ allow: [`127.0.0.1:${sink.port}`], publicHosts: false, requestSpans: false }),
      writeFetch: defaultSinkWriteFetch([`127.0.0.1:${sink.port}`]),
      noteHeaders: () => ({ authorization: `Bearer ${TOKEN}` }),
      silenceHeaders: () => ({ authorization: `Bearer ${TOKEN}` }),
    }),
  );
});

afterAll(async () => {
  await sink.close();
  await telemetry?.shutdown();
});

describe("the telemetry of a request to the sink", () => {
  it("gives a client span in the span of the procedure, with the HTTP names and no value of the input", async () => {
    await capture.reset();
    sink.seen.length = 0;
    expect(await call(["sink", "addNote"], { baseUrl: sink.baseUrl, timeMs: 7_919_000, text: SECRET, tags: [SECRET] })).toEqual({ id: expect.any(Number) });
    await call(["sink", "chartEvents"], { baseUrl: sink.baseUrl, names: ["deploy.*"], tags: [SECRET] });

    const spans = await capture.spans();
    const server = spans.find((span) => span.name === "sink.addNote" && span.kind === SpanKind.SERVER);
    const client = spans.find((span) => span.name === "POST /api/annotations");
    expect(server).toBeDefined();
    expect(client).toBeDefined();
    expect(client!.instrumentationScope.name).toBe(SINK_INSTRUMENTATION);
    expect(client!.kind).toBe(SpanKind.CLIENT);
    expect(client!.spanContext().traceId).toBe(server!.spanContext().traceId);
    expect(client!.parentSpanContext?.spanId).toBe(server!.spanContext().spanId);
    expect(client!.attributes).toEqual({
      "http.request.method": "POST",
      "url.template": "/api/annotations",
      "server.address": "127.0.0.1",
      "server.port": sink.port,
      "http.response.status_code": 200,
    });
    expect(client!.status.code).toBe(SpanStatusCode.UNSET);
    expect(spans.find((span) => span.name === "GET /api/chart-events")?.attributes["url.template"]).toBe("/api/chart-events");

    // Each request has one client span and one value of the duration
    expect(spans.filter((span) => span.kind === SpanKind.CLIENT).map((span) => span.name).sort()).toEqual(["GET /api/chart-events", "POST /api/annotations"]);

    // The sink gets the trace of the client span
    const traceparent = String(sink.seen[0]?.headers["traceparent"]);
    expect(traceparent).toBe(`00-${client!.spanContext().traceId}-${client!.spanContext().spanId}-01`);

    const points = (await capture.metricPoints()).filter((point) => point.name === SINK_REQUEST_DURATION);
    expect(points).toHaveLength(2);
    expect(points.map((point) => point.attributes)).toEqual(
      expect.arrayContaining([
        { "http.request.method": "POST", "url.template": "/api/annotations", "server.address": "127.0.0.1", "server.port": sink.port, "http.response.status_code": 200 },
        { "http.request.method": "GET", "url.template": "/api/chart-events", "server.address": "127.0.0.1", "server.port": sink.port, "http.response.status_code": 200 },
      ]),
    );
    for (const span of spans) expect(JSON.stringify({ name: span.name, attributes: span.attributes, events: span.events })).not.toContain(SECRET);
    expect(JSON.stringify(points)).not.toContain(SECRET);
  });

  it("marks the client span of a refused write as an error, with the status as its error type", async () => {
    await capture.reset();
    await expect(call(["sink", "changeNote"], { baseUrl: sink.baseUrl, id: 999, text: "x" })).rejects.toMatchObject({ code: "SINK_NOTE_NOT_FOUND" });
    const spans = await capture.spans();
    const client = spans.find((span) => span.name === "PATCH /api/annotations/{id}");
    expect(client?.status.code).toBe(SpanStatusCode.ERROR);
    expect(client?.attributes).toMatchObject({ "http.response.status_code": 404, "error.type": "404", "url.template": "/api/annotations/{id}" });
    expect(spans.find((span) => span.name === "sink.changeNote")?.status.code).toBe(SpanStatusCode.ERROR);
    const points = (await capture.metricPoints()).filter((point) => point.name === SINK_REQUEST_DURATION);
    expect(points.map((point) => point.attributes)).toContainEqual(expect.objectContaining({ "http.request.method": "PATCH", "error.type": "404" }));
  });
});

describe("the telemetry of a silence write", () => {
  const matchers = [{ label: SECRET, op: "=", value: SECRET }];

  it("gives a client span in the span of the procedure, with no matcher, comment or id of the input", async () => {
    await capture.reset();
    const added = (await call(["sink", "addSilence"], { baseUrl: sink.baseUrl, matchers, endsMs: SINK_NOW + 1, comment: SECRET })) as { id: string };
    await call(["sink", "endSilence"], { baseUrl: sink.baseUrl, id: added.id });
    const spans = await capture.spans();
    for (const [name, http] of [
      ["sink.addSilence", "POST /api/alerts/silences"],
      ["sink.endSilence", "DELETE /api/alerts/silences/{id}"],
    ] as const) {
      const server = spans.find((span) => span.name === name && span.kind === SpanKind.SERVER);
      const client = spans.find((span) => span.name === http && span.kind === SpanKind.CLIENT);
      expect(client?.parentSpanContext?.spanId, name).toBe(server!.spanContext().spanId);
      expect(client?.attributes, name).toMatchObject({ "url.template": http.split(" ")[1], "http.response.status_code": 200 });
    }
    const points = (await capture.metricPoints()).filter((point) => point.name === SINK_REQUEST_DURATION);
    expect(points.map((point) => point.attributes["url.template"])).toEqual(expect.arrayContaining(["/api/alerts/silences", "/api/alerts/silences/{id}"]));
    const signals = JSON.stringify([spans.map((span) => [span.name, span.attributes, span.events, span.status]), points]);
    expect(signals).not.toContain(SECRET);
    expect(signals).not.toContain(added.id);
  });

  it("marks the client span of a refused write as an error, with the status as its error type", async () => {
    await capture.reset();
    await expect(call(["sink", "addSilence"], { baseUrl: sink.baseUrl, matchers, endsMs: 1 })).rejects.toMatchObject({ code: "SINK_SILENCE_INVALID" });
    const spans = await capture.spans();
    const client = spans.find((span) => span.name === "POST /api/alerts/silences");
    expect(client?.status.code).toBe(SpanStatusCode.ERROR);
    expect(client?.attributes["error.type"]).toBe("400");
    expect(spans.find((span) => span.name === "sink.addSilence")?.attributes["error.type"]).toBe("SINK_SILENCE_INVALID");
  });
});

describe("the propagation gate on the requests to the sink", () => {
  let gateId = 1000;
  /** This function makes a transport of the gate: one call of a procedure, whose request must reach the fake sink. */
  const viaSink = (path: ProcedurePath, input: () => unknown): PropagationTransport => ({
    name: `http ${path.join(".")}`,
    call: async (run) => {
      handler = run;
      try {
        await call(path, input());
        if (handler !== undefined) throw new Error(`the call of ${path.join(".")} did not reach the sink`);
      } finally {
        handler = undefined;
      }
    },
  });

  it("takes the context id from the caller to the sink, and into each span, log record and metric", async () => {
    const transports = [
      localTransport(withInternalCall),
      viaSink(["sink", "chartEvents"], () => ({ baseUrl: sink.baseUrl })),
      viaSink(["sink", "addNote"], () => ({ baseUrl: sink.baseUrl, timeMs: 1, text: "gate" })),
      // Each call deletes a new note, so the call of the broken copy also finds its note
      viaSink(["sink", "deleteNote"], () => {
        gateId += 1;
        sink.notes.set(gateId, { timeMs: 1, timeEndMs: null, text: "gate", tags: [] });
        return { baseUrl: sink.baseUrl, id: gateId };
      }),
      viaSink(["sink", "addSilence"], () => ({ baseUrl: sink.baseUrl, matchers: [{ label: "alertname", op: "=", value: "gate" }], endsMs: SINK_NOW + 1 })),
      viaSink(["sink", "endSilence"], () => {
        sink.silences.set("s-gate", { id: "s-gate", matchers: [], startsMs: 1, endsMs: SINK_NOW + 1, createdBy: "ops", createdMs: 1 });
        return { baseUrl: sink.baseUrl, id: "s-gate" };
      }),
    ];
    const report = await propagationGate({
      key: KEY,
      transports,
      capture,
      withValue: (key, value, fn) => withContext({ [key]: value }, fn),
      readValue: (key) => contextValue(key),
    });
    const text = formatPropagationReport(report);
    if (process.env["GITHUB_STEP_SUMMARY"]) appendFileSync(process.env["GITHUB_STEP_SUMMARY"], `${text}\n\n`);
    expect(report.lines.map((line) => [line.transport, line.verdict, line.faults])).toEqual(transports.map((transport) => [transport.name, "pass", []]));
    expect(report.ok).toBe(true);
  });
});
