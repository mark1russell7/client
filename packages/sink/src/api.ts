/**
 * The HTTP queries of the OTLP sink as two pure parts: a request builder and an answer extractor. Neither function
 * sends a request. The caller gives the fetch, so a test needs no network.
 *
 * The sink answers a good query with 200 and the JSON of the answer. It answers bad parameters with 400 and the
 * body `{ "problems": [...] }`. A LogQL, PromQL or TraceQL query with an error also gets 400, with the `position` of the error
 * in the query.
 */

import * as z from "zod";
import { baseOrProblems, excerpt, parseJson } from "./shared.js";
import {
  DEFAULT_SINK_URL,
  DISTINCT_KEY,
  EventViewSchema,
  LogViewSchema,
  MAX_LIMIT,
  MAX_TEXT,
  NAME_PATTERN,
  NAME_SIGNALS,
  NameViewSchema,
  TraceViewSchema,
  type NameSignal,
  type SinkNamesOutput,
  type SinkTracesOutput,
  LOG_PAGE_CURSOR,
  TRACE_PAGE_CURSOR,
  SinkLogsPageOutputSchema,
  SinkTracesPageOutputSchema,
  type SinkLogsPageOutput,
  type SinkTracesPageOutput,
  TRACE_ID_INPUT,
  MAX_LOGQL_POINTS,
  MAX_LOGQL_QUERY,
  SinkLogqlOutputSchema,
  type SinkLogqlOutput,
  MAX_PROMQL_POINTS,
  MAX_PROMQL_QUERY,
  SinkPromqlOutputSchema,
  type SinkPromqlOutput,
  HIDDEN_SERVICE,
  MAX_TRACEQL_HIDDEN,
  MAX_TRACEQL_QUERY,
  MAX_TRACEQL_SPANS,
  SinkTraceqlOutputSchema,
  type SinkTraceqlOutput,
  MAX_FLAME_TYPE,
  ProfileViewSchema,
  MAX_FUNCTION_TEXT,
  SPAN_ID_INPUT,
  SinkFlameOutputSchema,
  SinkFlameSpansOutputSchema,
  type SinkFlameSpansOutput,
  type SinkFlameOutput,
  type SinkProfilesOutput,
  BudgetViewSchema,
  LinkViewSchema,
  PointViewSchema,
  ServiceViewSchema,
  SinkErrorsOutputSchema,
  SinkMetricsOutputSchema,
  SinkStatsOutputSchema,
  SinkTraceOutputSchema,
  SpanViewSchema,
  type SinkErrorsOutput,
  type SinkEventsOutput,
  type SinkLinksOutput,
  type SinkLogsOutput,
  type SinkMetricsOutput,
  type SinkPointsOutput,
  type SinkServicesOutput,
  type SinkSloOutput,
  type SinkSlowestOutput,
  type SinkStatsOutput,
  type SinkTraceOutput,
  SinkStitchedTraceOutputSchema,
  type SinkStitchedTraceOutput,
  SinkTraceShapeRatchetOutputSchema,
  SinkTraceShapeOutputSchema,
  type SinkTraceShapeOutput,
  type SinkTraceShapeRatchetOutput,
  MAX_CHART_EVENT_NAMES,
  MAX_NOTE_TAG,
  MAX_NOTE_TAGS,
  MAX_SERVICE_GRAPH_MS,
  SinkAlertsOutputSchema,
  SinkChartEventsOutputSchema,
  SinkServiceGraphOutputSchema,
  type SinkAlertsOutput,
  type SinkChartEventsOutput,
  type SinkServiceGraphOutput,
  CoverageRowViewSchema,
  COVERAGE_KEY,
  MAX_COVERAGE_KEYS,
  MAX_COVERAGE_KEY_LENGTH,
  MetricSeriesViewSchema,
  RetiredServiceViewSchema,
  SinkCoverageFloorsOutputSchema,
  SinkExemplarsOutputSchema,
  type SinkCardinalityOutput,
  type SinkCoverageFloorsOutput,
  type SinkCoverageOutput,
  type SinkExemplarsOutput,
  type SinkRetiredServicesOutput,
} from "./types.js";

/** The path of each query route of the sink. Each route takes the method GET. */
export const SINK_ROUTES = {
  slowest: "/api/slowest",
  errors: "/api/errors",
  services: "/api/services",
  trace: "/api/trace",
  stitchedTrace: "/api/trace/stitched",
  events: "/api/events",
  points: "/api/points",
  stats: "/api/stats",
  metrics: "/api/metrics",
  slo: "/api/slo",
  alerts: "/api/alerts",
  logs: "/api/logs",
  logsPage: "/api/logs/page",
  links: "/api/links",
  traces: "/api/traces",
  tracesPage: "/api/traces/page",
  names: "/api/names",
  logql: "/api/logql",
  promql: "/api/promql",
  traceql: "/api/traceql",
  traceShape: "/api/trace-shape",
  traceShapeRatchet: "/api/trace-shape/ratchet",
  serviceGraph: "/api/service-graph",
  profiles: "/api/profiles",
  flame: "/api/flame",
  flameSpans: "/api/flame/spans",
  chartEvents: "/api/chart-events",
  coverage: "/api/coverage",
  coverageFloors: "/api/coverage/floors",
  cardinality: "/api/cardinality",
  exemplars: "/api/exemplars",
  retiredServices: "/api/trace-shape/retired",
} as const;

