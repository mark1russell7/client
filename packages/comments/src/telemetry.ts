/**
 * The telemetry of the procedures of the comments, with the API of OpenTelemetry.
 *
 * - Each call is one span of kind INTERNAL, with the name of the procedure, for example `comments.add`. Its parent is
 *   the active span, for example the server span of the host.
 * - Each call is one point of the histogram `procedures.comments.duration`, in seconds. The count of the points gives
 *   the rate. The points with `error.type` give the errors. A refused call is an answer with the outcome `refused`.
 * - Each call of a function of the host (the store, the target, the workspaces, a notice, an event) is a child span
 *   `comments.host` and a point of the histogram `procedures.comments.host.duration`.
 * - Each failure is a log record of severity ERROR in the context of its span, so the record has the trace link.
 * - No span, point or record holds a text, a person or an id of a target. They can be private.
 * - With no SDK, the API does nothing.
 */

import { SpanKind, SpanStatusCode, trace, type Attributes } from "@opentelemetry/api";
import { createProcedureTelemetry, OBSERVED_DURATION_BUCKETS, type CallReport as SharedCallReport } from "@procedures/client/observed";

/** The name of the tracer, the meter and the logger of the procedures of the comments. */
export const COMMENTS_SCOPE = "@procedures/comments";

/** The name of the histogram of the durations of the procedures of the comments. */
export const COMMENTS_DURATION = "procedures.comments.duration";

/** The name of the histogram of the durations of the calls of the host. */
export const COMMENTS_HOST_DURATION = "procedures.comments.host.duration";

/** The event name of the log record of a failure. */
export const COMMENTS_FAILURE_EVENT = "procedures.comments.failure";

/** The name of the span of one call of a function of the host. */
export const COMMENTS_HOST_SPAN = "comments.host";

/** The names of the attributes of the spans and the points. `rpc.method` and `error.type` are names of the semantic conventions. */
export const COMMENTS_ATTRIBUTES = {
  /** The name of the procedure, for example `comments.add`. */
  method: "rpc.method",
  /** The class of the failure: the code or the class of the error. */
  errorType: "error.type",
  /** The outcome of a call: `ok`, `refused` or `error`. */
  outcome: "procedures.comments.outcome",
  /** The function of the host: `comments`, `comment`, `marks`, `commit`, `target`, `workspaces`, `notify` or `onEvent`. */
  hostOperation: "procedures.comments.host.operation",
  /** The code of a refused call. Only a span has it. */
  code: "procedures.comments.code",
} as const;

/** The outcome of a call. */
export type CommentsOutcome = "ok" | "refused" | "error";

/** The description of each histogram. */
const HISTOGRAMS = {
  [COMMENTS_DURATION]: "The duration of each call of a procedure of the comments. The count gives the rate, and the points with error.type give the errors.",
  [COMMENTS_HOST_DURATION]: "The duration of each call of a function of the host of the comments. The count gives the rate, and the points with error.type give the errors.",
} as const;

/** The report of a call: its outcome, and attributes that go only to the span (counts). */
export type CallReport = SharedCallReport<Exclude<CommentsOutcome, "error">>;

const telemetry = createProcedureTelemetry<Exclude<CommentsOutcome, "error">>({
  scope: COMMENTS_SCOPE,
  durationMetric: COMMENTS_DURATION,
  durationDescription: HISTOGRAMS[COMMENTS_DURATION],
  histograms: HISTOGRAMS,
  buckets: OBSERVED_DURATION_BUCKETS,
  failureEvent: COMMENTS_FAILURE_EVENT,
  failureBody: (method, type) => `The procedure ${method} failed: ${type}`,
  outcomeAttribute: COMMENTS_ATTRIBUTES.outcome,
  // The record of a failed call has the procedure and the class of the error. The outcome is on the span and the point.
  failureAttributes: (point) => ({ [COMMENTS_ATTRIBUTES.method]: point[COMMENTS_ATTRIBUTES.method], [COMMENTS_ATTRIBUTES.errorType]: point[COMMENTS_ATTRIBUTES.errorType] }),
});

const { errorTypeOf, failureRecord, recordDuration, startedAt } = telemetry;

/**
 * This function observes one call of a procedure in an active span. It records the duration, and a log record for a
 * failure. The error goes to the caller.
 */
export const observed = <T>(method: string, run: () => Promise<T>, report: (value: T) => CallReport): Promise<T> => telemetry.observed(method, run, report);

/**
 * This function observes one call of a function of the host in an active child span, with one point of the host
 * histogram. The span, the point and the log record have the name of the function, and no message of the error.
 */
export async function observedHost<T>(operation: string, run: () => Promise<T>): Promise<T> {
  const started = startedAt();
  const attributes: Attributes = { [COMMENTS_ATTRIBUTES.hostOperation]: operation };
  return trace.getTracer(COMMENTS_SCOPE).startActiveSpan(COMMENTS_HOST_SPAN, { kind: SpanKind.INTERNAL, attributes }, async (span) => {
    let outcome: Attributes = { [COMMENTS_ATTRIBUTES.outcome]: "ok" };
    try {
      return await run();
    } catch (error) {
      const errorType = errorTypeOf(error);
      outcome = { [COMMENTS_ATTRIBUTES.outcome]: "error", [COMMENTS_ATTRIBUTES.errorType]: errorType };
      span.setStatus({ code: SpanStatusCode.ERROR, message: errorType });
      failureRecord(`A call of the host of the comments failed: ${errorType}`, { ...attributes, [COMMENTS_ATTRIBUTES.errorType]: errorType });
      throw error;
    } finally {
      span.setAttributes(outcome);
      span.end();
      recordDuration(COMMENTS_HOST_DURATION, started, { ...attributes, ...outcome });
    }
  });
}
