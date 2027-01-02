/**
 * The live sounds of a host: the chunks of a microphone go in, and the text of each sentence comes out.
 *
 * - `start` opens a sound and gives its id. `push` adds one chunk. `follow` gives the events. `stop` ends the sound.
 * - The sound is cut at each pause (`createSentenceCutter`), and the engine reads one sentence at a time.
 * - The call that follows a sound starts the engine. The engine is thus in the trace of that call, and the end of that
 *   call stops it. A sentence with no result stays, and the next follow gives its text.
 * - Each chunk has a number. A chunk that comes two times, or too early, is not kept, and the answer names the next one.
 * - All state is in memory and has a limit. The sound of one sentence is in a temporary file while the engine reads it.
 */

import { randomUUID } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { realClock, type Clock } from "@mark1russell7/algebra/clock";
import { ServerError, type ProcedureContext } from "@procedures/client";
import { errorTypeOf } from "@procedures/client/observed";
import { requireProgram } from "@procedures/shell/cli";
import { sentenceDone, sentenceFailed } from "./live-telemetry.js";
import type { SpeechLiveEvent, SpeechLivePushOutput, SpeechLiveStartInput, SpeechLiveStartOutput } from "./live-types.js";
import { requireModel, WHISPER_CLI } from "./programs.js";
import type { SpeechHostOptions, SpeechRunner } from "./run.js";
import { createSentenceCutter, LIVE_SAMPLE_RATE, wavOfSamples, type SentenceCutter, type SentenceEvent, type SentenceOptions } from "./sentence.js";

/** The limits and the cut of the live sounds of a host. */
export interface LiveSpeechOptions {
  /** The cut of a sound into sentences. */
  readonly sentence?: SentenceOptions | undefined;
  /** The most open sounds. @default 16 */
  readonly maxSounds?: number | undefined;
  /** The time with no chunk after which a sound ends, in milliseconds. @default 60000 */
  readonly idleMs?: number | undefined;
  /** The most seconds of sentences that wait for the engine. Then a push gets `RATE_LIMITED`. @default 120 */
  readonly maxWaitingSeconds?: number | undefined;
  /** The time limit of the engine for one sentence, in milliseconds. @default 60000 */
  readonly timeoutMs?: number | undefined;
  /** The clock of the limits. The default is the real clock. */
  readonly clock?: Clock | undefined;
}

/** The live sounds of one host. */
export interface LiveSpeech {
  /** This method opens a sound. It throws when the engine or the model is not on the host, before a person speaks. */
  start(input: SpeechLiveStartInput): SpeechLiveStartOutput;
  /** This method adds the chunk with this number: 16-bit little-endian samples. */
  push(id: string, chunk: number, audio: Uint8Array): SpeechLivePushOutput;
  /** This method gives each event after `after`, until the end of the sound. A second follow of a sound replaces the first one. */
  follow(id: string, after: number, ctx: Pick<ProcedureContext, "client" | "signal">): AsyncGenerator<SpeechLiveEvent, void, undefined>;
  /** This method ends a sound. Its open sentence still gets its text. It gives false when the sound is not open. */
  stop(id: string): boolean;
}

/** An event without its number. */
type NewEvent = SpeechLiveEvent extends infer E ? (E extends SpeechLiveEvent ? Omit<E, "seq"> : never) : never;

interface Waiting {
  readonly sentence: Extract<SentenceEvent, { kind: "sentence" }>;
  /** The time of the clock at the end of the sentence. */
  readonly cutAt: number;
}

interface Sound {
  readonly input: SpeechLiveStartInput & { readonly model: string };
  readonly cutter: SentenceCutter;
  readonly waiting: Waiting[];
  /** The last events, oldest first. */
  readonly events: SpeechLiveEvent[];
  seq: number;
  next: number;
  /** The time of the last chunk. */
  heard: number;
  /** The time of the last call for this sound, or of the last event of a follow. */
  called: number;
  closed: "stopped" | "idle" | undefined;
  ended: boolean;
  /** The number of the last follow. An older follow ends. */
  turn: number;
  engine: Promise<void> | undefined;
  /** The number of the open follows. */
  follows: number;
  /** The follow that waits for a change. */
  wake: () => void;
}