/** The name of a query route */
export type SinkRoute = keyof typeof SINK_ROUTES;

/** The names of the query routes, in the order of the routes of the sink */
export const SINK_ROUTE_NAMES: readonly SinkRoute[] = [
  "slowest",
  "errors",
  "services",
  "trace",
  "stitchedTrace",
  "events",
  "points",
  "stats",
  "metrics",
  "slo",
  "alerts",
  "logs",
  "logsPage",
  "links",
  "traces",
  "tracesPage",
  "names",
  "logql",
  "promql",
  "traceql",
  "traceShape",
  "traceShapeRatchet",
  "serviceGraph",
  "profiles",
  "flame",
  "flameSpans",
  "chartEvents",
  "coverage",
  "coverageFloors",
  "cardinality",
  "exemplars",
  "retiredServices",
];

/** The path of a query route of the sink: a route of this package, or a route that this package does not read yet */
export type SinkPath = (typeof SINK_ROUTES)[SinkRoute] | "/api/health" | typeof SINK_NOTES_PATH | typeof SINK_SILENCES_PATH;

/** The path of the note writes of the sink: `POST /api/annotations`, and `PATCH` and `DELETE` of `/api/annotations/{id}` */
export const SINK_NOTES_PATH = "/api/annotations";

/** The path of the silence writes of the sink: `POST /api/alerts/silences`, and `DELETE` of `/api/alerts/silences/{id}` */
export const SINK_SILENCES_PATH = "/api/alerts/silences";

/** The first version of `@mark1russell7/otel-sink` with the silences that a person adds and ends */
export const SILENCES_SINK_VERSION = "0.6.0";

/**
 * The first version of `@mark1russell7/otel-sink` with the events of the charts: the route `GET /api/chart-events` and
 * the note writes.
 */
export const CHART_EVENTS_SINK_VERSION = "0.5.0";

/**
 * The first version of `@mark1russell7/otel-sink` with the floors of the coverage and the count of the series. This
 * version is the next PATCH of the sink after 0.5.0. Examine it at the release of the sink.
 */
export const COVERAGE_FLOORS_SINK_VERSION = "0.6.0";

/** The first version of `@mark1russell7/otel-sink`. Each sink has each route of this version. */
export const FIRST_SINK_VERSION = "0.1.0";

/**
 * The first version of `@mark1russell7/otel-sink` with each query route, from the release tags of the sink. A sink
 * that is older than this version answers the route with `404`. The table also holds the routes that this package
 * does not read yet, for the other readers of the sink.
 */
export const SINK_ROUTE_SINCE: { readonly [path in SinkPath]: string } = {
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
  "/api/chart-events": CHART_EVENTS_SINK_VERSION,
  "/api/annotations": CHART_EVENTS_SINK_VERSION,
  "/api/alerts/silences": SILENCES_SINK_VERSION,
  "/api/service-graph": "0.5.0",
  "/api/alerts": "0.5.0",
  "/api/exemplars": "0.5.0",
  "/api/trace-shape/retired": "0.5.0",
  "/api/coverage/floors": COVERAGE_FLOORS_SINK_VERSION,
  "/api/cardinality": COVERAGE_FLOORS_SINK_VERSION,
  "/api/traceql": "0.4.17",
  "/api/logs/page": "0.4.20",
  "/api/traces/page": "0.4.20",
  "/api/trace/stitched": "0.6.0",
  "/api/flame/spans": "0.6.0",
};

/** The steps that upgrade the sink: the install of the newest version, then a restart of the service of the sink */
export const SINK_UPGRADE_STEPS: readonly string[] = [
  "npm install --global @mark1russell7/otel-sink",
  "otel-sink service restart --env-file <the env file of the sink>",
];

const WINDOW_PARAMS = ["since", "until", "limit", "service"] as const;

/**
 * The query parameters that the request of each route sends. The sink also examines a window for `stats`, `metrics`,
 * `slo`, `alerts`, `links`, `traceShapeRatchet`, `coverageFloors` and `retiredServices`, but their answers do not
 * use the window. Thus their requests send no parameter.
 */
export const SINK_PARAMS: { readonly [route in SinkRoute]: readonly string[] } = {
  slowest: WINDOW_PARAMS,
  errors: WINDOW_PARAMS,
  services: WINDOW_PARAMS,
  trace: ["id"],
  stitchedTrace: ["id", "hidden"],
  events: [...WINDOW_PARAMS, "name", "distinct", "order"],
  points: [...WINDOW_PARAMS, "name"],
  stats: [],
  metrics: [],
  slo: [],
  alerts: [],
  logs: [...WINDOW_PARAMS, "severity", "text"],
  logsPage: [...WINDOW_PARAMS, "severity", "text", "cursor"],
  links: [],
  traces: [...WINDOW_PARAMS, "name", "minMs", "status"],
  tracesPage: [...WINDOW_PARAMS, "name", "minMs", "status", "cursor"],
  names: [...WINDOW_PARAMS, "of"],
  logql: [...WINDOW_PARAMS, "query", "step"],
  promql: [...WINDOW_PARAMS, "query", "step", "time"],
  traceql: [...WINDOW_PARAMS, "query", "spans", "hidden"],
  traceShape: WINDOW_PARAMS,
  traceShapeRatchet: [],
  serviceGraph: WINDOW_PARAMS,
  profiles: WINDOW_PARAMS,
  flame: [...WINDOW_PARAMS, "type", "unit"],
  flameSpans: [...WINDOW_PARAMS, "type", "unit", "name", "file", "trace", "span"],
  chartEvents: [...WINDOW_PARAMS, "name", "notes", "tags", "matchAny"],
  coverage: [...WINDOW_PARAMS, "keys"],
  coverageFloors: [],
  cardinality: WINDOW_PARAMS,
  exemplars: [...WINDOW_PARAMS, "query", "step", "time"],
  retiredServices: [],
};

