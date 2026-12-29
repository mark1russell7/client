/**
 * The types and the Zod schemas of the procedures of this package. They give the inputs of the queries and of the note
 * writes, and the answers of the sink. Each time in an answer is in milliseconds since the epoch, and each duration is in milliseconds.
 */

import * as z from "zod";

/** The base URL of the sink on this computer */
export const DEFAULT_SINK_URL = "http://127.0.0.1:4328";

/** The most rows of one answer of the sink */
export const MAX_LIMIT = 1000;

/** The most time of one query, in milliseconds */
export const MAX_TIMEOUT_MS = 120_000;

/** The time limit of a query without `timeoutMs`, in milliseconds */
export const DEFAULT_TIMEOUT_MS = 10_000;

/** The pattern of a trace id: 32 hex digits, in lowercase or in uppercase */
export const TRACE_ID_INPUT: RegExp = /^[0-9a-fA-F]{32}$/;

/** The pattern of an event name or a metric name: one name, or a prefix with a last `*`, for example `deploy.*` */
export const NAME_PATTERN: RegExp = /^(?:[^*]+\*?|\*)$/;

/** The pattern of the attribute key of `distinct`: no double quote */
export const DISTINCT_KEY: RegExp = /^[^"]+$/;

/** The pattern of the cursor of `sink.logsPage`: the time, the kind and the id of the last record of a page */
export const LOG_PAGE_CURSOR: RegExp = /^\d{1,19}-[01]-\d{1,19}$/;

/** The pattern of the cursor of `sink.tracesPage`: the time and the id of the last trace of a page */
export const TRACE_PAGE_CURSOR: RegExp = /^\d{1,19}-\d{1,19}$/;

/** The most characters of the text of a log search */
export const MAX_TEXT = 200;

/** The most characters of a LogQL query */
export const MAX_LOGQL_QUERY = 4096;

/** The most points of one series of a LogQL metric query */
export const MAX_LOGQL_POINTS = 1000;

/** The most characters of a PromQL query */
export const MAX_PROMQL_QUERY = 4096;

/** The most points of one series of a PromQL query */
export const MAX_PROMQL_POINTS = 1000;

/** The most characters of a TraceQL query */
export const MAX_TRACEQL_QUERY = 4096;

/** The most spans of the span set of one trace in the answer of a TraceQL query */
export const MAX_TRACEQL_SPANS = 100;

/** The most services of `hidden` of a TraceQL query */
export const MAX_TRACEQL_HIDDEN = 100;

/** The pattern of a service of `hidden`: one character or more, and no comma. The sink splits the list at each comma. */
export const HIDDEN_SERVICE: RegExp = /^[^,]+$/;

/** The most characters of the type and of the unit of the values of a flame graph */
export const MAX_FLAME_TYPE = 100;

/** The most characters of the name and of the file of a function in the input of `sink.flameSpans` */
export const MAX_FUNCTION_TEXT = 1000;

/** The pattern of a span id: 16 hex digits, in lowercase or in uppercase */
export const SPAN_ID_INPUT: RegExp = /^[0-9a-fA-F]{16}$/;

/** The signals of `sink.names` */
export const NAME_SIGNALS = ["metrics", "spans", "events"] as const;

/** A signal of `sink.names` */
export type NameSignal = (typeof NAME_SIGNALS)[number];

/** The attributes of a span or of a log record. Each value is a JSON value. */
export type Attributes = { readonly [key: string]: unknown };

/** A span in an answer of the sink */
export interface SpanView {
  readonly traceId: string;
  readonly spanId: string;
  readonly parentId: string | null;
  readonly service: string;
  readonly name: string;
  readonly kind: number | null;
  readonly startMs: number;
  readonly durationMs: number;
  /** The status code of OTLP: 0 is unset, 1 is ok and 2 is error. */
  readonly status: number;
  readonly attributes: Attributes;
}

/** A log record in an answer of the sink */
export interface LogView {
  readonly timeMs: number;
  readonly service: string;
  /** The severity number of OTLP. An error has 17 or more. */
  readonly severity: number | null;
  readonly body: string | null;
  readonly traceId: string | null;
  readonly spanId: string | null;
  readonly attributes: Attributes;
  /** The event name of an event record, or null for a log record. An older sink gives no event name. */
  readonly eventName?: string | null | undefined;
}

/** An event record in the answer of `sink.events` */
export interface EventView extends LogView {
  /**
   * The number that puts the event in its place, only with `order`: the value of that attribute. A sink with no `order`
   * gives no `rank`, and its answer has the order of the time.
   */
  readonly rank?: number | undefined;
}

/** The count and the buckets of a histogram point */
export interface HistogramView {
  readonly count: number;
  readonly explicitBounds: readonly number[];
  readonly bucketCounts: readonly number[];
}

/** A metric point in an answer of the sink */
export interface PointView {
  readonly timeMs: number;
  readonly service: string;
  readonly metric: string;
  readonly attributes: Attributes;
  /** The value of a sum or a gauge, or the sum of a histogram */
  readonly value: number | null;
  /** The count and the buckets of a histogram, or null for a sum or a gauge */
  readonly histogram: HistogramView | null;
  /**
   * The attributes of the resource of the point, for example `host.name`. They tell apart the points of two computers.
   * The value is null for a point that a sink before 0.4.10 stored. An older sink gives no resource.
   */
  readonly resource?: Attributes | null | undefined;
}

/** The error budget of one SLO at the time of the query */
export interface BudgetView {
  readonly id: string;
  readonly service: string;
  /** The target share of good time or of good spans, for example 0.999 */
  readonly objective: number;
  readonly windowMs: number;
  /** The unit of `bad` and `total`: milliseconds of down time, or spans */
  readonly unit: "ms" | "spans";
  readonly bad: number;
  readonly total: number;
  /** True when the records cover the whole window */
  readonly complete: boolean;
  /** The share of good time or of good spans, or null with no records */
  readonly good: number | null;
  /** The share of the budget that the window spent, or null with no records */
  readonly spent: number | null;
  /** The burn rate of each burn window, for example `1h`, or null with no records */
  readonly burn: { readonly [window: string]: number | null };
  readonly fastBurn: boolean;
  readonly slowBurn: boolean;
}

/** One reading of a metric series of the sink itself */
export interface MetricReading {
  /** The series: the metric name and its attributes, for example `otel_sink.store.bytes{signal="spans"}` */
  readonly series: string;
  /** The time of the reading, as an ISO 8601 text */
  readonly at: string;
  readonly value: number;
}

/** The signals of a link */
export type LinkSignal = "logs" | "metrics" | "traces" | "profiles";

/** One directed link from a record of a signal to the records of another signal */
export interface LinkView {
  readonly from: LinkSignal;
  readonly to: LinkSignal;
  /** The key of the link, for example `trace id` */
  readonly key: string;
  /** `exact` for a key, `window` for a time window around the record */
  readonly precision: "exact" | "window";
  readonly state: "live" | "missing";
  /** Why a missing link is missing, or null */
  readonly reason: string | null;
}

/** The counts of the spans of one service */
export interface ServiceView {
  readonly service: string;
  readonly spans: number;
  readonly failed: number;
  /** The fraction of the spans with the status error */
  readonly errorRate: number;
  readonly slowestMs: number;
  /** The end of the newest span of the window. An older sink gives no such time. */
  readonly lastMs?: number | undefined;
  /** The newest time of a span, a log record or a metric point of the service, also after the window. An older sink gives no such time. */
  readonly newestMs?: number | undefined;
}

/** A trace in the answer of a trace search */
export interface TraceView {
  readonly traceId: string;
  /** The service of the root span: the span with no parent, or else the first span */
  readonly service: string;
  /** The name of the root span */
  readonly name: string;
  /** The start of the first span */
  readonly startMs: number;
  /** The time from the start of the first span to the end of the last span */
  readonly durationMs: number;
  readonly spans: number;
  /** The count of the spans with the status error */
  readonly failed: number;
  /** The services of the spans, in the order of their names */
  readonly services: readonly string[];
}

/** A name of a signal in the answer of `sink.names` */
export interface NameView {
  readonly name: string;
  /** The count of the rows with the name in the window */
  readonly count: number;
  /** The time of the newest row with the name */
  readonly lastMs: number;
  /** The services of the rows, in the order of their names */
  readonly services: readonly string[];
}

/** One point of a series of a LogQL metric query or a PromQL query */
export interface SampleView {
  /** The start of the step of the point */
  readonly timeMs: number;
  readonly value: number;
}

/** One series of a LogQL metric query or a PromQL query: its labels and its points, in the order of their times */
export interface SeriesView {
  readonly labels: { readonly [name: string]: string };
  readonly points: readonly SampleView[];
}

/** The answer of a LogQL log query: the log records of the window, the newest first */
export interface LogqlLogs {
  readonly kind: "logs";
  readonly records: readonly LogView[];
}

/** The answer of a LogQL metric query: the series, in the order of their labels */
export interface LogqlSeries {
  readonly kind: "series";
  /** The time between two points of a series, in milliseconds */
  readonly stepMs: number;
  readonly series: readonly SeriesView[];
  /** True when the query gave more series than `limit`. The answer has the first `limit` series. */
  readonly truncated: boolean;
}

/** The rows and the bytes of one signal in the store */
export interface SignalSize {
  readonly rows: number;
  readonly bytes: number;
}

/** The retention rule of one signal: the oldest age and the most bytes */
export interface RetentionRule {
  readonly maxAgeMs: number;
  readonly maxBytes: number;
}

/** The three signals of the store */
export type Signal = "spans" | "logs" | "points";

/** The output of `sink.slowest`: the slowest spans that start in the window, the slowest first */
export interface SinkSlowestOutput {
  readonly spans: readonly SpanView[];
}

/** The output of `sink.errors`: the spans with the status error and the error logs, the newest first */
export interface SinkErrorsOutput {
  readonly spans: readonly SpanView[];
  readonly logs: readonly LogView[];
}

/** The output of `sink.services`: the counts of each service, the most failed spans first */
export interface SinkServicesOutput {
  readonly services: readonly ServiceView[];
}

/** The output of `sink.trace`: the spans and the logs of one trace, in the order of their times */
export interface SinkTraceOutput {
  readonly spans: readonly SpanView[];
  readonly logs: readonly LogView[];
}

/** One end of a junction: a span of a trace */
export interface JunctionEndView {
  readonly traceId: string;
  readonly spanId: string;
}

/** A junction between two traces of a stitched trace */
export interface JunctionView {
  /** The span of the caller: the stub */
  readonly from: JunctionEndView;
  /** The span that continues the work in the other trace: the root */
  readonly to: JunctionEndView;
  /** `junction` for the two spans of a junction, `link` for a plain link of a root span */
  readonly shape: "junction" | "link";
  /** The side that wrote a link: `forward` from the caller, `back` from the root, or `both` */
  readonly sides: "forward" | "back" | "both";
  /**
   * `open`: the trace is in the answer. `repeat`: it is in the answer under an earlier junction. `closed`: the caller sees no
   * span of it. `missing`: the store has no span of it. `cut`: a limit stopped the read.
   */
  readonly state: "open" | "repeat" | "closed" | "missing" | "cut";
}

/** One trace of a stitched trace */
export interface StitchedTraceView {
  readonly traceId: string;
  /** The count of the junctions between the trace of the query and this trace: 0 for the trace of the query */
  readonly depth: number;
  /** The spans that the caller sees, in the order of their starts */
  readonly spans: readonly SpanView[];
  /** The log records that the caller sees, in the order of their times */
  readonly logs: readonly LogView[];
  /** True when the trace has more spans than `spans` */
  readonly truncated: boolean;
}

/** The output of `sink.stitchedTrace`: one trace with each trace that continues its work */
export interface SinkStitchedTraceOutput {
  /** The trace of the query, then the traces under it by their depth */
  readonly traces: readonly StitchedTraceView[];
  /** The junctions from the traces of the answer */
  readonly junctions: readonly JunctionView[];
  /** The junctions into the trace of the query */
  readonly callers: readonly JunctionView[];
  /** True when a limit of the sink stopped the read */
  readonly truncated: boolean;
}

/** The output of `sink.stats`: the size of each signal, the size of the file and the retention rules */
export interface SinkStatsOutput {
  readonly sizes: { readonly [signal in Signal]: SignalSize };
  readonly fileBytes: number;
  readonly rules: { readonly [signal in Signal]: RetentionRule };
}

/** The output of `sink.events`: the event records whose name matches, the newest first, or the largest `rank` first with `order` */
export interface SinkEventsOutput {
  readonly events: readonly EventView[];
}

/** The output of `sink.points`: the metric points whose name matches, the newest first */
export interface SinkPointsOutput {
  readonly points: readonly PointView[];
}

/** The output of `sink.logs`: the log records and the event records of the window, the newest first */
export interface SinkLogsOutput {
  readonly logs: readonly LogView[];
}

/** The output of `sink.traces`: the traces with a span that matches each filter, the newest first */
export interface SinkTracesOutput {
  readonly traces: readonly TraceView[];
}

/** The place of a page in all the matches of its window. A read with `next` as its `cursor` gives the next page. */
export interface SinkPageOutput {
  /** The count of all the matches of the window, on all the pages */
  readonly total: number;
  /** The cursor of the next page, or null when this page is the last */
  readonly next: string | null;
}

/** The output of `sink.logsPage`: one page of the log records and the event records of the window, the newest first */
export interface SinkLogsPageOutput extends SinkLogsOutput, SinkPageOutput {}

/** The output of `sink.tracesPage`: one page of the traces with a span that matches each filter, the newest first */
export interface SinkTracesPageOutput extends SinkTracesOutput, SinkPageOutput {}

/** The output of `sink.logql`: the log records of a log query, or the series of a metric query */
export type SinkLogqlOutput = LogqlLogs | LogqlSeries;

/**
 * The output of `sink.promql`: the series of a PromQL query, in the order of the text of their labels. It has the shape
 * of the answer of a LogQL metric query. The `stepMs` of an instant query is 0.
 */
export type SinkPromqlOutput = LogqlSeries;

/** A span of the span set of a trace in the answer of a TraceQL query */
export interface TraceqlSpanView {
  readonly spanId: string;
  readonly parentId: string | null;
  readonly service: string;
  readonly name: string;
  readonly startMs: number;
  readonly durationMs: number;
  /** The status code of OTLP: 0 unset, 1 ok, 2 error */
  readonly status: number;
  /** The kind of OTLP: 0 unspecified, 1 internal, 2 server, 3 client, 4 producer, 5 consumer */
  readonly kind: number;
  /** The value of each field of `select`, by the text of the field. A missing value is null. */
  readonly selected: Attributes;
}

/** A trace in the answer of a TraceQL query: the view of a trace search, and its span set */
export interface TraceqlTraceView extends TraceView {
  /** The count of the spans of the span set */
  readonly matched: number;
  /** The first spans of the span set, in the order of their start */
  readonly spanSet: readonly TraceqlSpanView[];
  /** True when the trace has too many spans. The query read only the first spans of the trace. */
  readonly partial: boolean;
}

/** The output of `sink.traceql`: the answer of a TraceQL query */
export interface SinkTraceqlOutput {
  /** The traces with a span set that is not empty and that has a span in the window, the newest first */
  readonly traces: readonly TraceqlTraceView[];
  /** The span rows that the walk of the window read */
  readonly scannedSpans: number;
  /** The traces that the query examined */
  readonly scannedTraces: number;
  /** False when a limit of the scan stopped the walk before the end of the window and before `limit` traces */
  readonly complete: boolean;
}

/** A profile of the sink: one capture of one service, with the type of its values and the sum of its samples */
export interface ProfileView {
  /** The id of the profile in the export, as 32 hex digits, or null when the export gave none */
  readonly profileId: string | null;
  readonly service: string;
  /** The start of the capture */
  readonly timeMs: number;
  /** The length of the capture */
  readonly durationMs: number;
  /** The type of the values, for example `cpu` */
  readonly sampleType: string;
  /** The unit of the values, for example `nanoseconds` */
  readonly sampleUnit: string;
  /** The distance between two samples in `sampleUnit`, or null when the export gave none */
  readonly period: number | null;
  /** The count of the distinct stacks of the profile */
  readonly stacks: number;
  /** The count of the samples */
  readonly count: number;
  /** The sum of the values of the samples, in `sampleUnit`. For a CPU profile, the CPU time. */
  readonly total: number;
}

/** A node of a flame graph: a function, and the functions that it starts */
export interface FlameNode {
  /** The name of the function. The root of the graph has the name `(all)`. */
  readonly name: string;
  /** The path of the file of the function, with no home folder, or empty when it is not known */
  readonly file: string;
  /** The sum of the values of the samples whose leaf frame is this node */
  readonly self: number;
  /** The sum of the values of the samples whose stack goes through this node */
  readonly total: number;
  /** The functions that this function starts, the largest total first */
  readonly children: readonly FlameNode[];
}

/** The output of `sink.profiles`: the profiles that start in the window, the newest first */
export interface SinkProfilesOutput {
  readonly profiles: readonly ProfileView[];
}

/** The output of `sink.flame`: the flame graph of the samples of each profile of the window with the type and the unit */
export interface SinkFlameOutput {
  readonly sampleType: string;
  readonly sampleUnit: string;
  /** The count of the profiles of the window with the type and the unit */
  readonly profiles: number;
  readonly root: FlameNode;
}

/** A span in the answer of `sink.flameSpans` */
export interface FlameSpanView extends SpanView {
  /** The time that the span shares with the profiles of the function, in milliseconds */
  readonly overlapMs: number;
  /** The sum of the values of the samples of the function that ran in the span. A list by time window has null. */
  readonly total: number | null;
}

/** The output of `sink.flameSpans`: the spans of a function of the flame graph */
export interface SinkFlameSpansOutput {
  /** The name of the function */
  readonly name: string;
  /** The file of the query, or null when the query has none */
  readonly file: string | null;
  /** The count of the profiles of the window that have the function */
  readonly profiles: number;
  /** The count of the profiles that the list reads, the newest first */
  readonly read: number;
  /**
   * `exact`: the samples of the function name their spans. A query with `trace` or `span` always gives `exact`, also with
   * no span. `window`: the spans were active at the time of the profiles.
   */
  readonly precision: "exact" | "window";
  /** The part of the values of the function that has a span id, from 0 to 1 */
  readonly linked: number;
  /** The length of the longest profile that the list reads, in milliseconds */
  readonly windowMs: number;
  /** An exact list has the largest `total` first. A list by time window has the longest overlap first. */
  readonly spans: readonly FlameSpanView[];
}

/** The output of `sink.names`: the names of a signal in the window, in the order of the names */
export interface SinkNamesOutput {
  readonly names: readonly NameView[];
}

/** The output of `sink.slo`: the error budget of each SLO of the sink */
export interface SinkSloOutput {
  readonly budgets: readonly BudgetView[];
}

/** The output of `sink.metrics`: the readings of the metrics of the sink itself */
export interface SinkMetricsOutput {
  readonly readings: readonly MetricReading[];
}

/** The output of `sink.links`: the links between the signals, with the state of each one */
export interface SinkLinksOutput {
  readonly links: readonly LinkView[];
}

/**
 * The state of a ratchet. "gain": the value is better than the level beyond the band. "loss": the value is worse than
 * the level beyond the band. "hold": the value is in the band. "too-few": the record has too few readings for a level.
 */
export type RatchetState = "gain" | "hold" | "loss" | "too-few";

/** The first level of a record of readings, or a move of the level */
export interface RatchetStepView {
  /** The index of the newest reading of the window that set the level */
  readonly at: number;
  readonly level: number;
  /** The band at that reading */
  readonly band: number;
}

/** The ratchet of one record of readings, as `ratchet` of `@mark1russell7/rigor-statistics` gives it */
export interface RatchetView {
  /** The count of readings */
  readonly n: number;
  readonly state: RatchetState;
  /** The median of the newest readings */
  readonly value: number;
  /** The level, or null when the state is "too-few" */
  readonly level: number | null;
  /** The robust standard deviation of one reading, or null when the state is "too-few" */
  readonly noise: number | null;
  /** The larger of the noise band and the margin of the measure, or null when the state is "too-few" */
  readonly band: number | null;
  /** The level minus the band when higher is better, or plus the band when lower is better. A value past it is a loss. */
  readonly limit: number | null;
  /** The first level and each move of the level, from the oldest */
  readonly steps: readonly RatchetStepView[];
}

/** The ratchet of one measure of the shape of the traces of one service, over the record of the daily checks */
export interface ShapeVerdictView {
  readonly service: string;
  /** The id of the measure, for example `orphanShare` */
  readonly measure: string;
  readonly unit: string;
  /** The direction of a gain: "higher" or "lower" */
  readonly better: "higher" | "lower";
  /** The end of the window of the newest check with a reading of this measure, as an ISO 8601 time */
  readonly at: string;
  /** The count of the checks after the newest reading. An older sink does not give it. */
  readonly silentRuns?: number | undefined;
  /** The most checks in a row with no reading, before the newest reading. An older sink does not give it. */
  readonly longestGap?: number | undefined;
  /** True when the service stopped its traces. A quiet verdict is a loss. An older sink does not give it. */
  readonly quiet?: boolean | undefined;
  readonly ratchet: RatchetView;
}

/** A count of records, and that count divided by the count of all the records of its kind */
export interface ShapeCountView {
  readonly count: number;
  /** The share, from 0 to 1 */
  readonly share: number;
}

/** The shape of the traces of one service in a window */
export interface TraceShapeView {
  readonly service: string;
  /** The count of the spans of the service in the window */
  readonly spans: number;
  /** The count of the traces with a span of the service in the window */
  readonly traces: number;
  /** The count of the spans of each of these traces, of all services: the median and the 0.9 quantile */
  readonly spansPerTrace: { readonly p50: number; readonly p90: number };
  /** The traces of the service with two or more spans */
  readonly deep: ShapeCountView;
  /** The traces of the service with spans of two or more services */
  readonly crossService: ShapeCountView;
  /** The spans of the service that name a parent that is not in the store */
  readonly orphans: ShapeCountView;
  /** The spans of the service with an attribute of the semantic conventions for HTTP, RPC, databases or messaging */
  readonly conventions: ShapeCountView;
  /** The count of the strings of the attributes of the service that hold the shape of a token */
  readonly secrets: number;
  /** The spans of the service with a link to a cause. A sink older than otel-sink 0.4.20 does not give it. */
  readonly linked?: ShapeCountView | undefined;
  /** The links of the service that name a span that is not in the store. A sink older than otel-sink 0.4.20 does not give it. */
  readonly danglingLinks?: ShapeCountView | undefined;
}

/** The output of `sink.traceShape`: the shape of the traces of a window */
export interface SinkTraceShapeOutput {
  /** The count of the traces of the window, also of a service past the limit */
  readonly traces: number;
  /** The count of these traces with spans of two or more services */
  readonly crossService: number;
  /** The shape of each service, in the order of the names */
  readonly services: readonly TraceShapeView[];
}

/** The output of `sink.traceShapeRatchet`: the record of the daily checks of the shape of the traces */
export interface SinkTraceShapeRatchetOutput {
  /** The count of the checks in the record */
  readonly runs: number;
  /** The time of the newest check, in milliseconds since the epoch, or null when the sink has no check yet */
  readonly lastMs: number | null;
  /** The ratchet of each measure of each service, in the order of the services and then of the measures */
  readonly verdicts: readonly ShapeVerdictView[];
  /** The verdicts that fail the gate: the state "loss", and each quiet verdict */
  readonly losses: readonly ShapeVerdictView[];
}

/** The input of `sink.slowest`, `sink.errors` and `sink.services`: a window of the store */
export interface SinkWindowInput {
  readonly baseUrl?: string | undefined;
  /** The start of the window, in milliseconds since the epoch. The sink uses the last hour without it. */
  readonly since?: number | undefined;
  /** The end of the window, in milliseconds since the epoch. The sink uses no end without it. */
  readonly until?: number | undefined;
  /** The most rows of the answer. The sink uses 50 without it. */
  readonly limit?: number | undefined;
  /** Only the rows of this service */
  readonly service?: string | undefined;
  readonly timeoutMs: number;
}

/** The input of `sink.trace` */
export interface SinkTraceInput {
  readonly baseUrl?: string | undefined;
  /** The trace id: 32 hex digits */
  readonly id: string;
  readonly timeoutMs: number;
}

/** The input of `sink.stitchedTrace` */
export interface SinkStitchedTraceInput extends SinkTraceInput {
  /**
   * The services that the caller must not see, from the access rule of the caller. The answer has no span and no log
   * record of them. Each service has no comma.
   */
  readonly hidden?: readonly string[] | undefined;
}

/** The input of `sink.stats` */
export interface SinkStatsInput {
  readonly baseUrl?: string | undefined;
  readonly timeoutMs: number;
}

/** The input of `sink.events`: a window and the event names */
export interface SinkEventsInput extends SinkWindowInput {
  /** The event names: one name, or a prefix with a last `*` */
  readonly name: string;
  /** An attribute key. With it, the answer has only the newest event of each event name and each value of the key. */
  readonly distinct?: string | undefined;
  /** An attribute key. With it, the events with the largest numbers of the key come first, each with its number in `rank`. */
  readonly order?: string | undefined;
}

/** The input of `sink.points`: a window and the metric names */
export interface SinkPointsInput extends SinkWindowInput {
  /** The metric names: one name, or a prefix with a last `*` */
  readonly name: string;
}

/** The input of `sink.logs`: a window, the lowest severity and a text */
export interface SinkLogsInput extends SinkWindowInput {
  /** Only the records from this severity number of OTLP, from 1 to 24 */
  readonly severity?: number | undefined;
  /** Only the records whose body contains this text, from 1 to `MAX_TEXT` characters. Case is ignored for A to Z. */
  readonly text?: string | undefined;
}

/** The input of `sink.traces`: a window and the filters of a span. A trace matches when one of its spans matches each filter. */
export interface SinkTracesInput extends SinkWindowInput {
  /** The span names: one name, or a prefix with a last `*` */
  readonly name?: string | undefined;
  /** The least duration of the span, in milliseconds */
  readonly minMs?: number | undefined;
  /** The status code of OTLP of the span: 0 unset, 1 ok, 2 error */
  readonly status?: number | undefined;
}

/** The cursor of a page: the field `next` of the page before. No cursor gives the newest page. */
export interface SinkPageInput {
  readonly cursor?: string | undefined;
}

/** The input of `sink.logsPage`: the input of `sink.logs` and the cursor. Each page of one read has the same window and the same filters. */
export interface SinkLogsPageInput extends SinkLogsInput, SinkPageInput {}

/** The input of `sink.tracesPage`: the input of `sink.traces` and the cursor. Each page of one read has the same window and the same filters. */
export interface SinkTracesPageInput extends SinkTracesInput, SinkPageInput {}

/** The input of `sink.logql`: a window, a LogQL query and the step of a metric query */
export interface SinkLogqlInput extends SinkWindowInput {
  /** The LogQL query, from 1 to `MAX_LOGQL_QUERY` characters */
  readonly query: string;
  /** The time between two points of a series, in milliseconds. The sink makes approximately 100 points without it. */
  readonly step?: number | undefined;
}

/** The input of `sink.promql`: a window, a PromQL query, and the step of a range query or the time of an instant query */
export interface SinkPromqlInput extends SinkWindowInput {
  /** The PromQL query, from 1 to `MAX_PROMQL_QUERY` characters */
  readonly query: string;
  /** The time between two points of a series, in milliseconds. The sink makes approximately 100 points without it. */
  readonly step?: number | undefined;
  /**
   * The time of an instant query, in milliseconds since the epoch. With it, each series has one point. The sink does
   * not use `since`, `until` and `step` for an instant query.
   */
  readonly time?: number | undefined;
}

/** The input of `sink.traceql`: a window, a TraceQL query, the size of each span set and the hidden services */
export interface SinkTraceqlInput extends SinkWindowInput {
  /** The TraceQL query, from 1 to `MAX_TRACEQL_QUERY` characters */
  readonly query: string;
  /** The most spans of the span set of each trace in the answer, from 1 to `MAX_TRACEQL_SPANS`. The default of the sink is 3. */
  readonly spans?: number | undefined;
  /**
   * The services that the caller must not see, from the access rule of the caller. The query does not see their spans.
   * Each service has no comma.
   */
  readonly hidden?: readonly string[] | undefined;
}

/** The input of `sink.flame`: a window, and the type and the unit of the values */
export interface SinkFlameInput extends SinkWindowInput {
  /** The type of the values, from 1 to `MAX_FLAME_TYPE` characters. The default of the sink is `cpu`. */
  readonly type?: string | undefined;
  /** The unit of the values, from 1 to `MAX_FLAME_TYPE` characters. The default of the sink is `nanoseconds`. */
  readonly unit?: string | undefined;
}

/** The input of `sink.flameSpans`: the window, the type and the unit of a flame graph, and one of its functions */
export interface SinkFlameSpansInput extends SinkFlameInput {
  /** The name of the function, as the flame graph gives it, from 1 to `MAX_FUNCTION_TEXT` characters */
  readonly name: string;
  /** The file of the function, as the flame graph gives it. With no file, each function with the name counts. */
  readonly file?: string | undefined;
  /** Only the samples of this trace, as 32 hex digits */
  readonly trace?: string | undefined;
  /** Only the samples of this span, as 16 hex digits */
  readonly span?: string | undefined;
}

/** The input of `sink.names`: a window and a signal */
export interface SinkNamesInput extends SinkWindowInput {
  /** The signal of the names: metrics, spans or events */
  readonly of: NameSignal;
}

/** The input of a query with no parameter: `sink.slo`, `sink.metrics`, `sink.links` and `sink.traceShapeRatchet` */
export interface SinkPlainInput {
  readonly baseUrl?: string | undefined;
  readonly timeoutMs: number;
}

export type SinkSlowestInput = SinkWindowInput;
export type SinkErrorsInput = SinkWindowInput;
export type SinkServicesInput = SinkWindowInput;
export type SinkProfilesInput = SinkWindowInput;
export type SinkSloInput = SinkPlainInput;
export type SinkMetricsInput = SinkPlainInput;
export type SinkLinksInput = SinkPlainInput;
export type SinkTraceShapeRatchetInput = SinkPlainInput;

/** The input of a procedure before the defaults */
type Given<T extends { timeoutMs: number }> = Omit<T, "timeoutMs"> & { readonly timeoutMs?: number | undefined };

const baseUrl = z
  .url({ protocol: /^https?$/ })
  .optional()
  .describe(`The base URL of the sink, http: or https: (default: ${DEFAULT_SINK_URL}). The host must allow its host and port.`);

const timeoutMs = z
  .number()
  .int()
  .positive()
  .max(MAX_TIMEOUT_MS)
  .default(DEFAULT_TIMEOUT_MS)
  .describe(`The time limit, in milliseconds (default: ${DEFAULT_TIMEOUT_MS})`);

const windowShape = {
  baseUrl,
  since: z.number().int().min(0).optional().describe("The start of the window, in milliseconds since the epoch (default: one hour ago)"),
  until: z.number().int().min(0).optional().describe("The end of the window, in milliseconds since the epoch (default: no end)"),
  limit: z.number().int().min(1).max(MAX_LIMIT).optional().describe(`The most rows of the answer, from 1 to ${MAX_LIMIT} (default: 50)`),
  service: z.string().min(1).optional().describe("Only the rows of this service (default: each service)"),
  timeoutMs,
};

export const SinkSlowestInputSchema: z.ZodType<SinkSlowestInput, Given<SinkSlowestInput>> = z.object(windowShape);
export const SinkErrorsInputSchema: z.ZodType<SinkErrorsInput, Given<SinkErrorsInput>> = z.object(windowShape);
export const SinkServicesInputSchema: z.ZodType<SinkServicesInput, Given<SinkServicesInput>> = z.object(windowShape);

export const SinkTraceInputSchema: z.ZodType<SinkTraceInput, Given<SinkTraceInput>> = z.object({
  baseUrl,
  id: z.string().regex(TRACE_ID_INPUT, "The id must be a trace id of 32 hex digits").describe("The trace id: 32 hex digits"),
  timeoutMs,
});

const hiddenServices = (effect: string) =>
  z
    .array(z.string().regex(HIDDEN_SERVICE, "Each hidden service must have one character or more, and no comma"))
    .max(MAX_TRACEQL_HIDDEN)
    .optional()
    .describe(`The services that the caller must not see, from its access rule: ${effect}, at most ${MAX_TRACEQL_HIDDEN} (default: none)`);

export const SinkStitchedTraceInputSchema: z.ZodType<SinkStitchedTraceInput, Given<SinkStitchedTraceInput>> = z.object({
  baseUrl,
  id: z.string().regex(TRACE_ID_INPUT, "The id must be a trace id of 32 hex digits").describe("The trace id: 32 hex digits"),
  hidden: hiddenServices("the answer has no span and no log record of them"),
  timeoutMs,
});

export const SinkStatsInputSchema: z.ZodType<SinkStatsInput, Given<SinkStatsInput>> = z.object({ baseUrl, timeoutMs });

const namePattern = (kind: string) =>
  z
    .string()
    .regex(NAME_PATTERN, `The name must be ${kind}, or a prefix with a last *`)
    .describe(`The ${kind}s: one name, or a prefix with a last *, for example deploy.*`);

export const SinkEventsInputSchema: z.ZodType<SinkEventsInput, Given<SinkEventsInput>> = z.object({
  ...windowShape,
  name: namePattern("event name"),
  distinct: z
    .string()
    .regex(DISTINCT_KEY, "The key must have no double quote")
    .optional()
    .describe("An attribute key: only the newest event of each name and each value of the key"),
  order: z
    .string()
    .regex(DISTINCT_KEY, "The key must have no double quote")
    .optional()
    .describe("An attribute key: the events with the largest numbers of the key first, each with its number in rank (default: the newest first)"),
});

export const SinkPointsInputSchema: z.ZodType<SinkPointsInput, Given<SinkPointsInput>> = z.object({
  ...windowShape,
  name: namePattern("metric name"),
});

const logFilterShape = {
  severity: z.number().int().min(1).max(24).optional().describe("Only the records from this severity number of OTLP, from 1 to 24 (default: each record)"),
  text: z
    .string()
    .min(1)
    .max(MAX_TEXT)
    .optional()
    .describe(`Only the records whose body contains this text, from 1 to ${MAX_TEXT} characters; case is ignored for A to Z (default: each record)`),
};

export const SinkLogsInputSchema: z.ZodType<SinkLogsInput, Given<SinkLogsInput>> = z.object({
  ...windowShape,
  ...logFilterShape,
});

const traceFilterShape = {
  name: namePattern("span name").optional(),
  minMs: z.number().min(0).optional().describe("The least duration of the matching span, in milliseconds (default: each duration)"),
  status: z.number().int().min(0).max(2).optional().describe("The status code of OTLP of the matching span: 0 unset, 1 ok, 2 error (default: each status)"),
};

export const SinkTracesInputSchema: z.ZodType<SinkTracesInput, Given<SinkTracesInput>> = z.object({
  ...windowShape,
  ...traceFilterShape,
});

const cursorShape = (pattern: RegExp) => ({
  cursor: z.string().regex(pattern).optional().describe("The cursor of the page: the field `next` of the page before (default: the newest page)"),
});

export const SinkLogsPageInputSchema: z.ZodType<SinkLogsPageInput, Given<SinkLogsPageInput>> = z.object({
  ...windowShape,
  ...logFilterShape,
  ...cursorShape(LOG_PAGE_CURSOR),
});

export const SinkTracesPageInputSchema: z.ZodType<SinkTracesPageInput, Given<SinkTracesPageInput>> = z.object({
  ...windowShape,
  ...traceFilterShape,
  ...cursorShape(TRACE_PAGE_CURSOR),
});

export const SinkLogqlInputSchema: z.ZodType<SinkLogqlInput, Given<SinkLogqlInput>> = z.object({
  ...windowShape,
  query: z
    .string()
    .min(1)
    .max(MAX_LOGQL_QUERY)
    .refine((text) => text.trim() !== "", "The query must not be only spaces")
    .describe(`The LogQL query, from 1 to ${MAX_LOGQL_QUERY} characters, for example {service="shop"} |= "declined"`),
  step: z
    .number()
    .int()
    .min(1)
    .optional()
    .describe(`The time between two points of a series of a metric query, in milliseconds, at most ${MAX_LOGQL_POINTS} points (default: approximately 100 points)`),
});

export const SinkPromqlInputSchema: z.ZodType<SinkPromqlInput, Given<SinkPromqlInput>> = z.object({
  ...windowShape,
  query: z
    .string()
    .min(1)
    .max(MAX_PROMQL_QUERY)
    .refine((text) => text.trim() !== "", "The query must not be only spaces")
    .describe(`The PromQL query, from 1 to ${MAX_PROMQL_QUERY} characters, for example sum by (service) (rate(http_server_duration_count[5m]))`),
  step: z
    .number()
    .int()
    .min(1)
    .optional()
    .describe(`The time between two points of a series of a range query, in milliseconds, at most ${MAX_PROMQL_POINTS} points (default: approximately 100 points)`),
  time: z
    .number()
    .min(0)
    .optional()
    .describe("The time of an instant query, in milliseconds since the epoch: each series has one point (default: a range query over the window)"),
});

export const SinkTraceqlInputSchema: z.ZodType<SinkTraceqlInput, Given<SinkTraceqlInput>> = z.object({
  ...windowShape,
  query: z
    .string()
    .min(1)
    .max(MAX_TRACEQL_QUERY)
    .refine((text) => text.trim() !== "", "The query must not be only spaces")
    .describe(`The TraceQL query, from 1 to ${MAX_TRACEQL_QUERY} characters, for example { resource.service.name = "shop" && status = error } | select(span.http.route)`),
  spans: z
    .number()
    .int()
    .min(1)
    .max(MAX_TRACEQL_SPANS)
    .optional()
    .describe(`The most spans of the span set of each trace in the answer, from 1 to ${MAX_TRACEQL_SPANS} (default: 3)`),
  hidden: hiddenServices("the query does not see their spans"),
});

export const SinkProfilesInputSchema: z.ZodType<SinkProfilesInput, Given<SinkProfilesInput>> = z.object(windowShape);

const flameText = (field: string, fallback: string) =>
  z
    .string()
    .min(1)
    .max(MAX_FLAME_TYPE)
    .optional()
    .describe(`The ${field} of the values, from 1 to ${MAX_FLAME_TYPE} characters (default: ${fallback})`);

export const SinkFlameInputSchema: z.ZodType<SinkFlameInput, Given<SinkFlameInput>> = z.object({
  ...windowShape,
  type: flameText("type", "cpu"),
  unit: flameText("unit", "nanoseconds"),
});

export const SinkFlameSpansInputSchema: z.ZodType<SinkFlameSpansInput, Given<SinkFlameSpansInput>> = z.object({
  ...windowShape,
  type: flameText("type", "cpu"),
  unit: flameText("unit", "nanoseconds"),
  name: z.string().min(1).max(MAX_FUNCTION_TEXT).describe(`The name of the function, as the flame graph gives it, from 1 to ${MAX_FUNCTION_TEXT} characters`),
  file: z.string().max(MAX_FUNCTION_TEXT).optional().describe("The file of the function, as the flame graph gives it (default: each function with the name)"),
  trace: z.string().regex(TRACE_ID_INPUT, "The trace must be a trace id of 32 hex digits").optional().describe("Only the samples of this trace: 32 hex digits (default: each sample)"),
  span: z.string().regex(SPAN_ID_INPUT, "The span must be a span id of 16 hex digits").optional().describe("Only the samples of this span: 16 hex digits (default: each sample)"),
});

export const SinkNamesInputSchema: z.ZodType<SinkNamesInput, Given<SinkNamesInput>> = z.object({
  ...windowShape,
  of: z.enum(NAME_SIGNALS).describe("The signal of the names: metrics, spans or events"),
});

const plainInput: z.ZodType<SinkPlainInput, Given<SinkPlainInput>> = z.object({ baseUrl, timeoutMs });
export const SinkSloInputSchema: z.ZodType<SinkSloInput, Given<SinkSloInput>> = plainInput;
export const SinkMetricsInputSchema: z.ZodType<SinkMetricsInput, Given<SinkMetricsInput>> = plainInput;
export const SinkLinksInputSchema: z.ZodType<SinkLinksInput, Given<SinkLinksInput>> = plainInput;
export const SinkTraceShapeRatchetInputSchema: z.ZodType<SinkTraceShapeRatchetInput, Given<SinkTraceShapeRatchetInput>> = plainInput;

const attributes = z.record(z.string(), z.unknown());

const spanFields = {
  traceId: z.string(),
  spanId: z.string(),
  parentId: z.string().nullable(),
  service: z.string(),
  name: z.string(),
  kind: z.number().nullable(),
  startMs: z.number(),
  durationMs: z.number(),
  status: z.number(),
  attributes,
};
const span: z.ZodType<SpanView> = z.object(spanFields);

const logFields = {
  timeMs: z.number(),
  service: z.string(),
  severity: z.number().nullable(),
  body: z.string().nullable(),
  traceId: z.string().nullable(),
  spanId: z.string().nullable(),
  attributes,
  eventName: z.string().nullable().optional(),
};
const log: z.ZodType<LogView> = z.object(logFields);
const eventView: z.ZodType<EventView> = z.object({ ...logFields, rank: z.number().optional() });

const histogram: z.ZodType<HistogramView> = z.object({
  count: z.number(),
  explicitBounds: z.array(z.number()),
  bucketCounts: z.array(z.number()),
});

const point: z.ZodType<PointView> = z.object({
  timeMs: z.number(),
  service: z.string(),
  metric: z.string(),
  attributes,
  value: z.number().nullable(),
  histogram: histogram.nullable(),
  resource: attributes.nullable().optional(),
});

const budgetView: z.ZodType<BudgetView> = z.object({
  id: z.string(),
  service: z.string(),
  objective: z.number(),
  windowMs: z.number(),
  unit: z.enum(["ms", "spans"]),
  bad: z.number(),
  total: z.number(),
  complete: z.boolean(),
  good: z.number().nullable(),
  spent: z.number().nullable(),
  burn: z.record(z.string(), z.number().nullable()),
  fastBurn: z.boolean(),
  slowBurn: z.boolean(),
});

const reading: z.ZodType<MetricReading> = z.object({ series: z.string(), at: z.string(), value: z.number() });

const signal = z.enum(["logs", "metrics", "traces", "profiles"]);
const link: z.ZodType<LinkView> = z.object({
  from: signal,
  to: signal,
  key: z.string(),
  precision: z.enum(["exact", "window"]),
  state: z.enum(["live", "missing"]),
  reason: z.string().nullable(),
});

const serviceView: z.ZodType<ServiceView> = z.object({
  service: z.string(),
  spans: z.number(),
  failed: z.number(),
  errorRate: z.number(),
  slowestMs: z.number(),
  lastMs: z.number().optional(),
  newestMs: z.number().optional(),
});

const traceView: z.ZodType<TraceView> = z.object({
  traceId: z.string(),
  service: z.string(),
  name: z.string(),
  startMs: z.number(),
  durationMs: z.number(),
  spans: z.number(),
  failed: z.number(),
  services: z.array(z.string()),
});

const nameView: z.ZodType<NameView> = z.object({ name: z.string(), count: z.number(), lastMs: z.number(), services: z.array(z.string()) });

const signalSize = z.object({ rows: z.number(), bytes: z.number() });
const retentionRule = z.object({ maxAgeMs: z.number(), maxBytes: z.number() });

export const SpanViewSchema: z.ZodType<SpanView> = span;
export const LogViewSchema: z.ZodType<LogView> = log;
export const EventViewSchema: z.ZodType<EventView> = eventView;
export const ServiceViewSchema: z.ZodType<ServiceView> = serviceView;

const spans = z.array(span);
const logs = z.array(log);

export const SinkSlowestOutputSchema: z.ZodType<SinkSlowestOutput> = z.object({
  spans: spans.describe("The slowest spans of the window, the slowest first"),
});
export const SinkErrorsOutputSchema: z.ZodType<SinkErrorsOutput> = z.object({
  spans: spans.describe("The failed spans of the window (status 2), the newest first"),
  logs: logs.describe("The error logs of the window (severity 17 or more), the newest first"),
});
export const SinkServicesOutputSchema: z.ZodType<SinkServicesOutput> = z.object({
  services: z.array(serviceView).describe("Each service of the window, with its span count, its failed spans, its error rate and its slowest span. A newer sink also gives the end of the newest span and the newest time of all signals"),
});
export const SinkTraceOutputSchema: z.ZodType<SinkTraceOutput> = z.object({
  spans: spans.describe("The spans of the trace, in the order of their start times"),
  logs: logs.describe("The logs of the trace, in the order of their times"),
});

const junctionEnd: z.ZodType<JunctionEndView> = z.object({ traceId: z.string(), spanId: z.string() });
const junction: z.ZodType<JunctionView> = z.object({
  from: junctionEnd,
  to: junctionEnd,
  shape: z.enum(["junction", "link"]),
  sides: z.enum(["forward", "back", "both"]),
  state: z.enum(["open", "repeat", "closed", "missing", "cut"]),
});
const stitchedTrace: z.ZodType<StitchedTraceView> = z.object({ traceId: z.string(), depth: z.number(), spans, logs, truncated: z.boolean() });

export const JunctionViewSchema: z.ZodType<JunctionView> = junction;
export const StitchedTraceViewSchema: z.ZodType<StitchedTraceView> = stitchedTrace;
export const SinkStitchedTraceOutputSchema: z.ZodType<SinkStitchedTraceOutput> = z.object({
  traces: z.array(stitchedTrace).describe("The trace of the query, then each trace that continues its work, by the depth. Each trace has its spans and its logs"),
  junctions: z.array(junction).describe("The junctions from the traces of the answer, each from the stub of the caller to the root of the next trace, with its state"),
  callers: z.array(junction).describe("The junctions into the trace of the query, from the traces of its callers"),
  truncated: z.boolean().describe("True when a limit of the sink stopped the read"),
});

export const SinkStatsOutputSchema: z.ZodType<SinkStatsOutput> = z.object({
  sizes: z.object({ spans: signalSize, logs: signalSize, points: signalSize }).describe("The rows and bytes of each signal: spans, logs and metric points"),
  fileBytes: z.number().describe("The size of the database file of the sink, in bytes"),
  rules: z.object({ spans: retentionRule, logs: retentionRule, points: retentionRule }).describe("The retention rule of each signal: the most age and the most bytes"),
});

export const PointViewSchema: z.ZodType<PointView> = point;
export const BudgetViewSchema: z.ZodType<BudgetView> = budgetView;
export const MetricReadingSchema: z.ZodType<MetricReading> = reading;
export const LinkViewSchema: z.ZodType<LinkView> = link;

export const SinkEventsOutputSchema: z.ZodType<SinkEventsOutput> = z.object({
  events: z.array(eventView).describe("The event records whose name matches, the newest first. With order, the largest rank comes first"),
});
export const SinkPointsOutputSchema: z.ZodType<SinkPointsOutput> = z.object({
  points: z.array(point).describe("The metric points whose name matches, the newest first"),
});
export const SinkLogsOutputSchema: z.ZodType<SinkLogsOutput> = z.object({
  logs: logs.describe("The log records and the event records of the window, the newest first"),
});
export const TraceViewSchema: z.ZodType<TraceView> = traceView;
export const NameViewSchema: z.ZodType<NameView> = nameView;
export const SinkTracesOutputSchema: z.ZodType<SinkTracesOutput> = z.object({
  traces: z.array(traceView).describe("The traces with a span that matches each filter, the newest first, each with its root span, its time, its counts and its services"),
});

const pageShape = {
  total: z.number().int().min(0).describe("The count of all the matches of the window, on all the pages"),
  next: z.string().nullable().describe("The cursor of the next page, or null when this page is the last"),
};
export const SinkLogsPageOutputSchema: z.ZodType<SinkLogsPageOutput> = z.object({
  logs: logs.describe("The log records and the event records of the page, the newest first"),
  ...pageShape,
});
export const SinkTracesPageOutputSchema: z.ZodType<SinkTracesPageOutput> = z.object({
  traces: z.array(traceView).describe("The traces of the page, the newest first"),
  ...pageShape,
});
export const SinkNamesOutputSchema: z.ZodType<SinkNamesOutput> = z.object({
  names: z.array(nameView).describe("The names of the signal in the window, in the order of the names, each with its count, its newest time and its services"),
});
const sampleView: z.ZodType<SampleView> = z.object({ timeMs: z.number(), value: z.number() });
const seriesView: z.ZodType<SeriesView> = z.object({ labels: z.record(z.string(), z.string()), points: z.array(sampleView) });

export const SampleViewSchema: z.ZodType<SampleView> = sampleView;
export const SeriesViewSchema: z.ZodType<SeriesView> = seriesView;
export const SinkLogqlOutputSchema: z.ZodType<SinkLogqlOutput> = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("logs").describe("A log query: the answer has log records"),
    records: logs.describe("The log records and the event records of the window that the query selects, the newest first"),
  }),
  z.object({
    kind: z.literal("series").describe("A metric query: the answer has series on a step"),
    stepMs: z.number().describe("The time between two points of a series, in milliseconds"),
    series: z.array(seriesView).describe("The series of the query, in the order of their labels, each with a point at each step"),
    truncated: z.boolean().describe("True when the query gave more series than limit: the answer has the first limit series"),
  }),
]);
export const SinkPromqlOutputSchema: z.ZodType<SinkPromqlOutput> = z.object({
  kind: z.literal("series").describe("The answer has series on a step"),
  stepMs: z.number().describe("The time between two points of a series, in milliseconds, or 0 for an instant query"),
  series: z.array(seriesView).describe("The series of the query, in the order of the text of their labels, each with a point at each step"),
  truncated: z.boolean().describe("True when the query gave more series than limit: the answer has the first limit series"),
});
const traceqlSpanView: z.ZodType<TraceqlSpanView> = z.object({
  spanId: z.string(),
  parentId: z.string().nullable(),
  service: z.string(),
  name: z.string(),
  startMs: z.number(),
  durationMs: z.number(),
  status: z.number(),
  kind: z.number(),
  selected: attributes,
});
const traceqlTraceView: z.ZodType<TraceqlTraceView> = z.object({
  traceId: z.string(),
  service: z.string(),
  name: z.string(),
  startMs: z.number(),
  durationMs: z.number(),
  spans: z.number(),
  failed: z.number(),
  services: z.array(z.string()),
  matched: z.number(),
  spanSet: z.array(traceqlSpanView),
  partial: z.boolean(),
});

