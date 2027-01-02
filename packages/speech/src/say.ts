/**
 * The voice of a host: a text goes in, and the sound of each sentence comes out while the engine makes the next one.
 *
 * - The engine is a setting of the host: `piper`, `kokoro` or `kitten`. Each program starts as argv through a nested
 *   `shell.stream` or `shell.run` call, and no shell starts.
 * - One run of `piper` says the full text, so the engine loads its voice one time. It reads one line for each sentence and
 *   writes one WAV file for each line. It then writes the name of the file. The text goes only to its standard input.
 * - `sherpa-onnx-offline-tts` has one run for each sentence (`sherpa.ts`).
 * - The run ends when the reader stops or the signal of the call aborts. This is the stop of a person who wants no voice.
 */

import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { availableParallelism, tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { splitPassages } from "@mark1russell7/text/passage";
import type { ProcedureContext } from "@procedures/client";
import { CliToolError, defineCliTool, endWords, outcomeOf, stopWords } from "@procedures/shell/cli";
import { firstSound } from "./say-telemetry.js";
import type { SpeechSayItem } from "./say-types.js";
import { SHERPA_TTS, sherpaArgs, type SherpaModel } from "./sherpa.js";
import { PIPER, requireVoiceEngine, type FindVoiceEngineOptions, type VoiceChoice, type VoiceEngineFiles } from "./voices.js";
import { readWav, type WavFacts } from "./wav.js";

/** The default time limit of one text, in milliseconds. */
export const DEFAULT_SAY_TIMEOUT_MS = 120_000;

/** The settings of the host for its voice. The procedure input cannot change them. */
export interface VoiceHostOptions extends FindVoiceEngineOptions {
  /** The name of the voice of a call that names none, for example `en_US-joe-medium`. */
  readonly voice?: string | undefined;
  /** The folder of the temporary folders (default: the temporary folder of the system). */
  readonly tempFolder?: string | undefined;
}

/** One text for the voice. */
export interface SayRun {
  readonly text: string;
  readonly voice: VoiceChoice;
  readonly speakerId?: number | undefined;
  readonly speed?: number | undefined;
  readonly timeout: number;
}

/** The voice of one host, ready to start. */
export interface SpeechVoice {
  /** This function says a text. It gives the sound of each sentence, in order. */
  say(run: SayRun, ctx: Pick<ProcedureContext, "client">): AsyncGenerator<SpeechSayItem, void, undefined>;
}

/** The options of one run of `piper`. */
export interface PiperRun {
  /** The absolute path of the voice file. */
  readonly voice: string;
  /** The folder of the WAV files. */
  readonly output: string;
  readonly speakerId?: number | undefined;
  readonly speed?: number | undefined;
}

/**
 * This function gives the argv of a run that writes one WAV file for each line of its input. The two versions of Piper, in
 * C++ and in Python, have these flags. The Python version says an unknown flag aloud, so a flag of one version cannot go in.
 */
export function piperArgs(run: PiperRun): string[] {
  return [
    "--model",
    run.voice,
    "--output_dir",
    run.output,
    ...(run.speakerId === undefined ? [] : ["--speaker", String(run.speakerId)]),
    ...(run.speed === undefined ? [] : ["--length_scale", String(1 / run.speed)]),
  ];
}

/** The most words of one sound. A longer sentence makes a person wait too long for its sound. */
const MAX_WORDS = 50;

/** The most characters of one sound. Chinese and Japanese have no space between words, so the count of words does not limit them. */
const MAX_CHARACTERS = 400;

/** This function cuts a long line between two words, also in a language with no spaces. One word that is too long gets cuts inside it. */
function cutLong(line: string): string[] {
  if (line.length <= MAX_CHARACTERS) return [line];
  const parts = [""];
  for (const { segment } of new Intl.Segmenter(undefined, { granularity: "word" }).segment(line)) {
    const pieces = segment.length <= MAX_CHARACTERS ? [segment] : [...new Intl.Segmenter().segment(segment)].map((each) => each.segment);
    for (const piece of pieces) {
      if (parts.at(-1)!.length + piece.length > MAX_CHARACTERS) parts.push("");
      parts[parts.length - 1] += piece;
    }
  }
  return parts.map((part) => part.trim());
}

/**
 * This function gives the sentences of a text, each on one line. A part with no letter and no digit goes away, because the
 * engine makes no sound of it. A text in the format `[[x]]` is a list of phonemes for the engine, so a space goes between
 * the brackets.
 */
export function sentencesOf(text: string): string[] {
  const paragraphs = text.split(/\n\s*\n/);
  const sentences = paragraphs.flatMap((paragraph) => [...new Intl.Segmenter(undefined, { granularity: "sentence" }).segment(paragraph.replace(/[\p{Cc}\s]+/gu, " "))]);
  return sentences
    .flatMap(({ segment }) => splitPassages(segment, { maxWords: MAX_WORDS }))
    .flatMap((part) => cutLong(part.text))
    .map((part) => part.replace(/\[(?=\[)/g, "[ "))
    .filter((line) => /[\p{L}\p{N}]/u.test(line));
}

/** The name of a WAV file at the end of a line of the engine. The name has no folder, so it stays in the folder of the run. */
const WAV_AT_END = /([\w-]+\.wav)\s*$/;

/** The most lines of the standard error that an error of the engine tells. */
const ERROR_LINES = 20;

/** The engine can tell the name of a file a moment before its last bytes are there. */
const LAST_BYTES = { waitMs: 10, tries: 200 };

/** This function reads a WAV file when all its bytes are there. */
async function readWhole(file: string): Promise<WavFacts & { readonly bytes: Buffer }> {
  for (let tries = 0; tries < LAST_BYTES.tries; tries += 1) {
    const bytes = await readFile(file);
    const facts = readWav(bytes);
    if (facts !== undefined) return { ...facts, bytes };
    await sleep(LAST_BYTES.waitMs);
  }
  throw new Error(`The voice engine wrote a WAV file that is not whole.`);
}

/** The run of an engine: the sentences, the files of the engine and the folder of the sounds. */
interface EngineRun extends Pick<SayRun, "speakerId" | "speed" | "timeout"> {
  readonly files: VoiceEngineFiles;
  readonly sentences: readonly string[];
  readonly folder: string;
}

/** This function gives the WAV file of each sentence from one run of `piper`. */
async function* piperSounds({ files, sentences, folder, ...run }: EngineRun, ctx: Pick<ProcedureContext, "client">): AsyncGenerator<string, void, undefined> {
  const tool = defineCliTool({ name: PIPER.name, resolve: () => files.program });
  const args = piperArgs({ voice: files.voice, output: folder, speakerId: run.speakerId, speed: run.speed });
  // The Python version reads its input in the character set of the host without this variable
  const lines = tool.stream(args, { stdin: `${sentences.join("\n")}\n`, timeout: run.timeout, env: { PYTHONUTF8: "1" } }, ctx);
  const errors: string[] = [];
  let made = 0;
  for await (const item of lines) {
    if (item.type === "exit") {
      const what = item.exitCode !== 0 || stopWords(item) !== undefined ? endWords(item) : made < sentences.length ? `it made ${made} of ${sentences.length} sounds` : undefined;
      if (what !== undefined) throw new CliToolError(`${PIPER.name} failed (${what}): ${errors.join("\n")}`.trim(), item.exitCode || 1, errors.join("\n"), outcomeOf(item));
      continue;
    }
    const name = WAV_AT_END.exec(item.line)?.[1];
    if (name === undefined || made === sentences.length) {
      if (item.type === "stderr") errors.push(item.line);
      if (errors.length > ERROR_LINES) errors.shift();
      continue;
    }
    made += 1;
    yield join(folder, name);
  }
}

/** The most processor threads of one run. More threads make these small models no faster. */
const MOST_THREADS = 4;

/** This function gives the WAV file of each sentence from `sherpa-onnx-offline-tts`, with one run for each sentence. */
async function* sherpaSounds(model: SherpaModel, { files, sentences, folder, ...run }: EngineRun, exists: (path: string) => boolean, ctx: Pick<ProcedureContext, "client">): AsyncGenerator<string, void, undefined> {
  const tool = defineCliTool({ name: SHERPA_TTS.name, resolve: () => files.program });
  const threads = Math.min(MOST_THREADS, availableParallelism());
  const end = performance.now() + run.timeout;
  for (const [index, text] of sentences.entries()) {
    const output = join(folder, `${index}.wav`);
    const args = sherpaArgs({ model, voice: files.voice, output, text, threads, speakerId: run.speakerId, speed: run.speed }, exists);
    const result = await tool.call(args, { timeout: Math.max(1, Math.round(end - performance.now())) }, ctx);
    // The program writes the sentence and the paths to its standard error, so only the field `stderr` has these lines
    if (!result.success) throw new CliToolError(`${SHERPA_TTS.name} failed (${endWords({ ...result, ...(result.timedOut === true && { timeLimitMs: run.timeout }) })}) at sentence ${index + 1} of ${sentences.length}.`, result.exitCode || 1, result.stderr, outcomeOf(result));
    yield output;
  }
}

/** This function gives the voice with the settings of the host. */
export function createSpeechVoice(options: VoiceHostOptions = {}): SpeechVoice {
  const engine = options.engine ?? "piper";
  return {
    async *say(run, ctx) {
      const started = performance.now();
      const files = requireVoiceEngine(run.voice, options);
      const sentences = sentencesOf(run.text);
      const folder = await mkdtemp(join(options.tempFolder ?? tmpdir(), "speech-say-"));
      try {
        const engineRun: EngineRun = { files, sentences, folder, speakerId: run.speakerId, speed: run.speed, timeout: run.timeout };
        const sounds = engine === "piper" ? piperSounds(engineRun, ctx) : sherpaSounds(engine, engineRun, options.exists ?? existsSync, ctx);
        let index = 0;
        for await (const file of sounds) {
          const { bytes, sampleRate, seconds } = await readWhole(file);
          if (index === 0) firstSound((performance.now() - started) / 1000, engine);
          yield { index, text: sentences[index]!, audio: bytes.toString("base64"), sampleRate, seconds };
          index += 1;
        }
      } finally {
        // An engine that gets a stop can hold a file open for a moment, and Windows then refuses the removal
        await rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
      }
    },
  };
}
