/**
 * A program that operates as `sherpa-onnx-offline-tts`, for the tests: it says its one text argument as a WAV file, with a
 * tone in the place of the words. No test needs the real engine or a voice.
 */

import { appendFileSync, chmodSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { silence } from "./fake-piper.js";

/** How the made-up engine behaves. */
export interface FakeSherpa {
  readonly model: "kokoro" | "kitten";
  /** The engine fails at the sentence with this number. */
  readonly failAt?: number;
  /** The engine waits this time before each sentence after the first one. */
  readonly waitMs?: number;
  /** The file or folder with the pronunciation. */
  readonly words?: "espeak-ng-data" | "lexicon.txt" | "lexicon-us-en.txt";
}

/** This function writes the program and a voice into a folder, and gives the settings of the host. The program adds its arguments to `seen.jsonl`. */
export function fakeSherpa(folder: string, options: FakeSherpa) {
  const voice = join(folder, "voices", "test-voice");
  mkdirSync(voice, { recursive: true });
  for (const name of ["model.int8.onnx", "voices.bin", "tokens.txt", options.words ?? "espeak-ng-data"]) writeFileSync(join(voice, name), "made up");
  const program = join(folder, "sherpa-onnx-offline-tts");
  const seen = join(folder, "seen.jsonl");
  appendFileSync(seen, "");
  writeFileSync(
    program,
    `#!${process.execPath}
const { appendFileSync, readFileSync, writeFileSync } = require("node:fs");
const options = ${JSON.stringify(options)};
const args = process.argv.slice(2);
const at = readFileSync(${JSON.stringify(seen)}, "utf8").split("\\n").length - 1;
appendFileSync(${JSON.stringify(seen)}, JSON.stringify(args) + "\\n");
const texts = args.filter((arg) => !arg.startsWith("--"));
console.error("The text is: " + texts[0]);
if (texts.length !== 1 || options.failAt === at) { console.error("Error in generating audio."); process.exit(255); }
setTimeout(() => writeFileSync(args.find((arg) => arg.startsWith("--output-filename=")).slice(18), Buffer.from(${JSON.stringify(silence(0.1, 24_000).toString("base64"))}, "base64")), at > 0 ? options.waitMs ?? 0 : 0);
`,
  );
  chmodSync(program, 0o755);
  return { engine: options.model, executable: program, voiceFolders: [join(folder, "voices")], voice: "test-voice", env: {} } as const;
}
