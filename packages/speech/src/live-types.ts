/**
 * The input and the output of the live procedures: `speech.live.start`, `.push`, `.follow` and `.stop`.
 */

import * as z from "zod";
import { LANGUAGE_PATTERN } from "./engine.js";
import { MODEL_NAME_PATTERN } from "./programs.js";
import { LIVE_SAMPLE_RATE } from "./sentence.js";
import { SegmentSchema } from "./types.js";
import type { TranscriptSegment } from "./transcript.js";

/** The longest chunk of one push, in seconds. */
export const LONGEST_CHUNK_SECONDS = 5;

/** The base64 characters of the longest chunk. */
const LONGEST_CHUNK_TEXT = Math.ceil((LONGEST_CHUNK_SECONDS * LIVE_SAMPLE_RATE * 2) / 3) * 4;

const Id = z.string().regex(/^[0-9a-f-]{36}$/, "the id of speech.live.start").describe("The id that speech.live.start gave");

/** The input of `speech.live.start`. */
export interface SpeechLiveStartInput {
  model?: string | undefined;
  language?: string | undefined;
  speaker?: string | undefined;
  prompt?: string | undefined;
}

export const SpeechLiveStartInputSchema: z.ZodType<SpeechLiveStartInput> = z.object({
  model: z.string().regex(MODEL_NAME_PATTERN, "a model name, for example base.en").optional().describe("The name of the model, for example base.en (default: base)"),
  language: z.string().regex(LANGUAGE_PATTERN, "auto, or a language code, for example en").optional().describe("The language of the speech (default: auto)"),
  speaker: z.string().min(1).max(200).optional().describe("The label of the speaker, for each segment"),
  prompt: z.string().max(2000).optional().describe("The words to expect, for example names"),
});

/** The output of `speech.live.start`. */
export interface SpeechLiveStartOutput {
  id: string;
  sampleRate: number;
}

export const SpeechLiveStartOutputSchema: z.ZodType<SpeechLiveStartOutput> = z.object({
  id: z.string().describe("The id of the live sound. Each caller that has it can add sound and read the text, so keep it private"),
  sampleRate: z.number().describe("The samples in one second that a push must have"),
});

/** The input of `speech.live.push`. */
export interface SpeechLivePushInput {
  id: string;
  chunk: number;
  audio: string;
}

export const SpeechLivePushInputSchema: z.ZodType<SpeechLivePushInput> = z.object({
  id: Id,
  chunk: z.number().int().min(0).describe("The number of the chunk. The first chunk has the number 0"),
  audio: z.base64().max(LONGEST_CHUNK_TEXT).describe("The samples as base64: 16-bit little-endian PCM, mono, 16 kHz, 5 seconds at most"),
});

/** The output of `speech.live.push`. */
export interface SpeechLivePushOutput {
  next: number;
}

export const SpeechLivePushOutputSchema: z.ZodType<SpeechLivePushOutput> = z.object({
  next: z.number().int().describe("The number of the chunk to send next. A chunk with another number is not kept"),
});

/** The input of `speech.live.follow`. */
export interface SpeechLiveFollowInput {
  id: string;
  after?: number | undefined;
}

export const SpeechLiveFollowInputSchema: z.ZodType<SpeechLiveFollowInput> = z.object({
  id: Id,
  after: z.number().int().min(0).optional().describe("The seq of the last event that the caller has (default: 0)"),
});

/** One event of a live sound. The times are seconds from the start of the sound. */
export type SpeechLiveEvent =
  /** A person started to speak. A voice that reads an answer stops here. */
  | { seq: number; type: "speech"; start: number }
  /** The text of a sentence. It is empty when the engine found no words. */
  | { seq: number; type: "text"; start: number; end: number; text: string; segments: TranscriptSegment[] }
  /** The engine gave no text for a sentence. The stream goes on. */
  | { seq: number; type: "failed"; start: number; end: number; code: string }
  /** The last event: the caller stopped the sound, or no chunk came for a time. */
  | { seq: number; type: "end"; reason: "stopped" | "idle" };

const seq = z.number().int().describe("The number of the event, from 1");
const start = z.number().min(0).describe("The start, in seconds from the start of the sound");
const end = z.number().min(0).describe("The end, in seconds from the start of the sound");

export const SpeechLiveEventSchema: z.ZodType<SpeechLiveEvent> = z.discriminatedUnion("type", [
  z.object({ seq, type: z.literal("speech").describe("A person started to speak"), start }),
  z.object({ seq, type: z.literal("text").describe("The text of a sentence"), start, end, text: z.string().describe("The text. It is empty when the engine found no words"), segments: z.array(SegmentSchema) }),
  z.object({ seq, type: z.literal("failed").describe("The engine gave no text for a sentence"), start, end, code: z.string().describe("The type of the error") }),
  z.object({ seq, type: z.literal("end").describe("The last event"), reason: z.enum(["stopped", "idle"]).describe("stopped: a call of speech.live.stop. idle: no chunk came for a time") }),
]);

/** The input of `speech.live.stop`. */
export interface SpeechLiveStopInput {
  id: string;
}

export const SpeechLiveStopInputSchema: z.ZodType<SpeechLiveStopInput> = z.object({ id: Id });

/** The output of `speech.live.stop`. */
export interface SpeechLiveStopOutput {
  stopped: boolean;
}

export const SpeechLiveStopOutputSchema: z.ZodType<SpeechLiveStopOutput> = z.object({
  stopped: z.boolean().describe("False when the sound was not open. The open sentence still gets its text"),
});
