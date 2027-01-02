# @procedures/speech

[![npm](https://img.shields.io/npm/v/@procedures/speech?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/speech)

The text of a recording, as a transcript. Each segment has its speaker, its start and end in seconds, its text and a confidence from 0 to 1. The package also says a text aloud, with a voice engine of the host.

The package uses the speech engines of the host. It does not download a program, a model or a voice:

- `whisper-cli` of [whisper.cpp](https://github.com/ggml-org/whisper.cpp), the first engine.
- A model file of whisper.cpp, for example `ggml-base.en.bin`.
- `piper` of [Piper](https://github.com/OHF-Voice/piper1-gpl), the default voice engine, with a voice file. Only `speech.say` uses it.
- `sherpa-onnx-offline-tts` of [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx), for the voices Kokoro and Kitten.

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
| `speech.live.start` | It opens a live sound and gives its id. | It examines the paths of the engine and the model. |
| `speech.live.push` | It adds one chunk of sound: 16-bit PCM, mono, 16 kHz, as base64. | It changes the live sound in memory. |
| `speech.live.follow` | It streams the events of a live sound: a person speaks, the text of a sentence, the end. | It starts the engine for each sentence. |
| `speech.live.stop` | It ends a live sound. The last sentence still gets its text. | It changes the live sound in memory. |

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

## A live stream

A page sends the sound of a microphone in chunks, and reads the text of each sentence while the person talks:

```ts
const { id } = await client.call({ service: "speech", operation: "live.start" }, { model: "base.en" });

// For each chunk of the microphone. The answer names the chunk to send next
({ next } = await client.call({ service: "speech", operation: "live.push" }, { id, chunk: next, audio }));

for await (const event of client.stream({ service: "speech", operation: "live.follow" }, { id, after: 0 })) {
  if (event.type === "speech") voice.stop(); // the person talks again
  if (event.type === "text") show(event.text);
}
```

- A sentence ends at a pause of 600 ms, or after 28 seconds. The option `live.sentence` of the host changes the two numbers.
- The cut compares the loudness with the noise of the room. It does not know words, so a cough can give an event with an empty text.
- A chunk that the connection repeats is not kept two times. When a chunk is lost, send the chunk of `next` again.
- After a cut connection, follow again with `after` set to the last `seq`. No sentence is lost, because the engine starts again for it. Follow in less than two minutes: the host then drops an ended sound that gets no call.
- The engine loads its model for each sentence. Use a small model for a short wait.
- The histogram `procedures.speech.live.delay` has the time from the end of the pause to the text, in seconds.
- A sound with no new chunk ends after 60 seconds. A host has 16 open sounds at most. Each limit is an option of `live`.
- Each caller that has the id can add sound and read the text. Keep the id private, and expose the procedures only to people that can talk.
- The sound of a sentence is in a temporary file while the engine reads it. Then the procedure removes the file.

In a browser, `new AudioContext({ sampleRate: 16000 })` gives samples at the correct rate. The function `createSentenceCutter` of `@procedures/speech/parse` is the same cut, for a page that sends only the sentences.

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
const registry = createRegistry(createSpeechModule({ say: { voice: "en_US-joe-medium" } }));
const answer = await invokePath(["speech", "say"], { text: "The build is green. Two checks are open." }, { registry });

if (answer.kind === "stream") {
  for await (const { text, audio, seconds } of answer.items) play(Buffer.from(audio, "base64")); // one WAV file for each sentence
}
```

- One run of the engine says the full text. The sound of the first sentence comes while the engine makes the next one.
- The engine stops when the reader stops or the call aborts. Use this to mute the voice.
- The text goes to the standard input of Piper, so no list of processes shows it. `sherpa-onnx-offline-tts` takes the text only as an argument.
- The histogram `procedures.speech.say.delay` has the wait from the call to the first sound.
- `findVoiceEngine` tells if the host has the engine and a voice. It starts no program.

### Three voice engines

The host option `say.engine` chooses the engine: `piper` (the default), `kokoro` or `kitten`. A call cannot change it.

```ts
createSpeechModule({ say: { engine: "kokoro", voiceFolders: ["/opt/voices"], voice: "kokoro-int8-en-v0_19" } });
```

| Engine | License of the program | License of the voice | Download of the voice | Runs for a text | First sound | Real-time factor |
|---|---|---|---|---|---|---|
| Piper, `en_US-joe-medium` | GPL-3.0, out of process | CC0 for the model of late 2026 | 67 MB | 1 | not measured | not measured |
| Kokoro, `kokoro-int8-en-v0_19` | Apache-2.0, with a GPL part before 2.0.0 | Apache-2.0 | 103 MB | 1 for each sentence | not measured | not measured |
| Kitten, `kitten-nano-en-v0_8-int8` | Apache-2.0, with a GPL part before 2.0.0 | Apache-2.0 | 31 MB | 1 for each sentence | not measured | not measured |

- **The choice until the run: Piper.** It loads its voice one time for a text. The program of the other two loads the voice again for each sentence.
- **The first candidate for a better sound: Kokoro.** A person must compare the voices by ear, because no number tells how real a voice is.
- `bench/voices.ts` measures the last two columns. `notes/speech-voices-workflow.patch` has the workflow that runs it with the three engines and keeps the sounds.
- Use a voice only for the purpose that its license permits. The voices `lessac` of Piper are for research only.
- The older copies of `en_US-joe-medium` come from a `lessac` voice. Read the model card of your copy.
- Versions of `sherpa-onnx` before 2.0.0 hold espeak-ng, which has the GPL. Version 2.0.0 and later need the file `lexicon.txt` in the folder of the voice.

## The search

| What | The order of the search |
|---|---|
| The engine | The host option `executable`, `WHISPER_CLI_EXE`, the folder of `WHISPER_CPP_DIR`, the install paths, the `PATH` |
| The model | The input `modelFile`, else the name of `model` (default `base`) in the folder of `WHISPER_MODEL_DIR`, the host option `modelFolders`, then `models` next to the engine and one folder up |
| The voice engine | The host option `say.executable`, `PIPER_EXE`, the folder of `PIPER_DIR`, the install paths, the `PATH` |
| The voice | The input `voiceFile`, else the name of `voice` (default: the host option `say.voice`) in the folder of `PIPER_VOICE_DIR`, then the host option `say.voiceFolders` |
| The program of Kokoro and Kitten | The host option `say.executable`, `SHERPA_TTS_EXE`, the folder of `SHERPA_ONNX_DIR`, the install paths, the `PATH` |
| A voice of Kokoro or Kitten | As the voice of Piper, with the folder of `SHERPA_VOICE_DIR`. The voice is a folder with its name |

A program of Linux for the settings of a mouse is also named `piper`. Set `PIPER_EXE` on a host that has it.

A host can do the search with no run. `findSpeechEngine` starts no program:

```ts
import { findSpeechEngine } from "@procedures/speech";

const engine = findSpeechEngine("base.en", { modelFolders: ["/opt/whisper/models"] });
engine; // { program: "/usr/local/bin/whisper-cli", model: "/opt/whisper/models/ggml-base.en.bin" }, or undefined
```

The result is `undefined` when the engine or the model is not on the host. A run with the same options starts the same two files.
