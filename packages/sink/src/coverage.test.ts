/**
 * The tests of `sink.coverage`, `sink.coverageFloors`, `sink.cardinality`, `sink.exemplars`, `sink.retiredServices` and
 * `sink.retireService`.
 *
 * - Each call gives one server span, one client span of the request and one point of each duration, also for a refusal
 *   and for an old sink. No signal holds a key, a query, a service or a reason of the input.
 * - The keys that the builder sends come back under the list rule of the sink.
 * - A fault proxy of `rigor-proxy` gives each answer of a sick server one time. Each one gives its own error.
 */

import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { context, SpanKind, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { faultPlanOf } from "@mark1russell7/rigor-chaos";
import { seedOf } from "@mark1russell7/rigor-generators";
import { startFaultProxy } from "@mark1russell7/rigor-proxy";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry, invokePath, outputValue, tracingInterceptor } from "@procedures/client";
import { createHostFetch } from "@procedures/http";
import fc from "fast-check";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { CARDINALITY, COVERAGE, COVERAGE_GATE, EXEMPLARS, RETIRED } from "../test/coverage.js";
import { readSinkAnswer, SinkAnswerError, SinkInputError, SinkQueryError, sinkRequest, SINK_TOO_OLD } from "./api.js";
import { defaultSinkWriteFetch, SINK_REQUEST_DURATION, type SinkFetch, type SinkWriteFetch } from "./call.js";
import { createSinkModule } from "./module.js";
import { readRetireAnswer, retireRequest } from "./retire.js";
import { COVERAGE_KEY, MAX_COVERAGE_KEY_LENGTH, MAX_COVERAGE_KEYS } from "./types.js";

/** A value of each input. The test checks that no signal holds it. */
const SECRET = "tenant-7919";

/** One good input, the body of the sink and the output of each procedure */
const CASES = [
  { name: "coverage", needs: "0.4.11", request: "GET /api/coverage", input: { keys: [SECRET, "trace_id"], service: SECRET }, body: COVERAGE, output: { coverage: COVERAGE } },
  { name: "coverageFloors", needs: "0.5.1", request: "GET /api/coverage/floors", input: {}, body: COVERAGE_GATE, output: COVERAGE_GATE },
  { name: "cardinality", needs: "0.5.1", request: "GET /api/cardinality", input: { service: SECRET, limit: 5 }, body: CARDINALITY, output: { metrics: CARDINALITY } },
  { name: "exemplars", needs: "0.5.0", request: "GET /api/exemplars", input: { query: `up{tenant="${SECRET}"}` }, body: EXEMPLARS, output: EXEMPLARS },
  { name: "retiredServices", needs: "0.5.0", request: "GET /api/trace-shape/retired", input: {}, body: RETIRED, output: { retired: RETIRED } },
  { name: "retireService", needs: "0.5.0", request: "POST /api/trace-shape/retired", input: { service: SECRET, reason: SECRET }, body: RETIRED[0], output: RETIRED[0] },
] as const;