/** The window of a query. The sink uses its defaults for a field that is not given. */
export interface SinkWindow {
  /** The start of the window, in milliseconds since the epoch. The default of the sink is one hour ago. */
  readonly since?: number | undefined;
  /** The end of the window, in milliseconds since the epoch, after `since`. The default of the sink is no end. */
  readonly until?: number | undefined;
  /** The most rows of the answer, from 1 to `MAX_LIMIT`. The default of the sink is 50. */
  readonly limit?: number | undefined;
  /** Only the rows of this service */
  readonly service?: string | undefined;
}

/** A route with no parameter: the sink gives the same answer for each window */
export type SinkPlainRoute = "stats" | "metrics" | "slo" | "alerts" | "links" | "traceShapeRatchet" | "coverageFloors" | "retiredServices";

/** One query of the sink: a route and its parameters */
export type SinkQuery =
  | { readonly route: "slowest" | "errors" | "services" | "profiles" | "serviceGraph" | "cardinality" | "traceShape"; readonly window?: SinkWindow | undefined }
  | { readonly route: "trace"; readonly id: string }
  | { readonly route: "stitchedTrace"; readonly id: string; readonly hidden?: readonly string[] | undefined }
  | {
      readonly route: "events";
      readonly window?: SinkWindow | undefined;
      readonly name: string;
      readonly distinct?: string | undefined;
      readonly order?: string | undefined;
    }
  | { readonly route: "points"; readonly window?: SinkWindow | undefined; readonly name: string }
  | { readonly route: "logs"; readonly window?: SinkWindow | undefined; readonly severity?: number | undefined; readonly text?: string | undefined }
  | {
      readonly route: "logsPage";
      readonly window?: SinkWindow | undefined;
      readonly severity?: number | undefined;
      readonly text?: string | undefined;
      /** The field `next` of the page before. No cursor gives the newest page. */
      readonly cursor?: string | undefined;
    }
  | {
      readonly route: "traces";
      readonly window?: SinkWindow | undefined;
      readonly name?: string | undefined;
      readonly minMs?: number | undefined;
      readonly status?: number | undefined;
    }
  | {
      readonly route: "tracesPage";
      readonly window?: SinkWindow | undefined;
      readonly name?: string | undefined;
      readonly minMs?: number | undefined;
      readonly status?: number | undefined;
      /** The field `next` of the page before. No cursor gives the newest page. */
      readonly cursor?: string | undefined;
    }
  | { readonly route: "names"; readonly window?: SinkWindow | undefined; readonly of: NameSignal }
  | { readonly route: "logql"; readonly window?: SinkWindow | undefined; readonly query: string; readonly step?: number | undefined }
  | {
      readonly route: "promql" | "exemplars";
      readonly window?: SinkWindow | undefined;
      readonly query: string;
      readonly step?: number | undefined;
      readonly time?: number | undefined;
    }
  | {
      readonly route: "traceql";
      readonly window?: SinkWindow | undefined;
      readonly query: string;
      readonly spans?: number | undefined;
      readonly hidden?: readonly string[] | undefined;
    }
  | { readonly route: "flame"; readonly window?: SinkWindow | undefined; readonly type?: string | undefined; readonly unit?: string | undefined }
  | {
      readonly route: "flameSpans";
      readonly window?: SinkWindow | undefined;
      readonly type?: string | undefined;
      readonly unit?: string | undefined;
      /** The name of the function, as the flame graph gives it */
      readonly name: string;
      readonly file?: string | undefined;
      readonly trace?: string | undefined;
      readonly span?: string | undefined;
    }
  | {
      readonly route: "chartEvents";
      readonly window?: SinkWindow | undefined;
      /** The patterns of the event names. The request sends them in one parameter, with a comma between two patterns. */
      readonly names?: readonly string[] | undefined;
      readonly notes?: boolean | undefined;
      readonly tags?: readonly string[] | undefined;
      readonly matchAny?: boolean | undefined;
    }
  | {
      readonly route: "coverage";
      readonly window?: SinkWindow | undefined;
      /** The keys of the measure. The request sends them in one parameter, with a comma between two keys. */
      readonly keys?: readonly string[] | undefined;
    }
  | { readonly route: SinkPlainRoute };

/** One request to the sink. Its fields fit the `init` of `fetch`. */
export interface SinkRequest {
  readonly url: string;
  readonly headers: { readonly accept: "application/json" };
}