export const TraceqlSpanViewSchema: z.ZodType<TraceqlSpanView> = traceqlSpanView;
export const TraceqlTraceViewSchema: z.ZodType<TraceqlTraceView> = traceqlTraceView;
export const SinkTraceqlOutputSchema: z.ZodType<SinkTraceqlOutput> = z.object({
  traces: z
    .array(traceqlTraceView)
    .describe("The traces with a span set that is not empty and that has a span in the window, the newest first, each with its root span, its counts and the first spans of its span set"),
  scannedSpans: z.number().describe("The span rows that the walk of the window read"),
  scannedTraces: z.number().describe("The traces that the query examined"),
  complete: z.boolean().describe("False when a limit of the scan stopped the walk before the end of the window and before limit traces"),
});
const profileView: z.ZodType<ProfileView> = z.object({
  profileId: z.string().nullable(),
  service: z.string(),
  timeMs: z.number(),
  durationMs: z.number(),
  sampleType: z.string(),
  sampleUnit: z.string(),
  period: z.number().nullable(),
  stacks: z.number(),
  count: z.number(),
  total: z.number(),
});
const flameNode: z.ZodType<FlameNode> = z.lazy(() =>
  z.object({ name: z.string(), file: z.string(), self: z.number(), total: z.number(), children: z.array(flameNode) }),
);

