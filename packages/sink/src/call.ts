/**
 * One query of the sink through a given fetch: the request of `sinkRequest`, then the extractor `readSinkAnswer`.
 * The default fetch is `createHostFetch()` of `@procedures/http`, with only the loopback addresses of the sink.
 *
 * Each request to the sink is one client span `{method} {url.template}` with the names of the HTTP semantic
 * conventions, and one value of the histogram `http.client.request.duration`. The request carries the trace context
 * of the span, so the spans of the sink join the trace of the caller. A failed request also gives one log record of
 * severity WARN, with the trace link of the span.
 */

import { context, metrics, propagation, SpanKind, SpanStatusCode, trace, type Histogram, type MeterProvider } from "@opentelemetry/api";
import { withInternalCall } from "@mark1russell7/otel-ts/context";
import { diagnostics } from "@mark1russell7/otel-ts/log";
import { createHostFetch, httpRequest, httpSettings, isHostNotAllowed } from "@procedures/http";
import { readSinkAnswer, SINK_ROUTES, sinkRequest, type SinkAnswers, type SinkQuery, type SinkRoute, type SinkWindow } from "./api.js";
import { DEFAULT_SINK_URL, type SinkWindowInput } from "./types.js";

/** The part of `fetch` that the queries use. `createHostFetch()` of `@procedures/http` fits this type. */
export type SinkFetch = (
  url: string,
  init: { readonly headers: Readonly<Record<string, string>>; readonly signal: AbortSignal },
) => Promise<{ readonly status: number; text(): Promise<string> }>;

/** The part of `fetch` that the note writes use: a method and a JSON body. The global `fetch` fits this type. */
export type SinkWriteFetch = (
  url: string,
  init: {
    readonly headers: Readonly<Record<string, string>>;
    readonly signal: AbortSignal;
    /** The method of the note write: `POST`, `PATCH` or `DELETE` */
    readonly method: SinkMethod;
    /** The JSON body of the note write. A delete has no body. */
    readonly body?: string | undefined;
  },
) => Promise<{ readonly status: number; text(): Promise<string> }>;

/** The methods of the requests of this package */
export type SinkMethod = "GET" | "POST" | "PATCH" | "DELETE";

/** The hosts of the default fetch: the sink on the loopback addresses of this computer, at its port 4328 */
export const SINK_HOSTS: readonly string[] = ["127.0.0.1:4328", "localhost:4328", "[::1]:4328"];

/**
 * This function gives the default fetch of the procedures. The host policy of `@procedures/http` lets it reach only
 * `SINK_HOSTS`, and no public host. Thus the input `baseUrl` cannot send a request to another server.
 */
export function defaultSinkFetch(): SinkFetch {
  // `sendToSink()` makes the client span with the template of the route: a second span would count each request two times
  return createHostFetch({ allow: SINK_HOSTS, publicHosts: false, requestSpans: false });
}

/**
 * This function gives the default fetch of the note writes: `httpRequest` of `@procedures/http`. Its host policy lets
 * it reach only `hosts`, and no public host. The default hosts are `SINK_HOSTS`. The fetch sends each method
 * and a body, and it does not follow a redirect.
 */
export function defaultSinkWriteFetch(hosts: readonly string[] = SINK_HOSTS): SinkWriteFetch {
  const settings = httpSettings({ allow: [...hosts], publicHosts: false, requestSpans: false });
  return async (url, init) => {
    const output = await httpRequest(
      { url, method: init.method, headers: { ...init.headers }, ...(init.body === undefined ? {} : { body: init.body }), responseType: "text", redirect: "manual" },
      { signal: init.signal },
      settings,
    );
    const text = typeof output.body === "string" ? output.body : "";
    return { status: output.status, text: async () => text };
  };
}

/** The context of a handler: the fetch of the host and the signal of the call */
export interface SinkContext {
  readonly fetch: SinkFetch;
  readonly signal?: AbortSignal | undefined;
}

/** This function gives the window of the input of a window procedure. */
export function windowOf(input: SinkWindowInput): SinkWindow {
  return { since: input.since, until: input.until, limit: input.limit, service: input.service };
}

/** The settings of one query: the base URL, the time limit and the signal of the caller */
export interface SinkCallOptions {
  readonly baseUrl?: string | undefined;
  readonly timeoutMs: number;
  readonly signal?: AbortSignal | undefined;
}

/** One request to the sink, with the template of its path for the span and the metric */
export interface SinkExchange {
  readonly method: SinkMethod;
  readonly url: string;
  /** The path of the route with no value of the input, for example `/api/annotations/{id}` */
  readonly template: string;
  readonly headers: Readonly<Record<string, string>>;
}

/** The name of the tracer, the meter and the logger of this package */
export const SINK_INSTRUMENTATION = "@procedures/sink";

/** The name of the histogram of the duration of each request to the sink, from the HTTP semantic conventions */
export const SINK_REQUEST_DURATION = "http.client.request.duration";

/** The body of the log record of a failed request to the sink */
export const SINK_REQUEST_FAILED = "A request to the sink failed";

/** The histogram of each meter provider. A provider of a test or of a new SDK gets its own histogram. */
const histograms = new WeakMap<MeterProvider, Histogram>();

