---
"@procedures/speech": patch
---

A recording with no sound gives no text.

- The speech model can write words for silence, for example "Thank you.". `speech.transcribe` and `createSpeechRunner` now remove the segments when no sample is larger than 3 steps of 16 bits.
- The new optional field `noSpeech` of the output is `true` when the recording gave no segment.
- The counter `procedures.speech.segments.removed`, the span of the call and one log record give the number of removed segments.
- The rule reads WAV files with 16-bit samples. The words that the engine writes for noise stay.

PATCH: a repair and a new optional field, before 1.0.0.