export const ProfileViewSchema: z.ZodType<ProfileView> = profileView;
export const FlameNodeSchema: z.ZodType<FlameNode> = flameNode;
export const SinkProfilesOutputSchema: z.ZodType<SinkProfilesOutput> = z.object({
  profiles: z.array(profileView).describe("The profiles that start in the window, the newest first, each with its type of values, its counts and the sum of its samples"),
});
export const SinkFlameOutputSchema: z.ZodType<SinkFlameOutput> = z.object({
  sampleType: z.string().describe("The type of the values, for example cpu"),
  sampleUnit: z.string().describe("The unit of the values, for example nanoseconds"),
  profiles: z.number().describe("The count of the profiles of the window with the type and the unit"),
  root: flameNode.describe("The root (all) of the graph: each node has its function, its file, its self and total values and its children"),
});
export const FlameSpanViewSchema: z.ZodType<FlameSpanView> = z.object({
  ...spanFields,
  overlapMs: z.number(),
  total: z.number().nullable(),
});
export const SinkFlameSpansOutputSchema: z.ZodType<SinkFlameSpansOutput> = z.object({
  name: z.string().describe("The name of the function"),
  file: z.string().nullable().describe("The file of the query, or null when the query has none"),
  profiles: z.number().describe("The count of the profiles of the window that have the function"),
  read: z.number().describe("The count of the profiles that the list reads, the newest first"),
  precision: z.enum(["exact", "window"]).describe("exact: the samples of the function name their spans, and a query with trace or span is always exact; window: the spans were active at the time of the profiles"),
  linked: z.number().describe("The part of the values of the function that has a span id, from 0 to 1"),
  windowMs: z.number().describe("The length of the longest profile that the list reads, in milliseconds"),
  spans: z.array(FlameSpanViewSchema).describe("The spans of the function: the largest total first for exact, the longest overlap first for window"),
});
export const SinkSloOutputSchema: z.ZodType<SinkSloOutput> = z.object({
  budgets: z.array(budgetView).describe("The error budget of each SLO of the sink, with its burn rates"),
});
export const SinkMetricsOutputSchema: z.ZodType<SinkMetricsOutput> = z.object({
  readings: z.array(reading).describe("The readings of the metrics of the sink itself: each series with its time and value"),
});
export const SinkLinksOutputSchema: z.ZodType<SinkLinksOutput> = z.object({
  links: z.array(link).describe("The links between the signals: the key, the precision and the state of each link"),
});

