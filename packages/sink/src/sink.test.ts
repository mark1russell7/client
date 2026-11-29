import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createRegistry, invokePath, outputValue, type ProcedurePath } from "@procedures/client";
import { createHostFetch, isHostNotAllowed } from "@procedures/http";
import {
  readSinkAnswer,
  sinkRequest,
  SinkAnswerError,
  SinkInputError,
  SinkQueryError,
  SINK_PARAMS,
  SINK_ROUTE_NAMES,
  SINK_ROUTES,
  type SinkQuery,
  type SinkRoute,
} from "./api.js";
import type { SinkFetch } from "./call.js";
import { createSinkModule, sinkModule, SINK_EFFECTS } from "./module.js";
import { DEFAULT_SINK_URL } from "./types.js";

/** The query routes of the sink, as `QUERY_ROUTES` of `@mark1russell7/otel-sink` names them */
const SINK_QUERY_ROUTES = ["GET /api/slowest", "GET /api/errors", "GET /api/services", "GET /api/trace", "GET /api/stats"] as const;

const TRACE = "0af7651916cd43dd8448eb211c80319c";

const span = {
  traceId: TRACE,
  spanId: "b7ad6b7169203331",
  parentId: null,
  service: "shop",
  name: "GET /cart",
  kind: 2,
  startMs: 1_764_000_000_000,
  durationMs: 812.5,
  status: 2,
  attributes: { "http.route": "/cart", "http.response.status_code": 500 },
};

const log = {
  timeMs: 1_764_000_000_100,
  service: "shop",
  severity: 17,
  body: "the cart failed",
  traceId: TRACE,
  spanId: "b7ad6b7169203331",
  attributes: {},
};

const serviceRow = { service: "shop", spans: 40, failed: 1, errorRate: 0.025, slowestMs: 812.5 };

const stats = {
  sizes: { spans: { rows: 40, bytes: 9000 }, logs: { rows: 1, bytes: 120 }, points: { rows: 0, bytes: 0 } },
  fileBytes: 65536,
  rules: {
    spans: { maxAgeMs: 259_200_000, maxBytes: 268_435_456 },
    logs: { maxAgeMs: 259_200_000, maxBytes: 268_435_456 },
    points: { maxAgeMs: 604_800_000, maxBytes: 134_217_728 },
  },
};

/** The body of the sink for each route */
const BODIES: { readonly [route in SinkRoute]: unknown } = {
  slowest: [span],
  errors: { spans: [span], logs: [log] },
  services: [serviceRow],
  trace: { spans: [span], logs: [log] },
  stats,
};

/** This function gives a query of the route with each parameter of `SINK_PARAMS` set. */
function fullQuery(route: SinkRoute): SinkQuery {
  if (route === "trace") return { route, id: TRACE };
  if (route === "stats") return { route };
  return { route, window: { since: 1_764_000_000_000, limit: 7, service: "shop" } };
}

