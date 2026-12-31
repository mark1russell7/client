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
import { CHART_ANSWER } from "../test/chart-events.js";
import { CARDINALITY, COVERAGE, COVERAGE_GATE, EXEMPLARS, RETIRED } from "../test/coverage.js";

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

const event = {
  timeMs: 1_764_000_000_200,
  service: "alerts-runtime",
  severity: 9,
  body: null,
  traceId: null,
  spanId: null,
  attributes: { "alerts.check": "joint", "alerts.window": "7d", "alerts.share": 0.846 },
  eventName: "alerts.uptime.window",
};

const point = { timeMs: 1_764_000_000_300, service: "shop", metric: "nodejs.eventloop.delay.p99", attributes: {}, value: 0.012, histogram: null };
const histogramPoint = {
  timeMs: 1_764_000_000_300,
  service: "shop",
  metric: "http.server.request.duration",
  attributes: { "http.route": "/cart" },
  value: 4.2,
  histogram: { count: 3, explicitBounds: [0.5, 1], bucketCounts: [1, 1, 1] },
};

const budget = {
  id: "alerts-joint",
  service: "alerts-runtime",
  objective: 0.999,
  windowMs: 604_800_000,
  unit: "ms",
  bad: 0,
  total: 0,
  complete: false,
  good: null,
  spent: null,
  burn: { "5m": null, "30m": null, "1h": null, "6h": null },
  fastBurn: false,
  slowBurn: false,
};

const reading = { series: 'otel_sink.store.bytes{signal="logs"}', at: "2026-12-03T02:36:37.997Z", value: 120 };

const linkRow = { from: "traces", to: "profiles", key: "span id on sample", precision: "exact", state: "missing", reason: "the sink stores no profiles" };

const traceRow = { traceId: TRACE, service: "shop", name: "POST /checkout", startMs: 1_764_000_000_000, durationMs: 900, spans: 2, failed: 0, services: ["payments", "shop"] };
const nameRow = { name: "charge", count: 3, lastMs: 1_764_000_000_100, services: ["payments"] };
const logqlLogs = { kind: "logs", records: [log] };
const logqlSeries = {
  kind: "series",
  stepMs: 60_000,
  series: [
    { labels: { service: "shop" }, points: [{ timeMs: 1_764_000_000_000, value: 2 }, { timeMs: 1_764_000_060_000, value: 0 }] },
    { labels: { service: "payments" }, points: [{ timeMs: 1_764_000_000_000, value: 0.5 }] },
  ],
  truncated: true,
};
const LOGQL = '{service="shop"} |= "declined"';
const promqlRange = {
  kind: "series",
  stepMs: 60_000,
  series: [
    { labels: { __name__: "http_server_duration_count", service: "shop" }, points: [{ timeMs: 1_764_000_000_000, value: 1.5 }, { timeMs: 1_764_000_060_000, value: 2 }] },
  ],
  truncated: false,
};
const promqlInstant = { kind: "series", stepMs: 0, series: [{ labels: { service: "shop" }, points: [{ timeMs: 1_764_000_000_000, value: 0.25 }] }], truncated: false };
const PROMQL = "sum by (service) (rate(http_server_duration_count[5m]))";
const TRACEQL = '{ resource.service.name = "shop" && status = error } | select(span.http.route)';
// The answer of a TraceQL query, as a sink of 0.4.17 gives it: one trace with its span set and the selected field
const traceqlAnswer = {
  traces: [
    {
      ...traceRow,
      matched: 1,
      spanSet: [
        {
          spanId: "b7ad6b7169203331",
          parentId: null,
          service: "shop",
          name: "POST /checkout",
          startMs: 1_764_000_000_000,
          durationMs: 900,
          status: 2,
          kind: 2,
          selected: { "span.http.route": "/checkout" },
        },
      ],
      partial: false,
    },
  ],
  scannedSpans: 2,
  scannedTraces: 1,
  complete: true,
};
const profileRow = {
  profileId: "4bf92f3577b34da6a3ce929d0e0e4736",
  service: "shop",
  timeMs: 1_764_000_000_000,
  durationMs: 10_000,
  sampleType: "cpu",
  sampleUnit: "nanoseconds",
  period: 10_000_000,
  stacks: 2,
  count: 3,
  total: 30_000_000,
};
// The totals add up: each node has its self value plus the totals of its children
const flameGraph = {
  sampleType: "cpu",
  sampleUnit: "nanoseconds",
  profiles: 1,
  root: {
    name: "(all)",
    file: "",
    self: 0,
    total: 30_000_000,
    children: [
      {
        name: "handle",
        file: "src/server.ts",
        self: 10_000_000,
        total: 30_000_000,
        children: [{ name: "render", file: "src/render.ts", self: 20_000_000, total: 20_000_000, children: [] }],
      },
    ],
  },
};

// The ratchet of a measure with a level, as a sink of 0.4.16 gives it: no silence fields
const holdVerdict = {
  service: "shop",
  measure: "depth",
  unit: "spans",
  better: "higher",
  at: "2026-12-11T00:05:00.000Z",
  ratchet: { n: 6, state: "hold", value: 4, level: 4, noise: 0.2, band: 0.6, limit: 3.4, steps: [{ at: 4, level: 4, band: 0.6 }] },
};
// A loss of a newer sink: the share of orphan spans grew past the limit, and the service still sends traces
const lossVerdict = {
  service: "shop",
  measure: "orphanShare",
  unit: "share",
  better: "lower",
  at: "2026-12-11T00:05:00.000Z",
  silentRuns: 0,
  longestGap: 1,
  quiet: false,
  ratchet: { n: 6, state: "loss", value: 0.2, level: 0.05, noise: 0.01, band: 0.05, limit: 0.1, steps: [{ at: 4, level: 0.05, band: 0.05 }] },
};
// A record with too few checks for a level
const fewVerdict = { ...lossVerdict, service: "payments", quiet: false, ratchet: { n: 2, state: "too-few", value: 0.1, level: null, noise: null, band: null, limit: null, steps: [] } };
const shapeRecord = { runs: 6, lastMs: 1_765_411_500_000, verdicts: [fewVerdict, holdVerdict, lossVerdict], losses: [lossVerdict] };

// The answer of GET /api/service-graph: two services and one edge
const serviceGraph = {
  sinceMs: 1_764_000_000_000,
  untilMs: 1_764_000_600_000,
  nodes: [
    { service: "payments", spans: 12, errors: 1 },
    { service: "shop", spans: 40, errors: 2 },
  ],
  edges: [{ client: "shop", server: "payments", calls: 12, ratePerS: 0.02, errors: 1, errorShare: 1 / 12, p50Ms: 40.5, p95Ms: 812.5, sampled: 12 }],
  truncated: false,
};

// The answer of GET /api/chart-events: a deploy region of an event record and a note of a person
const deployMark = {
  id: null,
  kind: "deploy",
  timeMs: 1_764_000_000_400,
  timeEndMs: 1_764_000_060_400,
  text: "deploy shop 1.4.2",
  tags: ["deploy", "shop"],
  service: "shop",
  url: "https://ci.example/runs/7",
  traceId: TRACE,
  spanId: "b7ad6b7169203331",
  login: null,
  attributes: { "annotation.time_end": 1_764_000_060_400, "annotation.tags": "shop" },
  createdMs: 1_764_000_000_400,
  updatedMs: 1_764_000_000_400,
};
const noteMark = { ...deployMark, id: 3, kind: "note", timeEndMs: null, text: "the cache is cold", tags: ["note"], service: null, url: null, traceId: null, spanId: null, login: "ops", attributes: {} };
const chartEvents = { annotations: [noteMark, deployMark], kinds: [{ kind: "deploy", count: 1 }, { kind: "note", count: 1 }], truncated: false };