/** This function gives the histogram of the durations, on the registered meter provider. */
function durationHistogram(): Histogram {
  const provider = metrics.getMeterProvider();
  let histogram = histograms.get(provider);
  if (histogram === undefined) {
    histogram = provider
      .getMeter(SINK_INSTRUMENTATION)
      .createHistogram(SINK_REQUEST_DURATION, { unit: "s", description: "The duration of the HTTP requests of the procedures to the OTLP sink" });
    histograms.set(provider, histogram);
  }
  return histogram;
}

/** This function gives the port of a URL, also when the URL has the default port of its scheme. */
function portOf(url: URL): number {
  return url.port !== "" ? Number(url.port) : url.protocol === "https:" ? 443 : 80;
}

/** This function gives the host name of a URL without the brackets of an IPv6 address. */
function hostOf(url: URL): string {
  return url.hostname.startsWith("[") ? url.hostname.slice(1, -1) : url.hostname;
}

/**
 * This function sends one request to the sink in a client span, and gives the status and the body text. `fetch` sends
 * the request: a query gives its `SinkFetch`, and a note write gives a function that adds the method and the body. The span,
 * the metric and the log record hold the method, the template of the path, the host, the port and the status. They hold no
 * value of the input and no query string. The request carries the trace context and the baggage of the internal calls.
 *
 * A failure of the request throws an error with the base URL and the reason. A refusal of the host policy keeps its
 * code and its reason.
 */
export async function sendToSink(
  fetch: SinkFetch,
  request: SinkExchange,
  options: { readonly baseUrl: string; readonly timeoutMs: number; readonly signal?: AbortSignal | undefined },
): Promise<{ readonly status: number; readonly text: string }> {
  const target = new URL(request.url);
  const attributes = {
    "http.request.method": request.method,
    "url.template": request.template,
    "server.address": hostOf(target),
    "server.port": portOf(target),
  };
  const tracer = trace.getTracer(SINK_INSTRUMENTATION);
  return tracer.startActiveSpan(`${request.method} ${request.template}`, { kind: SpanKind.CLIENT, attributes }, async (span) => {
    const started = performance.now();
    let errorType: string | undefined;
    let cancelled = false;
    let status: number | undefined;
    try {
      const headers: Record<string, string> = { ...request.headers };
      withInternalCall(() => propagation.inject(context.active(), headers));
      const limit = AbortSignal.timeout(options.timeoutMs);
      const signals = [limit, ...(options.signal ? [options.signal] : [])];
      let text: string;
      try {
        const response = await fetch(request.url, { headers, signal: AbortSignal.any(signals) });
        status = response.status;
        text = await response.text();
      } catch (error) {
        if (isHostNotAllowed(error)) {
          errorType = "HOST_NOT_ALLOWED";
          throw error;
        }
        // A fetch can put the time-out into an error of its own, as `defaultSinkWriteFetch()` does. The signal tells it.
        errorType = limit.aborted || (error as { name?: string }).name === "TimeoutError" ? "timeout" : "request_failed";
        cancelled = errorType === "request_failed" && options.signal?.aborted === true;
        const reason = errorType === "timeout" ? `no answer in ${options.timeoutMs} ms` : "the request failed";
        throw new Error(`The sink at ${options.baseUrl} did not answer: ${reason}. Is the sink started?`, { cause: error });
      }
      span.setAttribute("http.response.status_code", status);
      if (status >= 400) errorType = String(status);
      return { status, text };
    } catch (error) {
      span.recordException(error instanceof Error ? error : String(error));
      throw error;
    } finally {
      const outcome = {
        ...attributes,
        ...(status === undefined ? {} : { "http.response.status_code": status }),
        ...(errorType === undefined ? {} : { "error.type": errorType }),
      };
      if (errorType !== undefined) {
        span.setAttribute("error.type", errorType);
        span.setStatus({ code: SpanStatusCode.ERROR });
        // A cancel of the caller is no failure of the sink, so it gives no record.
        // Each record asks for a new logger, so it goes to the logger provider that the program has at this time.
        if (!cancelled) diagnostics(SINK_INSTRUMENTATION).warn(SINK_REQUEST_FAILED, outcome);
      }
      durationHistogram().record((performance.now() - started) / 1000, outcome);
      span.end();
    }
  });
}

/**
 * This function sends one query to the sink and reads its answer. The builder examines the input before the
 * request. A refusal of the host policy keeps its code and its reason.
 */
export async function querySink<R extends SinkRoute>(
  fetch: SinkFetch,
  query: SinkQuery & { readonly route: R },
  options: SinkCallOptions,
): Promise<SinkAnswers[R]> {
  const baseUrl = options.baseUrl ?? DEFAULT_SINK_URL;
  const request = sinkRequest(query, baseUrl);
  const answer = await sendToSink(
    fetch,
    { method: "GET", url: request.url, template: SINK_ROUTES[query.route], headers: request.headers },
    { baseUrl, timeoutMs: options.timeoutMs, signal: options.signal },
  );
  return readSinkAnswer(query.route, answer.status, answer.text);
}
