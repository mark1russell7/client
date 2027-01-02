/**
 * The telemetry of a spoken talk: one span and one duration for each turn, the wait for the first sound, and one log record for a turn that
 * failed. The calls of the answer and of the voice are in the trace of the turn. No text of the person and no text of the
 * answer goes into it. The record of a failed turn has the message of the error.
 */

import { context, logs, metrics, SeverityNumber, SpanStatusCode, trace } from "@opentelemetry/api";
import { SPEECH_SCOPE } from "./telemetry.js";

/** The name of the span of one turn. */
export const TALK_TURN = "speech.talk.turn";

/** The name of the histogram of the wait of a person: from the end of a sentence to the first sound of its answer, in seconds. */
export const TALK_DELAY = "procedures.speech.talk.delay";

/** The name of the histogram of the duration of a turn, in seconds. Each turn is in it, also a turn that failed before its first sound. */
export const TALK_DURATION = "procedures.speech.talk.duration";

/** The attribute with the end of a turn: `done`, `stopped` or `failed`. */
export const TALK_END = "procedures.speech.talk.end";

/** The name of the log record of a turn that failed. */
export const TALK_FAILED = "procedures.speech.talk.failed";

/** The facts of a turn while it runs. */
export interface TurnFacts {
  readonly asked: string;
  answer: string;
  readonly said: readonly string[];
  end: "done" | "stopped" | "failed";
  waitSeconds: number | undefined;
  error?: unknown;
}

/** The bounds of the two histograms, in seconds. */
const advice = { explicitBucketBoundaries: [0.1, 0.25, 0.5, 0.75, 1, 1.5, 2, 3, 5, 10, 30, 60] };

/** This function gives the type of an error for an attribute. */
const typeOf = (error: unknown): string => (error instanceof Error ? error.name : typeof error);

/** This function runs a turn in its span, and records the end and the wait of the turn. */
export function inTurnSpan(facts: TurnFacts, run: () => Promise<void>): Promise<void> {
  return trace.getTracer(SPEECH_SCOPE).startActiveSpan(TALK_TURN, async (span) => {
    const start = performance.now();
    try {
      await run();
    } finally {
      span.setAttributes({ [TALK_END]: facts.end, "procedures.speech.talk.sentences": facts.said.length });
      if (facts.end === "failed") {
        span.setAttribute("error.type", typeOf(facts.error));
        span.setStatus({ code: SpanStatusCode.ERROR });
        // A browser has no context manager by default, so the record names its span here
        logs.getLogger(SPEECH_SCOPE).emit({
          eventName: TALK_FAILED,
          severityNumber: SeverityNumber.ERROR,
          severityText: "ERROR",
          body: "A turn of a spoken talk failed.",
          attributes: { "exception.type": typeOf(facts.error), "exception.message": facts.error instanceof Error ? facts.error.message : String(facts.error) },
          context: trace.setSpan(context.active(), span),
        });
      }
      const meter = metrics.getMeter(SPEECH_SCOPE);
      const attributes = { [TALK_END]: facts.end };
      meter.createHistogram(TALK_DURATION, { unit: "s", description: "The duration of a turn of a spoken talk.", advice }).record((performance.now() - start) / 1_000, attributes);
      if (facts.waitSeconds !== undefined) {
        meter.createHistogram(TALK_DELAY, { unit: "s", description: "The time from the end of a sentence to the first sound of its answer.", advice }).record(facts.waitSeconds, attributes);
      }
      span.end();
    }
  });
}
