/**
 * The dialog of turns over two streams: what the person says comes in, and sentences go out to a voice. It knows no engine,
 * no browser and no subject.
 *
 * - The person has the right of way. When the person starts to speak, the voice stops at once.
 * - The turns go in sequence, so the state of a talk has one writer.
 * - A sound with no words, for example a cough, also stops the voice. The voice then says the rest.
 * - A text comes after its sound, so the person can speak the next sentence already. The voice waits for the text of each sound.
 */

/** One event of the ears. The events of `speech.live.follow` have this shape. */
export type HeardEvent =
  /** The person starts to speak. Each such event gets one `text` or `failed` later, in the same sequence */
  | { readonly type: "speech" }
  /** The text of a sentence. An empty text is a sound with no words */
  | { readonly type: "text"; readonly text: string }
  /** The speech engine gave no text for a sentence */
  | { readonly type: "failed" }
  | { readonly type: "end" };

/** What the dialog does at this time, for a screen. */
export type DialogState = "listening" | "hearing" | "thinking" | "speaking";

/** The parts of a dialog. */
export interface DialogOptions {
  /** The events of the ears. The dialog ends with this stream, or with the event `end`. */
  readonly heard: AsyncIterable<HeardEvent>;
  /**
   * This function gives the sentences that answer a text. An empty list is silence. `unheard` is the count of the sentences
   * that the voice did not say to their end, because the person spoke.
   */
  readonly answer: (text: string, unheard: number) => Promise<readonly string[]>;
  /** This function says one sentence. It resolves at the end of the sound, and stops when the signal aborts. */
  readonly speak: (sentence: string, signal: AbortSignal) => Promise<void>;
  /** The sentences of the start, for example a greeting. */
  readonly greeting?: readonly string[] | undefined;
  /** The sentences after a sound that the speech engine could not read. The voice then says the rest. */
  readonly missed?: readonly string[] | undefined;
  readonly onState?: ((state: DialogState) => void) | undefined;
  /** This function gets an error of an answer or of the voice. The dialog then goes on. Without it, the dialog ends with the error. */
  readonly onError?: ((error: unknown) => void) | undefined;
}

/** This function runs a dialog to the end of the stream of the ears. It resolves after the last sentence. */
export async function runDialog(options: DialogOptions): Promise<void> {
  const { heard, answer, speak, greeting = [], missed = [], onState, onError } = options;
  /** The sounds of the person that have no text yet. */
  let open = 0;
  let voice: AbortController | undefined;
  let rest: readonly string[] = [];
  let turns: Promise<void> = Promise.resolve();
  let failure: { readonly error: unknown } | undefined;

  const say = async (sentences: readonly string[]): Promise<void> => {
    for (const [at, sentence] of sentences.entries()) {
      rest = sentences.slice(at);
      if (open > 0) return;
      const own = new AbortController();
      voice = own;
      onState?.("speaking");
      try {
        await speak(sentence, own.signal);
      } catch (error) {
        // A voice that stops for the person is not an error
        if (!own.signal.aborted) throw error;
      } finally {
        voice = undefined;
      }
      if (own.signal.aborted) return;
    }
    rest = [];
    if (open === 0) onState?.("listening");
  };
  const turn = (step: () => Promise<void>): void => {
    turns = turns.then(async () => {
      if (failure !== undefined) return;
      try {
        await step();
      } catch (error) {
        if (onError === undefined) failure = { error };
        else onError(error);
      }
    });
  };

  if (greeting.length > 0) turn(() => say(greeting));
  for await (const event of heard) {
    if (failure !== undefined || event.type === "end") break;
    if (event.type === "speech") {
      open += 1;
      voice?.abort();
      onState?.("hearing");
      continue;
    }
    open = Math.max(0, open - 1);
    if (event.type === "failed") turn(() => say(missed.length > 0 && !rest.includes(missed[0]!) ? [...missed, ...rest] : rest));
    else if (event.text.trim() === "") turn(() => say(rest));
    else
      turn(async () => {
        if (open === 0) onState?.("thinking");
        await say(await answer(event.text, rest.length));
      });
  }
  open = 0;
  await turns;
  if (failure !== undefined) throw failure.error;
}
