/**
 * The telemetry of the hand-written procedures of a word index: a span and a duration point for each call, and a log record for
 * each failure.
 *
 * - The spans, the metrics and the logs go through `@opentelemetry/api`. The host registers the providers, for example
 *   with `@mark1russell7/otel-ts`. With no provider, each call is a no-op.
 * - The attributes hold counts only. An id, a group, a text and the words of a search are data of the caller, so no signal has them.
 */

import { createProcedureTelemetry, type ProcedureTelemetry } from "@procedures/client/observed";

/** The name of the tracer, the meter and the logger of the package. */
export const TEXT_SCOPE = "@procedures/text";

/** The histogram of the duration of each call of a word index, in seconds. */
export const WORD_INDEX_DURATION_METRIC = "procedures.text.word_index.duration";

/** The name of the event of the log record of a failure. */
export const WORD_INDEX_FAILURE_EVENT = "procedures.text.word_index.failure";

/** The attributes of the span of a call. A span has only the counts that its procedure knows. */
export const WORD_INDEX_ATTRIBUTES = {
  /** The documents of the index after the call. */
  documents: "procedures.text.word_index.documents",
  /** The documents that the call put into the index, or removed from it. */
  changed: "procedures.text.word_index.changed",
  /** The documents that a search read. */
  searched: "procedures.text.word_index.searched",
  /** The documents that agree with a search. */
  found: "procedures.text.word_index.found",
} as const;

const telemetry: ProcedureTelemetry = createProcedureTelemetry({
  scope: TEXT_SCOPE,
  durationMetric: WORD_INDEX_DURATION_METRIC,
  durationDescription: "The duration of a call of a word index. The count gives the rate, and the points with error.type give the errors.",
  failureEvent: WORD_INDEX_FAILURE_EVENT,
  failureBody: (method, type) => `${method} failed: ${type}`,
  attributes: { "rpc.system.name": "procedures" },
});

/** This function runs the handler of a procedure of a word index in an active span, with a duration point and a log record for a failure. */
export const observed: ProcedureTelemetry["observed"] = telemetry.observed;
