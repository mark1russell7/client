/**
 * A program that operates as `piper`, for the tests: it says each line of its input as one WAV file, with a tone in the
 * place of the words. No test needs the real engine or a voice.
 */

import { chmodSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** This function gives a WAV file with silence (16-bit PCM, mono). */
export function silence(seconds: number, sampleRate = 22_050): Buffer {
  const data = Math.round(seconds * sampleRate) * 2;
  const wav = Buffer.alloc(44 + data);
  wav.write("RIFF", 0, "latin1");
  wav.writeUInt32LE(36 + data, 4);
  wav.write("WAVEfmt ", 8, "latin1");
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36, "latin1");
  wav.writeUInt32LE(data, 40);
  return wav;
}

/** How the made-up engine behaves. */
export interface FakePiper {
  /**
   * `python`: it closes each file, then logs its path to the standard error. `cpp`: it prints the path to the standard
   * output before the last bytes of the file are there.
   */
  readonly version: "python" | "cpp";
  /** The engine waits this time before each line after the first one. */
  readonly waitMs?: number;
  /** The engine fails at the line with this number. */
  readonly failAt?: number;
  /** The engine ends with no error at the line with this number. */
  readonly endAt?: number;
  /** The engine writes this number of warnings before its first sound. */
  readonly warnings?: number;
  /** The engine writes only a part of each file. */
  readonly partOnly?: boolean;
}

/**
 * This function writes the program and a voice into a folder, and gives the settings of the host. The program writes its
 * arguments and its input to `seen.json`.
 */
export function fakePiper(folder: string, options: FakePiper) {
  const voices = join(folder, "voices");
  mkdirSync(voices, { recursive: true });
  writeFileSync(join(voices, "en_US-test-low.onnx"), "a made-up voice");
  writeFileSync(join(voices, "en_US-test-low.onnx.json"), "{}");
  const program = join(folder, "piper");
  writeFileSync(
    program,
    `#!${process.execPath}
const { writeFileSync, appendFileSync, readFileSync } = require("node:fs");
const { join } = require("node:path");
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const options = ${JSON.stringify(options)};
const args = process.argv.slice(2);
const folder = args[args.indexOf("--output_dir") + 1];
const input = readFileSync(0, "utf8");
writeFileSync(${JSON.stringify(join(folder, "seen.json"))}, JSON.stringify({ args, input, pid: process.pid, utf8: process.env.PYTHONUTF8 }));
const wav = Buffer.from(${JSON.stringify(silence(0.1).toString("base64"))}, "base64");
(async () => {
  console.error("INFO:piper:Loaded the voice");
  for (let at = 1; at <= (options.warnings ?? 0); at += 1) console.error("WARNING:piper:" + at);
  for (const [at, line] of input.split("\\n").filter((text) => text !== "").entries()) {
    if (at > 0) await sleep(options.waitMs ?? 0);
    if (options.failAt === at) { console.error("RuntimeError: no phonemes"); process.exit(1); }
    if (options.endAt === at) return;
    const file = join(folder, 1000 + at + ".wav");
    if (options.version === "python") { writeFileSync(file, wav); console.error("INFO:__main__:Wrote " + file); continue; }
    writeFileSync(file, wav.subarray(0, 1000));
    console.log(file);
    if (options.partOnly) continue;
    await sleep(60);
    appendFileSync(file, wav.subarray(1000));
  }
})();
`,
  );
  chmodSync(program, 0o755);
  return { executable: program, voiceFolders: [voices], voice: "en_US-test-low", env: {} };
}
