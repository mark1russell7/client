/**
 * The entry `/browser` of `@procedures/talk`: a talk by voice in a page.
 *
 * - `startVoiceTalk()` sends the sound of a stream to `speech.live.*`, gives each text to a talk, and plays the sound of
 *   `speech.say`. The stream can be a microphone, or the sound of another person in a call.
 * - The chunks go in sequence. A chunk whose call fails goes again with the same number, so no word goes away or comes two times.
 * - A cut stream of events starts again after the last event.
 * - The entry uses no browser type. The page gives its `AudioContext`, its stream and its client.
 */

import { realClock, type Clock } from "@mark1russell7/algebra/clock";
import { decodeBase64, encodeBase64 } from "@mark1russell7/text/base64";
import { runDialog, type DialogState, type HeardEvent } from "./dialog.js";
import { joinSamples, pcmBytes } from "./pcm.js";
import { callAgain, talkEnded, voiceInterrupted, voiceStarted } from "./telemetry.js";

/** The samples in one second of the sound that `speech.live.push` takes. Give this rate to the `AudioContext`. */
export const SOUND_RATE = 16_000;

/** The name of the processor that `registerMicrophone()` of `@procedures/talk/worklet` registers. */
export const MICROPHONE_PROCESSOR = "procedures-talk-microphone";

/** The waits before a call again, in milliseconds. After the last wait, the talk ends with the error. */
export const RETRY_WAITS: readonly number[] = [250, 500, 1_000, 2_000];

/** The longest chunk, in seconds. */
const LONGEST_CHUNK = 2;

/** The part of a procedure client that a talk uses. */
export interface ClientLike {
  call(method: { readonly service: string; readonly operation: string }, input: unknown, options?: { readonly signal?: AbortSignal }): Promise<unknown>;
  stream(method: { readonly service: string; readonly operation: string }, input: unknown, options?: { readonly signal?: AbortSignal }): AsyncIterable<unknown>;
}

/** The part of an `AudioNode` that a talk uses. */
export interface NodeLike {
  connect(target: unknown): unknown;
  disconnect(): void;
}

/** The part of an `AudioBufferSourceNode` that a talk uses. */
export interface PlayerLike extends NodeLike {
  buffer: unknown;
  onended: unknown;
  start(): void;
  stop(): void;
}

/** The part of an `AudioContext` that a talk uses. */
export interface AudioContextLike {
  readonly sampleRate: number;
  readonly destination: unknown;
  readonly audioWorklet: { addModule(url: string): Promise<void> };
  decodeAudioData(data: ArrayBuffer): Promise<unknown>;
  createBufferSource(): PlayerLike;
}

/** The part of an `AudioWorkletNode` that a talk uses. */
export interface MicrophoneNodeLike extends NodeLike {
  readonly port: { onmessage: ((event: { readonly data: Float32Array }) => void) | null };
}

/** The result of a turn, for the page. */
export interface VoiceTurn {
  /** The text of the person. The first turn has none. */
  readonly heard?: string | undefined;
  readonly say: readonly string[];
  readonly done: boolean;
  /** The data of the talk for a screen, for example the order with its prices. */
  readonly view?: unknown;
}

/** The options of a talk by voice. */
export interface VoiceTalkOptions {
  readonly client: ClientLike;
  /** The name of the talk on the host. */
  readonly talk: string;
  /** The context of the page, with the rate `SOUND_RATE`. Make it after a click, because a browser mutes it before. */
  readonly audio: AudioContextLike;
  /** The source of the sound: `(audio) => audio.createMediaStreamSource(stream)` of the page. */
  readonly source: NodeLike;
  /** This function makes the node of the processor: `(name) => new AudioWorkletNode(audio, name)`. */
  readonly microphone: (processor: string) => MicrophoneNodeLike;
  /** The address of a bundled file that calls `registerMicrophone()` of `@procedures/talk/worklet`. */
  readonly workletUrl: string;
  /** The input of `speech.live.start`, for example the model and the language. */
  readonly listen?: Readonly<Record<string, unknown>> | undefined;
  /** The input of `speech.say` with no text, for example the voice. */
  readonly voice?: Readonly<Record<string, unknown>> | undefined;
  readonly onTurn?: ((turn: VoiceTurn) => void) | undefined;
  readonly onState?: ((state: DialogState) => void) | undefined;
  readonly clock?: Clock | undefined;
}