describe("the telemetry of the procedures of the coverage, the series, the exemplars and the retires", () => {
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

  /** This function calls a procedure as a host does. The sink gives the same status and text to each request. */
  const call = async (name: string, input: unknown, status: number, text: string): Promise<unknown> => {
    const answer = async () => ({ status, text: async () => text });
    const fetch: SinkFetch = answer;
    const writeFetch: SinkWriteFetch = answer;
    const registry = createRegistry(createSinkModule({ fetch, writeFetch }));
    const interceptors = [tracingInterceptor({ onSpan: () => undefined })];
    return outputValue(await invokePath(["sink", name], input, { registry, interceptors }), ["sink", name]);
  };

  /** This function gives the server span and the client span of a call, and the error types of its two durations. */
  const signalsOf = async (name: string, request: string) => {
    const spans = await capture.spans();
    const points = await capture.metricPoints();
    const text = JSON.stringify({ spans: spans.map((span) => ({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })), points });
    return {
      text,
      server: spans.filter((span) => span.name === `sink.${name}` && span.kind === SpanKind.SERVER),
      client: spans.filter((span) => span.name === request && span.kind === SpanKind.CLIENT),
      callErrors: points.filter((point) => point.name === "rpc.server.call.duration" && point.attributes["rpc.method"] === `sink.${name}`).map((point) => point.attributes["error.type"]),
      requestErrors: points.filter((point) => point.name === SINK_REQUEST_DURATION).map((point) => point.attributes["error.type"]),
    };
  };

  for (const { name, needs, request, input, body, output } of CASES) {
    it(`gives the answer of sink.${name}, with one server span, one client span and no value of the input`, async () => {
      expect(await call(name, input, 200, JSON.stringify(body))).toEqual(output);
      const signals = await signalsOf(name, request);
      expect(signals.server).toHaveLength(1);
      expect(signals.client).toHaveLength(1);
      expect(signals.client[0]?.parentSpanContext?.spanId).toBe(signals.server[0]?.spanContext().spanId);
      expect(signals.server[0]?.status.code).not.toBe(SpanStatusCode.ERROR);
      expect(signals.callErrors).toEqual([undefined]);
      expect(signals.requestErrors).toEqual([undefined]);
      expect(signals.text).not.toContain(SECRET);
    });

    it(`gives the problems of the sink and the error type when the sink refuses sink.${name}`, async () => {
      await expect(call(name, input, 400, JSON.stringify({ problems: ["the sink refuses it"] }))).rejects.toMatchObject({ name: "SinkQueryError", problems: ["the sink refuses it"] });
      const signals = await signalsOf(name, request);
      expect(signals.server.map((span) => [span.status.code, span.attributes["error.type"]])).toEqual([[SpanStatusCode.ERROR, "SinkQueryError"]]);
      expect(signals.client.map((span) => [span.status.code, span.attributes["error.type"]])).toEqual([[SpanStatusCode.ERROR, "400"]]);
      expect(signals.callErrors).toEqual(["SinkQueryError"]);
    });

    it(`gives SINK_TOO_OLD with the version ${needs} when an old sink answers sink.${name} with 404`, async () => {
      await expect(call(name, input, 404, "Not Found")).rejects.toMatchObject({ code: SINK_TOO_OLD, needs });
      const signals = await signalsOf(name, request);
      expect(signals.server.map((span) => [span.status.code, span.attributes["error.type"]])).toEqual([[SpanStatusCode.ERROR, SINK_TOO_OLD]]);
      expect(signals.callErrors).toEqual([SINK_TOO_OLD]);
    });

    it(`gives a SinkAnswerError when the body of sink.${name} has another shape`, async () => {
      for (const bad of ["{}", '[{"service":1}]', '"text"', "not JSON"]) await expect(call(name, input, 200, bad), bad).rejects.toMatchObject({ name: "SinkAnswerError", status: 200 });
    });
  }
});

describe("the keys of a read of the coverage", () => {
  const key = fc.string({ minLength: 1, maxLength: 30 }).filter((text) => COVERAGE_KEY.test(text));

  it("gives the sink the same keys under its list rule", () => {
    fc.assert(
      fc.property(fc.array(key, { minLength: 1, maxLength: MAX_COVERAGE_KEYS }), (keys) => {
        const sent = new URL(sinkRequest({ route: "coverage", keys }).url).searchParams.getAll("keys");
        expect(sent.flatMap((list) => list.split(","))).toEqual(keys);
      }),
      { seed: seedOf("sink coverage: list round trip"), numRuns: 300 },
    );
  });

  it("refuses a key that the sink splits or refuses, and a list of a bad length, before any request", () => {
    for (const bad of ["a,b", 'a"b', "a\\b", "a\nb", "", "x".repeat(MAX_COVERAGE_KEY_LENGTH + 1)]) expect(() => sinkRequest({ route: "coverage", keys: [bad] }), JSON.stringify(bad)).toThrow(SinkInputError);
    expect(() => sinkRequest({ route: "coverage", keys: [] })).toThrow(/from 1 to 20 keys/);
    expect(() => sinkRequest({ route: "coverage", keys: Array.from({ length: MAX_COVERAGE_KEYS + 1 }, (_, index) => `k${index}`) })).toThrow(/from 1 to 20 keys/);
    expect(() => sinkRequest({ route: "exemplars", query: " " })).toThrow(/query must be a PromQL query/);
  });
});

