/**
 * The telemetry of the text that this package removes. The span of the call and the span of the
 * engine come from `@procedures/client` and `@procedures/shell`. The names here hold no text of a
 * recording, no path and no speaker.
 */

import { context, logs, metrics, SeverityNumber, trace, type Counter, type MeterProvider } from "@opentelemetry/api";

/** The name of the meter and the logger. */
export const SPEECH_SCOPE = "@procedures/speech";

/** The name of the counter, of the span attribute and of the log record of the segments that a rule removed. */
export const SEGMENTS_REMOVED = "procedures.speech.segments.removed";

/** The attribute with the rule that removed the segments. */
export const REMOVAL_REASON = "procedures.speech.removal.reason";

/** The rules that remove a segment. `silence`: the recording has no sound. */
export type RemovalReason = "silence";

/** The attribute of the span of the call with the answer of the rule for silence. */
export const SILENCE_CHECK = "procedures.speech.silence.check";

/**
 * This function records the answer of the rule for silence on the active span. `unread` tells that
 * the rule did not read the recording, so the text of the engine stayed with no check.
 */
export function silenceChecked(silent: boolean | undefined): void {
  trace.getActiveSpan()?.setAttribute(SILENCE_CHECK, silent === undefined ? "unread" : silent ? "silent" : "sound");
}

/** The counter of each meter provider. A test or a host can replace the global provider. */
const counters = new WeakMap<MeterProvider, Counter>();

/**
 * This function records the segments that a rule removed: a counter, two attributes of the active
 * span, and one log record with the trace link. A wrong removal thus shows, with no text in it.
 */
export function segmentsRemoved(count: number, reason: RemovalReason): void {
  const provider = metrics.getMeterProvider();
  let counter = counters.get(provider);
  if (counter === undefined) {
    counter = provider.getMeter(SPEECH_SCOPE).createCounter(SEGMENTS_REMOVED, {
      unit: "{segment}",
      description: "The segments that the engine wrote and a rule removed, by the rule.",
    });
    counters.set(provider, counter);
  }
  counter.add(count, { [REMOVAL_REASON]: reason });
  const attributes = { [SEGMENTS_REMOVED]: count, [REMOVAL_REASON]: reason };
  trace.getActiveSpan()?.setAttributes(attributes);
  logs.getLogger(SPEECH_SCOPE).emit({
    eventName: SEGMENTS_REMOVED,
    severityNumber: SeverityNumber.INFO,
    severityText: "INFO",
    body: "The recording has no sound, so the text of the engine was removed.",
    attributes,
    context: context.active(),
  });
}
