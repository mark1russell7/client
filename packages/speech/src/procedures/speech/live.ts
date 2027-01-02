/**
 * The live procedures: the sound of a microphone goes in as chunks, and the text of each sentence comes out as a stream.
 *
 * - `speech.live.start` opens a sound and gives its id.
 * - `speech.live.push` adds one chunk of sound.
 * - `speech.live.follow` streams the events: a person speaks, the text of a sentence, the end.
 * - `speech.live.stop` ends the sound.
 */

import { createProcedure, type AnyProcedure, type Effects, type ProcedureContext } from "@procedures/client";
import {
  SpeechLiveEventSchema,
  SpeechLiveFollowInputSchema,
  SpeechLivePushInputSchema,
  SpeechLivePushOutputSchema,
  SpeechLiveStartInputSchema,
  SpeechLiveStartOutputSchema,
  SpeechLiveStopInputSchema,
  SpeechLiveStopOutputSchema,
  type SpeechLiveEvent,
  type SpeechLiveFollowInput,
  type SpeechLivePushInput,
  type SpeechLivePushOutput,
  type SpeechLiveStartInput,
  type SpeechLiveStartOutput,
  type SpeechLiveStopInput,
  type SpeechLiveStopOutput,
} from "../../live-types.js";
import type { LiveSpeech } from "../../live.js";

/** The resource of the live sounds, for the effects of a host. */
export const SPEECH_LIVE_EFFECT = "speech-live";

const CHANGES_SOUND: Effects = { reads: [SPEECH_LIVE_EFFECT], writes: [SPEECH_LIVE_EFFECT], destructive: false };

/** This function gives the live procedures of a host. */
export function speechLiveProcedures(live: LiveSpeech): AnyProcedure[] {
  const start: AnyProcedure = createProcedure()
    .path(["speech", "live", "start"])
    .input(SpeechLiveStartInputSchema)
    .output(SpeechLiveStartOutputSchema)
    .meta({
      description: "Open a live sound, for example of a microphone, and give its id",
      args: [],
      shorts: { model: "m", language: "l", speaker: "s" },
      output: "json",
      // The search examines the paths of the engine and the model
      effects: { reads: ["fs", SPEECH_LIVE_EFFECT], writes: [SPEECH_LIVE_EFFECT], destructive: false },
      fsRoot: {},
    })
    .handler(async (input: SpeechLiveStartInput): Promise<SpeechLiveStartOutput> => live.start(input))
    .build();

  const push: AnyProcedure = createProcedure()
    .path(["speech", "live", "push"])
    .input(SpeechLivePushInputSchema)
    .output(SpeechLivePushOutputSchema)
    .meta({ description: "Add one chunk of sound to a live sound, and give the number of the next chunk", args: ["id", "chunk", "audio"], shorts: {}, output: "json", effects: { ...CHANGES_SOUND, idempotent: true }, fsRoot: {} })
    .handler(async (input: SpeechLivePushInput): Promise<SpeechLivePushOutput> => live.push(input.id, input.chunk, Buffer.from(input.audio, "base64")))
    .build();

  const follow: AnyProcedure = createProcedure()
    .path(["speech", "live", "follow"])
    .input(SpeechLiveFollowInputSchema)
    .output(SpeechLiveEventSchema)
    .meta({
      description: "Follow a live sound: stream an event when a person starts to speak, and the text of each sentence",
      args: ["id"],
      shorts: {},
      output: "json",
      streaming: true,
      // The stream ends with the sound, and a sound with no new chunk ends after a time
      stream: { unbounded: true },
      calls: ["shell.run"],
      effects: { reads: ["fs", "process", SPEECH_LIVE_EFFECT], writes: ["fs", "process", SPEECH_LIVE_EFFECT] },
      fsRoot: {},
    })
    .handler(async function* (input: SpeechLiveFollowInput, ctx: ProcedureContext): AsyncGenerator<SpeechLiveEvent, void, undefined> {
      yield* live.follow(input.id, input.after ?? 0, ctx);
    })
    .build();

  const stop: AnyProcedure = createProcedure()
    .path(["speech", "live", "stop"])
    .input(SpeechLiveStopInputSchema)
    .output(SpeechLiveStopOutputSchema)
    .meta({ description: "End a live sound. Its last sentence still gets its text", args: ["id"], shorts: {}, output: "json", effects: { ...CHANGES_SOUND, idempotent: true }, fsRoot: {} })
    .handler(async (input: SpeechLiveStopInput): Promise<SpeechLiveStopOutput> => ({ stopped: live.stop(input.id) }))
    .build();

  return [start, push, follow, stop];
}
