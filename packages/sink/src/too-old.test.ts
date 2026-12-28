import { ROOT_CONTEXT, trace, TraceFlags } from "@opentelemetry/api";
import { describe, expect, it } from "vitest";
import { createRegistry, invokePath, outputValue, type ProcedurePath } from "@procedures/client";
import {
  FIRST_SINK_VERSION,
  isSinkTooOld,
  readSinkAnswer,
  SinkAnswerError,
  SinkInputError,
  SinkQueryError,
  SinkTooOldError,
  SINK_ROUTE_NAMES,
  SINK_ROUTE_SINCE,
  SINK_ROUTES,
  SINK_TOO_OLD,
  SINK_UPGRADE_STEPS,
  type SinkRoute,
} from "./api.js";
import type { SinkFetch } from "./call.js";
import { createSinkModule } from "./module.js";
import { sinkErrorAttributes, sinkErrorRecord } from "./record.js";

/** The first version of `@mark1russell7/otel-sink` with each query route, from the release tags of the sink */
const RELEASED = {
  "/api/slowest": "0.1.0",
  "/api/errors": "0.1.0",
  "/api/services": "0.1.0",
  "/api/trace": "0.1.0",
  "/api/stats": "0.1.0",
  "/api/events": "0.1.4",
  "/api/points": "0.2.0",
  "/api/metrics": "0.2.0",
  "/api/slo": "0.3.3",
  "/api/logs": "0.4.0",
  "/api/links": "0.4.0",
  "/api/traces": "0.4.4",
  "/api/names": "0.4.4",
  "/api/logql": "0.4.5",
  "/api/promql": "0.4.7",
  "/api/health": "0.4.8",
  "/api/coverage": "0.4.11",
  "/api/profiles": "0.4.12",
  "/api/flame": "0.4.12",
  "/api/trace-shape": "0.4.14",
  "/api/trace-shape/ratchet": "0.4.16",
  "/api/chart-events": "0.5.0",
  "/api/annotations": "0.5.0",
  "/api/service-graph": "0.5.0",
  "/api/alerts": "0.5.0",
  "/api/traceql": "0.4.17",
  "/api/logs/page": "0.4.20",
  "/api/traces/page": "0.4.20",
  "/api/exemplars": "0.5.0",
  "/api/trace-shape/retired": "0.5.0",
  // The release after 0.5.0 is 0.6.0: the sink has no release 0.5.1
  "/api/coverage/floors": "0.6.0",
  "/api/cardinality": "0.6.0",
  "/api/alerts/silences": "0.6.0",
  "/api/trace/stitched": "0.6.0",
  "/api/flame/spans": "0.6.0",
};

/** The bodies of a 404: the text of a server, no text, JSON and a page */
const NOT_FOUND_BODIES = ["Not Found", "", JSON.stringify({ error: "not found" }), "<html><body>404</body></html>"];

/** The error of a call, or `undefined` when the call does not throw */
const caught = (call: () => unknown): unknown => {
  try {
    call();
  } catch (error) {
    return error;
  }
  return undefined;
};

const TRACE = "0af7651916cd43dd8448eb211c80319c";
const SPAN = "b7ad6b7169203331";
const FROM = trace.setSpanContext(ROOT_CONTEXT, { traceId: TRACE, spanId: SPAN, traceFlags: TraceFlags.SAMPLED });