/** The answer of each route, as the procedures give it */
export interface SinkAnswers {
  readonly slowest: SinkSlowestOutput;
  readonly errors: SinkErrorsOutput;
  readonly services: SinkServicesOutput;
  readonly trace: SinkTraceOutput;
  readonly stitchedTrace: SinkStitchedTraceOutput;
  readonly events: SinkEventsOutput;
  readonly points: SinkPointsOutput;
  readonly stats: SinkStatsOutput;
  readonly metrics: SinkMetricsOutput;
  readonly slo: SinkSloOutput;
  readonly alerts: SinkAlertsOutput;
  readonly logs: SinkLogsOutput;
  readonly logsPage: SinkLogsPageOutput;
  readonly links: SinkLinksOutput;
  readonly traces: SinkTracesOutput;
  readonly tracesPage: SinkTracesPageOutput;
  readonly names: SinkNamesOutput;
  readonly logql: SinkLogqlOutput;
  readonly promql: SinkPromqlOutput;
  readonly traceql: SinkTraceqlOutput;
  readonly traceShape: SinkTraceShapeOutput;
  readonly traceShapeRatchet: SinkTraceShapeRatchetOutput;
  readonly serviceGraph: SinkServiceGraphOutput;
  readonly profiles: SinkProfilesOutput;
  readonly flame: SinkFlameOutput;
  readonly flameSpans: SinkFlameSpansOutput;
  readonly chartEvents: SinkChartEventsOutput;
  readonly coverage: SinkCoverageOutput;
  readonly coverageFloors: SinkCoverageFloorsOutput;
  readonly cardinality: SinkCardinalityOutput;
  readonly exemplars: SinkExemplarsOutput;
  readonly retiredServices: SinkRetiredServicesOutput;
}

/** The builder throws this error for a bad parameter. Thus no request goes to the sink. */
export class SinkInputError extends Error {
  override readonly name = "SinkInputError";
  readonly problems: readonly string[];

  constructor(problems: readonly string[]) {
    super(`The query of the sink has problems: ${problems.join(". ")}`);
    this.problems = problems;
  }
}

/**
 * The extractor throws this error when the sink refuses a query with 400 and its problems. For a query with an error
 * (LogQL, PromQL or TraceQL), `position` is the index of the first character of the error, from 0.
 */
export class SinkQueryError extends Error {
  override readonly name = "SinkQueryError";
  readonly problems: readonly string[];
  readonly position: number | undefined;
  /** The route of the query, when the extractor knows it */
  readonly route: SinkRoute | undefined;

  constructor(path: string, problems: readonly string[], position?: number | undefined, route?: SinkRoute | undefined) {
    super(`The sink refused the query ${path}: ${problems.join(". ")}`);
    this.problems = problems;
    this.position = position;
    this.route = route;
  }
}

/** The extractor throws this error for another status, or for a body with a shape that it does not know. */
export class SinkAnswerError extends Error {
  override readonly name = "SinkAnswerError";
  readonly status: number;
  /** The route of the query, when the extractor knows it */
  readonly route: SinkRoute | undefined;

  constructor(message: string, status: number, route?: SinkRoute | undefined) {
    super(message);
    this.status = status;
    this.route = route;
  }
}

/** The code of a `SinkTooOldError` on each face of a procedure */
export const SINK_TOO_OLD = "SINK_TOO_OLD";

/**
 * The extractor throws this error when the sink answers `404` to a route that came after the first version of the
 * sink. Thus the sink is older than `needs`, the first version with the route. The error gives the steps of the
 * upgrade. Its code is `SINK_TOO_OLD` on each face of the procedure. A retry gives the same answer.
 *
 * Its name stays `SinkAnswerError`, so a check of the name works as before. Use the code to find this error.
 */
export class SinkTooOldError extends SinkAnswerError {
  readonly code: typeof SINK_TOO_OLD = SINK_TOO_OLD;
  readonly retryable: false = false;
  override readonly route: SinkRoute;
  /** The path of the route, for example `/api/profiles` */
  readonly path: SinkPath;
  /** The first version of the sink with the route, for example `0.4.12` */
  readonly needs: string;
  /** The steps that upgrade the sink, from `SINK_UPGRADE_STEPS` */
  readonly steps: readonly string[];

  constructor(route: SinkRoute) {
    const path = SINK_ROUTES[route];
    const needs = SINK_ROUTE_SINCE[path];
    const [install, restart] = SINK_UPGRADE_STEPS;
    super(
      `The sink is older than version ${needs}, the first version with the route GET ${path}. To upgrade the sink, run "${install}", then "${restart}".`,
      404,
      route,
    );
    this.route = route;
    this.path = path;
    this.needs = needs;
    this.steps = SINK_UPGRADE_STEPS;
  }
}

/** This function tells if an error is a `SinkTooOldError`, also a copy of one from another face with its code. */
export function isSinkTooOld(error: unknown): boolean {
  return error instanceof SinkTooOldError || (typeof error === "object" && error !== null && (error as { code?: unknown }).code === SINK_TOO_OLD);
}

/** This function gives the problems of a window, with the rules of the sink. An empty list is a good window. */
export function windowProblems(window: SinkWindow): string[] {
  const problems: string[] = [];
  const { since, until, limit, service } = window;
  if (since !== undefined && (!Number.isFinite(since) || since < 0)) problems.push("since must be a time in milliseconds from 0");
  if (until !== undefined && (!Number.isFinite(until) || until < 0 || (since !== undefined && until <= since))) problems.push("until must be a time in milliseconds after since");
  if (limit !== undefined && (!Number.isSafeInteger(limit) || limit < 1 || limit > MAX_LIMIT)) problems.push(`limit must be a whole number from 1 to ${MAX_LIMIT}`);
  if (service === "") problems.push("service must not be empty");
  return problems;
}

