---
"@procedures/speech": patch
---

The function `findSpeechEngine(model, options)` gives the path of `whisper-cli` and the path of the model file, or `undefined`. It starts no program. It uses the same search as `createSpeechRunner`, so a host can tell that it has a speech engine without a dry run. It gives `undefined` when `executable` or `WHISPER_CLI_EXE` names a file that is not there.

The function `findModel` gives the path of a model file, or `undefined`. A PATCH, as the rule for 0.x gives for a new export.