// The answer of GET /api/alerts: one rule with one firing instance, one silence and a policy tree of two levels
const alertRule = {
  id: "shop-errors",
  title: "The shop fails",
  query: { language: "promql", text: 'sum(rate(http_server_errors_total{service="shop"}[5m]))', rangeMs: 300_000 },
  reduce: "max",
  condition: { op: ">", threshold: 0.1 },
  pendingMs: 60_000,
  labels: { team: "shop" },
  severity: "severe",
};
const alerts = {
  rules: [
    {
      rule: alertRule,
      evaluatedMs: 1_764_000_000_500,
      durationMs: 3.5,
      instances: [
        {
          instance: "4bf92f3577b34da6",
          state: "alerting",
          sinceMs: 1_764_000_000_000,
          activeMs: 1_763_999_940_000,
          value: 0.4,
          labels: { alertname: "shop-errors", team: "shop" },
          silencedBy: [],
          contactPoints: ["phone"],
        },
      ],
    },
  ],
  silences: [{ id: "maint", matchers: [{ label: "team", op: "=", value: "db" }], startsMs: 1_764_000_000_000, endsMs: 1_764_003_600_000, comment: "upgrade", active: true }],
  contactPoints: [{ name: "phone", kind: "ntfy", settings: { topic: "shop" } }],
  policy: { contactPoint: "phone", routes: [{ matchers: [{ label: "team", op: "=~", value: "shop|cart" }], contactPoint: "phone", continue: false }] },
};

// The answer of GET /api/trace-shape: one service with links, and one row of a sink with no links
const shapeRow = {
  service: "shop",
  spans: 40,
  traces: 10,
  spansPerTrace: { p50: 4, p90: 7.5 },
  deep: { count: 9, share: 0.9 },
  crossService: { count: 5, share: 0.5 },
  orphans: { count: 2, share: 0.05 },
  conventions: { count: 30, share: 0.75 },
  secrets: 0,
};
const traceShape = {
  traces: 12,
  crossService: 5,
  services: [{ ...shapeRow, service: "payments", linked: { count: 1, share: 0.025 }, danglingLinks: { count: 0, share: 0 } }, shapeRow],
};

/** The answer of a stitched trace: the queue of the shop, the job that continues its work, and a trace that a limit cut */
const JOB_TRACE = "4bf92f3577b34da6a3ce929d0e0e4736";
const stitched = {
  traces: [
    { traceId: TRACE, depth: 0, spans: [span], logs: [log], truncated: false },
    { traceId: JOB_TRACE, depth: 1, spans: [{ ...span, traceId: JOB_TRACE, spanId: "00f067aa0ba902b7", name: "job run" }], logs: [], truncated: true },
  ],
  junctions: [
    { from: { traceId: TRACE, spanId: span.spanId }, to: { traceId: JOB_TRACE, spanId: "00f067aa0ba902b7" }, shape: "junction", sides: "both", state: "open" },
    { from: { traceId: JOB_TRACE, spanId: "00f067aa0ba902b7" }, to: { traceId: "aa".repeat(16), spanId: "bb".repeat(8) }, shape: "link", sides: "back", state: "closed" },
  ],
  callers: [{ from: { traceId: "cc".repeat(16), spanId: "dd".repeat(8) }, to: { traceId: TRACE, spanId: span.spanId }, shape: "junction", sides: "forward", state: "missing" }],
  truncated: true,
};

/** The spans of a function: one span that a sample names */
const flameSpans = {
  name: "render",
  file: "src/render.ts",
  profiles: 1,
  read: 1,
  precision: "exact",
  linked: 0.75,
  windowMs: 10_000,
  spans: [{ ...span, overlapMs: 812.5, total: 20_000_000 }],
};

/** The body of the sink for each route */
const BODIES: { readonly [route in SinkRoute]: unknown } = {
  slowest: [span],
  errors: { spans: [span], logs: [log] },
  services: [serviceRow],
  trace: { spans: [span], logs: [log] },
  stitchedTrace: stitched,
  events: [event],
  points: [point, histogramPoint],
  stats,
  metrics: { readings: [reading] },
  slo: [budget],
  alerts,
  logs: [event, log],
  logsPage: { logs: [event, log], total: 5, next: "1764000000000000000-0-42" },
  links: [linkRow],
  traces: [traceRow],
  tracesPage: { traces: [traceRow], total: 1, next: null },
  names: [nameRow],
  logql: logqlLogs,
  promql: promqlRange,
  traceql: traceqlAnswer,
  traceShape,
  traceShapeRatchet: shapeRecord,
  serviceGraph,
  profiles: [profileRow],
  flame: flameGraph,
  flameSpans,
  chartEvents: CHART_ANSWER,
  coverage: COVERAGE,
  coverageFloors: COVERAGE_GATE,
  cardinality: CARDINALITY,
  exemplars: EXEMPLARS,
  retiredServices: RETIRED,
};

/** This function gives a query of the route with each parameter of `SINK_PARAMS` set. */
function fullQuery(route: SinkRoute): SinkQuery {
  if (route === "trace") return { route, id: TRACE };
  if (route === "stitchedTrace") return { route, id: TRACE, hidden: ["payments", "billing"] };
  if (route === "stats" || route === "metrics" || route === "slo" || route === "alerts" || route === "links" || route === "traceShapeRatchet" || route === "coverageFloors" || route === "retiredServices") return { route };
  const window = { since: 1_764_000_000_000, until: 1_764_000_600_000, limit: 7, service: "shop" };
  if (route === "events") return { route, window, name: "alerts.uptime.*", distinct: "alerts.window", order: "alerts.share" };
  if (route === "points") return { route, window, name: "nodejs.*" };
  if (route === "logs") return { route, window, severity: 9, text: "card declined" };
  if (route === "traces") return { route, window, name: "POST *", minMs: 250, status: 2 };
  if (route === "logsPage") return { route, window, severity: 9, text: "card declined", cursor: "1764000000000000000-1-7" };
  if (route === "tracesPage") return { route, window, name: "POST *", minMs: 250, status: 2, cursor: "1764000000000000000-7" };
  if (route === "names") return { route, window, of: "spans" };
  if (route === "logql") return { route, window, query: LOGQL, step: 60_000 };
  if (route === "promql") return { route, window, query: PROMQL, step: 60_000, time: 1_764_000_000_000 };
  if (route === "exemplars") return { route, window, query: PROMQL, step: 60_000, time: 1_764_000_000_000 };
  if (route === "coverage") return { route, window, keys: ["app.workspace.id", "trace_id"] };
  if (route === "traceql") return { route, window, query: TRACEQL, spans: 5, hidden: ["payments", "billing"] };
  if (route === "flame") return { route, window, type: "cpu", unit: "nanoseconds" };
  if (route === "flameSpans") return { route, window, type: "cpu", unit: "nanoseconds", name: "render", file: "src/render.ts", trace: TRACE, span: span.spanId };
  if (route === "chartEvents") return { route, window, names: ["deploy.*", "ci.run"], notes: false, tags: ["prod", "shop"], matchAny: true };
  return { route, window };
}