const ratchetStep: z.ZodType<RatchetStepView> = z.object({ at: z.number(), level: z.number(), band: z.number() });
const ratchetView: z.ZodType<RatchetView> = z.object({
  n: z.number(),
  state: z.enum(["gain", "hold", "loss", "too-few"]),
  value: z.number(),
  level: z.number().nullable(),
  noise: z.number().nullable(),
  band: z.number().nullable(),
  limit: z.number().nullable(),
  steps: z.array(ratchetStep),
});
const shapeVerdict: z.ZodType<ShapeVerdictView> = z.object({
  service: z.string(),
  measure: z.string(),
  unit: z.string(),
  better: z.enum(["higher", "lower"]),
  at: z.string(),
  silentRuns: z.number().optional(),
  longestGap: z.number().optional(),
  quiet: z.boolean().optional(),
  ratchet: ratchetView,
});

const shapeCount: z.ZodType<ShapeCountView> = z.object({ count: z.number(), share: z.number() });
const traceShapeRow: z.ZodType<TraceShapeView> = z.object({
  service: z.string(),
  spans: z.number(),
  traces: z.number(),
  spansPerTrace: z.object({ p50: z.number(), p90: z.number() }),
  deep: shapeCount,
  crossService: shapeCount,
  orphans: shapeCount,
  conventions: shapeCount,
  secrets: z.number(),
  linked: shapeCount.optional(),
  danglingLinks: shapeCount.optional(),
});

