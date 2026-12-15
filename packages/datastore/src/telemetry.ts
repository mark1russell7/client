/**
 * The telemetry of the procedures `datastore.*`, with the API of OpenTelemetry. The host registers the providers, for
 * example with `@mark1russell7/otel-ts`. With no provider, the API does nothing.
 *
 * - Each call is one span of kind INTERNAL, with the name of the procedure, for example `datastore.catalog.check`. Its parent
 *   is the active span, for example the server span of the host.
 * - Each call is one point of the histogram `procedures.datastore.duration`, in seconds. The count of the points gives
 *   the rate. The points with `error.type` give the errors. The values give the durations.
 * - A check that finds a problem has the outcome `problems`. This is an answer, not an error.
 * - Each failure is a log record of severity ERROR in the context of its span, so the record has the trace link.
 * - No span, point or record holds a name or an id of a catalog, or the text of an error, because they can hold private data.
 */

import { context, logs, metrics, SeverityNumber, SpanKind, SpanStatusCode, trace, type Attributes, type Histogram, type MeterProvider } from "@opentelemetry/api";

/** The name of the tracer, the meter and the logger of the procedures `datastore.*`. */
export const DATASTORE_SCOPE = "@procedures/datastore";

/** The name of the histogram of the durations of the procedures `datastore.*`. */
export const DATASTORE_DURATION = "procedures.datastore.duration";

/** The event name of the log record of a failed call. */
export const DATASTORE_FAILURE_EVENT = "procedures.datastore.failure";

/** The names of the attributes. `rpc.method` and `error.type` are names of the semantic conventions. */
export const DATASTORE_ATTRIBUTES = {
  /** The name of the procedure, for example `datastore.catalog.check`. */
  method: "rpc.method",
  /** The class of the failure: the code or the class of the error. */
  errorType: "error.type",
  /** The outcome of a call: `ok`, `problems` or `error`. */
  outcome: "procedures.datastore.outcome",
  /** The count of the problems that a check gives. Only the span has it. */
  problems: "procedures.datastore.problems",
  /** The rules that a catalog breaks, for example `["C2"]`. Only the span has them. */
  rules: "procedures.datastore.rules",
} as const;

/** The bucket boundaries of the histogram, in seconds: from 0.1 millisecond to 10 seconds. */
export const DATASTORE_DURATION_BUCKETS: readonly number[] = [0.0001, 0.0005, 0.001, 0.0025, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10];

/** The outcome of a call. */
export type DatastoreOutcome = "ok" | "problems" | "error";

/** The histogram of each meter provider. A test or a host can replace the global provider. */
const histograms = new WeakMap<MeterProvider, Histogram>();

/** This function gives the time in milliseconds from the clock of the host. The package has no types of Node or of the DOM. */
const now = (): number => (globalThis as { performance?: { now(): number } }).performance?.now() ?? Date.now();

/** This function gives the histogram of the durations from the global meter provider. */
function durationHistogram(): Histogram {
  const provider = metrics.getMeterProvider();
  let histogram = histograms.get(provider);
  if (histogram === undefined) {
    histogram = provider.getMeter(DATASTORE_SCOPE).createHistogram(DATASTORE_DURATION, {
      unit: "s",
      description: "The duration of each call of a procedure datastore.*. The count gives the rate, and the points with error.type give the errors.",
      advice: { explicitBucketBoundaries: [...DATASTORE_DURATION_BUCKETS] },
    });
    histograms.set(provider, histogram);
  }
  return histogram;
}

/** This function gives the `error.type` of an error: its text code, else the name of its class, else `_OTHER`. */
function errorTypeOf(error: unknown): string {
  const code = (error as { code?: unknown } | null | undefined)?.code;
  if (typeof code === "string" && code !== "") return code;
  return error instanceof Error && error.name !== "" ? error.name : "_OTHER";
}

/** The report of a call: its outcome, and attributes that go only to the span. */
export interface CallReport {
  readonly outcome: Exclude<DatastoreOutcome, "error">;
  readonly spanAttributes?: Attributes;
}

/**
 * This function observes one call of a procedure in an active span. It records the duration in the histogram, and a log
 * record for a failure. The error goes to the caller.
 *
 * @param method - The name of the procedure, for example `datastore.catalog.check`.
 * @param run - The call.
 * @param report - This function gives the outcome and the span attributes of the result.
 */
export async function observed<T>(method: string, run: () => T | Promise<T>, report: (value: T) => CallReport): Promise<T> {
  const started = now();
  const base: Attributes = { [DATASTORE_ATTRIBUTES.method]: method };
  return trace.getTracer(DATASTORE_SCOPE).startActiveSpan(method, { kind: SpanKind.INTERNAL, attributes: base }, async (span) => {
    let point = base;
    try {
      const value = await run();
      const { outcome, spanAttributes = {} } = report(value);
      point = { ...base, [DATASTORE_ATTRIBUTES.outcome]: outcome };
      span.setAttributes({ ...point, ...spanAttributes });
      return value;
    } catch (error) {
      const type = errorTypeOf(error);
      point = { ...base, [DATASTORE_ATTRIBUTES.errorType]: type, [DATASTORE_ATTRIBUTES.outcome]: "error" };
      span.setAttributes(point);
      span.addEvent("exception", { "exception.type": type });
      span.setStatus({ code: SpanStatusCode.ERROR, message: type });
      logs.getLogger(DATASTORE_SCOPE).emit({
        eventName: DATASTORE_FAILURE_EVENT,
        severityNumber: SeverityNumber.ERROR,
        severityText: "ERROR",
        body: `The procedure ${method} failed: ${type}`,
        attributes: point,
        context: context.active(),
      });
      throw error;
    } finally {
      span.end();
      durationHistogram().record((now() - started) / 1000, point);
    }
  });
}
