/**
 * A spoken talk: a person says a sentence, an answer comes back as text, and a voice says it while the rest of it arrives.
 * Entry `@procedures/speech/talk`. It starts no process, so a browser can use it.
 *
 * - The voice says the first sentence of an answer before the answer is complete. This makes the wait short.
 * - The voice pauses when a person starts to speak. It goes on when the sound had no words, for example a cough.
 * - A new sentence stops the answer and its voice, and starts the next turn.
 * - Each turn ends with its text: what the person said, the answer, and the sentences that the person heard.
 *
 * The talk knows no engine and no transport. The host gives the ports: the words of the person, the answer, the voice and
 * the player.
 */

import { createSpokenCutter } from "./spoken.js";
import { inTurnSpan, type TurnFacts } from "./talk-telemetry.js";

export { TALK_DELAY, TALK_DURATION, TALK_END, TALK_FAILED, TALK_TURN } from "./talk-telemetry.js";
export { createSpokenCutter, sentencesOf, type SpokenCutter } from "./spoken.js";

/** What the talk hears. Each event can have more fields. */
export type TalkEvent =
  /** A person started to speak. Each such event gets one `text` or `failed` later, in the same order. */
  | { readonly type: "speech" }
  /** The text of a sentence. It is empty when the sound had no words. `end` is in seconds from the start of the sound. */
  | { readonly type: "text"; readonly text: string; readonly end: number }
  /** The sentence got no text. */
  | { readonly type: "failed" }
  /** The person ended the talk. The last answer plays to its end. */
  | { readonly type: "end" };

/** The player of the host. */
export interface TalkPlayer<Sound> {
  /** This function plays one sound, and resolves at its end. An abort of the signal stops the sound immediately. */
  play(sound: Sound, signal: AbortSignal): Promise<void>;
  /** This function holds the sound that plays. */
  pause(): void;
  /** This function plays the held sound from the place of the pause. */
  resume(): void;
}

/** How a turn ended. `stopped`: a new sentence or the signal of the host stopped it. */
export type TalkEnd = "done" | "stopped" | "failed";

/** One turn of a talk, for the record of the host. */
export interface TalkTurn {
  /** The sentence of the person. */
  readonly asked: string;
  /** The text of the answer that arrived. */
  readonly answer: string;
  /** The sentences that the voice said to their end. */
  readonly said: readonly string[];
  readonly end: TalkEnd;
  /** The time from the end of the sentence to the first sound, in seconds. A turn with no sound does not have it. */
  readonly waitSeconds?: number | undefined;
  /** The error of a turn that failed. */
  readonly error?: unknown;
}

/** The ports of a talk. */
export interface TalkOptions<Sound> {
  /** The events of the person. */
  readonly heard: AsyncIterable<TalkEvent>;
  /** This function gives the answer to a sentence, in parts. */
  answer(text: string, signal: AbortSignal): AsyncIterable<string>;
  /** This function gives the sounds of one sentence of the answer. */
  say(sentence: string, signal: AbortSignal): AsyncIterable<Sound>;
  readonly player: TalkPlayer<Sound>;
  /** This function gets each turn at its end, in the order of the turns. */
  onTurn?(turn: TalkTurn): void;
  /** The time of the start of the sound, on the clock of `now`. */
  readonly startedAt: number;
  /** The clock in milliseconds (default: `performance.now`). */
  readonly now?: (() => number) | undefined;
  /** The stop of the full talk. */
  readonly signal?: AbortSignal | undefined;
}

/** A gate that holds the next sound while a person speaks. */
interface Gate {
  close(): void;
  open(): void;
  readonly passed: () => Promise<void>;
}

function createGate(): Gate {
  let held: PromiseWithResolvers<void> | undefined;
  return {
    close() {
      held ??= Promise.withResolvers<void>();
    },
    open() {
      held?.resolve();
      held = undefined;
    },
    async passed() {
      while (held !== undefined) await held.promise;
    },
  };
}

/** The reader of an error that another place gives to the caller. */
const ignore = (): void => undefined;

/** This function resolves when the signal aborts. */
const aborted = (signal: AbortSignal): Promise<void> =>
  new Promise((resolve) => {
    if (signal.aborted) resolve();
    else signal.addEventListener("abort", () => resolve(), { once: true });
  });

