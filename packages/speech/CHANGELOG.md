# @procedures/speech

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
