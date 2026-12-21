/**
 * The metrics of the calls: the calls that a host serves, and the calls that a client sends. This module uses
 * `@opentelemetry/api` only. With no registered meter provider, the API records nothing.
 *
 * Each point has the procedure and the status of the call. It has only attributes of low cardinality: a user id, a
 * session id or a request id makes one time series for each value. These ids are on the span and the log records.
 */
import { metrics } from "@opentelemetry/api";
import type { Attributes, Context, Histogram, MeterProvider } from "@opentelemetry/api";
import type { ServerAddress } from "../client/types.js";
import { errorTypeOf, rpcAttributes, SPAN_ATTRIBUTES, TRACER_NAME } from "./otel.js";

/** The name of the histogram of the RPC semantic conventions: the duration of each served call, in seconds */
export const CALL_DURATION = "rpc.server.call.duration";

/** The name of the histogram of the RPC semantic conventions: the duration of each try that a client sends, in seconds */
export const CLIENT_CALL_DURATION = "rpc.client.call.duration";

/** The bucket boundaries that the RPC semantic conventions give, in seconds */
const BUCKETS = [0.005, 0.01, 0.025, 0.05, 0.075, 0.1, 0.25, 0.5, 0.75, 1, 2.5, 5, 7.5, 10];

/** The status of a call with no error */
const STATUS_OK = "OK";

/** The status of an error whose code is not a short name */
const STATUS_OTHER = "_OTHER";

/** A short name of an error. A handler chooses its codes, so a text or an id can be one. */
const SHORT_NAME = /^[A-Za-z0-9_.]{1,64}$/;
/** Six digits in sequence are an id, not a code: an SQLSTATE has five */
const LONG_NUMBER = /\d{6}/;

/** This function gives the status of a call for a metric: `OK`, else the code or the class of `error`, else `_OTHER`. */
export function metricStatusOf(error: unknown): string {
  if (error === undefined) return STATUS_OK;
  const type = errorTypeOf(error);
  return SHORT_NAME.test(type) && !LONG_NUMBER.test(type) ? type : STATUS_OTHER;
}

/** The histograms of each meter provider, by name. A program or a test can replace the global provider. */
const histograms = new WeakMap<MeterProvider, Map<string, Histogram>>();

function histogram(name: string): Histogram {
  const provider = metrics.getMeterProvider();
  let named = histograms.get(provider);
  if (named === undefined) histograms.set(provider, (named = new Map()));
  let found = named.get(name);
  if (found === undefined) {
    found = provider.getMeter(TRACER_NAME).createHistogram(name, {
      unit: "s",
      description: "The duration of calls. The count gives the rate, and the points with error.type give the errors.",
      advice: { explicitBucketBoundaries: BUCKETS },
    });
    named.set(name, found);
  }
  return found;
}

function record(name: string, attributes: Attributes, durationMs: number, error: unknown, from: Context): void {
  const status = metricStatusOf(error);
  histogram(name).record(
    durationMs / 1000,
    { ...attributes, [SPAN_ATTRIBUTES.rpcStatusCode]: status, ...(error === undefined ? {} : { [SPAN_ATTRIBUTES.errorType]: status }) },
    from,
  );
}

/**
 * This function records one served call of the procedure `method` (a name with dots). `from` is the context of the
 * call: the SDK of otel-ts copies its context keys of low cardinality to the point.
 */
export function recordServedCall(method: string, durationMs: number, error: unknown, from: Context): void {
  record(CALL_DURATION, rpcAttributes(method), durationMs, error, from);
}

/**
 * This function records one try that a client sends to the procedure `method` (a name with dots). `server` is the
 * address of the transport, when it has one. `from` is the context of the try.
 */
export function recordClientCall(method: string, server: ServerAddress | undefined, durationMs: number, error: unknown, from: Context): void {
  record(CLIENT_CALL_DURATION, rpcAttributes(method, server), durationMs, error, from);
}
