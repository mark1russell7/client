/**
 * The comparison of three voices or more on one host. Each voice says the same sentences in a fresh process. The output is
 * `voices.html`, a page for the ear with no names, and `voices.json`, the record of the times and the licenses.
 *
 * The script starts only the programs of the list, as argv with no shell. It downloads nothing. `voices.sample.json` is a
 * list for Piper, and for Kokoro and Pocket TTS in the program of sherpa-onnx.
 *
 * `notes/speech-voices-workflow.patch` holds the workflow that runs this script with three voices and keeps the page. A
 * maintainer applies the patch, because each workflow change is a decision.
 *
 * node packages/speech/bench/voices.ts --voices <list.json> --out <folder> [--rounds 3] [--seed <text>]
 */

import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { cpus, tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { median } from "@mark1russell7/rigor-statistics";
import { readWav } from "../src/wav.ts";
import { readVoices, SENTENCES, voicePage, type VoiceEntry, type VoiceResult } from "./voice-page.ts";

/** The longest time of one sentence, in milliseconds. */
const LIMIT_MS = 120_000;

const { values } = parseArgs({ options: { voices: { type: "string" }, out: { type: "string" }, rounds: { type: "string", default: "3" }, seed: { type: "string", default: "1" } } });
const rounds = Number(values.rounds);
if (values.voices === undefined || values.out === undefined || !Number.isInteger(rounds) || rounds < 1) throw new RangeError("voices: give --voices, --out, and --rounds of 1 or more");
const voices = readVoices(readFileSync(values.voices, "utf8"));
const folder = mkdtempSync(join(tmpdir(), "voices-"));

/** One sentence of one voice: the time of the program, and the sound. */
function sayOnce({ name, command }: VoiceEntry, sentence: string): { readonly seconds: number; readonly rate: number; readonly sound: string } {
  const file = join(folder, "sound.wav");
  rmSync(file, { force: true });
  const inArgs = command.some((part) => part.includes("{text}"));
  const [program, ...args] = command.map((part) => part.replaceAll(/\{(out|text)\}/g, (_, slot: string) => (slot === "out" ? file : sentence)));
  const started = performance.now();
  const run = spawnSync(program!, args, { input: inArgs ? "" : `${sentence}\n`, timeout: LIMIT_MS, encoding: "utf8", maxBuffer: 1 << 26 });
  const seconds = (performance.now() - started) / 1_000;
  if (run.error !== undefined || run.status !== 0) throw new Error(`${name} failed (${run.error?.message ?? `exit ${run.status ?? run.signal}`}): ${run.stderr?.slice(-2_000) ?? ""}`);
  const bytes = readFileSync(file);
  const facts = readWav(bytes);
  if (facts === undefined || facts.seconds === 0) throw new Error(`${name} wrote no whole WAV file with a sound`);
  return { seconds, rate: seconds / facts.seconds, sound: bytes.toString("base64") };
}

try {
  const runs = voices.map(() => SENTENCES.map((): ReturnType<typeof sayOnce>[] => []));
  // Each round has each voice, so a slow minute of the computer does not fall on one voice
  for (let round = 0; round < rounds; round++) for (const [sentence, text] of SENTENCES.entries()) for (const [index, voice] of voices.entries()) runs[index]![sentence]!.push(sayOnce(voice, text));
  const results = voices.map(({ name, engineLicense, voiceLicense, source }, index): VoiceResult => {
    const all = runs[index]!.flat();
    return { name, engineLicense, voiceLicense, source, waitSeconds: median(all.map((run) => run.seconds)), timeForOneSecond: median(all.map((run) => run.rate)), sounds: runs[index]!.map((list) => list[0]!.sound) };
  });
  mkdirSync(values.out, { recursive: true });
  writeFileSync(join(values.out, "voices.html"), voicePage(results, values.seed));
  const record = { format: "speech-voices/1", at: new Date().toISOString(), cpu: cpus()[0]?.model ?? "unknown", rounds, sentences: SENTENCES, voices: results.map(({ sounds: _sounds, ...rest }) => rest) };
  writeFileSync(join(values.out, "voices.json"), `${JSON.stringify(record, null, 2)}\n`);
  for (const voice of results) process.stdout.write(`${voice.name}: ${voice.waitSeconds.toFixed(2)} s for a sentence, ${voice.timeForOneSecond.toFixed(2)} s for one second of sound\n`);
} finally {
  rmSync(folder, { recursive: true, force: true });
}
