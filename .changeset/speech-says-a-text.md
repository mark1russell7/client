---
"@procedures/speech": patch
"@procedures/shell": patch
---

`@procedures/speech` says a text with a local voice engine, and `@procedures/shell` gives a stream the input of its program.

- **`speech.say`** streams the sound of each sentence as a WAV file, while the engine makes the next one. The first engine is Piper, as a program of its own.
- The engine stops when the reader stops or the call aborts, so a person can mute the voice.
- The text goes only to the standard input of the engine. The package puts it in no argument, span, metric or log record.
- `findVoiceEngine()` tells if the host has the engine and a voice. The histogram `procedures.speech.say.delay` has the wait for the first sound.
- **`shell.stream`** takes `stdin`, as `shell.run` does.
- **`defineCliTool()`** has `stream()`: the lines of a command while it runs, with the span, the metric and the log record of each other command.

PATCH: new exports and optional inputs, before 1.0.0. Each call of today operates as before. The type `CliTool` is the same: `defineCliTool()` gives the new type `StreamingCliTool`, which extends it.