describe("the first sink version of each route", () => {
  it("keeps the version of each route as the release tags of the sink give it", () => {
    expect(SINK_ROUTE_SINCE).toEqual(RELEASED);
    expect(FIRST_SINK_VERSION).toBe("0.1.0");
    for (const route of SINK_ROUTE_NAMES) expect(SINK_ROUTE_SINCE[SINK_ROUTES[route]], route).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it("gives the upgrade steps: the install of the newest sink, then a restart of its service", () => {
    expect(SINK_UPGRADE_STEPS).toEqual(["npm install --global @mark1russell7/otel-sink", "otel-sink service restart --env-file <the env file of the sink>"]);
  });
});

describe("a 404 of each route", () => {
  const newer = SINK_ROUTE_NAMES.filter((route) => SINK_ROUTE_SINCE[SINK_ROUTES[route]] !== FIRST_SINK_VERSION);
  const first = SINK_ROUTE_NAMES.filter((route) => !newer.includes(route));

  it("splits the routes into the routes of the first sink and the newer routes", () => {
    expect(first).toEqual(["slowest", "errors", "services", "trace", "stats"]);
    expect(newer).toHaveLength(27);
    expect(newer).toContain("chartEvents");
    expect(newer).toContain("profiles");
    expect(newer).toContain("flame");
    expect(newer).toContain("traceShape");
    expect(newer).toContain("traceShapeRatchet");
    for (const route of ["serviceGraph", "chartEvents", "alerts"] as const) expect(newer).toContain(route);
    expect(newer).toContain("traceql");
    expect(newer).toContain("stitchedTrace");
  });

  it("gives SINK_TOO_OLD with the route, the version that it needs and the upgrade steps, for each newer route", () => {
    for (const route of newer) {
      const path = SINK_ROUTES[route];
      const needs = RELEASED[path];
      for (const body of NOT_FOUND_BODIES) {
        const error = caught(() => readSinkAnswer(route, 404, body));
        expect(error, `${route} ${body}`).toBeInstanceOf(SinkTooOldError);
        expect(error, route).toBeInstanceOf(SinkAnswerError);
        expect(error, route).toMatchObject({
          name: "SinkAnswerError",
          code: SINK_TOO_OLD,
          retryable: false,
          status: 404,
          route,
          path,
          needs,
          steps: SINK_UPGRADE_STEPS,
        });
        const message = (error as Error).message;
        expect(message, route).toBe(
          `The sink is older than version ${needs}, the first version with the route GET ${path}. To upgrade the sink, run "${SINK_UPGRADE_STEPS[0]}", then "${SINK_UPGRADE_STEPS[1]}".`,
        );
        expect(message, route).not.toMatch(/HTTP 404/);
        expect(isSinkTooOld(error), route).toBe(true);
      }
    }
  });

  it("names the Profiles routes with the version 0.4.12", () => {
    expect(caught(() => readSinkAnswer("profiles", 404, "Not Found"))).toMatchObject({ code: "SINK_TOO_OLD", needs: "0.4.12", path: "/api/profiles" });
    expect(caught(() => readSinkAnswer("flame", 404, "Not Found"))).toMatchObject({ code: "SINK_TOO_OLD", needs: "0.4.12", path: "/api/flame" });
  });

  it("names the route of the shape with the version 0.4.14", () => {
    expect(caught(() => readSinkAnswer("traceShape", 404, "Not Found"))).toMatchObject({ code: "SINK_TOO_OLD", needs: "0.4.14", path: "/api/trace-shape" });
  });

  it("names the ratchet route of the shape with the version 0.4.16", () => {
    expect(caught(() => readSinkAnswer("traceShapeRatchet", 404, "Not Found"))).toMatchObject({ code: "SINK_TOO_OLD", needs: "0.4.16", path: "/api/trace-shape/ratchet" });
  });

  it("tells that the server is not a sink, for each route of the first sink", () => {
    for (const route of first) {
      for (const body of NOT_FOUND_BODIES) {
        const error = caught(() => readSinkAnswer(route, 404, body));
        expect(error, route).toBeInstanceOf(SinkAnswerError);
        expect(error, route).not.toBeInstanceOf(SinkTooOldError);
        expect(error, route).toMatchObject({ status: 404, route });
        expect((error as Error).message, route).toMatch(new RegExp(`GET ${SINK_ROUTES[route]}\\. Each version of the sink has this route, so the server is not a sink`));
        expect(isSinkTooOld(error), route).toBe(false);
      }
    }
  });

  it("keeps the other statuses as they were, with the route", () => {
    for (const status of [500, 502, 503, 401]) {
      const error = caught(() => readSinkAnswer("profiles", status, "down"));
      expect(error).toBeInstanceOf(SinkAnswerError);
      expect(error).not.toBeInstanceOf(SinkTooOldError);
      expect(error).toMatchObject({ status, route: "profiles" });
    }
    expect(caught(() => readSinkAnswer("logql", 400, JSON.stringify({ problems: ["x"], position: 2 })))).toMatchObject({ name: "SinkQueryError", route: "logql", position: 2 });
  });

  it("finds the code in a copy of the error from another face", () => {
    expect(isSinkTooOld({ code: "SINK_TOO_OLD", message: "The sink is older" })).toBe(true);
    expect(isSinkTooOld(new SinkAnswerError("x", 404, "stats"))).toBe(false);
    expect(isSinkTooOld(new Error("x"))).toBe(false);
    expect(isSinkTooOld(null)).toBe(false);
    expect(isSinkTooOld("SINK_TOO_OLD")).toBe(false);
  });
});

describe("the procedures on a sink that is too old", () => {
  /** A caller of the module with a fetch that answers 404 to each request */
  const oldSink = () => {
    const fetch: SinkFetch = async () => ({ status: 404, text: async () => "Not Found" });
    const registry = createRegistry(createSinkModule({ fetch }));
    return async (path: ProcedurePath, input: unknown): Promise<unknown> => outputValue(await invokePath(path, input, { registry }), path);
  };

  /** One good input of each procedure */
  const INPUTS: { readonly [route in SinkRoute]: unknown } = {
    slowest: {},
    errors: {},
    services: {},
    trace: { id: TRACE },
    stitchedTrace: { id: TRACE, hidden: ["payments"] },
    events: { name: "alerts.*" },
    points: { name: "nodejs.*" },
    stats: {},
    metrics: {},
    slo: {},
    alerts: {},
    logs: {},
    logsPage: {},
    links: {},
    traces: {},
    tracesPage: {},
    names: { of: "events" },
    logql: { query: '{service="shop"}' },
    promql: { query: "up" },
    traceql: { query: "{ status = error }", hidden: ["payments"] },
    traceShape: {},
    traceShapeRatchet: {},
    serviceGraph: {},
    profiles: {},
    flame: {},
    flameSpans: { name: "render" },
    chartEvents: { names: ["deploy.*"] },
    coverage: { keys: ["trace_id"] },
    coverageFloors: {},
    cardinality: {},
    exemplars: { query: "up" },
    retiredServices: {},
  };

  it("gives SINK_TOO_OLD from the procedure of each newer route, and not a sink from the others", async () => {
    const call = oldSink();
    for (const route of SINK_ROUTE_NAMES) {
      const needs = SINK_ROUTE_SINCE[SINK_ROUTES[route]];
      const failure = call(["sink", route], INPUTS[route]);
      if (needs === FIRST_SINK_VERSION) await expect(failure, route).rejects.toThrow(/the server is not a sink/);
      else await expect(failure, route).rejects.toMatchObject({ code: SINK_TOO_OLD, route, needs, message: expect.stringContaining(`older than version ${needs}`) });
    }
  });
});

describe("the error record of a sink error", () => {
  it("gives the record of SINK_TOO_OLD with its trace, its procedure and the version that the route needs", () => {
    const error = caught(() => readSinkAnswer("profiles", 404, "Not Found"));
    const record = sinkErrorRecord(error, { from: FROM, at: new Date(0), id: "r1" });
    expect(record).toEqual({
      format: "otel-ts.error/1",
      id: "r1",
      at: "1970-01-01T00:00:00.000Z",
      name: "SinkAnswerError",
      message: (error as Error).message,
      code: "SINK_TOO_OLD",
      causes: [{ name: "SinkAnswerError", message: (error as Error).message, code: "SINK_TOO_OLD" }],
      traceId: TRACE,
      spanId: SPAN,
      sampled: true,
      context: {},
      procedure: { name: "sink.profiles" },
      attributes: { "sink.route": "profiles", "url.path": "/api/profiles", "http.response.status_code": 404, "sink.version.needed": "0.4.12" },
    });
  });

  it("gives the facts of each kind of sink error, and none for another error", () => {
    expect(sinkErrorAttributes(caught(() => readSinkAnswer("stats", 404, "")))).toEqual({ "sink.route": "stats", "url.path": "/api/stats", "http.response.status_code": 404 });
    expect(sinkErrorAttributes(caught(() => readSinkAnswer("promql", 400, JSON.stringify({ problems: ["x"], position: 3 }))))).toEqual({
      "sink.route": "promql",
      "url.path": "/api/promql",
      "http.response.status_code": 400,
      "sink.query.position": 3,
    });
    expect(sinkErrorAttributes(new SinkQueryError("GET /api/slowest", ["x"]))).toEqual({ "http.response.status_code": 400 });
    expect(sinkErrorAttributes(new SinkInputError(["id must be a trace id of 32 hex digits"]))).toEqual({});
    expect(sinkErrorAttributes(new Error("x"))).toEqual({});
  });

  it("keeps the procedure and the facts of the caller, and has no trace without a span", () => {
    const error = caught(() => readSinkAnswer("flame", 404, ""));
    const record = sinkErrorRecord(error, { from: ROOT_CONTEXT, procedure: { name: "site.profiles.flame" }, attributes: { page: "/observability/" } });
    expect(record.procedure).toEqual({ name: "site.profiles.flame" });
    expect(record.attributes).toMatchObject({ "sink.version.needed": "0.4.12", page: "/observability/" });
    expect(record.traceId).toBeUndefined();
    const input = sinkErrorRecord(new SinkInputError(["limit must be a whole number from 1 to 1000"]), { from: FROM });
    expect(input.procedure).toBeUndefined();
    expect(input).toMatchObject({ name: "SinkInputError", traceId: TRACE, attributes: {} });
  });
});
