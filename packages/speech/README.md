# @procedures/speech

[![npm](https://img.shields.io/npm/v/@procedures/speech?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/speech)

The text of a recording, as a transcript. Each segment has its speaker, its start and end in seconds, its text and a confidence from 0 to 1. The package also says a text aloud, with a voice engine of the host.

The package uses the speech engines of the host. It does not download a program, a model or a voice:

- `whisper-cli` of [whisper.cpp](https://github.com/ggml-org/whisper.cpp), the first engine.
- A model file of whisper.cpp, for example `ggml-base.en.bin`.
- `piper` of [Piper](https://github.com/OHF-Voice/piper1-gpl), the first voice engine, with a voice file. Only `speech.say` uses it.

Each engine starts as argv through the procedures `shell.run` and `shell.stream` of `@procedures/shell`. No shell starts.

The license of Piper is the GPL, and each voice has a license of its own. The package starts the engine as a separate program and holds no part of it.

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
| `speech.say` | It says a text, and streams the sound of each sentence as a WAV file. | It reads the voice file. It writes the sounds to a temporary folder, and removes the folder. |

```ts
import { createRegistry, invokePath } from "@procedures/client";
import { createSpeechModule } from "@procedures/speech";

const registry = createRegistry(createSpeechModule({ modelFolders: ["/opt/whisper/models"] }));
await invokePath(["speech", "transcribe"], { file: "call-ana.wav", speaker: "Ana", model: "base.en" }, { registry });
```

## A recording with no speech

A speech model can write words for a recording with no sound, for example "Thank you.". The procedure removes that text:

- When no sample of the recording is larger than 3 steps of 16 bits (81 dB below full scale), the output has no segment.
- The output of a call with no segment has `noSpeech: true` and an empty `text`. A page can then tell the person that it heard no speech.
- The rule reads WAV files with 16-bit samples. For each other file, the text of the engine stays.
- The rule has no list of phrases. A person who says "Thank you." gets these words.

The rule does not remove the words that the engine writes for noise, for example of a fan. The level of the audio does not tell noise from speech.

The counter `procedures.speech.segments.removed` gives the number of removed segments. The attribute `procedures.speech.removal.reason` names the rule. The span of the call and one log record have the same values, and no text. The attribute `procedures.speech.silence.check` of the span is `silent`, `sound` or `unread`.

`bench/record.ts` makes recordings with no speech from seeds. With an engine and a model, it writes what the engine gives for each one.

## One track for each speaker

A call can record one track for each person. Transcribe each track with its `speaker`, then merge the tracks by time:

```ts
import { mergeTracks, transcriptText } from "@procedures/speech/parse";

const call = mergeTracks([ana, bo]);
transcriptText(call); // "Ana: Hello, can you hear me?\nBo: Yes."
```

Each track must start at the same time. The entry `@procedures/speech/parse` starts no process, so a browser can use it.

## A text aloud

Install Piper with `pip install piper-tts`. Put the two files of a voice in the folder of `PIPER_VOICE_DIR`: `<name>.onnx` and `<name>.onnx.json`.

```ts
const registry = createRegistry(createSpeechModule({ say: { voice: "en_US-lessac-medium" } }));
const answer = await invokePath(["speech", "say"], { text: "The build is green. Two checks are open." }, { registry });

if (answer.kind === "stream") {
  for await (const { text, audio, seconds } of answer.items) play(Buffer.from(audio, "base64")); // one WAV file for each sentence
}
```

- One run of the engine says the full text. The sound of the first sentence comes while the engine makes the next one.
- The engine stops when the reader stops or the call aborts. Use this to mute the voice.
- The text goes to the standard input of the engine, so no list of processes shows it.
- The histogram `procedures.speech.say.delay` has the wait from the call to the first sound.
- `findVoiceEngine` tells if the host has the engine and a voice. It starts no program.

## A spoken talk

The entry `@procedures/speech/talk` connects the parts of a talk. A person says a sentence, and a voice says the answer while the rest of it arrives:

```ts
import { runTalk } from "@procedures/speech/talk";

await runTalk({
  heard, // the events of the person: "speech", "text", "failed" and "end"
  startedAt, // the time of the first sample of the microphone, from performance.now()
  answer: (text, signal) => session.ask(text, signal), // the answer, in parts
  say: (sentence, signal) => voice(sentence, signal), // the sounds of speech.say for one sentence
  player, // play, pause and resume
  onTurn: ({ asked, answer, said, end }) => thread.add({ asked, answer, said, end }),
});
```

- The voice says the first sentence of an answer before the answer is complete. The next sound is ready while one plays.
- The voice pauses when a person starts to speak. It goes on when the sound had no words, for example a cough.
- Each `speech` event gets one `text` or `failed` event later. The voice stays quiet until the last one of them has its result.
- A new sentence stops the answer and its voice, and starts the next turn. The signal of the old turn aborts.
- `onTurn` gets the text of each turn, and `said` has the sentences that the person heard to their end.
- A failed turn does not end the talk. Its `error` has the cause, and the telemetry has only the type of the error.
- The histogram `procedures.speech.talk.delay` has the wait from the end of a sentence to the first sound of its answer.
- The histogram `procedures.speech.talk.duration` has each turn with its end, so it gives the rate of the failed turns.
- Each turn is one span with the name `speech.talk.turn`. No text of the talk goes into the telemetry.

`say` gets one sentence at a time. Each call of `speech.say` loads the voice model again, and this time is a part of the wait for each sentence. An engine that keeps its model loaded gives a shorter wait.

The entry starts no process, so a browser can use it. In a browser, get the microphone with `echoCancellation: true`. Without it, the voice hears its own sound and stops.

## Three voices, compared by ear

`bench/voices.ts` in the repository compares three voices or more on one host. Each voice says the same five sentences:

```sh
node packages/speech/bench/voices.ts --voices packages/speech/bench/voices.sample.json --out voices-out
```

- `voices.html` is a page for the ear. The order of the voices changes, and the names come only after a pick for each sentence.
- `voices.json` has the licenses of each voice, and the two measured times: the wait, and the time for one second of sound.
- A voice with no license cannot start. Examine the page of its `source` before a choice, because a license can change.
- The sample list has Piper, and Kokoro and Pocket TTS in the program of [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx). Write the paths of your host into a copy.

`speech.say` uses Piper. A different choice needs an adapter of its own.

## The search

| What | The order of the search |
|---|---|
| The engine | The host option `executable`, `WHISPER_CLI_EXE`, the folder of `WHISPER_CPP_DIR`, the install paths, the `PATH` |
| The model | The input `modelFile`, else the name of `model` (default `base`) in the folder of `WHISPER_MODEL_DIR`, the host option `modelFolders`, then `models` next to the engine and one folder up |
| The voice engine | The host option `say.executable`, `PIPER_EXE`, the folder of `PIPER_DIR`, the install paths, the `PATH` |
| The voice | The input `voiceFile`, else the name of `voice` (default: the host option `say.voice`) in the folder of `PIPER_VOICE_DIR`, then the host option `say.voiceFolders` |

A program of Linux for the settings of a mouse is also named `piper`. Set `PIPER_EXE` on a host that has it.

A host can do the search with no run. `findSpeechEngine` starts no program:

```ts
import { findSpeechEngine } from "@procedures/speech";

const engine = findSpeechEngine("base.en", { modelFolders: ["/opt/whisper/models"] });
engine; // { program: "/usr/local/bin/whisper-cli", model: "/opt/whisper/models/ggml-base.en.bin" }, or undefined
```

The result is `undefined` when the engine or the model is not on the host. A run with the same options starts the same two files.