/** This function tells if a query reads the log records: each record at once, or one page. */
const isLogs = (query: SinkQuery): query is Extract<SinkQuery, { readonly route: "logs" | "logsPage" }> => query.route === "logs" || query.route === "logsPage";

/** This function tells if a query is a search of the traces: each trace at once, or one page. */
const isTraces = (query: SinkQuery): query is Extract<SinkQuery, { readonly route: "traces" | "tracesPage" }> => query.route === "traces" || query.route === "tracesPage";

/** This function tells if a query reads the profiles by a type and a unit: the flame graph, or the spans of one function. */
const isFlame = (query: SinkQuery): query is Extract<SinkQuery, { readonly route: "flame" | "flameSpans" }> => query.route === "flame" || query.route === "flameSpans";

/** This function gives the problem of the cursor of a page. */
function cursorProblems(cursor: string | undefined, pattern: RegExp): string[] {
  return cursor === undefined || pattern.test(cursor) ? [] : ["cursor must be the field next of the page before"];
}

/** This function gives the problems of the parameters of a query that are not in its window. */
function paramProblems(query: SinkQuery): string[] {
  const problems: string[] = [];
  if (query.route === "events" || query.route === "points") {
    const kind = query.route === "events" ? "an event name" : "a metric name";
    if (!NAME_PATTERN.test(query.name)) problems.push(`name must be ${kind}, or a prefix with a last *`);
  }
  if (query.route === "events" && query.distinct !== undefined && !DISTINCT_KEY.test(query.distinct)) {
    problems.push("distinct must be an attribute key with no double quote");
  }
  if (query.route === "events" && query.order !== undefined && !DISTINCT_KEY.test(query.order)) {
    problems.push("order must be an attribute key with no double quote");
  }
  if (isLogs(query) && query.severity !== undefined && !(Number.isSafeInteger(query.severity) && query.severity >= 1 && query.severity <= 24)) {
    problems.push("severity must be a severity number of OTLP from 1 to 24");
  }
  if (isLogs(query) && query.text !== undefined && (query.text === "" || query.text.length > MAX_TEXT)) {
    problems.push(`text must have from 1 to ${MAX_TEXT} characters`);
  }
  if (query.route === "logsPage") problems.push(...cursorProblems(query.cursor, LOG_PAGE_CURSOR));
  if (query.route === "tracesPage") problems.push(...cursorProblems(query.cursor, TRACE_PAGE_CURSOR));
  if (isTraces(query)) {
    if (query.name !== undefined && !NAME_PATTERN.test(query.name)) problems.push("name must be a span name, or a prefix with a last *");
    if (query.minMs !== undefined && !(Number.isFinite(query.minMs) && query.minMs >= 0)) problems.push("minMs must be a duration in milliseconds from 0");
    if (query.status !== undefined && ![0, 1, 2].includes(query.status)) problems.push("status must be a status code of OTLP: 0, 1 or 2");
  }
  if (query.route === "names" && !(NAME_SIGNALS as readonly string[]).includes(query.of)) problems.push(`of must be one of ${NAME_SIGNALS.join(", ")}`);
  if (query.route === "logql") problems.push(...logqlProblems(query.query, query.step, query.window ?? {}));
  if (query.route === "promql" || query.route === "exemplars") problems.push(...promqlProblems(query.query, query.step, query.time, query.window ?? {}));
  if (query.route === "traceql") problems.push(...traceqlProblems(query.query, query.spans, query.hidden));
  if (isFlame(query)) {
    for (const [field, text] of [["type", query.type], ["unit", query.unit]] as const) {
      if (text !== undefined && (text === "" || text.length > MAX_FLAME_TYPE)) problems.push(`${field} must have 1 to ${MAX_FLAME_TYPE} characters`);
    }
  }
  if (query.route === "flameSpans") problems.push(...functionProblems(query));
  if (query.route === "serviceGraph") {
    const { since, until } = query.window ?? {};
    // The sink also measures a window with no end, up to the time of the query. This check needs both ends.
    if (since !== undefined && until !== undefined && until - since > MAX_SERVICE_GRAPH_MS) {
      problems.push(`the window from since to until must be at most ${MAX_SERVICE_GRAPH_MS / 3_600_000} hours`);
    }
  }
  if (query.route === "chartEvents") problems.push(...chartEventProblems(query.names, query.tags));
  if (query.route === "coverage" && query.keys !== undefined) problems.push(...coverageKeyProblems(query.keys));
  return problems;
}

/** This function gives the problems of the function of a read of its spans, with the rules of the sink. */
function functionProblems(query: Extract<SinkQuery, { readonly route: "flameSpans" }>): string[] {
  const problems: string[] = [];
  if (query.name === "" || query.name.length > MAX_FUNCTION_TEXT) problems.push(`name must have 1 to ${MAX_FUNCTION_TEXT} characters`);
  if (query.file !== undefined && query.file.length > MAX_FUNCTION_TEXT) problems.push(`file must have ${MAX_FUNCTION_TEXT} characters at most`);
  if (query.trace !== undefined && !TRACE_ID_INPUT.test(query.trace)) problems.push("trace must be a trace id of 32 hex digits");
  if (query.span !== undefined && !SPAN_ID_INPUT.test(query.span)) problems.push("span must be a span id of 16 hex digits");
  return problems;
}

