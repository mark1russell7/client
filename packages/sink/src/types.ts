/**
 * The types and the Zod schemas of the procedures of this package: the inputs of the five queries, and the answers
 * of the sink. Each time in an answer is in milliseconds since the epoch, and each duration is in milliseconds.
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
}

/** The counts of the spans of one service */
export interface ServiceView {
  readonly service: string;
  readonly spans: number;
  readonly failed: number;
  /** The fraction of the spans with the status error */
  readonly errorRate: number;
  readonly slowestMs: number;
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

/** The output of `sink.stats`: the size of each signal, the size of the file and the retention rules */
export interface SinkStatsOutput {
  readonly sizes: { readonly [signal in Signal]: SignalSize };
  readonly fileBytes: number;
  readonly rules: { readonly [signal in Signal]: RetentionRule };
}

/** The input of `sink.slowest`, `sink.errors` and `sink.services`: a window of the store */
export interface SinkWindowInput {
  readonly baseUrl?: string | undefined;
  /** The start of the window, in milliseconds since the epoch. The sink uses the last hour without it. */
  readonly since?: number | undefined;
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

/** The input of `sink.stats` */
export interface SinkStatsInput {
  readonly baseUrl?: string | undefined;
  readonly timeoutMs: number;
}

export type SinkSlowestInput = SinkWindowInput;
export type SinkErrorsInput = SinkWindowInput;
export type SinkServicesInput = SinkWindowInput;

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

export const SinkStatsInputSchema: z.ZodType<SinkStatsInput, Given<SinkStatsInput>> = z.object({ baseUrl, timeoutMs });

const attributes = z.record(z.string(), z.unknown());

const span: z.ZodType<SpanView> = z.object({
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
});

const log: z.ZodType<LogView> = z.object({
  timeMs: z.number(),
  service: z.string(),
  severity: z.number().nullable(),
  body: z.string().nullable(),
  traceId: z.string().nullable(),
  spanId: z.string().nullable(),
  attributes,
});

const serviceView: z.ZodType<ServiceView> = z.object({
  service: z.string(),
  spans: z.number(),
  failed: z.number(),
  errorRate: z.number(),
  slowestMs: z.number(),
});

const signalSize = z.object({ rows: z.number(), bytes: z.number() });
const retentionRule = z.object({ maxAgeMs: z.number(), maxBytes: z.number() });

export const SpanViewSchema: z.ZodType<SpanView> = span;
export const LogViewSchema: z.ZodType<LogView> = log;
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
  services: z.array(serviceView).describe("Each service of the window, with its span count, its failed spans, its error rate and its slowest span"),
});
export const SinkTraceOutputSchema: z.ZodType<SinkTraceOutput> = z.object({
  spans: spans.describe("The spans of the trace, in the order of their start times"),
  logs: logs.describe("The logs of the trace, in the order of their times"),
});
export const SinkStatsOutputSchema: z.ZodType<SinkStatsOutput> = z.object({
  sizes: z.object({ spans: signalSize, logs: signalSize, points: signalSize }).describe("The rows and bytes of each signal: spans, logs and metric points"),
  fileBytes: z.number().describe("The size of the database file of the sink, in bytes"),
  rules: z.object({ spans: retentionRule, logs: retentionRule, points: retentionRule }).describe("The retention rule of each signal: the most age and the most bytes"),
});
