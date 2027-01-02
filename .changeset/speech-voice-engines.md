---
"@procedures/speech": patch
---

The voices Kokoro and Kitten for `speech.say`, through the program `sherpa-onnx-offline-tts` of the host.

- The host option `say.engine` is `piper` (the default), `kokoro` or `kitten`. The program runs out of process, one run for each sentence.
- `findVoiceEngine` finds the program and a whole voice. `SHERPA_TTS_EXE`, `SHERPA_ONNX_DIR` and `SHERPA_VOICE_DIR` change the search.
- The histogram `procedures.speech.say.delay` has the attribute `procedures.speech.say.engine`.
- `bench/voices.ts` compares the first sound and the real-time factor of the engines.

PATCH: a new option with a default that keeps the old behavior, before 1.0.0.
