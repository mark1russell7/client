/**
 * The input and the output of `speech.say`.
 */

import * as z from "zod";
import { MODEL_NAME_PATTERN } from "./programs.js";

/** The most characters of one text to say. */
export const SAY_TEXT_MAX = 10_000;

/** The input of `speech.say`. */
export interface SpeechSayInput {
  text: string;
  voice?: string | undefined;
  voiceFile?: string | undefined;
  speakerId?: number | undefined;
  speed?: number | undefined;
  timeout?: number | undefined;
}

export const SpeechSayInputSchema: z.ZodType<SpeechSayInput> = z
  .object({
    text: z
      .string()
      .max(SAY_TEXT_MAX)
      .regex(/[\p{L}\p{N}]/u, "a text with a letter or a digit")
      .describe("The text to say"),
    voice: z
      .string()
      .regex(MODEL_NAME_PATTERN, "a voice name, for example en_US-joe-medium")
      .optional()
      .describe("The name of the voice for the search, for example en_US-joe-medium (default: the voice of the host)"),
    voiceFile: z.string().min(1).optional().describe("The path of the voice file (.onnx). Its other files are next to it. It replaces the search of voice"),
    speakerId: z.number().int().min(0).optional().describe("The number of the speaker, for a voice file with many speakers"),
    speed: z.number().min(0.5).max(2).optional().describe("The speed of the speech: 2 is two times as fast (default: 1)"),
    timeout: z.number().int().positive().optional().describe("The time limit of the engine, in milliseconds (default: 120000)"),
  })
  .refine((input) => input.voice === undefined || input.voiceFile === undefined, { message: "Give voice or voiceFile, not the two" });

/** The sound of one sentence, in the order of the text. */
export interface SpeechSayItem {
  /** The place of the sentence in the text. The first one is 0. */
  index: number;
  text: string;
  /** A whole WAV file (16-bit PCM, mono), as base64. */
  audio: string;
  sampleRate: number;
  seconds: number;
}

export const SpeechSayItemSchema: z.ZodType<SpeechSayItem> = z.object({
  index: z.number().int().min(0).describe("The place of the sentence in the text. The first one is 0"),
  text: z.string().describe("The sentence"),
  audio: z.string().describe("The sound of the sentence: a whole WAV file (16-bit PCM, mono), as base64"),
  sampleRate: z.number().int().positive().describe("The samples of one second"),
  seconds: z.number().min(0).describe("The length of the sound"),
});