/**
 * This function gives the problems of the keys of a read of the coverage, with the rules of the sink. The sink splits
 * the list at a comma, so a key with a comma is a problem.
 */
function coverageKeyProblems(keys: readonly string[]): string[] {
  const problems: string[] = [];
  if (keys.length < 1 || keys.length > MAX_COVERAGE_KEYS) problems.push(`keys must have from 1 to ${MAX_COVERAGE_KEYS} keys`);
  if (keys.some((key) => key.length > MAX_COVERAGE_KEY_LENGTH || !COVERAGE_KEY.test(key))) {
    problems.push(`each key of keys must have from 1 to ${MAX_COVERAGE_KEY_LENGTH} characters, with no comma, double quote, backslash or control character`);
  }
  return problems;
}

/**
 * This function gives the problems of the names and the tags of a read of the events of the charts. The sink splits
 * each list at a comma, so a name or a tag with a comma is a problem.
 */
export function chartEventProblems(names: readonly string[] | undefined, tags: readonly string[] | undefined): string[] {
  const problems: string[] = [];
  if ((names?.length ?? 0) > MAX_CHART_EVENT_NAMES) problems.push(`names must have at most ${MAX_CHART_EVENT_NAMES} patterns`);
  if ((names ?? []).some((name) => !NAME_PATTERN.test(name) || name.includes(","))) problems.push("each name must be an event name, or a prefix with a last *, with no comma");
  problems.push(...tagProblems(tags));
  return problems;
}

/** This function gives the problems of a list of tags: at most `MAX_NOTE_TAGS` tags of 1 to `MAX_NOTE_TAG` characters, with no comma. */
export function tagProblems(tags: readonly string[] | undefined): string[] {
  const problems: string[] = [];
  if ((tags?.length ?? 0) > MAX_NOTE_TAGS) problems.push(`tags must have at most ${MAX_NOTE_TAGS} tags`);
  if ((tags ?? []).some((tag) => tag.trim() === "" || tag.length > MAX_NOTE_TAG || tag.includes(","))) {
    problems.push(`each tag must have 1 to ${MAX_NOTE_TAG} characters, a character that is not a space, and no comma`);
  }
  return problems;
}

/**
 * This function gives the problems of the query and the step of a LogQL query, with the rules of the sink. The sink
 * also counts the points of a window with no end. This function counts them only for a window with `since` and `until`.
 */
function logqlProblems(query: string, step: number | undefined, window: SinkWindow): string[] {
  const problems: string[] = [];
  if (query.trim() === "" || query.length > MAX_LOGQL_QUERY) problems.push(`query must be a LogQL query of 1 to ${MAX_LOGQL_QUERY} characters`);
  return [...problems, ...stepProblems(step, window, MAX_LOGQL_POINTS)];
}

/**
 * This function gives the problems of the query, the step and the time of a PromQL query, with the rules of the sink.
 * The sink does not examine the step of an instant query: a query with `time` has one point.
 */
function promqlProblems(query: string, step: number | undefined, time: number | undefined, window: SinkWindow): string[] {
  const problems: string[] = [];
  if (query.trim() === "" || query.length > MAX_PROMQL_QUERY) problems.push(`query must be a PromQL query of 1 to ${MAX_PROMQL_QUERY} characters`);
  if (time !== undefined && !(Number.isFinite(time) && time >= 0)) problems.push("time must be a time in milliseconds from 0");
  return time === undefined ? [...problems, ...stepProblems(step, window, MAX_PROMQL_POINTS)] : problems;
}

/**
 * This function examines a TraceQL query, the size of its span sets and its hidden services with the rules of the sink.
 */
function traceqlProblems(query: string, spans: number | undefined, hidden: readonly string[] | undefined): string[] {
  const problems: string[] = [];
  if (query.trim() === "" || query.length > MAX_TRACEQL_QUERY) problems.push(`query must be a TraceQL query of 1 to ${MAX_TRACEQL_QUERY} characters`);
  if (spans !== undefined && !(Number.isSafeInteger(spans) && spans >= 1 && spans <= MAX_TRACEQL_SPANS)) problems.push(`spans must be a whole number from 1 to ${MAX_TRACEQL_SPANS}`);
  return [...problems, ...hiddenProblems(hidden)];
}

/** This function gives the problems of the hidden services. The sink splits the list at each comma, so a name with a comma is a problem. */
function hiddenProblems(hidden: readonly string[] | undefined): string[] {
  if (hidden === undefined || (hidden.length <= MAX_TRACEQL_HIDDEN && hidden.every((service) => HIDDEN_SERVICE.test(service)))) return [];
  return [`hidden must be at most ${MAX_TRACEQL_HIDDEN} service names, each not empty and with no comma`];
}

/** This function gives the problems of the trace id of a query. */
function traceIdProblems(id: string): string[] {
  return TRACE_ID_INPUT.test(id) ? [] : ["id must be a trace id of 32 hex digits"];
}

/**
 * This function gives the problems of the step of a series. The sink also counts the points of a window with no end.
 * This function counts them only for a window with `since` and `until`.
 */
