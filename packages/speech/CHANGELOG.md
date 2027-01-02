# @procedures/speech

## 0.77.2

### Patch Changes

- 8222ce9: `@procedures/speech` says a text with a local voice engine, and `@procedures/shell` gives a stream the input of its program.
  
  - **`speech.say`** streams the sound of each sentence as a WAV file, while the engine makes the next one. The first engine is Piper, as a program of its own.
  - The engine stops when the reader stops or the call aborts, so a person can mute the voice.
  - The text goes only to the standard input of the engine. The package puts it in no argument, span, metric or log record.
  - `findVoiceEngine()` tells if the host has the engine and a voice. The histogram `procedures.speech.say.delay` has the wait for the first sound.
  - **`shell.stream`** takes `stdin`, as `shell.run` does.
  - **`defineCliTool()`** has `stream()`: the lines of a command while it runs, with the span, the metric and the log record of each other command.
  
  PATCH: new exports and optional inputs, before 1.0.0. Each call of today operates as before. The type `CliTool` is the same: `defineCliTool()` gives the new type `StreamingCliTool`, which extends it.
- Updated dependencies [7ba2059]
- Updated dependencies [cfec49f]
- Updated dependencies [57bdf50]
- Updated dependencies [a3cf3ce]
- Updated dependencies [cfec49f]
- Updated dependencies [8222ce9]
- Updated dependencies [cfec49f]
  - @procedures/client@0.77.7
  - @procedures/shell@0.79.0

## 0.77.1

### Patch Changes

- 0403197: A stopped command is no answer. These packages read the exit code 1 or the output of a program as an answer, for example "no such process". A program that a time limit, an abort or a signal stopped has the exit code 1 too, so the caller got a wrong answer. Now the procedure throws an error that names the cause. `pnpm.outdated` gives `success: false` with the cause.
- Updated dependencies
- Updated dependencies [0403197]
  - @procedures/client@0.77.2
  - @procedures/shell@0.78.0

## 0.77.0

### Patch Changes

- Updated dependencies [ffefde2]
- Updated dependencies [06c78a4]
  - @procedures/shell@0.77.0
  - @procedures/client@0.77.0

## 0.76.6

### Patch Changes

- @procedures/client@0.76.6
  - @procedures/shell@0.76.6

## 0.76.5

### Patch Changes

- 5a84abf: The range of each package of this repository in `dependencies` is a caret range (`^`), and not one exact version. An app that installs two packages of this repository can then get one copy of a shared package.
  
  `lib.new` gives a new package the caret range too, and `lib.audit` tells the correct link for each kind of dependency.
  
  A replacement text comes from a function, so a value with a pattern such as `$&` stays as it is.
- Updated dependencies [5a84abf]
- Updated dependencies [d00f877]
- Updated dependencies [539495b]
  - @procedures/shell@0.76.5
  - @procedures/client@0.76.5

## 0.76.4

### Patch Changes

- Updated dependencies [4bf7336]
- Updated dependencies [4bf7336]
- Updated dependencies [4bf7336]
  - @procedures/shell@0.76.4
  - @procedures/client@0.76.4

## 0.76.3

### Patch Changes

- Updated dependencies [105a502]
- Updated dependencies [105a502]
  - @procedures/client@0.76.3
  - @procedures/shell@0.76.3

## 0.76.2

### Patch Changes

- @procedures/client@0.76.2
  - @procedures/shell@0.76.2

## 0.76.1

### Patch Changes

- @procedures/client@0.76.1
  - @procedures/shell@0.76.1

## 0.76.0

### Patch Changes

- Updated dependencies [410ed5c]
- Updated dependencies [b111fc9]
- Updated dependencies [b111fc9]
- Updated dependencies [75d75e7]
  - @procedures/client@0.76.0
  - @procedures/shell@0.76.0

## 0.75.1

### Patch Changes

- @procedures/shell@0.75.1
  - @procedures/client@0.75.1

## 0.75.0

### Patch Changes

