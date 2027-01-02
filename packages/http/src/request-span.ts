/**
 * The client span, the duration metric and the trace headers of each request.
 *
 * Each request on the network gets one span of the kind `CLIENT`, with the names of the HTTP
 * semantic conventions. A redirect is a request of its own, so it gets a span of its own. The span
 * and the metric hold the method, the scheme, the host, the port and the status. They hold no path
 * and no query, because a path can hold a token.
 */

import { context, createContextKey, metrics, propagation, SpanKind, SpanStatusCode, trace, type Attributes, type Histogram, type MeterProvider } from "@opentelemetry/api";

/** The name of the tracer and of the meter of this package. */
export const REQUEST_SCOPE = "@procedures/http";

/** The name of the histogram of the durations, from the HTTP semantic conventions. */
export const REQUEST_DURATION = "http.client.request.duration";

/** The bounds of the buckets that the HTTP semantic conventions give, in seconds. */
const DURATION_BOUNDS = [0.005, 0.01, 0.025, 0.05, 0.075, 0.1, 0.25, 0.5, 0.75, 1, 2.5, 5, 7.5, 10];

/** The mark `internal call` of `@mark1russell7/otel-ts/context`. `createContextKey` gives the same key for the same text. */
const INTERNAL_CALL_KEY = createContextKey("@mark1russell7/otel-ts/context internal call");

/** The headers of the trace context (W3C Trace Context). */
const TRACE_HEADERS = ["traceparent", "tracestate"];

/** The histogram of each meter provider. A provider of a test or of a new SDK gets its own histogram. */
const histograms = new WeakMap<MeterProvider, Histogram>();

function durationHistogram(): Histogram {
  const provider = metrics.getMeterProvider();
  let histogram = histograms.get(provider);
  if (histogram === undefined) {
    histogram = provider.getMeter(REQUEST_SCOPE).createHistogram(REQUEST_DURATION, {
      unit: "s",
      description: "The duration of the HTTP requests",
      advice: { explicitBucketBoundaries: DURATION_BOUNDS },
    });
    histograms.set(provider, histogram);
  }
  return histogram;
}

/** One request on the network, for its span. */
export interface SpannedRequest {
  readonly url: URL;
  readonly method: string;
  /** The count of the redirects before this request. */
  readonly redirects: number;
  /** True when the URL has the origin of the first request of the call. */
  readonly firstOrigin: boolean;
  /** The time of the start, before the look-up of the host. */
  readonly from: SpanStart;
}

/** The start of a request on two clocks: the time of day for the span, and the steady clock for the duration. */
export interface SpanStart {
  readonly timeMs: number;
  readonly steadyMs: number;
}

/** This function reads the two clocks. */
export function spanStart(): SpanStart {
  return { timeMs: Date.now(), steadyMs: performance.now() };
}

/** The span of one request. */
export interface RequestSpan {
  /**
   * This function gives the headers with the trace context of the span. A trace header of the
   * caller stays. The baggage goes only with an internal call, and only to the origin of the call.
   */
  headers(headers: Readonly<Record<string, string>>): Record<string, string>;
  /** This function notes the status of the response. A status of 400 or more is an error of the request. */
  answered(status: number): void;
  /** This function ends the span and records the duration. `errorType` is the code of a failure. Only the first call counts. */
  end(errorType?: string): void;
}

/** This function starts the span of a request, below the active span. */
export function startRequestSpan(request: SpannedRequest): RequestSpan {
  const { url, method } = request;
  const scheme = url.protocol.slice(0, -1);
  const attributes: Attributes = {
    "http.request.method": method,
    "server.address": url.hostname.startsWith("[") ? url.hostname.slice(1, -1) : url.hostname,
    "server.port": url.port !== "" ? Number(url.port) : scheme === "https" ? 443 : 80,
    "url.scheme": scheme,
  };
  const parent = context.active();
  const more = request.redirects === 0 ? attributes : { ...attributes, "http.request.resend_count": request.redirects };
  const span = trace.getTracer(REQUEST_SCOPE).startSpan(method, { kind: SpanKind.CLIENT, attributes: more, startTime: request.from.timeMs }, parent);
  const active = trace.setSpan(parent, span);
  const started = request.from.steadyMs;
  let status: number | undefined;
  let ended = false;
  return {
    headers(headers) {
      const carrier: Record<string, string> = {};
      propagation.inject(active, carrier);
      const allowed = request.firstOrigin && parent.getValue(INTERNAL_CALL_KEY) === true ? [...TRACE_HEADERS, "baggage"] : TRACE_HEADERS;
      // A trace state belongs to its trace parent: the two come from one side
      if (headers["traceparent"] !== undefined) return { ...headers };
      const own = Object.entries(carrier).filter(([name]) => allowed.includes(name.toLowerCase()));
      const given = Object.entries(headers).filter(([name]) => name !== "tracestate" || !own.some(([key]) => key.toLowerCase() === "traceparent"));
      return { ...Object.fromEntries(own), ...Object.fromEntries(given) };
    },
    answered(code) {
      status = code;
      span.setAttribute("http.response.status_code", code);
    },
    end(errorType) {
      if (ended) return;
      ended = true;
      const type = errorType ?? (status !== undefined && status >= 400 ? String(status) : undefined);
      if (type !== undefined) {
        span.setAttribute("error.type", type);
        span.setStatus({ code: SpanStatusCode.ERROR });
      }
      durationHistogram().record((performance.now() - started) / 1000, {
        ...attributes,
        ...(status === undefined ? {} : { "http.response.status_code": status }),
        ...(type === undefined ? {} : { "error.type": type }),
      }, active);
      span.end();
    },
  };
}
