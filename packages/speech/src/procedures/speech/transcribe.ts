/**
 * speech.transcribe procedure
 *
 * This procedure gives the transcript of an audio file with the engine of the host (whisper.cpp).
 */

import { resolve } from "node:path";
import type { ProcedureContext } from "@procedures/client";
import { createSpeechRunner, DEFAULT_TIMEOUT_MS, type SpeechRunner } from "../../run.js";
import { transcriptText } from "../../transcript.js";
import type { SpeechTranscribeInput, SpeechTranscribeOutput } from "../../types.js";

/** The model of a call that names no model. */
export const DEFAULT_MODEL = "base";

/**
 * This function gives the transcript of the audio file of the input. Each segment has its
 * speaker, its start and end in seconds, its text and a confidence from 0 to 1.
 */
export async function speechTranscribe(
  input: SpeechTranscribeInput,
  ctx: Pick<ProcedureContext, "client">,
  runner: SpeechRunner = createSpeechRunner(),
): Promise<SpeechTranscribeOutput> {
  // An absolute path does not start with "-", so the engine cannot read it as a flag
  const model = input.modelFile !== undefined ? { file: resolve(input.modelFile) } : { name: input.model ?? DEFAULT_MODEL };
  const result = await runner.transcribe(
    {
      file: resolve(input.file),
      model,
      speaker: input.speaker,
      language: input.language,
      threads: input.threads,
      prompt: input.prompt,
      timeout: input.timeout ?? DEFAULT_TIMEOUT_MS,
    },
    ctx,
  );
  return {
    engine: "whisper.cpp",
    model: result.model,
    ...(result.language === undefined ? {} : { language: result.language }),
    text: transcriptText(result),
    segments: [...result.segments],
    ...(result.noSpeech === true ? { noSpeech: true } : {}),
  };
}
