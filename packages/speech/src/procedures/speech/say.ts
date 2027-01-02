/**
 * speech.say procedure
 *
 * This procedure says a text with the voice engine of the host (Piper, Kokoro or Kitten). It streams the sound of each sentence.
 */

import { resolve } from "node:path";
import { createProcedure, ServerError, type AnyProcedure, type Effects, type ProcedureContext } from "@procedures/client";
import { createSpeechVoice, DEFAULT_SAY_TIMEOUT_MS, type SpeechVoice, type VoiceHostOptions } from "../../say.js";
import { SpeechSayInputSchema, SpeechSayItemSchema, type SpeechSayInput, type SpeechSayItem } from "../../say-types.js";

/** The effects of `speech.say`. The engine reads the voice file, and writes its WAV files to a new temporary folder. The procedure removes the folder. */
const SAY_EFFECTS: Effects = { reads: ["fs", "process"], writes: ["fs", "process"] };

/** This function gives the procedure `speech.say` with the settings of the host. */
export function speechSayProcedure(host: VoiceHostOptions = {}, voice: SpeechVoice = createSpeechVoice(host)): AnyProcedure {
  return createProcedure()
    .path(["speech", "say"])
    .input(SpeechSayInputSchema)
    .output(SpeechSayItemSchema)
    .meta({
      description: "Say a text with a local voice engine (Piper, Kokoro or Kitten): stream the sound of each sentence as a WAV file",
      args: ["text"],
      shorts: { voice: "v", timeout: "t" },
      output: "json",
      streaming: true,
      calls: ["shell.stream", "shell.run"],
      effects: SAY_EFFECTS,
      fsRoot: { paths: ["voiceFile"] },
    })
    .handler(async function* (input: SpeechSayInput, ctx: ProcedureContext): AsyncGenerator<SpeechSayItem, void, undefined> {
      const name = input.voice ?? host.voice;
      if (input.voiceFile === undefined && name === undefined) throw new ServerError("This host has no voice of its own: give voice or voiceFile.", "VALIDATION_ERROR");
      yield* voice.say(
        {
          text: input.text,
          // An absolute path does not start with "-", so the engine cannot read it as a flag
          voice: input.voiceFile !== undefined ? { file: resolve(input.voiceFile) } : { name: name! },
          speakerId: input.speakerId,
          speed: input.speed,
          timeout: input.timeout ?? DEFAULT_SAY_TIMEOUT_MS,
        },
        ctx,
      );
    })
    .build();
}