export const ShapeCountViewSchema: z.ZodType<ShapeCountView> = shapeCount;
export const TraceShapeViewSchema: z.ZodType<TraceShapeView> = traceShapeRow;
export const SinkTraceShapeOutputSchema: z.ZodType<SinkTraceShapeOutput> = z.object({
  traces: z.number().describe("The count of the traces of the window, also of a service past the limit"),
  crossService: z.number().describe("The count of these traces with spans of two or more services"),
  services: z
    .array(traceShapeRow)
    .describe("The shape of each service, in the order of the names: the spans of each trace, and the count and the share of the deep traces, the traces across services, the orphans and the spans with the semantic conventions"),
});

export const RatchetViewSchema: z.ZodType<RatchetView> = ratchetView;
export const ShapeVerdictViewSchema: z.ZodType<ShapeVerdictView> = shapeVerdict;
export const SinkTraceShapeRatchetOutputSchema: z.ZodType<SinkTraceShapeRatchetOutput> = z.object({
  runs: z.number().describe("The count of the daily checks of the shape in the record"),
  lastMs: z.number().nullable().describe("The time of the newest check, in milliseconds since the epoch, or null when the sink has no check yet"),
  verdicts: z
    .array(shapeVerdict)
    .describe("The ratchet of each measure of each service: the newest value, the level, the band, the limit and the state gain, hold, loss or too-few"),
  losses: z.array(shapeVerdict).describe("The verdicts that fail the gate: each measure with the state loss, and each service that stopped its traces (quiet)"),
});