- a631fca: The function `findSpeechEngine(model, options)` gives the path of `whisper-cli` and the path of the model file, or `undefined`. It starts no program. It uses the same search as `createSpeechRunner`, so a host can tell that it has a speech engine without a dry run. It gives `undefined` when `executable` or `WHISPER_CLI_EXE` names a file that is not there.
  
  The function `findModel` gives the path of a model file, or `undefined`. A PATCH, as the rule for 0.x gives for a new export.
- Updated dependencies [a631fca]
- Updated dependencies [7dae95b]
- Updated dependencies [7dae95b]
- Updated dependencies [a631fca]
- Updated dependencies [401947d]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [05a2b6a]
- Updated dependencies [a631fca]
- Updated dependencies [ca69b03]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
  - @procedures/client@0.75.0
  - @procedures/shell@0.75.0

## 0.74.1

### Patch Changes

- Updated dependencies [17acd86]
  - @procedures/shell@0.74.1
  - @procedures/client@0.74.1

## 0.74.0

### Patch Changes

- Updated dependencies [333fc00]
- Updated dependencies [20898a9]
- Updated dependencies [20898a9]
- Updated dependencies [4395c07]
- Updated dependencies [f6887c1]
- Updated dependencies [20898a9]
- Updated dependencies [4395c07]
- Updated dependencies [4395c07]
- Updated dependencies [20898a9]
- Updated dependencies [c8c697b]
- Updated dependencies [20898a9]
- Updated dependencies [613eae8]
- Updated dependencies [333fc00]
- Updated dependencies [018ab2b]
- Updated dependencies [9d401f4]
- Updated dependencies [20898a9]
- Updated dependencies [37bdbf0]
- Updated dependencies [e3af251]
- Updated dependencies [9b66de8]
- Updated dependencies [20898a9]
- Updated dependencies [d420311]
  - @procedures/client@0.74.0
  - @procedures/shell@0.74.0

## 0.73.0

### Patch Changes

- @procedures/client@0.73.0
  - @procedures/shell@0.73.0

## 0.72.0

### Patch Changes

- Updated dependencies [6ec35b3]
- Updated dependencies [52ceba6]
  - @procedures/shell@0.72.0
  - @procedures/client@0.72.0

## 0.71.5

### Patch Changes

- @procedures/client@0.71.5
  - @procedures/shell@0.71.5

## 0.71.4

### Patch Changes

- @procedures/client@0.71.4
  - @procedures/shell@0.71.4

## 0.71.3

### Patch Changes

- @procedures/client@0.71.3
  - @procedures/shell@0.71.3

## 0.71.2

### Patch Changes

- @procedures/client@0.71.2
  - @procedures/shell@0.71.2

## 0.71.1

### Patch Changes

- @procedures/client@0.71.1
  - @procedures/shell@0.71.1

## 0.71.0

### Patch Changes

- 9cfa8af: The new package `@procedures/speech` gives the text of a recording with a local speech engine. The first engine is `whisper-cli` of whisper.cpp. The procedure `speech.transcribe` starts the engine as argv through `shell.run`, with no shell. It gives a transcript as data: each segment has its speaker, its start and end in seconds, its text and a confidence from 0 to 1. The confidence is the mean probability of the word tokens of the segment.
  
  The entry `@procedures/speech/parse` has the pure parts for a browser: the parser of the full JSON output of whisper.cpp (`parseWhisperJson`), the merge of one track for each speaker by time (`mergeTracks`) and the text of a transcript (`transcriptText`). The search finds the engine (`WHISPER_CLI_EXE`, `WHISPER_CPP_DIR`, the install paths, the `PATH`) and the model files (`WHISPER_MODEL_DIR`, the folders of the host, the `models` folders next to the engine).
  
  The search for the program of a local engine moved from `@procedures/ocr` to `@procedures/shell/cli`: `findProgram`, `requireProgram`, `programCandidates`, `programFilesFolders`, `programNotFound`, `HOMEBREW_FOLDERS` and the error `ProgramMissingError`. `@procedures/ocr` gives the same names as before, and `OcrToolMissingError` now extends `ProgramMissingError`.
- Updated dependencies [0c2d58a]
- Updated dependencies [51b59ce]
- Updated dependencies [9cfa8af]
  - @procedures/client@0.71.0
  - @procedures/shell@0.71.0
