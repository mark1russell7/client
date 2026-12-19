/**
 * The telemetry of the follow, with the API of OpenTelemetry. The host registers the providers, for example with
 * `@mark1russell7/otel-ts`. With no provider, the API does nothing.
 *
 * - Each step of a follow is one span `eventlog.follow` of kind INTERNAL. Its parent is the active span, for example
 *   the span of the procedure of the host. The SQLite statements of the read are its children.
 * - Each step is one point of the histogram `procedures.eventlog.follow.duration`, in seconds, with the outcome:
 *   `events`, `reset` or `error`. The count of the points with `reset` gives the resets.
 * - A failed step is a log record of severity ERROR in the context of its span, so the record has the trace link.
 * - No span, point or record holds a subject, an actor, a workspace, a cursor or the data of an event.
 */

import { context, logs, metrics, SeverityNumber, SpanKind, SpanStatusCode, trace, type Histogram, type MeterProvider } from "@opentelemetry/api";
import type { FollowStep } from "./follow.js";

/** The name of the tracer, the meter and the logger of the package. */
export const EVENTLOG_SCOPE = "@procedures/eventlog";

/** The name of the span of one step of a follow. */
export const FOLLOW_SPAN = "eventlog.follow";

/** The name of the histogram of the durations of the steps of a follow. */
export const FOLLOW_DURATION = "procedures.eventlog.follow.duration";

/** The event name of the log record of a failed step. */
export const FOLLOW_FAILURE_EVENT = "procedures.eventlog.follow.failure";

/** The names of the attributes. `error.type` is a name of the semantic conventions. */
export const EVENTLOG_ATTRIBUTES = {
  /** The outcome of a step: `events`, `reset` or `error`. */
  outcome: "procedures.eventlog.outcome",
  /** The count of the events of a step. Only the span has it. */
  events: "procedures.eventlog.events",
  /** It is true when the step read each event up to the head. Only the span has it. */
  caughtUp: "procedures.eventlog.caught_up",
  /** The class of the failure. */
  errorType: "error.type",
} as const;

/** The histogram of each meter provider. A new global provider gets a new histogram. */
const histograms = new WeakMap<MeterProvider, Histogram>();

/** This function gives the histogram of the durations, on the meter of the global provider. */
function durationHistogram(): Histogram {
  const provider = metrics.getMeterProvider();
  let histogram = histograms.get(provider);
  if (histogram === undefined) {
    histogram = provider.getMeter(EVENTLOG_SCOPE).createHistogram(FOLLOW_DURATION, { unit: "s", description: "The duration of one step of a follow of the event log." });
    histograms.set(provider, histogram);
  }
  return histogram;
}

/** This function gives the class of a thrown value, with no text of the error. */
function errorType(error: unknown): string {
  return error instanceof Error ? error.name : typeof error;
}

/** This function starts one step of a follow in its span, and records its duration and its outcome. */
export function observeFollow(step: () => FollowStep): FollowStep {
  const started = performance.now();
  return trace.getTracer(EVENTLOG_SCOPE).startActiveSpan(FOLLOW_SPAN, { kind: SpanKind.INTERNAL }, (span) => {
    try {
      const result = step();
      span.setAttribute(EVENTLOG_ATTRIBUTES.outcome, result.kind);
      if (result.kind === "events") {
        span.setAttribute(EVENTLOG_ATTRIBUTES.events, result.events.length);
        span.setAttribute(EVENTLOG_ATTRIBUTES.caughtUp, result.caughtUp);
      }
      durationHistogram().record((performance.now() - started) / 1000, { [EVENTLOG_ATTRIBUTES.outcome]: result.kind });
      return result;
    } catch (error) {
      const type = errorType(error);
      span.setAttributes({ [EVENTLOG_ATTRIBUTES.outcome]: "error", [EVENTLOG_ATTRIBUTES.errorType]: type });
      span.setStatus({ code: SpanStatusCode.ERROR });
      durationHistogram().record((performance.now() - started) / 1000, { [EVENTLOG_ATTRIBUTES.outcome]: "error", [EVENTLOG_ATTRIBUTES.errorType]: type });
      logs.getLogger(EVENTLOG_SCOPE).emit({
        eventName: FOLLOW_FAILURE_EVENT,
        severityNumber: SeverityNumber.ERROR,
        severityText: "ERROR",
        body: "A step of a follow of the event log failed.",
        attributes: { [EVENTLOG_ATTRIBUTES.errorType]: type },
        context: context.active(),
      });
      throw error;
    } finally {
      span.end();
    }
  });
}
