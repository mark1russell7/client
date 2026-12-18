/**
 * The metric of the calls that a host serves. This module uses `@opentelemetry/api` only. With no registered meter
 * provider, the API records nothing.
 *
 * Each point has the procedure and the status of the call. It has only attributes of low cardinality: a user id, a
 * session id or a request id makes one time series for each value. These ids are on the span and the log records.
 */
import { metrics } from "@opentelemetry/api";
import type { Context, Histogram, MeterProvider } from "@opentelemetry/api";
import { errorTypeOf, rpcAttributes, SPAN_ATTRIBUTES, TRACER_NAME } from "./otel.js";

/** The name of the histogram of the RPC semantic conventions: the duration of each served call, in seconds */
export const CALL_DURATION = "rpc.server.call.duration";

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

/** The histogram of each meter provider. A program or a test can replace the global provider. */
const histograms = new WeakMap<MeterProvider, Histogram>();

function histogram(): Histogram {
  const provider = metrics.getMeterProvider();
  let found = histograms.get(provider);
  if (found === undefined) {
    found = provider.getMeter(TRACER_NAME).createHistogram(CALL_DURATION, {
      unit: "s",
      description: "The duration of each call that the host served. The count gives the rate, and the points with error.type give the errors.",
      advice: { explicitBucketBoundaries: BUCKETS },
    });
    histograms.set(provider, found);
  }
  return found;
}

/**
 * This function records one served call of the procedure `method` (a name with dots). `from` is the context of the
 * call: the SDK of otel-ts copies its context keys of low cardinality to the point.
 */
export function recordServedCall(method: string, durationMs: number, error: unknown, from: Context): void {
  const status = metricStatusOf(error);
  histogram().record(
    durationMs / 1000,
    { ...rpcAttributes(method), [SPAN_ATTRIBUTES.rpcStatusCode]: status, ...(error === undefined ? {} : { [SPAN_ATTRIBUTES.errorType]: status }) },
    from,
  );
}