/** The most patterns of event names in one read of `sink.chartEvents` */
export const MAX_CHART_EVENT_NAMES = 32;

/** The most tags of a note, and of the tag filter of `sink.chartEvents` */
export const MAX_NOTE_TAGS = 16;

/** The most characters of one tag */
export const MAX_NOTE_TAG = 100;

/** The most characters of the text of a note */
export const MAX_NOTE_TEXT = 4000;

/** The kind of a note of a person. The kind of an event record is its event name. */
export const NOTE_KIND = "note";

/** One event of a chart: an event record of the logs, or a note of a person */
export interface ChartEventView {
  /** The id of a note, or null for an event record. Only a note takes a change. */
  readonly id: number | null;
  /** The event name of an event record, or `note` */
  readonly kind: string;
  /** The time of the mark or the start of the region, in milliseconds since the epoch */
  readonly timeMs: number;
  /** The end of the region, or null for a mark */
  readonly timeEndMs: number | null;
  /** The body of the event record, or its event name. The text of a note. */
  readonly text: string;
  /** The kind first, then the other tags */
  readonly tags: readonly string[];
  /** The service of the event record, or null for a note */
  readonly service: string | null;
  /** The link of the event: an `http` or `https` URL, or null */
  readonly url: string | null;
  readonly traceId: string | null;
  readonly spanId: string | null;
  /** The person who wrote the note, or null */
  readonly login: string | null;
  /** The attributes of the event record. A note has none. */
  readonly attributes: Attributes;
  /** The time when the note was written. For an event record, it is its time. */
  readonly createdMs: number;
  /** The last change of a note. For an event record, it is its time. */
  readonly updatedMs: number;
}

/** The count of the events of one kind in the window */
export interface ChartEventKind {
  readonly kind: string;
  readonly count: number;
}

/** The output of `sink.chartEvents` */
export interface SinkChartEventsOutput {
  /** The events of the window, the newest first */
  readonly annotations: readonly ChartEventView[];
  /** The count of each kind in the window, also of the kinds past the limit, the largest count first */
  readonly kinds: readonly ChartEventKind[];
  /** True when the window has more events than `limit` */
  readonly truncated: boolean;
}

/** The input of `sink.chartEvents`: a window, the event names, the notes and the tags */
export interface SinkChartEventsInput extends SinkWindowInput {
  /** The patterns of the event names: one name, or a prefix with a last `*`. The sink reads each name without it. */
  readonly names?: readonly string[] | undefined;
  /** False for no notes. The sink gives the notes without it. */
  readonly notes?: boolean | undefined;
  /** Only the events with each of these tags */
  readonly tags?: readonly string[] | undefined;
  /** True for the events with one of the tags or more */
  readonly matchAny?: boolean | undefined;
}

/** The input of `sink.addNote`: a new note of a person */
export interface SinkAddNoteInput {
  readonly baseUrl?: string | undefined;
  /** The time of the mark or the start of the region, in milliseconds since the epoch */
  readonly timeMs: number;
  /** The end of the region, in milliseconds since the epoch. With no end, the note is a mark. */
  readonly timeEndMs?: number | null | undefined;
  readonly text: string;
  readonly tags?: readonly string[] | undefined;
  readonly timeoutMs: number;
}

/** The input of `sink.changeNote`: the id of a note and the fields that change. A field that is not given stays. */
export interface SinkChangeNoteInput {
  readonly baseUrl?: string | undefined;
  readonly id: number;
  readonly timeMs?: number | undefined;
  /** The new end of the region, or null for a mark */
  readonly timeEndMs?: number | null | undefined;
  readonly text?: string | undefined;
  readonly tags?: readonly string[] | undefined;
  readonly timeoutMs: number;
}

/** The input of `sink.deleteNote` */
export interface SinkDeleteNoteInput {
  readonly baseUrl?: string | undefined;
  readonly id: number;
  readonly timeoutMs: number;
}

/** The output of each note write: the id of the note */
export interface SinkNoteOutput {
  readonly id: number;
}

const chartTag = z
  .string()
  .min(1)
  .max(MAX_NOTE_TAG)
  .regex(/^[^,]*\S[^,]*$/, "A tag must have a character that is not a space, and no comma")
  .describe(`A tag of 1 to ${MAX_NOTE_TAG} characters, with no comma`);

const noteTags = z.array(chartTag).max(MAX_NOTE_TAGS).optional().describe(`The tags of the note, at most ${MAX_NOTE_TAGS}`);

const noteTime = z.number().int().min(0);

const noteText = z
  .string()
  .min(1)
  .max(MAX_NOTE_TEXT)
  .refine((text) => text.trim() !== "", "The text must not be only spaces")
  .describe(`The text of the note, from 1 to ${MAX_NOTE_TEXT} characters`);

const noteId = z.number().int().positive().describe("The id of the note: a whole number from 1. An event record has no id.");

export const SinkChartEventsInputSchema: z.ZodType<SinkChartEventsInput, Given<SinkChartEventsInput>> = z.object({
  ...windowShape,
  names: z
    .array(z.string().regex(NAME_PATTERN, "The name must be an event name, or a prefix with a last *").regex(/^[^,]+$/, "The name must have no comma"))
    .max(MAX_CHART_EVENT_NAMES)
    .optional()
    .describe(`The patterns of the event names, at most ${MAX_CHART_EVENT_NAMES}: one name, or a prefix with a last *, for example deploy.* (default: each event name)`),
  notes: z.boolean().optional().describe("False for no notes of persons (default: true)"),
  tags: z.array(chartTag).max(MAX_NOTE_TAGS).optional().describe(`Only the events with each of these tags, at most ${MAX_NOTE_TAGS} (default: each event)`),
  matchAny: z.boolean().optional().describe("True for the events with one of the tags or more (default: false, each tag)"),
});

export const SinkAddNoteInputSchema: z.ZodType<SinkAddNoteInput, Given<SinkAddNoteInput>> = z.object({
  baseUrl,
  timeMs: noteTime.describe("The time of the mark or the start of the region, in milliseconds since the epoch"),
  timeEndMs: noteTime.nullable().optional().describe("The end of the region, in milliseconds since the epoch (default: no end, a mark)"),
  text: noteText,
  tags: noteTags,
  timeoutMs,
});

export const SinkChangeNoteInputSchema: z.ZodType<SinkChangeNoteInput, Given<SinkChangeNoteInput>> = z.object({
  baseUrl,
  id: noteId,
  timeMs: noteTime.optional().describe("The new time of the mark or the start of the region (default: no change)"),
  timeEndMs: noteTime.nullable().optional().describe("The new end of the region, or null for a mark (default: no change)"),
  text: noteText.optional(),
  tags: noteTags,
  timeoutMs,
});

export const SinkDeleteNoteInputSchema: z.ZodType<SinkDeleteNoteInput, Given<SinkDeleteNoteInput>> = z.object({ baseUrl, id: noteId, timeoutMs });

export const ChartEventViewSchema: z.ZodType<ChartEventView> = z.object({
  id: z.number().int().nullable(),
  kind: z.string(),
  timeMs: z.number(),
  timeEndMs: z.number().nullable(),
  text: z.string(),
  tags: z.array(z.string()),
  service: z.string().nullable(),
  url: z.string().nullable(),
  traceId: z.string().nullable(),
  spanId: z.string().nullable(),
  login: z.string().nullable(),
  attributes,
  createdMs: z.number(),
  updatedMs: z.number(),
});

export const SinkChartEventsOutputSchema: z.ZodType<SinkChartEventsOutput> = z.object({
  annotations: z.array(ChartEventViewSchema),
  kinds: z.array(z.object({ kind: z.string(), count: z.number().int().min(0) })),
  truncated: z.boolean(),
});

export const SinkNoteOutputSchema: z.ZodType<SinkNoteOutput> = z.object({ id: z.number().int().positive() });
/** The longest window of a service graph: 24 hours, as in the sink */
export const MAX_SERVICE_GRAPH_MS: number = 24 * 60 * 60 * 1000;

/** The most tags in one read of the events of the charts, as in the sink. It is the same as `MAX_NOTE_TAGS`. */
export const MAX_CHART_EVENT_TAGS = 16;

/** The input of `sink.serviceGraph`: a window of at most `MAX_SERVICE_GRAPH_MS`. The limit is the most edges. */
export type SinkServiceGraphInput = SinkWindowInput;

/** The input of `sink.traceShape`: a window. The limit is the most services. */
export type SinkTraceShapeInput = SinkWindowInput;

/** The input of `sink.alerts` */
export type SinkAlertsInput = SinkPlainInput;

export const SinkServiceGraphInputSchema: z.ZodType<SinkServiceGraphInput, Given<SinkServiceGraphInput>> = z.object({
  ...windowShape,
  limit: z.number().int().min(1).max(MAX_LIMIT).optional().describe(`The most edges of the answer, the most calls first, from 1 to ${MAX_LIMIT} (default: 50)`),
});

export const SinkTraceShapeInputSchema: z.ZodType<SinkTraceShapeInput, Given<SinkTraceShapeInput>> = z.object({
  ...windowShape,
  limit: z.number().int().min(1).max(MAX_LIMIT).optional().describe(`The most services of the answer, in the order of their names, from 1 to ${MAX_LIMIT} (default: 50)`),
});

export const SinkAlertsInputSchema: z.ZodType<SinkAlertsInput, Given<SinkAlertsInput>> = plainInput;

/** One service of the service graph */
export interface ServiceGraphNodeView {
  readonly service: string;
  /** The count of the spans of the service that start in the window */
  readonly spans: number;
  /** The count of these spans with the status error */
  readonly errors: number;
}

/** The calls from one service to another service in the window */
export interface ServiceGraphEdgeView {
  /** The service of the parent span */
  readonly client: string;
  /** The service of the child span */
  readonly server: string;
  readonly calls: number;
  /** The calls divided by the duration of the window, in calls each second */
  readonly ratePerS: number;
  /** The calls with the status error on the child span or on the parent span */
  readonly errors: number;
  /** The errors divided by the calls, from 0 to 1 */
  readonly errorShare: number;
  readonly p50Ms: number;
  readonly p95Ms: number;
  /** The count of the newest calls that give the quantiles */
  readonly sampled: number;
}

/** The output of `sink.serviceGraph` */
export interface SinkServiceGraphOutput {
  readonly sinceMs: number;
  /** The end of the window: `until`, or the time of the query */
  readonly untilMs: number;
  /** The services, in the order of their names */
  readonly nodes: readonly ServiceGraphNodeView[];
  /** The edges, the most calls first */
  readonly edges: readonly ServiceGraphEdgeView[];
  /** True when the window has more edges than the limit */
  readonly truncated: boolean;
}

/** The states of an alert instance */
export const ALERT_STATES = ["normal", "pending", "alerting", "recovering", "nodata", "error"] as const;

/** The state of an alert instance */
export type AlertState = (typeof ALERT_STATES)[number];

/** A label matcher of a silence or of a notification policy */
export interface AlertLabelMatcherView {
  readonly label: string;
  readonly op: "=" | "!=" | "=~" | "!~";
  readonly value: string;
}