/** This function runs a talk. It resolves at the end of the last turn, and rejects when the events of the person fail. */
export async function runTalk<Sound>(options: TalkOptions<Sound>): Promise<void> {
  const { heard, player, startedAt } = options;
  const now = options.now ?? (() => performance.now());
  const gate = createGate();
  let current: { readonly stop: AbortController; readonly ended: Promise<void> } | undefined;

  /** The sounds of the person that have no text yet. */
  let open = 0;

  const hold = (): void => {
    gate.close();
    player.pause();
  };
  const goOn = (): void => {
    gate.open();
    player.resume();
  };

  /** This function says an answer while it arrives. It changes `facts`, so a stop keeps what is there. */
  async function work(facts: TurnFacts & { said: string[] }, sentenceEnd: number, signal: AbortSignal): Promise<void> {
    const cutter = createSpokenCutter();
    let saying = Promise.resolve();
    let playing = Promise.resolve();
    // A failure of the voice or the player ends the turn immediately, and not at the end of a long answer
    const broken = Promise.withResolvers<never>();

    const play = async (sound: Sound): Promise<void> => {
      await gate.passed();
      if (signal.aborted) return;
      facts.waitSeconds ??= Math.max(0, now() - sentenceEnd) / 1_000;
      await player.play(sound, signal);
    };
    const sayOne = async (sentence: string): Promise<void> => {
      if (signal.aborted) return;
      for await (const sound of options.say(sentence, signal)) {
        if (signal.aborted) return;
        const before = playing;
        playing = before.then(() => play(sound));
        playing.catch(broken.reject);
        // One sound is ready while another one plays, and no more
        await before;
      }
      playing = playing.then(() => void (signal.aborted || facts.said.push(sentence)));
      playing.catch(broken.reject);
    };
    const sayAll = (sentences: readonly string[]): void => {
      for (const sentence of sentences) saying = saying.then(() => sayOne(sentence));
      saying.catch(broken.reject);
    };
    const read = async (): Promise<void> => {
      for await (const part of options.answer(facts.asked, signal)) {
        if (signal.aborted) return;
        facts.answer += part;
        sayAll(cutter.push(part));
      }
      sayAll(cutter.end());
      await saying;
      await playing;
    };
    await Promise.race([read(), broken.promise]);
  }

  async function turn(asked: string, sentenceEnd: number, stop: AbortController): Promise<void> {
    const facts: TurnFacts & { said: string[] } = { asked, answer: "", said: [], end: "done", waitSeconds: undefined };
    await inTurnSpan(facts, async () => {
      try {
        // A port that does not obey the signal cannot hold the next turn
        await Promise.race([work(facts, sentenceEnd, stop.signal), aborted(stop.signal)]);
        if (stop.signal.aborted) facts.end = "stopped";
      } catch (error) {
        // An error after the stop comes from the stop
        facts.end = stop.signal.aborted ? "stopped" : "failed";
        if (facts.end === "failed") facts.error = error;
      }
    });
    // The work that is left sees the abort, and plays no sound
    stop.abort();
    options.onTurn?.({ ...facts, said: [...facts.said] });
  }

  const stopTurn = async (): Promise<void> => {
    current?.stop.abort();
    await current?.ended;
  };
  const events = heard[Symbol.asyncIterator]();
  const over = options.signal === undefined ? undefined : aborted(options.signal).then(() => ({ done: true, value: undefined }) as const);
  let complete = false;
  try {
    for (;;) {
      const next = events.next();
      const { done, value } = await (over === undefined ? next : Promise.race([next, over]));
      if (done === true || value.type === "end") break;
      if (value.type === "speech") {
        open += 1;
        hold();
        continue;
      }
      if (value.type === "text" && value.text.trim() !== "") {
        await stopTurn();
        const stop = new AbortController();
        const ended = turn(value.text, startedAt + value.end * 1_000, stop);
        // The loop or the end of the talk reads the error of `onTurn`
        ended.catch(ignore);
        current = { stop, ended };
      }
      // The person can speak again before the text of the last sound arrives
      open = Math.max(0, open - 1);
      if (open === 0) goOn();
    }
    complete = options.signal?.aborted !== true;
  } finally {
    // An end while a person speaks opens the gate, so the last answer is not held for always
    if (!complete) current?.stop.abort();
    goOn();
    // A source that does not end cannot hold the end of the talk
    void Promise.resolve(events.return?.()).catch(ignore);
    const stopAll = (): void => current?.stop.abort();
    options.signal?.addEventListener("abort", stopAll, { once: true });
    await current?.ended;
    options.signal?.removeEventListener("abort", stopAll);
  }
}