/** The most events that a sound keeps for a follow that starts again. */
const KEPT_EVENTS = 1000;

/** This function gives the live sounds of a host with its engine. */
export function createLiveSpeech(runner: SpeechRunner, host: SpeechHostOptions = {}): LiveSpeech {
  const options = host.live ?? {};
  const clock = options.clock ?? realClock;
  const maxSounds = options.maxSounds ?? 16;
  const idleMs = options.idleMs ?? 60_000;
  const maxWaiting = (options.maxWaitingSeconds ?? 120) * LIVE_SAMPLE_RATE;
  const timeout = options.timeoutMs ?? 60_000;
  const sounds = new Map<string, Sound>();

  const emit = (sound: Sound, event: NewEvent): void => {
    sound.seq += 1;
    sound.events.push({ ...event, seq: sound.seq });
    if (sound.events.length > KEPT_EVENTS) sound.events.shift();
    sound.wake();
  };

  const take = (sound: Sound, events: readonly SentenceEvent[]): void => {
    for (const event of events) {
      if (event.kind === "speech") emit(sound, { type: "speech", start: event.start });
      else sound.waiting.push({ sentence: event, cutAt: clock.now() });
    }
    sound.wake();
  };

  /** This function gives the last event when each sentence has its result. */
  const endWhenDone = (sound: Sound): void => {
    if (sound.closed === undefined || sound.ended || sound.waiting.length > 0) return;
    sound.ended = true;
    emit(sound, { type: "end", reason: sound.closed });
  };

  const close = (sound: Sound, reason: "stopped" | "idle"): void => {
    if (sound.closed !== undefined) return;
    sound.closed = reason;
    take(sound, sound.cutter.end());
    endWhenDone(sound);
  };

  /** This function ends each sound with no chunk for `idleMs`. It drops an ended sound, with its waiting sentences, when no call came for two times `idleMs`. */
  const sweep = (): void => {
    const now = clock.now();
    for (const [id, sound] of sounds) {
      if (now - sound.heard >= idleMs) close(sound, "idle");
      if (sound.closed !== undefined && now - sound.called >= 2 * idleMs && sound.engine === undefined) sounds.delete(id);
    }
  };

  const soundOf = (id: string): Sound => {
    sweep();
    const sound = sounds.get(id);
    if (sound === undefined) throw new ServerError("No live sound has this id: start a new one.", "NOT_FOUND");
    sound.called = clock.now();
    return sound;
  };

  /** This function gives the events of one sentence from the engine. A call that ends gives no event, and the sentence stays. */
  const transcribe = async (sound: Sound, ctx: Pick<ProcedureContext, "client" | "signal">): Promise<void> => {
    const { sentence, cutAt } = sound.waiting[0]!;
    const { model, language, speaker, prompt } = sound.input;
    let event: NewEvent;
    try {
      const folder = await mkdtemp(join(host.tempFolder ?? tmpdir(), "speech-live-"));
      try {
        const file = join(folder, "sentence.wav");
        await writeFile(file, wavOfSamples(sentence.samples), { mode: 0o600 });
        const result = await runner.transcribe({ file, model: { name: model }, language, speaker, prompt, timeout }, ctx);
        const segments = result.segments.map((segment) => ({ ...segment, start: sentence.start + segment.start, end: sentence.start + segment.end }));
        event = { type: "text", start: sentence.start, end: sentence.end, text: segments.map(({ text }) => text).filter((text) => text !== "").join(" "), segments };
      } finally {
        await rm(folder, { recursive: true, force: true });
      }
    } catch (error) {
      if (ctx.signal?.aborted === true) return;
      const code = errorTypeOf(error);
      sentenceFailed(code);
      event = { type: "failed", start: sentence.start, end: sentence.end, code };
    }
    sound.waiting.shift();
    sentenceDone((clock.now() - cutAt) / 1000, event.type === "text" ? (event.text === "" ? "empty" : "text") : "failed");
    emit(sound, event);
    endWhenDone(sound);
  };

  return {
    start(input) {
      const { env, platform, exists, executable, modelFolders } = host;
      const model = input.model ?? "base";
      requireModel(model, { env, platform, exists, modelFolders, program: requireProgram(WHISPER_CLI, { env, platform, exists, executable }) });
      sweep();
      // A closed sound that nobody follows stays for a follow that starts again. The oldest ones go first, and they take no place
      const left = [...sounds].filter(([, sound]) => sound.ended || (sound.closed !== undefined && sound.follows === 0));
      for (const [old] of left.slice(0, Math.max(0, left.length - maxSounds + 1))) sounds.delete(old);
      if (sounds.size - Math.min(left.length, maxSounds - 1) >= maxSounds) throw new ServerError(`The host has ${maxSounds} live sounds, its most.`, "RATE_LIMITED", true);
      const id = randomUUID();
      sounds.set(id, {
        input: { ...input, model },
        cutter: createSentenceCutter(options.sentence),
        waiting: [],
        events: [],
        seq: 0,
        next: 0,
        heard: clock.now(),
        called: clock.now(),
        closed: undefined,
        ended: false,
        turn: 0,
        engine: undefined,
        follows: 0,
        wake: () => undefined,
      });
      return { id, sampleRate: LIVE_SAMPLE_RATE };
    },

    push(id, chunk, audio) {
      const sound = soundOf(id);
      if (sound.closed !== undefined) throw new ServerError("The live sound ended: start a new one.", "NOT_FOUND");
      if (audio.length % 2 !== 0) throw new ServerError("The chunk ends in the middle of a 16-bit sample.", "VALIDATION_ERROR");
      // The caller is there, also when this chunk is not kept: it can send the chunk again
      sound.heard = clock.now();
      if (chunk !== sound.next) return { next: sound.next };
      const waiting = sound.waiting.reduce((sum, { sentence }) => sum + sentence.samples.length, 0);
      if (waiting > maxWaiting) throw new ServerError("The engine is too slow for this sound: send the chunk again later.", "RATE_LIMITED", true);
      const view = new DataView(audio.buffer, audio.byteOffset, audio.byteLength);
      sound.next += 1;
      take(sound, sound.cutter.push(Int16Array.from({ length: audio.length / 2 }, (_, index) => view.getInt16(index * 2, true))));
      return { next: sound.next };
    },

    async *follow(id, after, ctx) {
      const sound = soundOf(id);
      const turn = (sound.turn += 1);
      const { signal } = ctx;
      let last = after;
      sound.follows += 1;
      sound.wake();
      const onAbort = (): void => sound.wake();
      signal?.addEventListener("abort", onAbort);
      try {
        while (sound.turn === turn && signal?.aborted !== true) {
          sound.called = clock.now();
          const event = sound.events.find(({ seq }) => seq > last);
          if (event !== undefined) {
            last = event.seq;
            yield event;
            continue;
          }
          if (sound.ended) return;
          const idleIn = sound.heard + idleMs - clock.now();
          if (sound.closed === undefined && idleIn <= 0) {
            close(sound, "idle");
            continue;
          }
          if (sound.engine === undefined && sound.waiting.length > 0) {
            sound.engine = transcribe(sound, ctx).finally(() => {
              sound.engine = undefined;
              sound.wake();
            });
          }
          await new Promise<void>((resolve) => {
            const cancel = sound.closed === undefined ? clock.after(idleIn, () => sound.wake()) : undefined;
            sound.wake = () => {
              cancel?.();
              resolve();
            };
          });
        }
      } finally {
        signal?.removeEventListener("abort", onAbort);
        // The engine belongs to this call, so the call ends after it
        if (sound.turn === turn || signal?.aborted === true) await sound.engine;
        sound.follows -= 1;
        sound.called = clock.now();
      }
    },

    stop(id) {
      sweep();
      const sound = sounds.get(id);
      if (sound === undefined || sound.closed !== undefined) return false;
      sound.called = clock.now();
      close(sound, "stopped");
      return true;
    },
  };
}
