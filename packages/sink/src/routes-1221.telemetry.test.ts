/**
 * The telemetry of the procedures of the sink routes of 12-21: the service graph, the events and the notes of the charts,
 * the alert rules with their silences, and the links. The shape of the traces and the spans of a function are here too.
 *
 * - A host call gives one server span with the RPC attributes, and one point of the call duration metric. The request
 *   gives one client span under it, and one point of the request duration metric. A good call gives no log record.
 * - A refusal of the sink, a sink that is too old and a sink that does not answer give spans with the status error, points
 *   with the error type, and one log record with the trace link of the client span.
 * - No signal holds a value of the input: no tag, no pattern, no text of a note, no matcher and no token of the host.
 */

import { ANNOTATION_ROUTES, QUERY_ROUTES, SILENCE_ROUTES } from "@mark1russell7/otel-sink/routes";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { context, SpanKind, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry, invokePath, outputValue, tracingInterceptor } from "@procedures/client";
import { SINK_INSTRUMENTATION, SINK_REQUEST_DURATION, SINK_REQUEST_FAILED, sendToSink, type SinkFetch } from "./call.js";
import { createSinkModule } from "./module.js";

/** A part of each text of the input. It has letters, so no duration of a point has it by chance. */
const SECRET = "zq7919";
const TOKEN = `Bearer token-${SECRET}`;
const NOW = 1_764_000_000_000;
const NOTE_ID = 7919;
const SILENCE_ID = "00000000-0000-4000-8000-000000007919";

/** The values of the input that no signal holds: the text, and the path of a note and of a silence */
const HIDDEN = [SECRET, `/api/annotations/${NOTE_ID}`, SILENCE_ID];

/** An answer of the sink: a status and a JSON body */
interface Answer {
  readonly status: number;
  readonly body: unknown;
}

/** One procedure: its route, a good input, a good answer and a refusal of the sink */
interface Case {
  readonly name: string;
  /** The method and the path template of the route */
  readonly route: string;
  /** The first version of the sink with the route */
  readonly needs: string;
  readonly input: unknown;
  /** The body of the sink with the status 200 */
  readonly body: unknown;
  /** The output of the procedure, when it is not the body */
  readonly output?: unknown;
  readonly refusal: Answer;
  /** The error type of the refusal on the server span */
  readonly refused: string;
}

const BAD_QUERY = { refusal: { status: 400, body: { problems: ["limit must be a whole number from 1 to 1000"] } }, refused: "SinkQueryError" };
const NOTE_REFUSED = { refusal: { status: 403, body: { message: "The request has no right to this change of a note" } }, refused: "SINK_NOTE_REFUSED" };
const SILENCE_REFUSED = { refusal: { status: 403, body: { error: "This sink takes no write of a silence from this request" } }, refused: "SINK_SILENCE_REFUSED" };

const LINK = { from: "metrics", to: "traces", key: "exemplar", precision: "exact", state: "live", reason: null };
const SILENCE = {
  id: SILENCE_ID,
  matchers: [{ label: "alertname", op: "=", value: `rule-${SECRET}` }],
  startsMs: NOW,
  endsMs: NOW + 3_600_000,
  comment: `the reason ${SECRET}`,
  createdBy: "ops",
  createdMs: NOW,
};

