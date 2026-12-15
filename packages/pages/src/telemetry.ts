/**
 * The telemetry of the procedures of the catalog, with the API of OpenTelemetry.
 *
 * - Each call is one span of kind INTERNAL, with the name of the procedure, for example `components.draw`. Its parent
 *   is the active span, for example the server span of the host.
 * - Each call is one point of the histogram `procedures.pages.duration`, in seconds. The count of the points gives the
 *   rate. The points with `error.type` give the errors. The values give the durations.
 * - A draw or a validate with problems is an answer, not an error. Its point has `procedures.pages.outcome` with the
 *   value `problems`.
 * - Each failure is a log record of severity ERROR in the context of its span, so the record has the trace link.
 * - No span, point or record holds props, rows or the text of a binding. They can hold private data.
 * - With no SDK, the API does nothing.
 */

import { context, logs, metrics, SeverityNumber, SpanKind, SpanStatusCode, trace, type Attributes, type Histogram, type MeterProvider } from "@opentelemetry/api";

/** The name of the tracer, the meter and the logger of the procedures of the catalog. */
export const PAGES_SCOPE = "@procedures/pages";

/** The name of the histogram of the durations of the procedures of the catalog. */
export const PAGES_DURATION = "procedures.pages.duration";

/** The event name of the log record of a failed call. */
export const PAGES_FAILURE_EVENT = "procedures.pages.failure";

/** The names of the attributes of the spans and the points. `rpc.method` and `error.type` are names of the semantic conventions. */
export const PAGES_ATTRIBUTES = {
  /** The name of the procedure, for example `components.draw`. */
  method: "rpc.method",
  /** The class of the failure: the code or the class of the error. */
  errorType: "error.type",
  /** The outcome of a call: `ok`, `problems` or `error`. */
  outcome: "procedures.pages.outcome",
} as const;

/** The bucket boundaries of the histogram, in seconds: from 0.1 millisecond to 10 seconds. */
export const PAGES_DURATION_BUCKETS: readonly number[] = [0.0001, 0.0005, 0.001, 0.0025, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10];

/** The outcome of a call. */
export type PagesOutcome = "ok" | "problems" | "error";

/** The value of `error.type` for an error with no code and no class name. */
const OTHER_ERROR_TYPE = "_OTHER";

/** The histogram of each meter provider. A test or a host can replace the global provider. */
const histograms = new WeakMap<MeterProvider, Histogram>();

/** This function gives the histogram of the durations from the global meter provider. */
function durationHistogram(): Histogram {
  const provider = metrics.getMeterProvider();
  let histogram = histograms.get(provider);
  if (histogram === undefined) {
    histogram = provider.getMeter(PAGES_SCOPE).createHistogram(PAGES_DURATION, {
      unit: "s",
      description: "The duration of each call of a procedure of the catalog. The count gives the rate, and the points with error.type give the errors.",
      advice: { explicitBucketBoundaries: [...PAGES_DURATION_BUCKETS] },
    });
    histograms.set(provider, histogram);
  }
  return histogram;
}

/** This function gives the `error.type` of an error: its text code, else the name of its class, else `_OTHER`. */
export function errorTypeOf(error: unknown): string {
  const code = (error as { code?: unknown } | null)?.code;
  if (typeof code === "string" && code !== "") return code;
  if (error instanceof Error && error.name !== "") return error.name;
  return OTHER_ERROR_TYPE;
}

/** The report of a call: its outcome, and attributes that go only to the span (counts, the id of a component). */
export interface CallReport {
  readonly outcome: Exclude<PagesOutcome, "error">;
  readonly spanAttributes?: Attributes;
}

/**
 * This function observes one call of a procedure in an active span. It records the duration in the histogram, and a log
 * record for a failure. The error goes to the caller.
 *
 * @param method - The name of the procedure, for example `components.list`.
 * @param run - The call.
 * @param report - This function gives the outcome and the span attributes of the result.
 */
export async function observed<T>(method: string, run: () => T | Promise<T>, report: (value: T) => CallReport = () => ({ outcome: "ok" })): Promise<T> {
  const started = performance.now();
  const attributes: Attributes = { [PAGES_ATTRIBUTES.method]: method };
  return trace.getTracer(PAGES_SCOPE).startActiveSpan(method, { kind: SpanKind.INTERNAL, attributes }, async (span) => {
    let point: Attributes = { ...attributes };
    try {
      const value = await run();
      const { outcome, spanAttributes } = report(value);
      span.setAttribute(PAGES_ATTRIBUTES.outcome, outcome);
      if (spanAttributes !== undefined) span.setAttributes(spanAttributes);
      point = { ...point, [PAGES_ATTRIBUTES.outcome]: outcome };
      return value;
    } catch (error) {
      const errorType = errorTypeOf(error);
      span.recordException(error instanceof Error ? error : String(error));
      span.setStatus({ code: SpanStatusCode.ERROR, message: errorType });
      span.setAttributes({ [PAGES_ATTRIBUTES.errorType]: errorType, [PAGES_ATTRIBUTES.outcome]: "error" });
      point = { ...point, [PAGES_ATTRIBUTES.errorType]: errorType, [PAGES_ATTRIBUTES.outcome]: "error" };
      logs.getLogger(PAGES_SCOPE).emit({
        severityNumber: SeverityNumber.ERROR,
        severityText: "ERROR",
        eventName: PAGES_FAILURE_EVENT,
        body: `The procedure ${method} failed: ${errorType}`,
        attributes: { [PAGES_ATTRIBUTES.method]: method, [PAGES_ATTRIBUTES.errorType]: errorType },
        context: context.active(),
      });
      throw error;
    } finally {
      span.end();
      durationHistogram().record((performance.now() - started) / 1000, point);
    }
  });
}