describe("sinkRequest", () => {
  it("gives the URL and the parameters of each route, with the default base URL", () => {
    expect(sinkRequest({ route: "slowest", window: { since: 5, limit: 10, service: "shop" } }).url).toBe(
      "http://127.0.0.1:4328/api/slowest?since=5&limit=10&service=shop",
    );
    expect(sinkRequest({ route: "errors", window: { limit: 3 } }).url).toBe("http://127.0.0.1:4328/api/errors?limit=3");
    expect(sinkRequest({ route: "services" }).url).toBe("http://127.0.0.1:4328/api/services");
    expect(sinkRequest({ route: "trace", id: TRACE.toUpperCase() }).url).toBe(`http://127.0.0.1:4328/api/trace?id=${TRACE}`);
    expect(sinkRequest({ route: "stats" }).url).toBe("http://127.0.0.1:4328/api/stats");
    expect(sinkRequest({ route: "stats" }).headers).toEqual({ accept: "application/json" });
    expect(DEFAULT_SINK_URL).toBe("http://127.0.0.1:4328");
  });

  it("joins another base URL without a double slash, and encodes the service", () => {
    expect(sinkRequest({ route: "services", window: { service: "a b&c" } }, "http://localhost:4400/").url).toBe(
      "http://localhost:4400/api/services?service=a+b%26c",
    );
    expect(sinkRequest({ route: "stats" }, "https://sink.example/otel//").url).toBe("https://sink.example/otel/api/stats");
  });

  it("refuses a bad trace id, a bad window and a bad base URL", () => {
    expect(() => sinkRequest({ route: "trace", id: "xyz" })).toThrow(SinkInputError);
    expect(() => sinkRequest({ route: "trace", id: `${TRACE}0` })).toThrow(/32 hex digits/);
    expect(() => sinkRequest({ route: "slowest", window: { limit: 0 } })).toThrow(/limit must be a whole number from 1 to 1000/);
    expect(() => sinkRequest({ route: "errors", window: { limit: 1001 } })).toThrow(SinkInputError);
    expect(() => sinkRequest({ route: "errors", window: { limit: 2.5 } })).toThrow(SinkInputError);
    expect(() => sinkRequest({ route: "services", window: { since: -1 } })).toThrow(/since must be a time/);
    expect(() => sinkRequest({ route: "services", window: { service: "" } })).toThrow(/service must not be empty/);
    expect(() => sinkRequest({ route: "stats" }, "not a url")).toThrow(/is not a URL/);
    expect(() => sinkRequest({ route: "stats" }, "ftp://127.0.0.1:4328")).toThrow(/http: or https:/);
    expect(() => sinkRequest({ route: "stats" }, "http://127.0.0.1:4328/?x=1")).toThrow(/no query/);
    expect(() => sinkRequest({ route: "stats" }, "http://user:pw@127.0.0.1:4328")).toThrow(/no user name/);
  });

  // The probe of a class of bug: a parameter of the sink API that the builder does not pass
  it("covers each query route of the sink, and passes each parameter of each route", () => {
    expect(SINK_ROUTE_NAMES.map((route) => `GET ${SINK_ROUTES[route]}`)).toEqual([...SINK_QUERY_ROUTES]);
    for (const name of SINK_QUERY_ROUTES) {
      const route = SINK_ROUTE_NAMES.find((candidate) => `GET ${SINK_ROUTES[candidate]}` === name);
      expect(route, name).toBeDefined();
      const url = new URL(sinkRequest(fullQuery(route!)).url);
      expect(url.pathname, name).toBe(name.slice("GET ".length));
      expect([...url.searchParams.keys()].sort(), name).toEqual([...SINK_PARAMS[route!]].sort());
      for (const param of SINK_PARAMS[route!]) expect(url.searchParams.get(param), `${name} ${param}`).not.toBe("");
    }
  });
});

