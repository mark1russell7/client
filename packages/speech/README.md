# @procedures/speech

[![npm](https://img.shields.io/npm/v/@procedures/speech?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/speech)

The text of a recording, as a transcript. Each segment has its speaker, its start and end in seconds, its text and a confidence from 0 to 1.

The package uses the speech engine of the host. It does not download a program or a model:

- `whisper-cli` of [whisper.cpp](https://github.com/ggml-org/whisper.cpp), the first engine.
- A model file of whisper.cpp, for example `ggml-base.en.bin`.

The engine starts as argv through the procedure `shell.run` of `@procedures/shell`. No shell starts.

## Install

```sh
pnpm add @procedures/speech
```

Install the engine and a model:

| Host | Engine |
|---|---|
| macOS | `brew install whisper-cpp` |
| Linux | Build whisper.cpp, and put `whisper-cli` on the `PATH` |
| Windows | A release of whisper.cpp, with `WHISPER_CPP_DIR` set to the folder of `whisper-cli.exe` |

Get a model with `models/download-ggml-model.sh base.en` of whisper.cpp. Put it in the folder of `WHISPER_MODEL_DIR`, or in `models` next to the engine.

A build of whisper.cpp without ffmpeg reads only WAV files at 16 kHz. Convert other files first, for example `ffmpeg -i in.mp3 -ar 16000 -ac 1 out.wav`.

## The procedures

| Procedure | What it does | Effects |
|---|---|---|
| `speech.transcribe` | It gives the transcript of an audio file. The input `speaker` gives the label of each segment. | It reads the audio file and the model. It writes the output of the engine to a temporary folder, and removes the folder. |

```ts
import { createRegistry, invokePath } from "@procedures/client";
import { createSpeechModule } from "@procedures/speech";

const registry = createRegistry(createSpeechModule({ modelFolders: ["/opt/whisper/models"] }));
await invokePath(["speech", "transcribe"], { file: "call-ana.wav", speaker: "Ana", model: "base.en" }, { registry });
```

## One track for each speaker

A call can record one track for each person. Transcribe each track with its `speaker`, then merge the tracks by time:

```ts
import { mergeTracks, transcriptText } from "@procedures/speech/parse";

const call = mergeTracks([ana, bo]);
transcriptText(call); // "Ana: Hello, can you hear me?\nBo: Yes."
```

Each track must start at the same time. The entry `@procedures/speech/parse` starts no process, so a browser can use it.

## The search

| What | The order of the search |
|---|---|
| The engine | The host option `executable`, `WHISPER_CLI_EXE`, the folder of `WHISPER_CPP_DIR`, the install paths, the `PATH` |
| The model | The input `modelFile`, else the name of `model` (default `base`) in the folder of `WHISPER_MODEL_DIR`, the host option `modelFolders`, then `models` next to the engine and one folder up |

A host can do the search with no run. `findSpeechEngine` starts no program:

```ts
import { findSpeechEngine } from "@procedures/speech";

const engine = findSpeechEngine("base.en", { modelFolders: ["/opt/whisper/models"] });
engine; // { program: "/usr/local/bin/whisper-cli", model: "/opt/whisper/models/ggml-base.en.bin" }, or undefined
```

The result is `undefined` when the engine or the model is not on the host. A run with the same options starts the same two files.
