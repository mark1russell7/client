/**
 * The record of what the speech engine writes for recordings with no speech and with speech. A rule
 * that removes the text of noise needs these outputs, because its threshold comes from them.
 *
 * The script writes each recording of `test/recordings.ts` as a WAV file and measures its level.
 * With `--engine` and `--model` it also runs `whisper-cli` and keeps the raw JSON of each run. The
 * folder of `--speech` adds clips with speech: WAV files with 16-bit samples, mono at 16 kHz.
 *
 * `notes/speech-record-workflow.patch` holds the workflow that runs this script with an engine, a
 * model and ten clips. A maintainer applies the patch, because each workflow change is a decision.
 *
 * node packages/speech/bench/record.ts --out <folder> [--engine <whisper-cli> --model <file.bin>] [--speech <folder>] [--tool "whisper-cli b5907"]
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { isSpecialToken, parseWhisperJson, whisperArgs } from "@procedures/speech";
import { readWavHeader } from "../src/wav.ts";
import { NOISE, RATE, SILENT, wavOf } from "../test/recordings.ts";

/** The format of the record. */
const FORMAT = "speech-no-speech-run/1";

/** The samples of one frame of the level: 32 ms. */
const FRAME = 512;

const { values } = parseArgs({
  options: { out: { type: "string" }, engine: { type: "string" }, model: { type: "string" }, speech: { type: "string" }, tool: { type: "string", default: "" } },
});
if (values.out === undefined) throw new Error("record: the option --out is necessary");
if ((values.engine === undefined) !== (values.model === undefined)) throw new Error("record: give --engine and --model together");
const out = resolve(values.out);
mkdirSync(out, { recursive: true });

/** This function gives a ratio to full scale in dB with one decimal, or null for zero. */
const db = (ratio: number): number | null => (ratio === 0 ? null : Math.round(200 * Math.log10(ratio)) / 10);

/** This function gives the level of a recording: the peak, and the loudest and the quietest full frame. */
function levelOf(samples: Int16Array): { peakSteps: number; loudestDb: number | null; quietestDb: number | null } {
  let peak = 0;
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
  const frames: number[] = [];
  for (let at = 0; at + FRAME <= samples.length; at += FRAME) {
    let sum = 0;
    for (const sample of samples.subarray(at, at + FRAME)) sum += sample * sample;
    frames.push(Math.sqrt(sum / FRAME) / 32_768);
  }
  return { peakSteps: peak, loudestDb: db(Math.max(0, ...frames)), quietestDb: db(frames.length === 0 ? 0 : Math.min(...frames)) };
}

/** This function gives the values of the engine for each segment: the text and the probabilities of its words. */
function segmentsOf(json: string): { text: string; meanP: number; leastP: number }[] {
  const items = (JSON.parse(json) as { transcription: { text: string; tokens: { text: string; p: number }[] }[] }).transcription.filter((item) => item.text.trim() !== "");
  return parseWhisperJson(json).segments.map((segment, index) => {
    const words = items[index]!.tokens.filter((token) => !isSpecialToken(token.text)).map((token) => token.p);
    return { text: segment.text, meanP: segment.confidence, leastP: words.length === 0 ? 0 : Math.min(...words) };
  });
}

/** This function runs the engine on a WAV file, and keeps its raw JSON next to the file. */
function engineOf(file: string, slug: string): ReturnType<typeof segmentsOf> | undefined {
  if (values.engine === undefined || values.model === undefined) return undefined;
  const output = join(out, slug);
  execFileSync(resolve(values.engine), whisperArgs({ model: resolve(values.model), file, output, language: "en", threads: 4 }), { stdio: ["ignore", "ignore", "inherit"] });
  return segmentsOf(readFileSync(`${output}.json`, "utf8"));
}

const made = [...SILENT, ...NOISE].map(({ name, samples }) => {
  const slug = name.toLowerCase().replaceAll(/[^a-z0-9]+/g, "-");
  const file = join(out, `${slug}.wav`);
  writeFileSync(file, wavOf(samples));
  return { name, speech: false, slug, file, samples };
});
const folder = values.speech === undefined ? undefined : resolve(values.speech);
const spoken = (folder === undefined ? [] : readdirSync(folder).filter((name) => name.endsWith(".wav")).sort()).map((name) => {
  const file = join(folder!, name);
  const bytes = readFileSync(file);
  const header = readWavHeader(bytes);
  // One channel has two bytes for each 16-bit sample
  if (header?.format !== 1 || header.bitsPerSample !== 16 || header.sampleRate !== RATE || header.byteRate !== RATE * 2) throw new Error(`record: ${name} is not mono with 16-bit samples at ${RATE} Hz`);
  const end = Math.min(bytes.length, header.start + header.size);
  const samples = Int16Array.from({ length: Math.floor((end - header.start) / 2) }, (_, index) => bytes.readInt16LE(header.start + index * 2));
  return { name: basename(name, ".wav"), speech: true, slug: `speech-${basename(name, ".wav")}`, file, samples };
});

const recordings = [...made, ...spoken].map(({ name, speech, slug, file, samples }) => ({ name, speech, seconds: samples.length / RATE, ...levelOf(samples), segments: engineOf(file, slug) }));
writeFileSync(join(out, "record.json"), `${JSON.stringify({ format: FORMAT, tool: values.tool, model: values.model === undefined ? undefined : basename(values.model), recordings }, undefined, 2)}\n`);

const cell = (value: number | null): string => (value === null ? "none" : String(value));
console.log("| Recording | Speech | Peak (steps) | Loudest 32 ms (dB) | Quietest 32 ms (dB) | Text of the engine | Mean p |");
console.log("|---|---|---|---|---|---|---|");
for (const { name, speech, peakSteps, loudestDb, quietestDb, segments } of recordings) {
  const text = segments === undefined ? "not run" : segments.map((segment) => segment.text).join(" ").replaceAll("|", "\\|") || "(none)";
  const meanP = segments === undefined || segments.length === 0 ? "" : segments.map((segment) => segment.meanP.toFixed(2)).join(", ");
  console.log(`| ${name} | ${speech ? "yes" : "no"} | ${peakSteps} | ${cell(loudestDb)} | ${cell(quietestDb)} | ${text} | ${meanP} |`);
}