/** One good input and one good body of each procedure */
const CASES: readonly Case[] = [
  {
    name: "serviceGraph",
    route: "GET /api/service-graph",
    needs: "0.5.0",
    input: { since: 0, until: 600_000, service: `shop-${SECRET}` },
    body: { sinceMs: 0, untilMs: 600_000, nodes: [{ service: "shop", spans: 1, errors: 0 }], edges: [], truncated: false },
    ...BAD_QUERY,
  },
  {
    name: "traceShape",
    route: "GET /api/trace-shape",
    needs: "0.4.14",
    input: { since: 0, until: 600_000, limit: 5 },
    body: { traces: 0, crossService: 0, services: [] },
    ...BAD_QUERY,
  },
  {
    name: "chartEvents",
    route: "GET /api/chart-events",
    needs: "0.5.0",
    input: { names: [`release-${SECRET}.*`], tags: [`tenant-${SECRET}`] },
    body: { annotations: [], kinds: [], truncated: false },
    ...BAD_QUERY,
  },
  {
    name: "alerts",
    route: "GET /api/alerts",
    needs: "0.5.0",
    input: {},
    body: { rules: [], silences: [], contactPoints: [], policy: null },
    ...BAD_QUERY,
  },
  { name: "links", route: "GET /api/links", needs: "0.4.0", input: {}, body: [LINK], output: { links: [LINK] }, ...BAD_QUERY },
  {
    name: "flameSpans",
    route: "GET /api/flame/spans",
    needs: "0.6.0",
    input: { name: `render-${SECRET}`, file: `src/${SECRET}.ts` },
    body: { name: "render", file: null, profiles: 1, read: 1, precision: "window", linked: 0, windowMs: 10_000, spans: [] },
    ...BAD_QUERY,
  },
  {
    name: "addNote",
    route: "POST /api/annotations",
    needs: "0.5.0",
    input: { timeMs: NOW, text: `the cache ${SECRET} is cold`, tags: [`tenant-${SECRET}`] },
    body: { message: "Annotation added", id: 3 },
    output: { id: 3 },
    ...NOTE_REFUSED,
  },
  {
    name: "changeNote",
    route: "PATCH /api/annotations/{id}",
    needs: "0.5.0",
    input: { id: NOTE_ID, text: `the cache ${SECRET} is warm` },
    body: { message: "Annotation patched" },
    output: { id: NOTE_ID },
    ...NOTE_REFUSED,
  },
  {
    name: "deleteNote",
    route: "DELETE /api/annotations/{id}",
    needs: "0.5.0",
    input: { id: NOTE_ID },
    body: { message: "Annotation deleted" },
    output: { id: NOTE_ID },
    ...NOTE_REFUSED,
  },
  {
    name: "addSilence",
    route: "POST /api/alerts/silences",
    needs: "0.6.0",
    input: { matchers: SILENCE.matchers, endsMs: SILENCE.endsMs, comment: SILENCE.comment },
    body: SILENCE,
    ...SILENCE_REFUSED,
  },
  {
    name: "endSilence",
    route: "DELETE /api/alerts/silences/{id}",
    needs: "0.6.0",
    input: { id: SILENCE_ID },
    body: { id: SILENCE_ID },
    ...SILENCE_REFUSED,
  },
];

/**
 * The read routes that this file does not test. The routes of the coverage, of the pages, of TraceQL and of the stitched
 * trace have their own telemetry test. The other routes use the same request function as the routes of this file.
 */
const OTHER_READS: readonly string[] = [
  "GET /api/slowest",
  "GET /api/errors",
  "GET /api/services",
  "GET /api/trace",
  "GET /api/trace/stitched",
  "GET /api/events",
  "GET /api/points",
  "GET /api/stats",
  "GET /api/metrics",
  "GET /api/slo",
  "GET /api/logs",
  "GET /api/traces",
  "GET /api/logs/page",
  "GET /api/traces/page",
  "GET /api/names",
  "GET /api/logql",
  "GET /api/promql",
  "GET /api/exemplars",
  "GET /api/traceql",
  "GET /api/coverage",
  "GET /api/coverage/floors",
  "GET /api/cardinality",
  "GET /api/trace-shape/ratchet",
  "GET /api/trace-shape/retired",
  "GET /api/profiles",
  "GET /api/flame",
  "GET /api/health",
];