function stepProblems(step: number | undefined, window: SinkWindow, maxPoints: number): string[] {
  if (step === undefined) return [];
  if (!(Number.isSafeInteger(step) && step >= 1)) return ["step must be a whole number of milliseconds from 1"];
  if (window.since !== undefined && window.until !== undefined && window.until > window.since) {
    if (Math.floor((window.until - window.since) / step) + 1 > maxPoints) return [`step must give at most ${maxPoints} points in the window`];
  }
  return [];
}

const PLAIN_ROUTES: ReadonlySet<SinkRoute> = new Set<SinkPlainRoute>([
  "stats",
  "metrics",
  "slo",
  "alerts",
  "links",
  "traceShapeRatchet",
  "coverageFloors",
  "retiredServices",
]);

/** This function tells if a query has no parameter. */
function isPlain(query: SinkQuery): query is Extract<SinkQuery, { readonly route: SinkPlainRoute }> {
  return PLAIN_ROUTES.has(query.route);
}

/** This function gives the base URL without a final slash. It throws a `SinkInputError` for a bad URL. */
function baseOf(baseUrl: string): string {
  const base = baseOrProblems(baseUrl);
  if ("problems" in base) throw new SinkInputError(base.problems);
  return base.base;
}

/**
 * This function gives the request of one query. It throws a `SinkInputError` for a bad parameter: the window, the
 * trace id, the name, the key, the severity or the base URL. It also examines a LogQL or PromQL query, its step and its
 * time, and the type and the unit of a flame graph. It also examines the window of a service graph, and the names and
 * the tags of a read of the events of the charts. It examines the keys of a read of the coverage, and a TraceQL query,
 * its span count and its hidden services.
 *
 * It examines the function of a read of the spans of a flame graph. It also examines the hidden services of a stitched trace. The default base URL is `DEFAULT_SINK_URL`.
 */
export function sinkRequest(query: SinkQuery, baseUrl: string = DEFAULT_SINK_URL): SinkRequest {
  const params = new URLSearchParams();
  if (query.route === "trace" || query.route === "stitchedTrace") {
    const hidden = query.route === "stitchedTrace" ? query.hidden : undefined;
    const problems = [...traceIdProblems(query.id), ...hiddenProblems(hidden)];
    if (problems.length > 0) throw new SinkInputError(problems);
    params.set("id", query.id.toLowerCase());
    if (hidden !== undefined && hidden.length > 0) params.set("hidden", hidden.join(","));
  } else if (!isPlain(query)) {
    const window = query.window ?? {};
    const problems = [...windowProblems(window), ...paramProblems(query)];
    if (problems.length > 0) throw new SinkInputError(problems);
    if (window.since !== undefined) params.set("since", String(window.since));
    if (window.until !== undefined) params.set("until", String(window.until));
    if (window.limit !== undefined) params.set("limit", String(window.limit));
    if (window.service !== undefined) params.set("service", window.service);
    if (query.route === "events" || query.route === "points") params.set("name", query.name);
    if (query.route === "events" && query.distinct !== undefined) params.set("distinct", query.distinct);
    if (query.route === "events" && query.order !== undefined) params.set("order", query.order);
    if (isLogs(query) && query.severity !== undefined) params.set("severity", String(query.severity));
    if (isLogs(query) && query.text !== undefined) params.set("text", query.text);
    if (isTraces(query) && query.name !== undefined) params.set("name", query.name);
    if (isTraces(query) && query.minMs !== undefined) params.set("minMs", String(query.minMs));
    if (isTraces(query) && query.status !== undefined) params.set("status", String(query.status));
    if ((query.route === "logsPage" || query.route === "tracesPage") && query.cursor !== undefined) params.set("cursor", query.cursor);
    if (query.route === "names") params.set("of", query.of);
    if (query.route === "logql") params.set("query", query.query);
    if (query.route === "logql" && query.step !== undefined) params.set("step", String(query.step));
    if (query.route === "promql" || query.route === "exemplars") {
      params.set("query", query.query);
      if (query.step !== undefined) params.set("step", String(query.step));
      if (query.time !== undefined) params.set("time", String(query.time));
    }
    if (query.route === "coverage" && query.keys !== undefined) params.set("keys", query.keys.join(","));
    if (query.route === "traceql") params.set("query", query.query);
    if (query.route === "traceql" && query.spans !== undefined) params.set("spans", String(query.spans));
    if (query.route === "traceql" && query.hidden !== undefined && query.hidden.length > 0) params.set("hidden", query.hidden.join(","));
    if (isFlame(query) && query.type !== undefined) params.set("type", query.type);
    if (isFlame(query) && query.unit !== undefined) params.set("unit", query.unit);
    if (query.route === "flameSpans") {
      params.set("name", query.name);
      if (query.file !== undefined) params.set("file", query.file);
      if (query.trace !== undefined) params.set("trace", query.trace.toLowerCase());
      if (query.span !== undefined) params.set("span", query.span.toLowerCase());
    }
    if (query.route === "chartEvents") {
      if (query.names !== undefined && query.names.length > 0) params.set("name", query.names.join(","));
      if (query.notes !== undefined) params.set("notes", String(query.notes));
      if (query.tags !== undefined && query.tags.length > 0) params.set("tags", query.tags.join(","));
      if (query.matchAny !== undefined) params.set("matchAny", String(query.matchAny));
    }
  }
  const search = params.toString();
  return { url: `${baseOf(baseUrl)}${SINK_ROUTES[query.route]}${search === "" ? "" : `?${search}`}`, headers: { accept: "application/json" } };
}

