/**
 * The telemetry of a live sound. The spans of the calls and of the engine come from `@procedures/client` and
 * `@procedures/shell`. No text, no speaker and no id of a sound goes into it.
 */

import { logs, metrics, SeverityNumber } from "@opentelemetry/api";
import { SPEECH_SCOPE } from "./telemetry.js";

/** The name of the histogram of the wait of a person: from the end of a sentence to its text, in seconds. */
export const LIVE_DELAY = "procedures.speech.live.delay";

/** The attribute with the result of a sentence: `text`, `empty` or `failed`. */
export const LIVE_OUTCOME = "procedures.speech.live.outcome";

/** The name of the log record of a sentence with no text because the engine failed. */
export const LIVE_FAILED = "procedures.speech.live.failed";

/** This function records the wait for the result of one sentence. */
export function sentenceDone(seconds: number, outcome: "text" | "empty" | "failed"): void {
  metrics
    .getMeter(SPEECH_SCOPE)
    .createHistogram(LIVE_DELAY, {
      unit: "s",
      description: "The time from the end of a sentence to its text.",
      advice: { explicitBucketBoundaries: [0.1, 0.25, 0.5, 0.75, 1, 1.5, 2, 3, 5, 10, 30, 60] },
    })
    .record(seconds, { [LIVE_OUTCOME]: outcome });
}

/** This function records a sentence whose engine failed. The record is in the trace of the call that follows the sound. */
export function sentenceFailed(errorType: string): void {
  logs.getLogger(SPEECH_SCOPE).emit({
    eventName: LIVE_FAILED,
    severityNumber: SeverityNumber.ERROR,
    severityText: "ERROR",
    body: "The speech engine gave no text for a sentence of a live sound.",
    attributes: { "error.type": errorType },
  });
}
