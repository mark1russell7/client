/**
 * The parser of the full JSON output of whisper.cpp (`whisper-cli -ojf`). It is pure: it starts
 * no process and reads no file, so a browser can use it. Entry `@procedures/speech/parse`.
 */

import type { Transcript, TranscriptSegment } from "./transcript.js";

export { createSentenceCutter, LIVE_SAMPLE_RATE, wavOfSamples, type SentenceCutter, type SentenceEvent, type SentenceOptions } from "./sentence.js";
export { mergeTracks, transcriptText, type Transcript, type TranscriptSegment } from "./transcript.js";

/** The options of the parser. */
export interface ParseWhisperOptions {
  /**
   * The label of the speaker of each segment. Without it, a segment has the speaker of the JSON
   * (the stereo diarization of `-di` gives `0`, `1` or `?`), else `?`.
   */
  readonly speaker?: string | undefined;
}

/** The error of a JSON text that is not the full JSON output of whisper.cpp. */
export class WhisperOutputError extends Error {
  /** The code of the error, for a check without `instanceof`. */
  readonly code = "WHISPER_OUTPUT" as const;
  override readonly name: string = "WhisperOutputError";
}

/**
 * True when a token is a special token of whisper.cpp, not a part of a word: for example
 * `[_BEG_]`, `[_TT_550]` or `<|endoftext|>`. The confidence leaves them out.
 */
export function isSpecialToken(text: string): boolean {
  return /^\[_[A-Z0-9_]+\]$/.test(text) || /^<\|[^|]*\|>$/.test(text);
}

const record = (value: unknown): Record<string, unknown> | undefined =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;

const finite = (value: unknown): number | undefined => (typeof value === "number" && Number.isFinite(value) ? value : undefined);

/** This function gives the mean probability of the word tokens of a segment, or `undefined` when it has none. */
function confidenceOf(tokens: readonly unknown[], where: string): number | undefined {
  let sum = 0;
  let count = 0;
  for (const token of tokens) {
    const fields = record(token);
    const text = fields?.["text"];
    if (fields === undefined || typeof text !== "string") throw new WhisperOutputError(`${where}: a token has no text`);
    if (isSpecialToken(text)) continue;
    const p = finite(fields["p"]);
    if (p === undefined) throw new WhisperOutputError(`${where}: the token ${JSON.stringify(text)} has no probability p`);
    sum += Math.min(1, Math.max(0, p));
    count += 1;
  }
  return count === 0 ? undefined : sum / count;
}

/**
 * This function reads the full JSON output of whisper.cpp into a transcript. The times come from
 * the `offsets` in milliseconds. The confidence of a segment is the mean probability `p` of its
 * word tokens. A segment with no text is left out. It throws a `WhisperOutputError` when the
 * text is not that JSON, or when a segment with text has no tokens (the output of `-oj` without
 * `-ojf`).
 */
export function parseWhisperJson(text: string, options: ParseWhisperOptions = {}): Transcript {
  let document: unknown;
  try {
    document = JSON.parse(text);
  } catch (error) {
    throw new WhisperOutputError(`The output is not JSON: ${error instanceof Error ? error.message : String(error)}`);
  }
  const root = record(document);
  const items = root?.["transcription"];
  if (root === undefined || !Array.isArray(items)) throw new WhisperOutputError("The output has no transcription list");
  const language = record(root["result"])?.["language"];
  const segments: TranscriptSegment[] = [];
  items.forEach((item, index) => {
    const where = `Segment ${index}`;
    const fields = record(item);
    const offsets = record(fields?.["offsets"]);
    const from = finite(offsets?.["from"]);
    const to = finite(offsets?.["to"]);
    const body = fields?.["text"];
    if (fields === undefined || from === undefined || to === undefined || typeof body !== "string") {
      throw new WhisperOutputError(`${where}: it has no offsets from and to, or no text`);
    }
    const words = body.trim();
    if (words.length === 0) return;
    const tokens = fields["tokens"];
    if (!Array.isArray(tokens)) throw new WhisperOutputError(`${where}: it has no tokens. Run whisper-cli with -ojf (--output-json-full)`);
    const speakerOfJson = fields["speaker"];
    const speaker = options.speaker ?? (typeof speakerOfJson === "string" && speakerOfJson.length > 0 ? speakerOfJson : "?");
    segments.push({ speaker, start: from / 1000, end: to / 1000, text: words, confidence: confidenceOf(tokens, where) ?? 0 });
  });
  return { ...(typeof language === "string" && language.length > 0 ? { language } : {}), segments };
}