const spans = z.array(SpanViewSchema);
const services = z.array(ServiceViewSchema);
const logs = z.array(LogViewSchema);
const problemsBody = z.object({ problems: z.array(z.string()).min(1), position: z.number().int().min(0).optional() });

/** The reader of the body of each route: the body of the sink to the output of the procedure */
const READERS: { readonly [R in SinkRoute]: (body: unknown) => SinkAnswers[R] } = {
  slowest: (body) => ({ spans: spans.parse(body) }),
  errors: (body) => SinkErrorsOutputSchema.parse(body),
  services: (body) => ({ services: services.parse(body) }),
  trace: (body) => SinkTraceOutputSchema.parse(body),
  stitchedTrace: (body) => SinkStitchedTraceOutputSchema.parse(body),
  events: (body) => ({ events: z.array(EventViewSchema).parse(body) }),
  points: (body) => ({ points: z.array(PointViewSchema).parse(body) }),
  stats: (body) => SinkStatsOutputSchema.parse(body),
  metrics: (body) => SinkMetricsOutputSchema.parse(body),
  slo: (body) => ({ budgets: z.array(BudgetViewSchema).parse(body) }),
  alerts: (body) => SinkAlertsOutputSchema.parse(body),
  logs: (body) => ({ logs: logs.parse(body) }),
  logsPage: (body) => SinkLogsPageOutputSchema.parse(body),
  links: (body) => ({ links: z.array(LinkViewSchema).parse(body) }),
  traces: (body) => ({ traces: z.array(TraceViewSchema).parse(body) }),
  tracesPage: (body) => SinkTracesPageOutputSchema.parse(body),
  names: (body) => ({ names: z.array(NameViewSchema).parse(body) }),
  logql: (body) => SinkLogqlOutputSchema.parse(body),
  promql: (body) => SinkPromqlOutputSchema.parse(body),
  traceql: (body) => SinkTraceqlOutputSchema.parse(body),
  traceShape: (body) => SinkTraceShapeOutputSchema.parse(body),
  traceShapeRatchet: (body) => SinkTraceShapeRatchetOutputSchema.parse(body),
  serviceGraph: (body) => SinkServiceGraphOutputSchema.parse(body),
  profiles: (body) => ({ profiles: z.array(ProfileViewSchema).parse(body) }),
  flame: (body) => SinkFlameOutputSchema.parse(body),
  flameSpans: (body) => SinkFlameSpansOutputSchema.parse(body),
  chartEvents: (body) => SinkChartEventsOutputSchema.parse(body),
  coverage: (body) => ({ coverage: z.array(CoverageRowViewSchema).parse(body) }),
  coverageFloors: (body) => SinkCoverageFloorsOutputSchema.parse(body),
  cardinality: (body) => ({ metrics: z.array(MetricSeriesViewSchema).parse(body) }),
  exemplars: (body) => SinkExemplarsOutputSchema.parse(body),
  retiredServices: (body) => ({ retired: z.array(RetiredServiceViewSchema).parse(body) }),
};

/**
 * This function reads the answer of the sink to a query of one route: its HTTP status and its body text.
 *
 * - A 200 with a body of the known shape gives the output of the procedure.
 * - A 400 with problems throws a `SinkQueryError` with the problems of the sink, and the position of a LogQL, PromQL or TraceQL problem.
 * - A 404 for a route that came after the first sink version throws a `SinkTooOldError` with the version that the route needs.
 * - A 404 for a route of the first sink version throws a `SinkAnswerError`: each sink has the route, so the server is not a sink.
 * - Another status, or a body of an unknown shape, throws a `SinkAnswerError`.
 */
export function readSinkAnswer<R extends SinkRoute>(route: R, status: number, text: string): SinkAnswers[R] {
  const path = `GET ${SINK_ROUTES[route]}`;
  const body = parseJson(text);
  if (status === 400) {
    const refused = problemsBody.safeParse(body);
    if (refused.success) throw new SinkQueryError(path, refused.data.problems, refused.data.position, route);
  }
  if (status === 404 && SINK_ROUTE_SINCE[SINK_ROUTES[route]] !== FIRST_SINK_VERSION) throw new SinkTooOldError(route);
  if (status === 404) {
    throw new SinkAnswerError(`The server gave HTTP 404 for ${path}. Each version of the sink has this route, so the server is not a sink. Examine the base URL and its port.`, status, route);
  }
  if (status !== 200) throw new SinkAnswerError(`The sink gave HTTP ${status} for ${path}: ${excerpt(text)}.`, status, route);
  if (body === undefined) throw new SinkAnswerError(`The answer of the sink for ${path} is not JSON: ${excerpt(text)}`, status, route);
  try {
    return READERS[route](body);
  } catch (error) {
    const detail = error instanceof z.ZodError ? z.prettifyError(error).replace(/\s+/g, " ") : String(error);
    throw new SinkAnswerError(`The answer of the sink for ${path} has an unknown shape: ${detail}`, status, route);
  }
}