/** A running talk by voice. */
export interface VoiceTalk {
  /** This promise resolves at the end of the talk. It rejects when a call fails again and again. */
  readonly ended: Promise<void>;
  /** This method stops the microphone and the voice. */
  stop(): Promise<void>;
}

interface TurnAnswer {
  readonly state: unknown;
  readonly say: readonly string[];
  readonly done: boolean;
  readonly view?: unknown;
  readonly missed?: readonly string[] | undefined;
}

/** This function plays one WAV file to its end, or to the abort of the signal. */
export async function playSound(audio: AudioContextLike, wav: ArrayBuffer, signal: AbortSignal): Promise<void> {
  const buffer = await audio.decodeAudioData(wav);
  if (signal.aborted) return;
  const player = audio.createBufferSource();
  player.buffer = buffer;
  player.connect(audio.destination);
  await new Promise<void>((resolve) => {
    const stop = (): void => player.stop();
    player.onended = () => {
      signal.removeEventListener("abort", stop);
      player.disconnect();
      resolve();
    };
    signal.addEventListener("abort", stop, { once: true });
    player.start();
  });
}

/** This function starts a talk by voice. It resolves when the microphone is open. */
export async function startVoiceTalk(options: VoiceTalkOptions): Promise<VoiceTalk> {
  const { client, talk, audio, clock = realClock, onTurn } = options;
  if (audio.sampleRate !== SOUND_RATE) throw new RangeError(`The AudioContext must have the sample rate ${SOUND_RATE}.`);
  const ended = new AbortController();
  const { signal } = ended;
  const pause = (ms: number): Promise<void> =>
    new Promise((resolve) => {
      const cancel = clock.after(ms, resolve);
      signal.addEventListener("abort", () => (cancel(), resolve()), { once: true });
    });
  /** This function does a call again after each wait of `RETRY_WAITS`. */
  const again = async <T>(operation: string, step: () => Promise<T>): Promise<T> => {
    for (const wait of RETRY_WAITS) {
      try {
        return await step();
      } catch (error) {
        if (signal.aborted) throw error;
        callAgain(operation);
        await pause(wait);
      }
    }
    return step();
  };

  const first = (await client.call({ service: "talk", operation: "start" }, { talk })) as TurnAnswer;
  let state = first.state;
  await audio.audioWorklet.addModule(options.workletUrl);
  const { id } = (await client.call({ service: "speech", operation: "live.start" }, options.listen ?? {})) as { readonly id: string };

  const waiting: Float32Array[] = [];
  let wake: (() => void) | undefined;
  const microphone = options.microphone(MICROPHONE_PROCESSOR);
  microphone.port.onmessage = ({ data }) => {
    waiting.push(data);
    wake?.();
  };
  options.source.connect(microphone);
  // A browser can skip a node with no way to the speakers. The output of the processor is silence
  microphone.connect(audio.destination);

  const send = async (): Promise<void> => {
    let chunk = 0;
    while (!signal.aborted) {
      if (waiting.length === 0) {
        await new Promise<void>((resolve) => {
          wake = resolve;
        });
        continue;
      }
      let samples = 0;
      let count = 0;
      while (count < waiting.length && (count === 0 || samples + waiting[count]!.length <= LONGEST_CHUNK * SOUND_RATE)) samples += waiting[count++]!.length;
      const sound = encodeBase64(pcmBytes(joinSamples(waiting.splice(0, count))));
      const own = chunk;
      ({ next: chunk } = (await again("speech.live.push", () => client.call({ service: "speech", operation: "live.push" }, { id, chunk: own, audio: sound }, { signal }))) as { readonly next: number });
    }
  };
  async function* hear(): AsyncGenerator<HeardEvent, void, undefined> {
    let after = 0;
    let failures = 0;
    while (!signal.aborted) {
      let problem: unknown = new Error("The stream of the speech events ended too early.");
      try {
        for await (const event of client.stream({ service: "speech", operation: "live.follow" }, { id, after }, { signal }) as AsyncIterable<HeardEvent & { readonly seq: number }>) {
          after = event.seq;
          failures = 0;
          yield event;
          if (event.type === "end") return;
        }
      } catch (error) {
        problem = error;
      }
      if (signal.aborted) return;
      const wait = RETRY_WAITS[failures++];
      if (wait === undefined) throw problem;
      callAgain("speech.live.follow");
      await pause(wait);
    }
  }
  /** The time of the text that waits for the first sound of its answer. */
  let asked: number | undefined;
  const speak = async (text: string, mute: AbortSignal): Promise<void> => {
    const both = AbortSignal.any([mute, signal]);
    try {
      for await (const sound of client.stream({ service: "speech", operation: "say" }, { ...options.voice, text }, { signal: both }) as AsyncIterable<{ readonly audio: string }>) {
        const bytes = decodeBase64(sound.audio);
        if (bytes === undefined) throw new Error("The sound of speech.say is not base64.");
        if (asked !== undefined && !both.aborted) voiceStarted((clock.now() - asked) / 1000);
        asked = undefined;
        await playSound(audio, bytes.buffer, both);
        if (both.aborted) return;
      }
    } catch (error) {
      if (!both.aborted) throw error;
    } finally {
      if (mute.aborted) voiceInterrupted();
    }
  };
  const close = (): void => {
    if (signal.aborted) return;
    ended.abort();
    options.source.disconnect();
    microphone.port.onmessage = null;
    microphone.disconnect();
    wake?.();
    // The host also drops a sound with no new chunk, so a failed stop is not an error of the talk
    void client.call({ service: "speech", operation: "live.stop" }, { id }).catch(() => undefined);
  };
  let complete = false;
  // True when the page or a complete talk stops the calls. The calls that this cuts are not errors
  let wanted = false;
  const dialog = runDialog({
    heard: hear(),
    greeting: first.say,
    missed: first.missed,
    onState(now) {
      options.onState?.(now);
      // After the last sentence of a complete talk, the microphone closes
      if (complete && now === "listening") {
        wanted = true;
        close();
      }
    },
    answer: async (text, unheard) => {
      if (complete) return [];
      asked = clock.now();
      const answer = (await again("talk.turn", () => client.call({ service: "talk", operation: "turn" }, { talk, state, text, unheard }, { signal }))) as TurnAnswer;
      // Silence is not a wait for the voice
      if (answer.say.length === 0) asked = undefined;
      state = answer.state;
      complete = answer.done;
      onTurn?.({ heard: text, say: answer.say, done: answer.done, ...(answer.view !== undefined && { view: answer.view }) });
      return answer.say;
    },
    speak,
  });
  onTurn?.({ say: first.say, done: first.done, ...(first.view !== undefined && { view: first.view }) });
  // The first part that ends also ends the other one: a microphone with no host, or a dialog with no more events
  const running = Promise.race([dialog, send()]).finally(close);
  return {
    ended: running.then(
      () => talkEnded(complete ? "done" : "stopped"),
      (error: unknown) => {
        talkEnded(wanted ? (complete ? "done" : "stopped") : "failed", error);
        if (!wanted) throw error;
      },
    ),
    async stop() {
      wanted = true;
      close();
      await running.catch(() => undefined);
    },
  };
}
