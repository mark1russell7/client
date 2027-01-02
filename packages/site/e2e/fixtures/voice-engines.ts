/// <reference types="node" />
/**
 * Made-up speech programs and a made-up microphone for the demo of `@procedures/talk`. The programs have the arguments of
 * whisper.cpp and sherpa-onnx. No test needs a real engine, a model or the voice of a person.
 */

import { chmodSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** This function gives the bytes of a WAV file with one channel, from samples between -1 and 1. */
function wavOf(samples: Float32Array, rate: number): Buffer {
  const file = Buffer.alloc(44 + samples.length * 2);
  file.write("RIFF", 0, "latin1");
  file.writeUInt32LE(36 + samples.length * 2, 4);
  file.write("WAVEfmt ", 8, "latin1");
  file.writeUInt32LE(16, 16);
  file.writeUInt16LE(1, 20);
  file.writeUInt16LE(1, 22);
  file.writeUInt32LE(rate, 24);
  file.writeUInt32LE(rate * 2, 28);
  file.writeUInt16LE(2, 32);
  file.writeUInt16LE(16, 34);
  file.write("data", 36, "latin1");
  file.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((sample, at) => file.writeInt16LE(Math.round(sample * 32_767), 44 + at * 2));
  return file;
}

/** This function writes the sound of a microphone: 1.2 s of a sound as a voice makes it, at each start in seconds. */
export function writeMicrophone(path: string, starts: readonly number[]): void {
  const rate = 48_000;
  const samples = Float32Array.from({ length: rate * (Math.max(...starts) + 30) }, (_, at) => {
    const time = at / rate;
    if (!starts.some((start) => time >= start && time < start + 1.2)) return 0;
    const pitch = 2 * Math.PI * 140 * time + 15 * Math.sin(2 * Math.PI * 1.7 * time);
    let sound = 0;
    for (let tone = 1; tone < 12; tone += 1) sound += Math.sin(pitch * tone) / tone;
    return 0.2 * sound * (0.55 + 0.45 * Math.sin(2 * Math.PI * 4.5 * time));
  });
  writeFileSync(path, wavOf(samples, rate));
}

/**
 * This function writes the two programs, a model and a voice into a folder. The speech program gives the next text of the
 * person for each sound. It gives the environment that the search of `@procedures/speech` reads.
 */
export function writeEngines(folder: string, person: readonly string[]): Record<string, string> {
  const voice = join(folder, "voices", "made-up");
  mkdirSync(join(voice, "espeak-ng-data"), { recursive: true });
  mkdirSync(join(folder, "models"), { recursive: true });
  for (const file of ["voices/made-up/model.onnx", "voices/made-up/voices.bin", "voices/made-up/tokens.txt", "models/ggml-base.bin"]) writeFileSync(join(folder, file), "made up");
  writeFileSync(join(folder, "count"), "");
  writeFileSync(join(folder, "voice.wav"), wavOf(new Float32Array(2400), 24_000));
  const program = (name: string, code: string): string => {
    const path = join(folder, name);
    writeFileSync(path, `#!${process.execPath}\nconst { appendFileSync, copyFileSync, readFileSync, writeFileSync } = require("node:fs");\nconst args = process.argv.slice(2);\n${code}`);
    chmodSync(path, 0o755);
    return path;
  };
  const count = JSON.stringify(join(folder, "count"));
  return {
    WHISPER_CLI_EXE: program("whisper-cli", `const text = ${JSON.stringify(person)}[readFileSync(${count}).length] ?? "";
appendFileSync(${count}, ".");
const transcription = text === "" ? [] : [{ offsets: { from: 0, to: 900 }, text: " " + text, tokens: [{ text, p: 0.9 }] }];
writeFileSync(args[args.indexOf("-of") + 1] + ".json", JSON.stringify({ result: { language: "en" }, transcription }));
`),
    WHISPER_MODEL_DIR: join(folder, "models"),
    SHERPA_TTS_EXE: program("sherpa-onnx-offline-tts", `copyFileSync(${JSON.stringify(join(folder, "voice.wav"))}, args.find((arg) => arg.startsWith("--output-filename=")).slice(18));\n`),
    SHERPA_VOICE_DIR: join(folder, "voices"),
  };
}