describe("sinkRequest", () => {
  it("gives the URL and the parameters of each route, with the default base URL", () => {
    expect(sinkRequest({ route: "slowest", window: { since: 5, limit: 10, service: "shop" } }).url).toBe(
      "http://127.0.0.1:4328/api/slowest?since=5&limit=10&service=shop",
    );
    expect(sinkRequest({ route: "errors", window: { limit: 3 } }).url).toBe("http://127.0.0.1:4328/api/errors?limit=3");
    expect(sinkRequest({ route: "services" }).url).toBe("http://127.0.0.1:4328/api/services");
    expect(sinkRequest({ route: "trace", id: TRACE.toUpperCase() }).url).toBe(`http://127.0.0.1:4328/api/trace?id=${TRACE}`);
    expect(sinkRequest({ route: "stitchedTrace", id: TRACE.toUpperCase() }).url).toBe(`http://127.0.0.1:4328/api/trace/stitched?id=${TRACE}`);
    expect(sinkRequest({ route: "stitchedTrace", id: TRACE, hidden: [] }).url).toBe(`http://127.0.0.1:4328/api/trace/stitched?id=${TRACE}`);
    expect(sinkRequest({ route: "stitchedTrace", id: TRACE, hidden: ["payments", "a b"] }).url).toBe(`http://127.0.0.1:4328/api/trace/stitched?id=${TRACE}&hidden=payments%2Ca+b`);
    expect(sinkRequest({ route: "events", name: "lag.*", order: "duration_ms", window: { limit: 20 } }).url).toBe("http://127.0.0.1:4328/api/events?limit=20&name=lag.*&order=duration_ms");
    expect(sinkRequest({ route: "stats" }).url).toBe("http://127.0.0.1:4328/api/stats");
    expect(sinkRequest({ route: "stats" }).headers).toEqual({ accept: "application/json" });
    expect(sinkRequest({ route: "events", name: "deploy.*", distinct: "deploy.id" }).url).toBe(
      "http://127.0.0.1:4328/api/events?name=deploy.*&distinct=deploy.id",
    );
    expect(sinkRequest({ route: "points", window: { since: 5, until: 9 }, name: "*" }).url).toBe("http://127.0.0.1:4328/api/points?since=5&until=9&name=*");
    expect(sinkRequest({ route: "logs", severity: 17 }).url).toBe("http://127.0.0.1:4328/api/logs?severity=17");
    expect(sinkRequest({ route: "logs", text: "100% a_b" }).url).toBe("http://127.0.0.1:4328/api/logs?text=100%25+a_b");
    expect(sinkRequest({ route: "traces", name: "GET *", minMs: 0.5, status: 0 }).url).toBe("http://127.0.0.1:4328/api/traces?name=GET+*&minMs=0.5&status=0");
    expect(sinkRequest({ route: "traces" }).url).toBe("http://127.0.0.1:4328/api/traces");
    expect(sinkRequest({ route: "names", window: { limit: 1000 }, of: "metrics" }).url).toBe("http://127.0.0.1:4328/api/names?limit=1000&of=metrics");
    expect(sinkRequest({ route: "logql", query: LOGQL }).url).toBe("http://127.0.0.1:4328/api/logql?query=%7Bservice%3D%22shop%22%7D+%7C%3D+%22declined%22");
    expect(sinkRequest({ route: "logql", window: { since: 0, until: 999_000 }, query: "sum(rate({service=~\".+\"}[5m]))", step: 1000 }).url).toBe(
      "http://127.0.0.1:4328/api/logql?since=0&until=999000&query=sum%28rate%28%7Bservice%3D%7E%22.%2B%22%7D%5B5m%5D%29%29&step=1000",
    );
    expect(sinkRequest({ route: "promql", query: "up" }).url).toBe("http://127.0.0.1:4328/api/promql?query=up");
    expect(sinkRequest({ route: "promql", window: { since: 0, until: 999_000, service: "shop" }, query: PROMQL, step: 1000 }).url).toBe(
      "http://127.0.0.1:4328/api/promql?since=0&until=999000&service=shop&query=sum+by+%28service%29+%28rate%28http_server_duration_count%5B5m%5D%29%29&step=1000",
    );
    expect(sinkRequest({ route: "promql", query: "up", time: 1_764_000_000_000 }).url).toBe("http://127.0.0.1:4328/api/promql?query=up&time=1764000000000");
    expect(sinkRequest({ route: "traceql", query: "{}" }).url).toBe("http://127.0.0.1:4328/api/traceql?query=%7B%7D");
    expect(sinkRequest({ route: "traceql", query: "{}", hidden: [] }).url).toBe("http://127.0.0.1:4328/api/traceql?query=%7B%7D");
    expect(sinkRequest({ route: "traceql", window: { since: 0, limit: 20, service: "shop" }, query: "{ status = error }", spans: 10, hidden: ["payments", "billing"] }).url).toBe(
      "http://127.0.0.1:4328/api/traceql?since=0&limit=20&service=shop&query=%7B+status+%3D+error+%7D&spans=10&hidden=payments%2Cbilling",
    );
    for (const route of ["metrics", "slo", "links"] as const) expect(sinkRequest({ route }).url).toBe(`http://127.0.0.1:4328/api/${route}`);
    expect(sinkRequest({ route: "traceShapeRatchet" }).url).toBe("http://127.0.0.1:4328/api/trace-shape/ratchet");
    expect(sinkRequest({ route: "alerts" }).url).toBe("http://127.0.0.1:4328/api/alerts");
    expect(sinkRequest({ route: "traceShape", window: { since: 5, until: 9, limit: 20, service: "shop" } }).url).toBe(
      "http://127.0.0.1:4328/api/trace-shape?since=5&until=9&limit=20&service=shop",
    );
    expect(sinkRequest({ route: "serviceGraph", window: { since: 5, until: 9, limit: 20, service: "shop" } }).url).toBe(
      "http://127.0.0.1:4328/api/service-graph?since=5&until=9&limit=20&service=shop",
    );
    expect(sinkRequest({ route: "chartEvents" }).url).toBe("http://127.0.0.1:4328/api/chart-events");
    expect(sinkRequest({ route: "chartEvents", names: ["deploy", "ci.*"], notes: false, tags: ["shop", "prod"], matchAny: true }).url).toBe(
      "http://127.0.0.1:4328/api/chart-events?name=deploy%2Cci.*&notes=false&tags=shop%2Cprod&matchAny=true",
    );
    expect(sinkRequest({ route: "chartEvents", names: [], tags: [] }).url).toBe("http://127.0.0.1:4328/api/chart-events");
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
    expect(() => sinkRequest({ route: "slowest", window: { since: 10, until: 10 } })).toThrow(/until must be a time in milliseconds after since/);
    expect(() => sinkRequest({ route: "errors", window: { until: -1 } })).toThrow(/until must be/);
    expect(() => sinkRequest({ route: "events", name: "" })).toThrow(/name must be an event name/);
    expect(() => sinkRequest({ route: "events", name: "a*b" })).toThrow(/name must be an event name/);
    expect(() => sinkRequest({ route: "points", name: "**" })).toThrow(/name must be a metric name/);
    expect(() => sinkRequest({ route: "events", name: "a", distinct: 'x"y' })).toThrow(/no double quote/);
    expect(() => sinkRequest({ route: "events", name: "a", distinct: "" })).toThrow(/no double quote/);
    for (const order of ["", 'x"y']) expect(() => sinkRequest({ route: "events", name: "a", order })).toThrow(/order must be an attribute key with no double quote/);
    expect(() => sinkRequest({ route: "stitchedTrace", id: "xyz" })).toThrow(/32 hex digits/);
    for (const hidden of [[""], ["shop,payments"], Array.from({ length: 101 }, (_, index) => `service-${index}`)]) {
      expect(() => sinkRequest({ route: "stitchedTrace", id: TRACE, hidden })).toThrow(/hidden must be at most 100 service names, each not empty and with no comma/);
    }
    expect(() => sinkRequest({ route: "logs", severity: 0 })).toThrow(/severity must be a severity number of OTLP from 1 to 24/);
    expect(() => sinkRequest({ route: "logs", severity: 25 })).toThrow(SinkInputError);
    expect(() => sinkRequest({ route: "logs", severity: 9.5 })).toThrow(SinkInputError);
    expect(() => sinkRequest({ route: "logs", text: "" })).toThrow(/text must have from 1 to 200 characters/);
    expect(() => sinkRequest({ route: "logs", text: "x".repeat(201) })).toThrow(SinkInputError);
    expect(() => sinkRequest({ route: "traces", name: "a*b" })).toThrow(/name must be a span name/);
    expect(() => sinkRequest({ route: "traces", minMs: -1 })).toThrow(/minMs must be a duration/);
    expect(() => sinkRequest({ route: "traces", minMs: Number.NaN })).toThrow(SinkInputError);
    expect(() => sinkRequest({ route: "traces", status: 3 })).toThrow(/status must be a status code of OTLP/);
    expect(() => sinkRequest({ route: "names", of: "profiles" as "spans" })).toThrow(/of must be one of metrics, spans, events/);
    expect(() => sinkRequest({ route: "logql", query: "" })).toThrow(/query must be a LogQL query of 1 to 4096 characters/);
    expect(() => sinkRequest({ route: "logql", query: "  " })).toThrow(SinkInputError);
    expect(() => sinkRequest({ route: "logql", query: "x".repeat(4097) })).toThrow(SinkInputError);
    expect(() => sinkRequest({ route: "logql", query: "x".repeat(4096) })).not.toThrow();
    expect(() => sinkRequest({ route: "logql", query: LOGQL, step: 0 })).toThrow(/step must be a whole number of milliseconds from 1/);
    expect(() => sinkRequest({ route: "logql", query: LOGQL, step: 1.5 })).toThrow(SinkInputError);
    expect(() => sinkRequest({ route: "logql", window: { since: 0, until: 1_000_000 }, query: LOGQL, step: 1000 })).toThrow(/step must give at most 1000 points/);
    expect(() => sinkRequest({ route: "logql", window: { since: 0, until: 999_999 }, query: LOGQL, step: 1000 })).not.toThrow();
    expect(() => sinkRequest({ route: "promql", query: "" })).toThrow(/query must be a PromQL query of 1 to 4096 characters/);
    expect(() => sinkRequest({ route: "promql", query: "  " })).toThrow(SinkInputError);
    expect(() => sinkRequest({ route: "promql", query: "x".repeat(4097) })).toThrow(SinkInputError);
    expect(() => sinkRequest({ route: "promql", query: "x".repeat(4096) })).not.toThrow();
    expect(() => sinkRequest({ route: "promql", query: PROMQL, step: 0 })).toThrow(/step must be a whole number of milliseconds from 1/);
    expect(() => sinkRequest({ route: "promql", query: PROMQL, step: 1.5 })).toThrow(SinkInputError);
    expect(() => sinkRequest({ route: "promql", window: { since: 0, until: 1_000_000 }, query: PROMQL, step: 1000 })).toThrow(/step must give at most 1000 points/);
    expect(() => sinkRequest({ route: "promql", window: { since: 0, until: 999_999 }, query: PROMQL, step: 1000 })).not.toThrow();
    expect(() => sinkRequest({ route: "promql", query: PROMQL, time: -1 })).toThrow(/time must be a time in milliseconds from 0/);
    expect(() => sinkRequest({ route: "promql", query: PROMQL, time: Number.NaN })).toThrow(SinkInputError);
    expect(() => sinkRequest({ route: "traceql", query: "" })).toThrow(/query must be a TraceQL query of 1 to 4096 characters/);
    expect(() => sinkRequest({ route: "traceql", query: "  " })).toThrow(SinkInputError);
    expect(() => sinkRequest({ route: "traceql", query: "x".repeat(4097) })).toThrow(SinkInputError);
    expect(() => sinkRequest({ route: "traceql", query: "x".repeat(4096) })).not.toThrow();
    for (const spans of [0, 101, 2.5, Number.NaN]) expect(() => sinkRequest({ route: "traceql", query: TRACEQL, spans })).toThrow(/spans must be a whole number from 1 to 100/);
    expect(() => sinkRequest({ route: "traceql", query: TRACEQL, spans: 100 })).not.toThrow();
    for (const hidden of [[""], ["shop,payments"], Array.from({ length: 101 }, (_, index) => `service-${index}`)]) {
      expect(() => sinkRequest({ route: "traceql", query: TRACEQL, hidden })).toThrow(/hidden must be at most 100 service names, each not empty and with no comma/);
    }
    // As in the sink, an instant query has one point, so its step is not examined
    expect(() => sinkRequest({ route: "promql", query: PROMQL, time: 0, step: 0 })).not.toThrow();
    expect(() => sinkRequest({ route: "flame", type: "" })).toThrow(/type must have 1 to 100 characters/);
    expect(() => sinkRequest({ route: "flame", unit: "x".repeat(101) })).toThrow(/unit must have 1 to 100 characters/);
    expect(() => sinkRequest({ route: "flame", type: "x".repeat(100), unit: "bytes" })).not.toThrow();
    expect(() => sinkRequest({ route: "flameSpans", name: "" })).toThrow(/name must have 1 to 1000 characters/);
    expect(() => sinkRequest({ route: "flameSpans", name: "x".repeat(1001) })).toThrow(/name must have 1 to 1000 characters/);
    expect(() => sinkRequest({ route: "flameSpans", name: "render", file: "x".repeat(1001) })).toThrow(/file must have 1000 characters at most/);
    expect(() => sinkRequest({ route: "flameSpans", name: "render", trace: "xyz" })).toThrow(/trace must be a trace id of 32 hex digits/);
    expect(() => sinkRequest({ route: "flameSpans", name: "render", span: TRACE })).toThrow(/span must be a span id of 16 hex digits/);
    expect(() => sinkRequest({ route: "flameSpans", name: "render", unit: "" })).toThrow(/unit must have 1 to 100 characters/);
    // A function with no known file has an empty file in the flame graph, so the request sends an empty file too.
    expect(sinkRequest({ route: "flameSpans", name: "x".repeat(1000), file: "" }).url).toMatch(/\?name=x{1000}&file=$/);
    expect(sinkRequest({ route: "flameSpans", name: "render", trace: TRACE.toUpperCase(), span: "B7AD6B7169203331" }).url).toBe(
      `http://127.0.0.1:4328/api/flame/spans?name=render&trace=${TRACE}&span=b7ad6b7169203331`,
    );
    expect(() => sinkRequest({ route: "serviceGraph", window: { since: 0, until: 86_400_001 } })).toThrow(/at most 24 hours/);
    expect(() => sinkRequest({ route: "serviceGraph", window: { since: 0, until: 86_400_000 } })).not.toThrow();
    expect(() => sinkRequest({ route: "serviceGraph", window: { limit: 0 } })).toThrow(SinkInputError);
    expect(() => sinkRequest({ route: "chartEvents", names: ["a*b"] })).toThrow(/each name must be an event name/);
    expect(() => sinkRequest({ route: "chartEvents", names: ["a,b"] })).toThrow(/no comma/);
    expect(() => sinkRequest({ route: "chartEvents", names: [""] })).toThrow(SinkInputError);
    expect(() => sinkRequest({ route: "chartEvents", names: Array.from({ length: 33 }, (_, i) => `e${i}`) })).toThrow(/at most 32 patterns/);
    expect(() => sinkRequest({ route: "chartEvents", names: Array.from({ length: 32 }, (_, i) => `e${i}`) })).not.toThrow();
    expect(() => sinkRequest({ route: "chartEvents", tags: ["a,b"] })).toThrow(/each tag must have .* no comma/);
    expect(() => sinkRequest({ route: "chartEvents", tags: [" "] })).toThrow(SinkInputError);
    expect(() => sinkRequest({ route: "chartEvents", tags: Array.from({ length: 17 }, (_, i) => `t${i}`) })).toThrow(/at most 16 tags/);
    expect(() => sinkRequest({ route: "stats" }, "not a url")).toThrow(/is not a URL/);
    expect(() => sinkRequest({ route: "stats" }, "ftp://127.0.0.1:4328")).toThrow(/http: or https:/);
    expect(() => sinkRequest({ route: "stats" }, "http://127.0.0.1:4328/?x=1")).toThrow(/no query/);
    expect(() => sinkRequest({ route: "stats" }, "http://user:pw@127.0.0.1:4328")).toThrow(/no user name/);
  });

  // The probe of a class of bug: a parameter of the sink API that the builder does not pass
  // `routes-parity.test.ts` compares the routes with the list of the sink.
  it("passes each parameter of each route", () => {
    for (const route of SINK_ROUTE_NAMES) {
      const url = new URL(sinkRequest(fullQuery(route)).url);
      expect(url.pathname, route).toBe(SINK_ROUTES[route]);
      expect([...url.searchParams.keys()].sort(), route).toEqual([...SINK_PARAMS[route]].sort());
      for (const param of SINK_PARAMS[route]) expect(url.searchParams.get(param), `${route} ${param}`).not.toBe("");
    }
  });
});