describe("readSinkAnswer", () => {
  it("reads a good answer of each route", () => {
    expect(readSinkAnswer("slowest", 200, JSON.stringify(BODIES.slowest))).toEqual({ spans: [span] });
    expect(readSinkAnswer("errors", 200, JSON.stringify(BODIES.errors))).toEqual({ spans: [span], logs: [log] });
    expect(readSinkAnswer("services", 200, JSON.stringify(BODIES.services))).toEqual({ services: [serviceRow] });
    expect(readSinkAnswer("trace", 200, JSON.stringify(BODIES.trace))).toEqual({ spans: [span], logs: [log] });
    expect(readSinkAnswer("stats", 200, JSON.stringify(BODIES.stats))).toEqual(stats);
  });

  it("throws the problems of a 400 answer of the sink", () => {
    const body = JSON.stringify({ problems: ["since must be a time in milliseconds from 0", "limit must be a whole number from 1 to 1000"] });
    let caught: unknown;
    try {
      readSinkAnswer("slowest", 400, body);
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(SinkQueryError);
    expect((caught as SinkQueryError).problems).toHaveLength(2);
    expect((caught as SinkQueryError).message).toMatch(/GET \/api\/slowest: since must be a time/);
  });

  it("throws for another status, a body that is not JSON and a body of an unknown shape", () => {
    expect(() => readSinkAnswer("stats", 404, "Not Found")).toThrow(/HTTP 404 .*no such route/);
    expect(() => readSinkAnswer("stats", 503, "")).toThrow(SinkAnswerError);
    expect(() => readSinkAnswer("stats", 400, "{}")).toThrow(SinkAnswerError);
    expect(() => readSinkAnswer("trace", 200, "<html>")).toThrow(/not JSON/);
    expect(() => readSinkAnswer("slowest", 200, JSON.stringify({ spans: [] }))).toThrow(/unknown shape/);
    expect(() => readSinkAnswer("services", 200, JSON.stringify([{ service: "shop" }]))).toThrow(SinkAnswerError);
  });
});

describe("the procedures", () => {
  /** A caller of the module with a fake fetch, or of the default module */
  const caller = (fetch?: SinkFetch) => {
    const registry = createRegistry(fetch === undefined ? sinkModule : createSinkModule({ fetch }));
    return async <T>(path: ProcedurePath, input: unknown): Promise<T> => (await outputValue(await invokePath(path, input, { registry }), path)) as T;
  };

  /** A fake fetch that gives the body of each route, and records each URL */
  const fakeSink = () => {
    const urls: string[] = [];
    const fetch: SinkFetch = async (url) => {
      urls.push(url);
      const route = SINK_ROUTE_NAMES.find((name) => new URL(url).pathname === SINK_ROUTES[name])!;
      return { status: 200, text: async () => JSON.stringify(BODIES[route]) };
    };
    return { urls, fetch };
  };

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("declares the same read-only network effects for each procedure", () => {
    expect(sinkModule.procedures.map((procedure) => procedure.path.join("."))).toEqual(["sink.slowest", "sink.errors", "sink.services", "sink.trace", "sink.stats"]);
    for (const procedure of sinkModule.procedures) expect(procedure.metadata.effects).toEqual(SINK_EFFECTS);
    expect(SINK_EFFECTS).toEqual({ reads: ["network"], writes: [], idempotent: true });
  });

  it("sends the input of each procedure to the fetch of the host, and gives the answer", async () => {
    const sink = fakeSink();
    const call = caller(sink.fetch);
    expect(await call(["sink", "slowest"], { since: 10, limit: 2, service: "shop" })).toEqual({ spans: [span] });
    expect(await call(["sink", "errors"], {})).toEqual({ spans: [span], logs: [log] });
    expect(await call(["sink", "services"], { baseUrl: "http://localhost:4400" })).toEqual({ services: [serviceRow] });
    expect(await call(["sink", "trace"], { id: TRACE })).toEqual({ spans: [span], logs: [log] });
    expect(await call(["sink", "stats"], {})).toEqual(stats);
    expect(sink.urls).toEqual([
      "http://127.0.0.1:4328/api/slowest?since=10&limit=2&service=shop",
      "http://127.0.0.1:4328/api/errors",
      "http://localhost:4400/api/services",
      `http://127.0.0.1:4328/api/trace?id=${TRACE}`,
      "http://127.0.0.1:4328/api/stats",
    ]);
  });

  it("refuses a bad trace id and a bad limit before any request", async () => {
    const fetch = vi.fn<SinkFetch>();
    const call = caller(fetch);
    await expect(call(["sink", "trace"], { id: "not-a-trace" })).rejects.toThrow(/32 hex digits/);
    await expect(call(["sink", "slowest"], { limit: 5000 })).rejects.toThrow();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("gives the problems of the sink, and a clear error when the sink does not answer", async () => {
    const refused = caller(async () => ({ status: 400, text: async () => JSON.stringify({ problems: ["limit must be a whole number from 1 to 1000"] }) }));
    await expect(refused(["sink", "services"], {})).rejects.toThrow(/refused the query GET \/api\/services/);
    const down = caller(async () => {
      throw new TypeError("fetch failed");
    });
    await expect(down(["sink", "stats"], {})).rejects.toThrow(/did not answer: the request failed. Is the sink started/);
  });

  it("goes through the host policy: the default module refuses another port and a public host", async () => {
    const global = vi.fn(async () => Response.json(stats));
    vi.stubGlobal("fetch", global);
    const call = caller();
    for (const baseUrl of ["http://127.0.0.1:9999", "http://10.0.0.5:4328", "http://93.184.216.34", "http://169.254.169.254"]) {
      const error = await call(["sink", "stats"], { baseUrl }).then(
        () => undefined,
        (caught: unknown) => caught,
      );
      expect(isHostNotAllowed(error), baseUrl).toBe(true);
    }
    expect(global).not.toHaveBeenCalled();
  });

  it("reads a real HTTP server on the loopback through createHostFetch", async () => {
    const server: Server = createServer((req, res) => {
      const body = req.url === "/api/stats" ? JSON.stringify(stats) : JSON.stringify({ problems: ["unknown"] });
      res.writeHead(req.url === "/api/stats" ? 200 : 400, { "content-type": "application/json" }).end(body);
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    try {
      const { port } = server.address() as AddressInfo;
      const call = caller(createHostFetch({ allow: [`127.0.0.1:${port}`], publicHosts: false }));
      expect(await call(["sink", "stats"], { baseUrl: `http://127.0.0.1:${port}` })).toEqual(stats);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
