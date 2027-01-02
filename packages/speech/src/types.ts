/**
 * The input and the output of the procedures of this package.
 */

import * as z from "zod";
import { LANGUAGE_PATTERN } from "./engine.js";
import { MODEL_NAME_PATTERN } from "./programs.js";
import type { TranscriptSegment } from "./transcript.js";

// =============================================================================
// speech.transcribe: the transcript of an audio file
// =============================================================================

/** The input of `speech.transcribe`. */
export interface SpeechTranscribeInput {
  file: string;
  model?: string | undefined;
  modelFile?: string | undefined;
  speaker?: string | undefined;
  language?: string | undefined;
  threads?: number | undefined;
  prompt?: string | undefined;
  timeout?: number | undefined;
}

export const SpeechTranscribeInputSchema: z.ZodType<SpeechTranscribeInput> = z
  .object({
    file: z.string().min(1).describe("The path of the audio file. A build of whisper.cpp without ffmpeg reads only WAV files at 16 kHz"),
    model: z
      .string()
      .regex(MODEL_NAME_PATTERN, "a model name, for example base.en")
      .optional()
      .describe("The name of the model for the search, for example base.en (default: base)"),
    modelFile: z.string().min(1).optional().describe("The path of the model file. It replaces the search of model"),
    speaker: z.string().min(1).max(200).optional().describe("The label of the speaker of the track, for each segment"),
    language: z.string().regex(LANGUAGE_PATTERN, "auto, or a language code, for example en").optional().describe("The language of the speech (default: auto)"),
    threads: z.number().int().min(1).max(256).optional().describe("The number of threads of the engine"),
    prompt: z.string().max(2000).optional().describe("The words to expect, for example names"),
    timeout: z.number().int().positive().optional().describe("The time limit of the engine, in milliseconds (default: 600000)"),
  })
  .refine((input) => input.model === undefined || input.modelFile === undefined, { message: "Give model or modelFile, not the two", path: ["modelFile"] });

/** The output of `speech.transcribe`. */
export interface SpeechTranscribeOutput {
  engine: "whisper.cpp";
  model: string;
  language?: string | undefined;
  text: string;
  segments: TranscriptSegment[];
  /** True when the recording gave no text. The output of a recording with text does not have it. */
  noSpeech?: true | undefined;
}

/** The schema of one segment of a transcript. */
export const SegmentSchema: z.ZodType<TranscriptSegment> = z.object({
  speaker: z.string().describe("The label of the speaker"),
  start: z.number().min(0).describe("The start, in seconds from the start of the recording"),
  end: z.number().min(0).describe("The end, in seconds from the start of the recording"),
  text: z.string().describe("The text of the segment"),
  confidence: z.number().min(0).max(1).describe("The mean probability of the words, from 0 to 1"),
});

export const SpeechTranscribeOutputSchema: z.ZodType<SpeechTranscribeOutput> = z.object({
  engine: z.literal("whisper.cpp").describe("The engine"),
  model: z.string().describe("The file name of the model"),
  language: z.string().optional().describe("The language of the speech"),
  text: z.string().describe("One line for each run of segments of one speaker, as speaker: text"),
  segments: z.array(SegmentSchema),
  noSpeech: z.literal(true).optional().describe("True when no speech was found, so the text is empty"),
});
