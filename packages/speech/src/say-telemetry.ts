/**
 * The telemetry of an answer aloud. The spans of the call and of the engine come from `@procedures/client` and
 * `@procedures/shell`. This package puts no text and no name of a voice into it. The error of a
 * failed run has the last lines of the engine, as the error of each other command.
 */

import { metrics } from "@opentelemetry/api";
import { SPEECH_SCOPE } from "./telemetry.js";
import type { VoiceEngineName } from "./voices.js";

/** The name of the histogram of the wait of a person: from the call to the first sound, in seconds. */
export const SAY_DELAY = "procedures.speech.say.delay";

/** The attribute with the engine of the host: `piper`, `kokoro` or `kitten`. */
export const SAY_ENGINE = "procedures.speech.say.engine";

/** This function records the wait for the first sound of a text. */
export function firstSound(seconds: number, engine: VoiceEngineName): void {
  metrics
    .getMeter(SPEECH_SCOPE)
    .createHistogram(SAY_DELAY, {
      unit: "s",
      description: "The time from the call to the first sound of a text.",
      advice: { explicitBucketBoundaries: [0.1, 0.25, 0.5, 0.75, 1, 1.5, 2, 3, 5, 10, 30, 60] },
    })
    .record(seconds, { [SAY_ENGINE]: engine });
}