describe("readSinkAnswer", () => {
  it("reads a good answer of each route", () => {
    expect(readSinkAnswer("slowest", 200, JSON.stringify(BODIES.slowest))).toEqual({ spans: [span] });
    expect(readSinkAnswer("errors", 200, JSON.stringify(BODIES.errors))).toEqual({ spans: [span], logs: [log] });
    expect(readSinkAnswer("services", 200, JSON.stringify(BODIES.services))).toEqual({ services: [serviceRow] });
    expect(readSinkAnswer("trace", 200, JSON.stringify(BODIES.trace))).toEqual({ spans: [span], logs: [log] });
    expect(readSinkAnswer("stitchedTrace", 200, JSON.stringify(BODIES.stitchedTrace))).toEqual(stitched);
    expect(readSinkAnswer("stats", 200, JSON.stringify(BODIES.stats))).toEqual(stats);
    expect(readSinkAnswer("events", 200, JSON.stringify(BODIES.events))).toEqual({ events: [event] });
    expect(readSinkAnswer("points", 200, JSON.stringify(BODIES.points))).toEqual({ points: [point, histogramPoint] });
    expect(readSinkAnswer("metrics", 200, JSON.stringify(BODIES.metrics))).toEqual({ readings: [reading] });
    expect(readSinkAnswer("slo", 200, JSON.stringify(BODIES.slo))).toEqual({ budgets: [budget] });
    expect(readSinkAnswer("logs", 200, JSON.stringify(BODIES.logs))).toEqual({ logs: [event, log] });
    expect(readSinkAnswer("links", 200, JSON.stringify(BODIES.links))).toEqual({ links: [linkRow] });
    expect(readSinkAnswer("traces", 200, JSON.stringify(BODIES.traces))).toEqual({ traces: [traceRow] });
    expect(readSinkAnswer("names", 200, JSON.stringify(BODIES.names))).toEqual({ names: [nameRow] });
    expect(readSinkAnswer("logql", 200, JSON.stringify(BODIES.logql))).toEqual(logqlLogs);
    expect(readSinkAnswer("promql", 200, JSON.stringify(BODIES.promql))).toEqual(promqlRange);
    expect(readSinkAnswer("traceql", 200, JSON.stringify(BODIES.traceql))).toEqual(traceqlAnswer);
    expect(readSinkAnswer("profiles", 200, JSON.stringify(BODIES.profiles))).toEqual({ profiles: [profileRow] });
    expect(readSinkAnswer("flame", 200, JSON.stringify(BODIES.flame))).toEqual(flameGraph);
    expect(readSinkAnswer("traceShape", 200, JSON.stringify(BODIES.traceShape))).toEqual(traceShape);
    expect(readSinkAnswer("traceShapeRatchet", 200, JSON.stringify(BODIES.traceShapeRatchet))).toEqual(shapeRecord);
    expect(readSinkAnswer("chartEvents", 200, JSON.stringify(BODIES.chartEvents))).toEqual(CHART_ANSWER);
    expect(readSinkAnswer("serviceGraph", 200, JSON.stringify(BODIES.serviceGraph))).toEqual(serviceGraph);
    expect(readSinkAnswer("chartEvents", 200, JSON.stringify(chartEvents))).toEqual(chartEvents);
    expect(readSinkAnswer("alerts", 200, JSON.stringify(BODIES.alerts))).toEqual(alerts);
  });

  it("reads the shape of the traces of a window with no span, and refuses a row with no share or with no spans of each trace", () => {
    const empty = { traces: 0, crossService: 0, services: [] };
    expect(readSinkAnswer("traceShape", 200, JSON.stringify(empty))).toEqual(empty);
    const withRow = (change: object) => JSON.stringify({ ...traceShape, services: [{ ...shapeRow, ...change }] });
    expect(() => readSinkAnswer("traceShape", 200, withRow({ orphans: { count: 2 } }))).toThrow(/unknown shape/);
    expect(() => readSinkAnswer("traceShape", 200, withRow({ spansPerTrace: null }))).toThrow(SinkAnswerError);
    expect(() => readSinkAnswer("traceShape", 200, withRow({ linked: 3 }))).toThrow(SinkAnswerError);
    // The answer of the ratchet is a different shape
    expect(() => readSinkAnswer("traceShape", 200, JSON.stringify(shapeRecord))).toThrow(/unknown shape/);
  });

  it("reads the answers of the new routes of 12-21 with no rows, and refuses a bad shape", () => {
    expect(readSinkAnswer("alerts", 200, JSON.stringify({ rules: [], silences: [], contactPoints: [], policy: null }))).toEqual({
      rules: [],
      silences: [],
      contactPoints: [],
      policy: null,
    });
    expect(readSinkAnswer("serviceGraph", 200, JSON.stringify({ ...serviceGraph, nodes: [], edges: [] })).edges).toEqual([]);
    expect(readSinkAnswer("chartEvents", 200, JSON.stringify({ annotations: [], kinds: [], truncated: true })).truncated).toBe(true);
    const deepPolicy = { contactPoint: "phone", routes: [{ routes: [{ routes: [{ contactPoint: "mail", repeatIntervalMs: 60_000 }] }] }] };
    expect(readSinkAnswer("alerts", 200, JSON.stringify({ ...alerts, policy: deepPolicy })).policy).toEqual(deepPolicy);
    const instance = alerts.rules[0]!.instances[0]!;
    const withState = (state: string) => JSON.stringify({ ...alerts, rules: [{ ...alerts.rules[0], instances: [{ ...instance, state }] }] });
    expect(() => readSinkAnswer("alerts", 200, withState("firing"))).toThrow(/unknown shape/);
    expect(() => readSinkAnswer("alerts", 200, JSON.stringify({ ...alerts, policy: { routes: [{ matchers: [{ label: "a", op: "~", value: "b" }] }] } }))).toThrow(SinkAnswerError);
    expect(() => readSinkAnswer("serviceGraph", 200, JSON.stringify({ ...serviceGraph, edges: [{ client: "shop" }] }))).toThrow(/unknown shape/);
    expect(() => readSinkAnswer("chartEvents", 200, JSON.stringify([deployMark]))).toThrow(/unknown shape/);
  });

  it("reads the record of the shape checks of an older sink and of a sink with no check, and refuses a bad verdict", () => {
    const record = readSinkAnswer("traceShapeRatchet", 200, JSON.stringify(shapeRecord));
    expect(record.verdicts[1]).not.toHaveProperty("quiet");
    expect(record.losses.map((verdict) => [verdict.service, verdict.measure, verdict.ratchet.state])).toEqual([["shop", "orphanShare", "loss"]]);
    expect(readSinkAnswer("traceShapeRatchet", 200, JSON.stringify({ runs: 0, lastMs: null, verdicts: [], losses: [] }))).toEqual({ runs: 0, lastMs: null, verdicts: [], losses: [] });
    const bad = (verdict: unknown) => JSON.stringify({ ...shapeRecord, verdicts: [verdict] });
    expect(() => readSinkAnswer("traceShapeRatchet", 200, bad({ ...lossVerdict, ratchet: { ...lossVerdict.ratchet, state: "worse" } }))).toThrow(/unknown shape/);
    expect(() => readSinkAnswer("traceShapeRatchet", 200, bad({ ...lossVerdict, better: "up" }))).toThrow(SinkAnswerError);
    expect(() => readSinkAnswer("traceShapeRatchet", 200, bad({ ...lossVerdict, quiet: "no" }))).toThrow(SinkAnswerError);
    expect(() => readSinkAnswer("traceShapeRatchet", 200, bad({ ...holdVerdict, ratchet: { ...holdVerdict.ratchet, level: undefined } }))).toThrow(SinkAnswerError);
    expect(() => readSinkAnswer("traceShapeRatchet", 200, JSON.stringify(shapeRecord.verdicts))).toThrow(SinkAnswerError);
    expect(() => readSinkAnswer("traceShapeRatchet", 200, JSON.stringify({ ...shapeRecord, lastMs: "today" }))).toThrow(SinkAnswerError);
  });

  it("reads a profile with no id and no period, and refuses a flame graph with a bad node", () => {
    const bare = { ...profileRow, profileId: null, period: null };
    expect(readSinkAnswer("profiles", 200, JSON.stringify([bare]))).toEqual({ profiles: [bare] });
    expect(() => readSinkAnswer("profiles", 200, JSON.stringify({ profiles: [profileRow] }))).toThrow(SinkAnswerError);
    const badChild = { ...flameGraph, root: { ...flameGraph.root, children: [{ name: "x", file: "", self: 1, total: "1", children: [] }] } };
    expect(() => readSinkAnswer("flame", 200, JSON.stringify(badChild))).toThrow(SinkAnswerError);
    expect(() => readSinkAnswer("flame", 200, JSON.stringify({ ...flameGraph, root: undefined }))).toThrow(SinkAnswerError);
  });

  it("reads the spans of a function by samples and by time, and refuses a list with a bad precision or a bad span", () => {
    expect(readSinkAnswer("flameSpans", 200, JSON.stringify(flameSpans))).toEqual(flameSpans);
    const byTime = { ...flameSpans, file: null, precision: "window", linked: 0, spans: [{ ...span, overlapMs: 3, total: null }] };
    expect(readSinkAnswer("flameSpans", 200, JSON.stringify(byTime))).toEqual(byTime);
    expect(() => readSinkAnswer("flameSpans", 200, JSON.stringify({ ...flameSpans, precision: "near" }))).toThrow(SinkAnswerError);
    expect(() => readSinkAnswer("flameSpans", 200, JSON.stringify({ ...flameSpans, spans: [span] }))).toThrow(SinkAnswerError);
  });

  it("reads the series of a range and an instant PromQL query, and refuses the answer of a log query", () => {
    expect(readSinkAnswer("promql", 200, JSON.stringify(promqlRange)).series[0]?.labels).toEqual({ __name__: "http_server_duration_count", service: "shop" });
    expect(readSinkAnswer("promql", 200, JSON.stringify(promqlInstant))).toEqual(promqlInstant);
    expect(() => readSinkAnswer("promql", 200, JSON.stringify(logqlLogs))).toThrow(SinkAnswerError);
    expect(() => readSinkAnswer("promql", 200, JSON.stringify({ ...promqlRange, stepMs: undefined }))).toThrow(SinkAnswerError);
    expect(() => readSinkAnswer("promql", 200, JSON.stringify({ ...promqlRange, series: [{ labels: { le: 1 }, points: [] }] }))).toThrow(SinkAnswerError);
  });

  it("throws the problems and the position of a PromQL query that the sink refuses", () => {
    const body = JSON.stringify({ problems: ['the sink does not support "topk" (at position 0)'], position: 0 });
    let caught: unknown;
    try {
      readSinkAnswer("promql", 400, body);
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(SinkQueryError);
    expect((caught as SinkQueryError).position).toBe(0);
    expect((caught as SinkQueryError).message).toMatch(/GET \/api\/promql: the sink does not support "topk"/);
  });

  it("reads a TraceQL answer with an empty span set field, and refuses an answer with no counts of the scan or a bad span", () => {
    const [trace] = traceqlAnswer.traces;
    const empty = { traces: [], scannedSpans: 0, scannedTraces: 0, complete: false };
    expect(readSinkAnswer("traceql", 200, JSON.stringify(empty))).toEqual(empty);
    const missing = { ...trace, spanSet: [{ ...trace!.spanSet[0], selected: { "span.http.route": null } }] };
    expect(readSinkAnswer("traceql", 200, JSON.stringify({ ...traceqlAnswer, traces: [missing] })).traces[0]?.spanSet[0]?.selected).toEqual({ "span.http.route": null });
    expect(() => readSinkAnswer("traceql", 200, JSON.stringify({ traces: [trace] }))).toThrow(SinkAnswerError);
    expect(() => readSinkAnswer("traceql", 200, JSON.stringify({ ...traceqlAnswer, traces: [{ ...trace, partial: undefined }] }))).toThrow(SinkAnswerError);
    expect(() => readSinkAnswer("traceql", 200, JSON.stringify({ ...traceqlAnswer, traces: [{ ...trace, spanSet: [{ ...trace!.spanSet[0], kind: null }] }] }))).toThrow(SinkAnswerError);
    expect(() => readSinkAnswer("traceql", 200, JSON.stringify([traceRow]))).toThrow(SinkAnswerError);
  });

  it("keeps the rank of an event, and reads an event of an older sink with no rank", () => {
    expect(readSinkAnswer("events", 200, JSON.stringify([{ ...event, rank: 0.846 }])).events).toEqual([{ ...event, rank: 0.846 }]);
    expect(readSinkAnswer("events", 200, JSON.stringify([event])).events[0]).not.toHaveProperty("rank");
    expect(() => readSinkAnswer("events", 200, JSON.stringify([{ ...event, rank: "0.846" }]))).toThrow(SinkAnswerError);
  });

  it("keeps the newest times of a service, and reads a service of an older sink with no such times", () => {
    const row = { ...serviceRow, lastMs: 1_764_000_000_900, newestMs: 1_764_000_050_000 };
    expect(readSinkAnswer("services", 200, JSON.stringify([row, serviceRow]))).toEqual({ services: [row, serviceRow] });
    expect(() => readSinkAnswer("services", 200, JSON.stringify([{ ...row, newestMs: null }]))).toThrow(SinkAnswerError);
  });

  it("refuses a stitched trace with an unknown state, with no callers or with a trace with no depth", () => {
    const [junction] = stitched.junctions;
    const [trace] = stitched.traces;
    for (const bad of [{ junctions: [{ ...junction, state: "lost" }] }, { callers: undefined }, { traces: [{ ...trace, depth: undefined }] }, { truncated: undefined }]) {
      expect(() => readSinkAnswer("stitchedTrace", 200, JSON.stringify({ ...stitched, ...bad }))).toThrow(SinkAnswerError);
    }
  });

  it("throws the problems and the position of a TraceQL query that the sink refuses, and the upgrade of an older sink", () => {
    const body = JSON.stringify({ problems: ["the sink does not support the operator >> (at position 9)"], position: 9 });
    let caught: unknown;
    try {
      readSinkAnswer("traceql", 400, body);
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(SinkQueryError);
    expect(caught).toMatchObject({ position: 9, route: "traceql", problems: ["the sink does not support the operator >> (at position 9)"] });
    expect((caught as SinkQueryError).message).toMatch(/GET \/api\/traceql: the sink does not support the operator >>/);
    expect(() => readSinkAnswer("traceql", 404, "Not Found")).toThrow(/older than version 0\.4\.17, the first version with the route GET \/api\/traceql/);
  });

  it("reads the two kinds of answer of a LogQL query, and refuses an unknown kind", () => {
    const logs = readSinkAnswer("logql", 200, JSON.stringify(logqlLogs));
    expect(logs.kind === "logs" && logs.records).toEqual([log]);
    const series = readSinkAnswer("logql", 200, JSON.stringify(logqlSeries));
    expect(series).toEqual(logqlSeries);
    expect(series.kind === "series" && series.series[0]?.labels).toEqual({ service: "shop" });
    expect(() => readSinkAnswer("logql", 200, JSON.stringify({ kind: "table", rows: [] }))).toThrow(/unknown shape/);
    expect(() => readSinkAnswer("logql", 200, JSON.stringify([log]))).toThrow(SinkAnswerError);
    expect(() => readSinkAnswer("logql", 200, JSON.stringify({ ...logqlSeries, truncated: undefined }))).toThrow(SinkAnswerError);
    expect(() => readSinkAnswer("logql", 200, JSON.stringify({ ...logqlSeries, series: [{ labels: { service: 1 }, points: [] }] }))).toThrow(SinkAnswerError);
  });

  it("throws the problems and the position of a LogQL query that the sink refuses", () => {
    const body = JSON.stringify({ problems: ["the selector must have a matcher (at position 1)"], position: 1 });
    let caught: unknown;
    try {
      readSinkAnswer("logql", 400, body);
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(SinkQueryError);
    expect((caught as SinkQueryError).problems).toEqual(["the selector must have a matcher (at position 1)"]);
    expect((caught as SinkQueryError).position).toBe(1);
    expect((caught as SinkQueryError).message).toMatch(/GET \/api\/logql: the selector must have a matcher \(at position 1\)/);
    expect(() => readSinkAnswer("logql", 400, JSON.stringify({ problems: ["x"], position: -1 }))).toThrow(SinkAnswerError);
  });

  it("keeps the event name of a record, and reads a record of an older sink with no event name", () => {
    const [record] = readSinkAnswer("logs", 200, JSON.stringify([event])).logs;
    expect(record?.eventName).toBe("alerts.uptime.window");
    expect(readSinkAnswer("errors", 200, JSON.stringify(BODIES.errors)).logs[0]).not.toHaveProperty("eventName");
  });

  it("gives the resource of a point, so the points of two computers stay apart", () => {
    const rows = [{ ...point, resource: { "host.name": "pc-1" } }, { ...point, resource: { "host.name": "pc-2" } }, { ...point, resource: null }, point];
    const { points } = readSinkAnswer("points", 200, JSON.stringify(rows));
    expect(points.map((row) => row.resource?.["host.name"])).toEqual(["pc-1", "pc-2", undefined, undefined]);
    expect(points[2]).toHaveProperty("resource", null);
    expect(points[3]).not.toHaveProperty("resource");
  });

  it("throws for a body of a new route with an unknown shape", () => {
    expect(() => readSinkAnswer("points", 200, JSON.stringify([{ ...point, resource: "pc-1" }]))).toThrow(/unknown shape/);
    expect(() => readSinkAnswer("points", 200, JSON.stringify([{ ...point, value: "high" }]))).toThrow(/unknown shape/);
    expect(() => readSinkAnswer("slo", 200, JSON.stringify({ budgets: [budget] }))).toThrow(SinkAnswerError);
    expect(() => readSinkAnswer("links", 200, JSON.stringify([{ ...linkRow, state: "late" }]))).toThrow(SinkAnswerError);
    expect(() => readSinkAnswer("metrics", 200, JSON.stringify([reading]))).toThrow(SinkAnswerError);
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
    expect((caught as SinkQueryError).position).toBeUndefined();
  });

  it("throws for another status, a body that is not JSON and a body of an unknown shape", () => {
    expect(() => readSinkAnswer("stats", 404, "Not Found")).toThrow(/HTTP 404 for GET \/api\/stats\. .*not a sink/);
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

  it("gives each procedure the words of its command: a description, JSON as the output and the order of its arguments", () => {
    const args = {
      "sink.trace": ["id"],
      "sink.stitchedTrace": ["id"],
      "sink.events": ["name"],
      "sink.points": ["name"],
      "sink.flameSpans": ["name"],
      "sink.addNote": ["text"],
      "sink.changeNote": ["id"],
      "sink.deleteNote": ["id"],
      "sink.retireService": ["service", "reason"],
      "sink.endSilence": ["id"],
    };
    // The builder keeps the fields of a command, and the type of the metadata does not name them
    type Words = { readonly description?: string; readonly output?: string; readonly args?: readonly string[] };
    // A module that this test makes: the mutation run does not start a test for a mutant that only the load of `sinkModule` runs
    const words = createSinkModule({ noteHeaders: () => ({}) }).procedures.map((procedure) => ({ path: procedure.path.join("."), ...(procedure.metadata as Words) }));
    expect(words.map((one) => one.path)).toEqual(sinkModule.procedures.map((procedure) => procedure.path.join(".")));
    for (const { path, description, output } of words) expect([path, description, output]).toEqual([path, expect.stringMatching(/^[A-Z].{20,}/u), "json"]);
    expect(Object.fromEntries(words.filter((one) => one.args !== undefined).map((one) => [one.path, one.args]))).toEqual(args);
  });

  it("makes a new module only for a setting of the host", () => {
    expect(createSinkModule()).toBe(sinkModule);
    expect(createSinkModule({ fetch: undefined })).toBe(sinkModule);
    const own = createSinkModule({ fetch: undefined, noteHeaders: () => ({}) });
    expect(own).not.toBe(sinkModule);
    expect(own.procedures).toHaveLength(sinkModule.procedures.length);
  });

  it("declares the same read-only network effects for each query procedure, and a network write for each note, silence and retire procedure", () => {
    const names = sinkModule.procedures.map((procedure) => procedure.path.join("."));
    expect(names).toEqual([...SINK_ROUTE_NAMES.map((route) => `sink.${route}`), "sink.addNote", "sink.changeNote", "sink.deleteNote", "sink.retireService", "sink.addSilence", "sink.endSilence"]);
    for (const procedure of sinkModule.procedures.slice(0, SINK_ROUTE_NAMES.length)) expect(procedure.metadata.effects).toEqual(SINK_EFFECTS);
    expect(SINK_EFFECTS).toEqual({ reads: ["network"], writes: [], idempotent: true });
    const effects = Object.fromEntries(sinkModule.procedures.slice(SINK_ROUTE_NAMES.length).map((procedure) => [procedure.path.join("."), procedure.metadata.effects]));
    expect(effects).toEqual({
      "sink.addNote": { reads: ["network"], writes: ["network"], idempotent: false, destructive: false },
      "sink.changeNote": { reads: ["network"], writes: ["network"], idempotent: true, destructive: true },
      "sink.deleteNote": { reads: ["network"], writes: ["network"], idempotent: true, destructive: true },
      "sink.retireService": { reads: ["network"], writes: ["network"], idempotent: false, destructive: false },
      "sink.addSilence": { reads: ["network"], writes: ["network"], idempotent: false, destructive: false },
      "sink.endSilence": { reads: ["network"], writes: ["network"], idempotent: true, destructive: true },
    });
  });

  it("sends the input of each procedure to the fetch of the host, and gives the answer", async () => {
    const sink = fakeSink();
    const call = caller(sink.fetch);
    expect(await call(["sink", "slowest"], { since: 10, limit: 2, service: "shop" })).toEqual({ spans: [span] });
    expect(await call(["sink", "errors"], {})).toEqual({ spans: [span], logs: [log] });
    expect(await call(["sink", "services"], { baseUrl: "http://localhost:4400" })).toEqual({ services: [serviceRow] });
    expect(await call(["sink", "trace"], { id: TRACE })).toEqual({ spans: [span], logs: [log] });
    expect(await call(["sink", "stitchedTrace"], { id: TRACE, hidden: ["payments"] })).toEqual(stitched);
    expect(await call(["sink", "stats"], {})).toEqual(stats);
    expect(await call(["sink", "events"], { name: "alerts.uptime.*", distinct: "alerts.window", order: "alerts.share", until: 20 })).toEqual({ events: [event] });
    expect(await call(["sink", "points"], { name: "nodejs.*", service: "shop" })).toEqual({ points: [point, histogramPoint] });
    expect(await call(["sink", "logs"], { severity: 9 })).toEqual({ logs: [event, log] });
    expect(await call(["sink", "slo"], {})).toEqual({ budgets: [budget] });
    expect(await call(["sink", "metrics"], {})).toEqual({ readings: [reading] });
    expect(await call(["sink", "links"], {})).toEqual({ links: [linkRow] });
    expect(await call(["sink", "traces"], { service: "payments", name: "char*", minMs: 700, status: 0 })).toEqual({ traces: [traceRow] });
    expect(await call(["sink", "names"], { of: "events", limit: 1000 })).toEqual({ names: [nameRow] });
    expect(await call(["sink", "logs"], { text: "declined" })).toEqual({ logs: [event, log] });
    expect(await call(["sink", "logql"], { query: LOGQL, since: 0, until: 600_000, step: 60_000 })).toEqual(logqlLogs);
    expect(await call(["sink", "promql"], { query: PROMQL, since: 0, until: 600_000, step: 60_000 })).toEqual(promqlRange);
    expect(await call(["sink", "promql"], { query: "up", time: 600_000, service: "shop" })).toEqual(promqlRange);
    expect(await call(["sink", "traceql"], { query: TRACEQL, since: 0, spans: 10, hidden: ["payments"] })).toEqual(traceqlAnswer);
    expect(await call(["sink", "profiles"], { service: "shop", limit: 5 })).toEqual({ profiles: [profileRow] });
    expect(await call(["sink", "flame"], { since: 0, until: 600_000, type: "cpu" })).toEqual(flameGraph);
    expect(await call(["sink", "flameSpans"], { since: 0, type: "cpu", name: "render", file: "src/render.ts", trace: TRACE })).toEqual(flameSpans);
    expect(await call(["sink", "traceShapeRatchet"], {})).toEqual(shapeRecord);
    expect(await call(["sink", "chartEvents"], { since: 5, names: ["deploy.*", "ci.run"], tags: ["prod"], notes: false })).toEqual(CHART_ANSWER);
    expect(await call(["sink", "alerts"], {})).toEqual(alerts);
    expect(await call(["sink", "serviceGraph"], { since: 0, until: 600_000, limit: 20 })).toEqual(serviceGraph);
    expect(await call(["sink", "traceShape"], { since: 0, until: 600_000, service: "shop" })).toEqual(traceShape);
    expect(sink.urls).toEqual([
      "http://127.0.0.1:4328/api/slowest?since=10&limit=2&service=shop",
      "http://127.0.0.1:4328/api/errors",
      "http://localhost:4400/api/services",
      `http://127.0.0.1:4328/api/trace?id=${TRACE}`,
      `http://127.0.0.1:4328/api/trace/stitched?id=${TRACE}&hidden=payments`,
      "http://127.0.0.1:4328/api/stats",
      "http://127.0.0.1:4328/api/events?until=20&name=alerts.uptime.*&distinct=alerts.window&order=alerts.share",
      "http://127.0.0.1:4328/api/points?service=shop&name=nodejs.*",
      "http://127.0.0.1:4328/api/logs?severity=9",
      "http://127.0.0.1:4328/api/slo",
      "http://127.0.0.1:4328/api/metrics",
      "http://127.0.0.1:4328/api/links",
      "http://127.0.0.1:4328/api/traces?service=payments&name=char*&minMs=700&status=0",
      "http://127.0.0.1:4328/api/names?limit=1000&of=events",
      "http://127.0.0.1:4328/api/logs?text=declined",
      "http://127.0.0.1:4328/api/logql?since=0&until=600000&query=%7Bservice%3D%22shop%22%7D+%7C%3D+%22declined%22&step=60000",
      "http://127.0.0.1:4328/api/promql?since=0&until=600000&query=sum+by+%28service%29+%28rate%28http_server_duration_count%5B5m%5D%29%29&step=60000",
      "http://127.0.0.1:4328/api/promql?service=shop&query=up&time=600000",
      "http://127.0.0.1:4328/api/traceql?since=0&query=%7B+resource.service.name+%3D+%22shop%22+%26%26+status+%3D+error+%7D+%7C+select%28span.http.route%29&spans=10&hidden=payments",
      "http://127.0.0.1:4328/api/profiles?limit=5&service=shop",
      "http://127.0.0.1:4328/api/flame?since=0&until=600000&type=cpu",
      `http://127.0.0.1:4328/api/flame/spans?since=0&type=cpu&name=render&file=src%2Frender.ts&trace=${TRACE}`,
      "http://127.0.0.1:4328/api/trace-shape/ratchet",
      "http://127.0.0.1:4328/api/chart-events?since=5&name=deploy.*%2Cci.run&notes=false&tags=prod",
      "http://127.0.0.1:4328/api/alerts",
      "http://127.0.0.1:4328/api/service-graph?since=0&until=600000&limit=20",
      "http://127.0.0.1:4328/api/trace-shape?since=0&until=600000&service=shop",
    ]);
  });

  it("refuses a bad trace id and a bad limit before any request", async () => {
    const fetch = vi.fn<SinkFetch>();
    const call = caller(fetch);
    await expect(call(["sink", "trace"], { id: "not-a-trace" })).rejects.toThrow(/32 hex digits/);
    await expect(call(["sink", "stitchedTrace"], { id: "not-a-trace" })).rejects.toThrow(/32 hex digits/);
    await expect(call(["sink", "stitchedTrace"], { id: TRACE, hidden: ["shop,payments"] })).rejects.toThrow();
    await expect(call(["sink", "events"], { name: "lag.*", order: 'a"b' })).rejects.toThrow();
    await expect(call(["sink", "slowest"], { limit: 5000 })).rejects.toThrow();
    await expect(call(["sink", "logql"], { query: "" })).rejects.toThrow();
    await expect(call(["sink", "logql"], { query: " " })).rejects.toThrow();
    await expect(call(["sink", "logql"], { query: LOGQL, step: 0 })).rejects.toThrow();
    await expect(call(["sink", "promql"], { query: "" })).rejects.toThrow();
    await expect(call(["sink", "promql"], { query: " " })).rejects.toThrow();
    await expect(call(["sink", "promql"], { query: PROMQL, step: 0 })).rejects.toThrow();
    await expect(call(["sink", "promql"], { query: PROMQL, time: -1 })).rejects.toThrow();
    await expect(call(["sink", "traceql"], { query: "" })).rejects.toThrow();
    await expect(call(["sink", "traceql"], { query: " " })).rejects.toThrow();
    await expect(call(["sink", "traceql"], { query: TRACEQL, spans: 0 })).rejects.toThrow();
    await expect(call(["sink", "traceql"], { query: TRACEQL, spans: 101 })).rejects.toThrow();
    await expect(call(["sink", "traceql"], { query: TRACEQL, hidden: ["shop,payments"] })).rejects.toThrow();
    await expect(call(["sink", "traceql"], { query: TRACEQL, hidden: [""] })).rejects.toThrow();
    await expect(call(["sink", "flame"], { type: "" })).rejects.toThrow();
    await expect(call(["sink", "flame"], { unit: "x".repeat(101) })).rejects.toThrow();
    await expect(call(["sink", "flameSpans"], {})).rejects.toThrow();
    await expect(call(["sink", "flameSpans"], { name: "render", trace: "not-a-trace" })).rejects.toThrow(/32 hex digits/);
    await expect(call(["sink", "flameSpans"], { name: "render", span: "not-a-span" })).rejects.toThrow(/16 hex digits/);
    await expect(call(["sink", "serviceGraph"], { since: 0, until: 86_400_001 })).rejects.toThrow(/at most 24 hours/);
    await expect(call(["sink", "chartEvents"], { names: ["a,b"] })).rejects.toThrow();
    await expect(call(["sink", "chartEvents"], { names: ["a*b"] })).rejects.toThrow();
    await expect(call(["sink", "chartEvents"], { tags: Array.from({ length: 17 }, (_, i) => `t${i}`) })).rejects.toThrow();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("gives the problems of the sink, and a clear error when the sink does not answer", async () => {
    const refused = caller(async () => ({ status: 400, text: async () => JSON.stringify({ problems: ["limit must be a whole number from 1 to 1000"] }) }));
    await expect(refused(["sink", "services"], {})).rejects.toThrow(/refused the query GET \/api\/services/);
    const badQuery = caller(async () => ({ status: 400, text: async () => JSON.stringify({ problems: ["unknown function (at position 4)"], position: 4 }) }));
    await expect(badQuery(["sink", "logql"], { query: "sum(nope({a=\"b\"}))" })).rejects.toMatchObject({
      name: "SinkQueryError",
      problems: ["unknown function (at position 4)"],
      position: 4,
    });
    await expect(badQuery(["sink", "promql"], { query: "sum(nope(up))" })).rejects.toMatchObject({ name: "SinkQueryError", position: 4 });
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