/** This function gives the fetch of a sink that gives one answer to each request. */
const answers =
  (status: number, body: unknown): SinkFetch =>
  async () => ({ status, text: async () => (typeof body === "string" ? body : JSON.stringify(body)) });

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

  /** This function calls a procedure as a host does, with the tracing interceptor and the given fetch for the reads and the writes. */
  const call = async (fetch: SinkFetch, { name, input }: Case): Promise<unknown> => {
    const headers = () => ({ authorization: TOKEN });
    const registry = createRegistry(createSinkModule({ fetch, writeFetch: fetch, noteHeaders: headers, silenceHeaders: headers }));
    const interceptors = [tracingInterceptor({ onSpan: () => undefined })];
    return outputValue(await invokePath(["sink", name], input, { registry, interceptors }), ["sink", name]);
  };

  /** This function gives the server span of a procedure and the client span of its request. There is one of each. */
  const ownSpans = async ({ name, route }: Case) => {
    const spans = await capture.spans();
    const servers = spans.filter((span) => span.instrumentationScope.name === "@procedures/client" && span.kind === SpanKind.SERVER && span.name === `sink.${name}`);
    const clients = spans.filter((span) => span.instrumentationScope.name === SINK_INSTRUMENTATION && span.kind === SpanKind.CLIENT);
    expect(servers).toHaveLength(1);
    expect(clients.map((span) => span.name)).toEqual([route]);
    return { server: servers[0]!, client: clients[0]! };
  };

  /** This function gives the error types of the points of the two duration metrics of a procedure. The point of a good call has none. */
  const errorTypes = async ({ name, route }: Case) => {
    const [method, template] = route.split(" ");
    const points = await capture.metricPoints();
    const types = (own: typeof points) => own.map((point) => point.attributes["error.type"]);
    return {
      calls: types(points.filter((point) => point.name === "rpc.server.call.duration" && point.attributes["rpc.method"] === `sink.${name}`)),
      requests: types(
        points.filter((point) => point.name === SINK_REQUEST_DURATION && point.attributes["http.request.method"] === method && point.attributes["url.template"] === template),
      ),
    };
  };

  /** This function gives the log records of this package. */
  const ownRecords = async () => (await capture.logRecords()).filter((record) => record.instrumentationScope.name === SINK_INSTRUMENTATION);

  /** This function checks that no span, no point and no log record holds a value of the input. */
  const expectNoSecret = async (): Promise<void> => {
    const signals = JSON.stringify({
      spans: (await capture.spans()).map(({ name, attributes, events, status }) => ({ name, attributes, events, status })),
      points: await capture.metricPoints(),
      records: (await capture.logRecords()).map(({ body, attributes }) => ({ body, attributes })),
    });
    for (const value of HIDDEN) expect(signals).not.toContain(value);
  };

  /** This function checks the one log record of a failed request: its level, its facts and the trace link of the client span. */
  const expectRecord = async (one: Case, facts: { readonly status?: number; readonly errorType: string }): Promise<void> => {
    const { client } = await ownSpans(one);
    const [method, template] = one.route.split(" ");
    const records = await ownRecords();
    expect(records).toHaveLength(1);
    const record = records[0]!;
    expect(record.severityText).toBe("WARN");
    expect(record.body).toBe(SINK_REQUEST_FAILED);
    expect(record.spanContext).toMatchObject({ traceId: client.spanContext().traceId, spanId: client.spanContext().spanId });
    expect(record.attributes).toEqual({
      "http.request.method": method,
      "url.template": template,
      "server.address": "127.0.0.1",
      "server.port": 4328,
      ...(facts.status === undefined ? {} : { "http.response.status_code": facts.status }),
      "error.type": facts.errorType,
    });
  };

  it("has a case for each write route of the notes and the silences that has a procedure", () => {
    const routes = CASES.map(({ route }) => route);
    // The route with PUT has no procedure: `routes-parity.test.ts` holds its reason.
    const writes = [...ANNOTATION_ROUTES, ...SILENCE_ROUTES].filter((route) => !/^(?:GET|PUT) /.test(route));
    expect(writes).toHaveLength(5);
    for (const route of writes) expect(routes).toContain(route);
  });

  it("has a case for each read route of the sink that is not in the list of the other reads", () => {
    const reads = CASES.map(({ route }) => route).filter((route) => (QUERY_ROUTES as readonly string[]).includes(route));
    // A new read route of the sink is in neither list, so this test fails until the route has a case.
    expect([...reads, ...OTHER_READS].sort()).toEqual([...QUERY_ROUTES].sort());
  });

  it("gives no log record when the caller cancels the request", async () => {
    const caller = new AbortController();
    const request = { method: "GET" as const, url: "http://127.0.0.1:4328/api/links", template: "/api/links", headers: {} };
    const sent = sendToSink(
      (_url, { signal }) => new Promise((_resolve, reject) => signal.addEventListener("abort", () => reject(signal.reason as Error))),
      request,
      { baseUrl: "http://127.0.0.1:4328", timeoutMs: 60_000, signal: caller.signal },
    );
    caller.abort();
    await expect(sent).rejects.toThrow(/did not answer: the request failed/);

    const clients = (await capture.spans()).filter((span) => span.kind === SpanKind.CLIENT);
    expect(clients.map((span) => span.status.code)).toEqual([SpanStatusCode.ERROR]);
    expect(await ownRecords()).toEqual([]);
  });

  for (const one of CASES) {
    const { name, needs, body, output, refusal, refused } = one;

    it(`gives a server span, a client span and two duration points for a call of sink.${name}, with no log record`, async () => {
      expect(await call(answers(200, body), one)).toEqual(output ?? body);

      const { server, client } = await ownSpans(one);
      expect(server.attributes).toMatchObject({ "rpc.method": `sink.${name}`, "rpc.system.name": "procedures" });
      expect(server.status.code).not.toBe(SpanStatusCode.ERROR);
      expect(client.parentSpanContext?.spanId).toBe(server.spanContext().spanId);
      expect(client.attributes).toMatchObject({ "server.address": "127.0.0.1", "server.port": 4328, "http.response.status_code": 200 });
      expect(client.attributes["error.type"]).toBeUndefined();
      expect(await errorTypes(one)).toEqual({ calls: [undefined], requests: [undefined] });
      expect(await ownRecords()).toEqual([]);
      await expectNoSecret();
    });

    it(`gives spans with the status error, points with the error type and one log record when the sink refuses sink.${name}`, async () => {
      await expect(call(answers(refusal.status, refusal.body), one)).rejects.toMatchObject(refused.startsWith("SINK_") ? { code: refused } : { name: refused });

      const { server, client } = await ownSpans(one);
      expect(server.status.code).toBe(SpanStatusCode.ERROR);
      expect(server.attributes["error.type"]).toBe(refused);
      expect(client.status.code).toBe(SpanStatusCode.ERROR);
      expect(client.attributes["error.type"]).toBe(String(refusal.status));
      expect(await errorTypes(one)).toEqual({ calls: [refused], requests: [String(refusal.status)] });
      await expectRecord(one, { status: refusal.status, errorType: String(refusal.status) });
      await expectNoSecret();
    });

    it(`gives the error type of SINK_TOO_OLD and one log record when an old sink answers sink.${name} with 404`, async () => {
      await expect(call(answers(404, "Not Found"), one)).rejects.toMatchObject({ code: "SINK_TOO_OLD", needs });

      const { server } = await ownSpans(one);
      expect(server.status.code).toBe(SpanStatusCode.ERROR);
      // The error type is the code of the error, so a dashboard tells an old sink from another failure.
      expect(server.attributes["error.type"]).toBe("SINK_TOO_OLD");
      expect(await errorTypes(one)).toEqual({ calls: ["SINK_TOO_OLD"], requests: ["404"] });
      await expectRecord(one, { status: 404, errorType: "404" });
      await expectNoSecret();
    });

    it(`gives one log record with no status when the sink does not answer sink.${name}`, async () => {
      const noAnswer: SinkFetch = async () => {
        throw new Error("connect ECONNREFUSED");
      };
      await expect(call(noAnswer, one)).rejects.toThrow(/did not answer: the request failed/);

      const { client } = await ownSpans(one);
      expect(client.status.code).toBe(SpanStatusCode.ERROR);
      expect(client.attributes["error.type"]).toBe("request_failed");
      expect((await errorTypes(one)).requests).toEqual(["request_failed"]);
      await expectRecord(one, { errorType: "request_failed" });
      await expectNoSecret();
    });
  }
});