describe("the request and the answer of a retire", () => {
  it("sends only the service and the reason, as JSON", () => {
    const extra = { service: "legacy-mail", reason: "replaced", atMs: 1 };
    expect(retireRequest(extra, "http://127.0.0.1:4400/")).toEqual({
      method: "POST",
      url: "http://127.0.0.1:4400/api/trace-shape/retired",
      headers: { accept: "application/json", "content-type": "application/json" },
      body: '{"service":"legacy-mail","reason":"replaced"}',
    });
  });

  it("refuses a bad service, a bad reason and a bad base URL, with each problem", () => {
    const problemsOf = (service: string, reason: string, baseUrl?: string): readonly string[] => {
      try {
        retireRequest({ service, reason }, baseUrl);
      } catch (error) {
        if (error instanceof SinkInputError) return error.problems;
        throw error;
      }
      return [];
    };
    expect(problemsOf("x".repeat(255), "x".repeat(1000))).toEqual([]);
    expect(problemsOf(" ", "x".repeat(1001))).toEqual(["service must have from 1 to 255 characters, not only spaces", "reason must have from 1 to 1000 characters, not only spaces"]);
    expect(problemsOf("x".repeat(256), "stop", "ftp://127.0.0.1")).toEqual(["service must have from 1 to 255 characters, not only spaces", "baseUrl must be an http: or https: URL"]);
  });

  it("gives an error with the status for each other answer", () => {
    for (const status of [400, 413, 415, 500]) {
      expect(() => readRetireAnswer(status, "no"), String(status)).toThrow(new RegExp(`HTTP ${status} for POST /api/trace-shape/retired`));
    }
    expect(() => readRetireAnswer(400, JSON.stringify({ problems: ["reason must be a text"] }))).toThrow(SinkQueryError);
  });

  it("reads a gate with no check and no budget", () => {
    expect(readSinkAnswer("coverageFloors", 200, JSON.stringify({ floors: [], last: null }))).toEqual({ floors: [], last: null });
  });
});

describe("the procedures under a written plan of a sick server", () => {
  const stops: (() => Promise<void>)[] = [];
  afterEach(async () => {
    for (const stop of stops.splice(0).toReversed()) await stop();
  });

  it("gives the error of each sick answer, then the answer of the sink over HTTP", async () => {
    const seen: string[] = [];
    const server: Server = createServer((req, res) => {
      let body = "";
      req.on("data", (chunk: Buffer) => (body += chunk.toString()));
      req.on("end", () => {
        const request = `${req.method} ${new URL(req.url ?? "/", "http://sink").pathname}`;
        seen.push(`${request} ${body}`.trim());
        res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(CASES.find((entry) => entry.request === request)?.body));
      });
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    stops.push(
      () =>
        new Promise<void>((resolve) => {
          server.closeAllConnections();
          server.close(() => resolve());
        }),
    );
    const answer = (connection: number, status: number, body: string) =>
      ({ connection, direction: "up", at: { frame: 0 }, kind: "answer", status, fields: { "content-type": "application/json" }, body }) as const;
    const plan = faultPlanOf([
      answer(0, 503, "busy"),
      answer(1, 200, '[{"service":'),
      answer(2, 404, "Not Found"),
      { connection: 3, direction: "up", at: { byte: 0 }, kind: "reset" },
      { connection: 4, direction: "down", at: { frame: 0 }, kind: "stall", ms: 5_000 },
    ]);
    const proxy = await startFaultProxy({ target: { port: (server.address() as AddressInfo).port }, plan, protocol: "http" });
    stops.push(() => proxy.close());
    const host = `127.0.0.1:${proxy.port}`;
    const registry = createRegistry(createSinkModule({ fetch: createHostFetch({ allow: [host], publicHosts: false }), writeFetch: defaultSinkWriteFetch([host]) }));
    const call = async (name: string, input: object): Promise<unknown> =>
      outputValue(await invokePath(["sink", name], { ...input, baseUrl: `http://${host}`, timeoutMs: 500 }, { registry }), ["sink", name]);

    await expect(call("cardinality", {})).rejects.toMatchObject({ name: "SinkAnswerError", status: 503 });
    await expect(call("coverage", {})).rejects.toBeInstanceOf(SinkAnswerError);
    await expect(call("retireService", { service: "a", reason: "b" })).rejects.toMatchObject({ code: SINK_TOO_OLD, needs: "0.5.0" });
    await expect(call("exemplars", { query: "up" })).rejects.toThrow(/did not answer: the request failed/);
    await expect(call("retireService", { service: "a", reason: "b" })).rejects.toThrow(/did not answer: no answer in 500 ms/);
    seen.length = 0;
    for (const { name, input, output } of CASES) expect(await call(name, input), name).toEqual(output);
    expect(seen.at(-1)).toBe(`POST /api/trace-shape/retired {"service":"${SECRET}","reason":"${SECRET}"}`);
    expect(proxy.records.map((record) => record.kind)).toEqual(["answer", "answer", "answer", "reset", "stall"]);
  }, 60_000);
});