/** An alert rule of the sink, as data */
export interface AlertRuleView {
  readonly id: string;
  readonly title: string;
  readonly query: {
    readonly language: "promql" | "logql";
    readonly text: string;
    readonly rangeMs?: number | undefined;
    readonly stepMs?: number | undefined;
    readonly savedQuery?: string | undefined;
  };
  readonly reduce?: "last" | "min" | "max" | "mean" | "sum" | "count" | undefined;
  readonly condition: { readonly op: ">" | ">=" | "<" | "<=" | "==" | "!="; readonly threshold: number };
  readonly pendingMs: number;
  readonly keepFiringMs?: number | undefined;
  readonly noData?: "nodata" | "alerting" | "normal" | "keep" | undefined;
  readonly onError?: "error" | "alerting" | "keep" | undefined;
  readonly labels?: { readonly [name: string]: string } | undefined;
  readonly severity?: "extreme" | "severe" | "moderate" | "minor" | "unknown" | undefined;
}

/** One instance of a rule: its state, its labels, its silences and its contact points */
export interface AlertInstanceView {
  readonly instance: string;
  readonly state: AlertState;
  /** The time of the start of the state */
  readonly sinceMs: number;
  /** The time of the start of the active period, or null when the instance is not active */
  readonly activeMs: number | null;
  /** The last value, or null when the last evaluation had no value */
  readonly value: number | null;
  /** The error of the last evaluation, when the query cannot run */
  readonly error?: string | undefined;
  readonly labels: { readonly [name: string]: string };
  /** The ids of the silences that stop its notices at the time of the read */
  readonly silencedBy: readonly string[];
  readonly contactPoints: readonly string[];
}

/** One rule and its instances */
export interface AlertRuleStateView {
  readonly rule: AlertRuleView;
  /** The time of the last evaluation, or null before the first one */
  readonly evaluatedMs: number | null;
  /** The duration of the last evaluation, in milliseconds, or null before the first one */
  readonly durationMs: number | null;
  readonly instances: readonly AlertInstanceView[];
}

/** A silence and its state at the time of the read */
export interface AlertSilenceView {
  readonly id: string;
  readonly matchers: readonly AlertLabelMatcherView[];
  readonly startsMs: number;
  readonly endsMs: number;
  readonly comment?: string | undefined;
  /** True when the silence stops notices at the time of the read */
  readonly active: boolean;
}

/** The longest silence that a person adds: 366 days, as in the sink */
export const MAX_SILENCE_MS: number = 366 * 24 * 60 * 60 * 1000;

/** The most matchers of one silence that a person adds, as in the sink */
export const MAX_SILENCE_MATCHERS = 32;

/** The most characters of a label, of a value and of the comment of a silence, as in the sink */
export const MAX_SILENCE_TEXT = 1000;

/** The most characters of the id of a silence */
export const MAX_SILENCE_ID = 200;

/** The input of `sink.addSilence`: the matchers, the times and the comment of a new silence of a person */
export interface SinkAddSilenceInput {
  readonly baseUrl?: string | undefined;
  /** The matchers of the labels. A silence stops the notices of an instance that fits each matcher. */
  readonly matchers: readonly AlertLabelMatcherView[];
  /** The start, in milliseconds since the epoch. Without it, the silence starts when the sink adds it. */
  readonly startsMs?: number | undefined;
  /** The end, in milliseconds since the epoch */
  readonly endsMs: number;
  readonly comment?: string | undefined;
  readonly timeoutMs: number;
}

/** The output of `sink.addSilence`: the silence as the sink stores it */
export interface SinkSilenceOutput {
  readonly id: string;
  readonly matchers: readonly AlertLabelMatcherView[];
  readonly startsMs: number;
  readonly endsMs: number;
  readonly comment?: string | undefined;
  /** The principal that the request hook of the sink gave for the writer */
  readonly createdBy: string;
  readonly createdMs: number;
}

/** The input of `sink.endSilence` */
export interface SinkEndSilenceInput {
  readonly baseUrl?: string | undefined;
  readonly id: string;
  readonly timeoutMs: number;
}

/** The output of `sink.endSilence`: the id of the silence */
export interface SinkEndSilenceOutput {
  readonly id: string;
}

/** A contact point: a named target of notices. Its settings hold no secret. */
export interface AlertContactPointView {
  readonly name: string;
  readonly kind: string;
  readonly settings?: { readonly [key: string]: string } | undefined;
}

/** A node of the tree of notification policies */
export interface AlertPolicyView {
  readonly matchers?: readonly AlertLabelMatcherView[] | undefined;
  readonly contactPoint?: string | undefined;
  readonly repeatIntervalMs?: number | undefined;
  readonly continue?: boolean | undefined;
  readonly routes?: readonly AlertPolicyView[] | undefined;
}

/** The output of `sink.alerts`: the rules with their instances, the silences, the contact points and the policy tree */
export interface SinkAlertsOutput {
  readonly rules: readonly AlertRuleStateView[];
  readonly silences: readonly AlertSilenceView[];
  readonly contactPoints: readonly AlertContactPointView[];
  /** The root of the policy tree, or null when the sink has no policy */
  readonly policy: AlertPolicyView | null;
}

const graphNode: z.ZodType<ServiceGraphNodeView> = z.object({ service: z.string(), spans: z.number(), errors: z.number() });
const graphEdge: z.ZodType<ServiceGraphEdgeView> = z.object({
  client: z.string(),
  server: z.string(),
  calls: z.number(),
  ratePerS: z.number(),
  errors: z.number(),
  errorShare: z.number(),
  p50Ms: z.number(),
  p95Ms: z.number(),
  sampled: z.number(),
});

export const ServiceGraphNodeViewSchema: z.ZodType<ServiceGraphNodeView> = graphNode;
export const ServiceGraphEdgeViewSchema: z.ZodType<ServiceGraphEdgeView> = graphEdge;
export const SinkServiceGraphOutputSchema: z.ZodType<SinkServiceGraphOutput> = z.object({
  sinceMs: z.number().describe("The start of the window, in milliseconds since the epoch"),
  untilMs: z.number().describe("The end of the window: until, or the time of the query"),
  nodes: z.array(graphNode).describe("The services, in the order of their names, each with its spans and its errors"),
  edges: z.array(graphEdge).describe("The calls between two services, the most calls first, each with its rate, its errors and its p50 and p95"),
  truncated: z.boolean().describe("True when the window has more edges than the limit"),
});

const labels = z.record(z.string(), z.string());
const matcher: z.ZodType<AlertLabelMatcherView> = z.object({ label: z.string(), op: z.enum(["=", "!=", "=~", "!~"]), value: z.string() });

/** The schema of a matcher that a person writes: a label that is not empty, and texts with a limit */
const givenMatcher: z.ZodType<AlertLabelMatcherView, AlertLabelMatcherView> = z.object({
  label: z.string().min(1).max(MAX_SILENCE_TEXT).describe("The name of the label, for example alertname"),
  op: z.enum(["=", "!=", "=~", "!~"]).describe("= and != compare the text, =~ and !~ match a regular expression against the full value"),
  value: z.string().max(MAX_SILENCE_TEXT).describe("The value or the regular expression"),
});

const silenceTime = z.number().int().min(0);

export const SinkAddSilenceInputSchema: z.ZodType<SinkAddSilenceInput, Given<SinkAddSilenceInput>> = z.object({
  baseUrl,
  matchers: z
    .array(givenMatcher)
    .min(1)
    .max(MAX_SILENCE_MATCHERS)
    .describe(`The matchers of the labels, from 1 to ${MAX_SILENCE_MATCHERS}. The silence stops the notices of an instance that fits each matcher.`),
  startsMs: silenceTime.optional().describe("The start of the silence, in milliseconds since the epoch (default: the time of the write)"),
  endsMs: silenceTime.describe("The end of the silence, in milliseconds since the epoch, at most 366 days after its start"),
  comment: z.string().max(MAX_SILENCE_TEXT).optional().describe("The reason of the silence"),
  timeoutMs,
});

export const SinkSilenceOutputSchema: z.ZodType<SinkSilenceOutput> = z.object({
  id: z.string().min(1),
  matchers: z.array(matcher),
  startsMs: z.number(),
  endsMs: z.number(),
  comment: z.string().optional(),
  createdBy: z.string(),
  createdMs: z.number(),
});

export const SinkEndSilenceInputSchema: z.ZodType<SinkEndSilenceInput, Given<SinkEndSilenceInput>> = z.object({
  baseUrl,
  id: z.string().min(1).max(MAX_SILENCE_ID).describe("The id of a silence that a person added: the field id of sink.addSilence and of the silences of sink.alerts"),
  timeoutMs,
});

export const SinkEndSilenceOutputSchema: z.ZodType<SinkEndSilenceOutput> = z.object({ id: z.string().min(1) });

const alertRule: z.ZodType<AlertRuleView> = z.object({
  id: z.string(),
  title: z.string(),
  query: z.object({
    language: z.enum(["promql", "logql"]),
    text: z.string(),
    rangeMs: z.number().optional(),
    stepMs: z.number().optional(),
    savedQuery: z.string().optional(),
  }),
  reduce: z.enum(["last", "min", "max", "mean", "sum", "count"]).optional(),
  condition: z.object({ op: z.enum([">", ">=", "<", "<=", "==", "!="]), threshold: z.number() }),
  pendingMs: z.number(),
  keepFiringMs: z.number().optional(),
  noData: z.enum(["nodata", "alerting", "normal", "keep"]).optional(),
  onError: z.enum(["error", "alerting", "keep"]).optional(),
  labels: labels.optional(),
  severity: z.enum(["extreme", "severe", "moderate", "minor", "unknown"]).optional(),
});
const alertInstance: z.ZodType<AlertInstanceView> = z.object({
  instance: z.string(),
  state: z.enum(ALERT_STATES),
  sinceMs: z.number(),
  activeMs: z.number().nullable(),
  value: z.number().nullable(),
  error: z.string().optional(),
  labels,
  silencedBy: z.array(z.string()),
  contactPoints: z.array(z.string()),
});
const alertPolicy: z.ZodType<AlertPolicyView> = z.lazy(() =>
  z.object({
    matchers: z.array(matcher).optional(),
    contactPoint: z.string().optional(),
    repeatIntervalMs: z.number().optional(),
    continue: z.boolean().optional(),
    routes: z.array(alertPolicy).optional(),
  }),
);

export const AlertRuleStateViewSchema: z.ZodType<AlertRuleStateView> = z.object({
  rule: alertRule,
  evaluatedMs: z.number().nullable(),
  durationMs: z.number().nullable(),
  instances: z.array(alertInstance),
});
export const AlertPolicyViewSchema: z.ZodType<AlertPolicyView> = alertPolicy;
export const SinkAlertsOutputSchema: z.ZodType<SinkAlertsOutput> = z.object({
  rules: z.array(AlertRuleStateViewSchema).describe("The alert rules, each with the time of its last evaluation and the state of each instance"),
  silences: z
    .array(z.object({ id: z.string(), matchers: z.array(matcher), startsMs: z.number(), endsMs: z.number(), comment: z.string().optional(), active: z.boolean() }))
    .describe("The silences, each with its matchers, its times and active: true when it stops notices now"),
  contactPoints: z
    .array(z.object({ name: z.string(), kind: z.string(), settings: labels.optional() }))
    .describe("The contact points: the named targets of notices, with no secret"),
  policy: alertPolicy.nullable().describe("The root of the tree of notification policies, or null when the sink has no policy"),
});

/** The most keys of one read of the coverage, as in the sink */
export const MAX_COVERAGE_KEYS = 20;

/** The most characters of one key of a read of the coverage, as in the sink */
export const MAX_COVERAGE_KEY_LENGTH = 200;

