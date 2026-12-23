/**
 * The telemetry of the reads through a holding document and of the reads of a text, with the API of OpenTelemetry. The host registers the
 * providers, for example with `@mark1russell7/otel-ts`. With no provider, the API does nothing.
 *
 * - Each call of `media.ref.read`, `media.text` and `media.ref.text` is one span of kind INTERNAL with the name of the procedure. Its parent is the active
 *   span, for example the server span of the host.
 * - Each call is one point of the histogram `procedures.media.duration`, in seconds, with the method, the kind of the
 *   holding document and the outcome. The count gives the rate, and the points with `error.type` give the errors.
 * - An answer with no bytes (`NOT_FOUND`, `NOT_COMPLETE`, `BAD_RANGE`) has the outcome `refused` and its code. It is an
 *   answer of the rules, so its span has no error status.
 * - A failure is a log record of severity ERROR in the context of its span, so the record has the trace link.
 * - A read of a text also has the state of the text: `ready`, `none` or `failed`. Thus a rate of files with no text is visible.
 * - No span, point or record holds the id of a document, the id of a file, a name, a path, a word or a byte. They can tell what a
 *   person has. The count of the bytes is on the span only.
 */

import { context, logs, metrics, SeverityNumber, SpanKind, SpanStatusCode, trace, type Attributes, type Histogram, type MeterProvider } from "@opentelemetry/api";

/** The name of the tracer, the meter and the logger of the procedures `media.*`. */
export const MEDIA_SCOPE = "@procedures/media";

/** The name of the histogram of the durations of the procedures `media.ref.*` and `media.text`. */
export const MEDIA_DURATION = "procedures.media.duration";

/** The event name of the log record of a failed call. */
export const MEDIA_FAILURE_EVENT = "procedures.media.failure";

/** The names of the attributes. `rpc.method` and `error.type` are names of the semantic conventions. */
export const MEDIA_ATTRIBUTES = {
  /** The name of the procedure, for example `media.ref.read`. */
  method: "rpc.method",
  /** The class of the failure: the code or the class of the error. */
  errorType: "error.type",
  /** The outcome of a call: `ok`, `refused` or `error`. */
  outcome: "procedures.media.outcome",
  /** The kind of the holding document, for example `page`. A kind that the host does not know is `_OTHER`. */
  holder: "procedures.media.holder",
  /** The code of an answer with no bytes, for example `NOT_FOUND`. */
  code: "procedures.media.code",
  /** The state of the text of a file: `ready`, `none` or `failed`. */
  textState: "procedures.media.text_state",
  /** The count of the bytes of a read. Only the span has it. */
  bytes: "procedures.media.bytes",
} as const;

/** The bucket boundaries of the histogram, in seconds: from 0.1 millisecond to 10 seconds. */
export const MEDIA_DURATION_BUCKETS: readonly number[] = [0.0001, 0.0005, 0.001, 0.0025, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10];

/** The outcome of a call. */
export type MediaOutcome = "ok" | "refused" | "error";

const histograms = new WeakMap<MeterProvider, Histogram>();

/** This function gives the histogram of the global meter provider. A test or a host can replace the provider. */
function durationHistogram(): Histogram {
  const provider = metrics.getMeterProvider();
  const found =
    histograms.get(provider) ??
    provider.getMeter(MEDIA_SCOPE).createHistogram(MEDIA_DURATION, {
      unit: "s",
      description: "The duration of each call of a procedure media.ref.* or media.text. The count gives the rate, and the points with error.type give the errors.",
      advice: { explicitBucketBoundaries: [...MEDIA_DURATION_BUCKETS] },
    });
  histograms.set(provider, found);
  return found;
}

/** This function gives the time in milliseconds from the clock of the host. */
const now = (): number => (globalThis as unknown as { performance: { now(): number } }).performance.now();

/** This function gives the `error.type` of an error: its text code, else the name of its class, else `_OTHER`. */
export function errorTypeOf(error: unknown): string {
  const code = (error as { code?: unknown } | null | undefined)?.code;
  if (typeof code === "string" && code !== "") return code;
  return error instanceof Error && error.name !== "" ? error.name : "_OTHER";
}

/** The report of a result: the outcome, the attributes of the point and the span, and the attributes of the span only. */
export interface MediaCallReport {
  readonly outcome: Exclude<MediaOutcome, "error">;
  readonly attributes?: Attributes;
  readonly spanAttributes?: Attributes;
}

/**
 * This function observes one call of a procedure in an active span. It records the duration in the histogram, and a log
 * record for a failure. The error goes to the caller.
 *
 * @param method - The name of the procedure, for example `media.ref.read`.
 * @param attributes - The attributes of the point and the span from the input.
 * @param run - The call.
 * @param report - This function gives the outcome and the attributes of the result.
 */
export function observedMediaCall<T>(method: string, attributes: Attributes, run: () => Promise<T>, report: (value: T) => MediaCallReport): Promise<T> {
  const started = now();
  const base: Attributes = { [MEDIA_ATTRIBUTES.method]: method, ...attributes };
  return trace.getTracer(MEDIA_SCOPE).startActiveSpan(method, { kind: SpanKind.INTERNAL, attributes: base }, async (span) => {
    let point = base;
    try {
      const value = await run();
      const result = report(value);
      point = { ...point, ...result.attributes, [MEDIA_ATTRIBUTES.outcome]: result.outcome };
      span.setAttributes({ ...point, ...result.spanAttributes });
      return value;
    } catch (error) {
      const type = errorTypeOf(error);
      point = { ...point, [MEDIA_ATTRIBUTES.outcome]: "error", [MEDIA_ATTRIBUTES.errorType]: type };
      span.setAttributes(point);
      span.addEvent("exception", { "exception.type": type });
      span.setStatus({ code: SpanStatusCode.ERROR, message: type });
      logs.getLogger(MEDIA_SCOPE).emit({
        eventName: MEDIA_FAILURE_EVENT,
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