/** A key of a read of the coverage: no double quote, backslash or control character as in the sink, and no comma */
export const COVERAGE_KEY: RegExp = /^[^"\\,\u0000-\u001f]+$/;

/** The most characters of the name of a service that `sink.retireService` takes, as in the sink */
export const MAX_RETIRE_SERVICE = 255;

/** The most characters of the reason of `sink.retireService`, as in the sink */
export const MAX_RETIRE_REASON = 1000;

/** The input of `sink.coverage`: a window and the keys of the measure */
export interface SinkCoverageInput extends SinkWindowInput {
  /**
   * The attribute keys of the measure, and `trace_id` for the trace id of a record, at most `MAX_COVERAGE_KEYS`. The
   * default of the sink is the common context keys and `trace_id`.
   */
  readonly keys?: readonly string[] | undefined;
}

/** The input of `sink.coverageFloors` */
export type SinkCoverageFloorsInput = SinkPlainInput;

/** The input of `sink.cardinality`: a window. The limit is the most metrics. */
export type SinkCardinalityInput = SinkWindowInput;

/** The input of `sink.exemplars`: the input of `sink.promql` */
export type SinkExemplarsInput = SinkPromqlInput;

/** The input of `sink.retiredServices` */
export type SinkRetiredServicesInput = SinkPlainInput;

/** The input of `sink.retireService`: the service that stops, and the reason for a person who reads the list */
export interface SinkRetireServiceInput extends SinkPlainInput {
  readonly service: string;
  readonly reason: string;
}

/** The coverage of one key in the records of one service and one signal */
export interface KeyCoverageView {
  /** The count of the records that carry the key */
  readonly count: number;
  /** The count divided by the count of the records, from 0 to 1 */
  readonly share: number;
}

/** A signal of the coverage */
export type CoverageSignal = "spans" | "logs" | "metrics";

/** The coverage of the keys in the records of one service and one signal */
export interface CoverageRowView {
  readonly service: string;
  readonly signal: CoverageSignal;
  /** The count of the records of the service and the signal in the window */
  readonly records: number;
  /** The coverage of each key. A row of the metrics has no entry for `trace_id`. */
  readonly keys: { readonly [key: string]: KeyCoverageView };
}

/** The output of `sink.coverage` */
export interface SinkCoverageOutput {
  readonly coverage: readonly CoverageRowView[];
}

/** One floor of the coverage: the least share of the records of a service and a signal that must carry the key */
export interface CoverageFloorView {
  readonly service: string;
  readonly signal: CoverageSignal;
  readonly key: string;
  /** The least share, or the most share when `better` is `lower`, from 0 to 1 */
  readonly share: number;
  /** The good direction of the share. The default is `higher`. */
  readonly better?: "higher" | "lower" | undefined;
}

/** The most series of a metric in the window of a check */
export interface SeriesBudgetView {
  /** The name of the metric. With no name, the budget holds for each metric with no budget of its own. */
  readonly metric?: string | undefined;
  /** The name of the service. With no name, the budget holds for each service with no budget of its own. */
  readonly service?: string | undefined;
  readonly series: number;
}

/** The reading of one floor in the window of a check */
export interface CoverageFloorReadingView {
  readonly floor: CoverageFloorView;
  readonly records: number;
  /** The share of the records with the key, or null when the window has no record of the service and the signal */
  readonly share: number | null;
  /** False when the share is worse than the floor, or when the window has no record */
  readonly holds: boolean;
}

/** The count of the series and the points of one metric of one service */
export interface MetricSeriesView {
  readonly service: string;
  readonly metric: string;
  /** The count of the different sets of attributes. A histogram has one series, not one for each bucket. */
  readonly series: number;
  readonly points: number;
}

/** A metric with more series than its budget */
export interface SeriesOverrunView extends MetricSeriesView {
  readonly budget: SeriesBudgetView;
}

/** One check of the coverage */
export interface CoverageCheckView {
  /** The end of the window: the time of the check, in milliseconds since the epoch */
  readonly atMs: number;
  /** The start of the window, in milliseconds since the epoch */
  readonly sinceMs: number;
  /** The reading of each floor, in the order of the floors */
  readonly readings: readonly CoverageFloorReadingView[];
  /** The readings that do not hold. A gate fails when this list is not empty. */
  readonly breaks: readonly CoverageFloorReadingView[];
  /** The metrics with more series than their budget. A gate also fails when this list is not empty. */
  readonly overruns: readonly SeriesOverrunView[];
}

/** The output of `sink.coverageFloors`: the gate of the coverage, and its newest check */
export interface SinkCoverageFloorsOutput {
  readonly floors: readonly CoverageFloorView[];
  readonly budgets?: readonly SeriesBudgetView[] | undefined;
  /** The length of the window of a check, in milliseconds */
  readonly windowMs?: number | undefined;
  /** The newest check, or null before the first check */
  readonly last: CoverageCheckView | null;
}

/** The output of `sink.cardinality`: the metrics, the most series first */
export interface SinkCardinalityOutput {
  readonly metrics: readonly MetricSeriesView[];
}

/** A sample measurement of a metric point, with the span that was active at the measurement */
export interface ExemplarView {
  readonly timeMs: number;
  /** The measured value, or null when the sender gave none */
  readonly value: number | null;
  readonly traceId: string;
  readonly spanId: string | null;
  /** The attributes of the measurement that are not on the point */
  readonly attributes: { readonly [key: string]: unknown };
}

/** One series with exemplars */
export interface ExemplarSeriesView {
  readonly labels: { readonly [name: string]: string };
  readonly exemplars: readonly ExemplarView[];
}

/** The output of `sink.exemplars`: the series with exemplars, in the order of the text of their labels */
export interface SinkExemplarsOutput {
  readonly kind: "exemplars";
  readonly series: readonly ExemplarSeriesView[];
  /** True when the window has more series or more exemplars than the answer */
  readonly truncated: boolean;
}

/** One retire record: a service that a person stopped on purpose */
export interface RetiredServiceView {
  readonly service: string;
  /** The time of the retire, in milliseconds since the epoch */
  readonly atMs: number;
  readonly reason: string;
}

/** The output of `sink.retiredServices` */
export interface SinkRetiredServicesOutput {
  readonly retired: readonly RetiredServiceView[];
}

/** The output of `sink.retireService`: the new record */
export type SinkRetireServiceOutput = RetiredServiceView;

export const SinkCoverageInputSchema: z.ZodType<SinkCoverageInput, Given<SinkCoverageInput>> = z.object({
  ...windowShape,
  limit: z.number().int().min(1).max(MAX_LIMIT).optional().describe(`The most services of each signal, from 1 to ${MAX_LIMIT} (default: 50)`),
  keys: z
    .array(z.string().max(MAX_COVERAGE_KEY_LENGTH).regex(COVERAGE_KEY, "The key must have no comma, double quote, backslash or control character"))
    .min(1)
    .max(MAX_COVERAGE_KEYS)
    .optional()
    .describe(`The attribute keys of the measure, at most ${MAX_COVERAGE_KEYS}, and trace_id for the trace id of a record (default: the common context keys and trace_id)`),
});
export const SinkCoverageFloorsInputSchema: z.ZodType<SinkCoverageFloorsInput, Given<SinkCoverageFloorsInput>> = plainInput;
export const SinkCardinalityInputSchema: z.ZodType<SinkCardinalityInput, Given<SinkCardinalityInput>> = z.object({
  ...windowShape,
  limit: z.number().int().min(1).max(MAX_LIMIT).optional().describe(`The most metrics of the answer, the most series first, from 1 to ${MAX_LIMIT} (default: 50)`),
});
export const SinkExemplarsInputSchema: z.ZodType<SinkExemplarsInput, Given<SinkExemplarsInput>> = SinkPromqlInputSchema;
export const SinkRetiredServicesInputSchema: z.ZodType<SinkRetiredServicesInput, Given<SinkRetiredServicesInput>> = plainInput;

const notOnlySpaces = (text: string): boolean => text.trim() !== "";
export const SinkRetireServiceInputSchema: z.ZodType<SinkRetireServiceInput, Given<SinkRetireServiceInput>> = z.object({
  baseUrl,
  service: z.string().min(1).max(MAX_RETIRE_SERVICE).refine(notOnlySpaces, "The service must not be only spaces").describe("The name of the service that stops, as in the traces"),
  reason: z.string().min(1).max(MAX_RETIRE_REASON).refine(notOnlySpaces, "The reason must not be only spaces").describe(`Why the service stops, from 1 to ${MAX_RETIRE_REASON} characters`),
  timeoutMs,
});

const coverageSignal = z.enum(["spans", "logs", "metrics"]);
export const CoverageRowViewSchema: z.ZodType<CoverageRowView> = z.object({
  service: z.string(),
  signal: coverageSignal,
  records: z.number(),
  keys: z.record(z.string(), z.object({ count: z.number(), share: z.number() })),
});
export const SinkCoverageOutputSchema: z.ZodType<SinkCoverageOutput> = z.object({
  coverage: z.array(CoverageRowViewSchema).describe("One row for each service and signal: the count of the records, and the count and the share of the records with each key"),
});

const metricSeries = { service: z.string(), metric: z.string(), series: z.number(), points: z.number() };
export const MetricSeriesViewSchema: z.ZodType<MetricSeriesView> = z.object(metricSeries);
export const SinkCardinalityOutputSchema: z.ZodType<SinkCardinalityOutput> = z.object({
  metrics: z.array(MetricSeriesViewSchema).describe("The metrics of each service, the most series first, each with the count of its series and its points"),
});

const seriesBudget: z.ZodType<SeriesBudgetView> = z.object({ metric: z.string().optional(), service: z.string().optional(), series: z.number() });
const coverageFloor: z.ZodType<CoverageFloorView> = z.object({
  service: z.string(),
  signal: coverageSignal,
  key: z.string(),
  share: z.number(),
  better: z.enum(["higher", "lower"]).optional(),
});
const floorReadings = z.array(z.object({ floor: coverageFloor, records: z.number(), share: z.number().nullable(), holds: z.boolean() }));
export const SinkCoverageFloorsOutputSchema: z.ZodType<SinkCoverageFloorsOutput> = z.object({
  floors: z.array(coverageFloor).describe("The floors: the least share of the records of a service and a signal that must carry a key"),
  budgets: z.array(seriesBudget).optional().describe("The most series of the metrics"),
  windowMs: z.number().optional().describe("The length of the window of a check, in milliseconds"),
  last: z
    .object({ atMs: z.number(), sinceMs: z.number(), readings: floorReadings, breaks: floorReadings, overruns: z.array(z.object({ ...metricSeries, budget: seriesBudget })) })
    .nullable()
    .describe("The newest check with its readings, its breaks and its overruns, or null before the first check"),
});

const exemplar: z.ZodType<ExemplarView> = z.object({ timeMs: z.number(), value: z.number().nullable(), traceId: z.string(), spanId: z.string().nullable(), attributes });
export const SinkExemplarsOutputSchema: z.ZodType<SinkExemplarsOutput> = z.object({
  kind: z.literal("exemplars"),
  series: z.array(z.object({ labels, exemplars: z.array(exemplar) })).describe("The series with exemplars, each exemplar with its time, its value, its trace and its span"),
  truncated: z.boolean().describe("True when the window has more series or more exemplars than the answer"),
});

export const RetiredServiceViewSchema: z.ZodType<RetiredServiceView> = z.object({ service: z.string(), atMs: z.number(), reason: z.string() });
export const SinkRetiredServicesOutputSchema: z.ZodType<SinkRetiredServicesOutput> = z.object({
  retired: z.array(RetiredServiceViewSchema).describe("The retire records, each with its service, its time and its reason"),
});
export const SinkRetireServiceOutputSchema: z.ZodType<SinkRetireServiceOutput> = RetiredServiceViewSchema;
