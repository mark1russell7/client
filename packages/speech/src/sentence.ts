/**
 * The cut of a live sound into sentences. A sentence starts when the sound is loud, and it ends at a pause.
 *
 * - The sound is 16-bit samples, mono, at 16 kHz: the input of whisper.cpp.
 * - The cut compares the loudness of each 20 ms with the noise of the room. It does not know words, so a cough is a sentence too.
 * - The functions are pure: no clock, no file and no process. Thus a browser can use them.
 * - The result does not depend on the size of the chunks.
 */

/** The samples in one second of a live sound. */
export const LIVE_SAMPLE_RATE = 16_000;

/** The samples of one frame: 20 ms. */
const FRAME = LIVE_SAMPLE_RATE / 50;
const FRAME_SECONDS = FRAME / LIVE_SAMPLE_RATE;

/** The loud frames that start a sentence: 60 ms. A click is shorter. */
const START_FRAMES = 3;
/** The quiet frames that a sentence keeps on each side: 200 ms. A soft first or last sound of a word is in them. */
const EDGE_FRAMES = 10;
/** How many times louder than the noise a frame must be. */
const LOUDER = 3;
/** The part of a new quiet frame in the level of the noise. */
const NOISE_STEP = 0.1;

/** The options of the cut. */
export interface SentenceOptions {
  /** The pause that ends a sentence, in milliseconds. A shorter pause gives a faster answer, and it cuts a slow speaker. @default 600 */
  readonly pauseMs?: number | undefined;
  /** The longest sentence, in seconds. The engine reads 30 seconds at one time. @default 28 */
  readonly longestSeconds?: number | undefined;
  /** The lowest loudness of speech, as the root mean square of the samples. Full scale is 32768. @default 200 */
  readonly lowestLevel?: number | undefined;
}

/** A part of a live sound: a person started to speak, or a sentence is complete. The times are seconds from the start of the sound. */
export type SentenceEvent =
  | { readonly kind: "speech"; readonly start: number }
  | { readonly kind: "sentence"; readonly start: number; readonly end: number; readonly samples: Int16Array };

/** The cut of one live sound. */
export interface SentenceCutter {
  /** This method adds samples, and gives what they complete. */
  push(samples: Int16Array): SentenceEvent[];
  /** This method ends the sound. It gives the sentence that is still open. */
  end(): SentenceEvent[];
}

/** The root mean square of the samples of a frame. */
function levelOf(frame: Int16Array): number {
  let sum = 0;
  for (const sample of frame) sum += sample * sample;
  return Math.sqrt(sum / frame.length);
}

/** This function makes the cut of one live sound. */
export function createSentenceCutter(options: SentenceOptions = {}): SentenceCutter {
  const pauseFrames = Math.max(1, Math.round((options.pauseMs ?? 600) / 20));
  const longestFrames = Math.max(pauseFrames + EDGE_FRAMES, Math.round((options.longestSeconds ?? 28) / FRAME_SECONDS));
  const lowestLevel = options.lowestLevel ?? 200;

  let open = new Int16Array(FRAME);
  let filled = 0;
  /** The number of complete frames. */
  let count = 0;
  let noise = 0;
  let speaking = false;
  /** The frames of the open sentence, or the last quiet frames before the next one. */
  let frames: Int16Array[] = [];
  /** The loud frames in a row before a sentence, or the quiet frames in a row in it. */
  let run = 0;
  /** The level of the quietest frame of the open sentence. */
  let quietest = Infinity;

  /** This function closes the open sentence without its last `drop` frames. */
  const close = (drop: number): SentenceEvent => {
    const start = (count - frames.length) * FRAME_SECONDS;
    const kept = frames.slice(0, frames.length - drop);
    const samples = new Int16Array(kept.length * FRAME);
    kept.forEach((frame, index) => samples.set(frame, index * FRAME));
    // The next sentence can start with these quiet frames
    frames = frames.slice(frames.length - Math.min(drop, EDGE_FRAMES));
    speaking = false;
    run = 0;
    return { kind: "sentence", start, end: start + kept.length * FRAME_SECONDS, samples };
  };

  const add = (frame: Int16Array): SentenceEvent | undefined => {
    const level = levelOf(frame);
    const loud = level > Math.max(lowestLevel, noise * LOUDER);
    count += 1;
    frames.push(frame);
    if (!speaking) {
      if (frames.length > EDGE_FRAMES + START_FRAMES) frames.shift();
      if (!loud) noise += (level - noise) * NOISE_STEP;
      run = loud ? run + 1 : 0;
      if (run < START_FRAMES) return undefined;
      speaking = true;
      run = 0;
      quietest = Infinity;
      return { kind: "speech", start: (count - START_FRAMES) * FRAME_SECONDS };
    }
    run = loud ? 0 : run + 1;
    quietest = Math.min(quietest, level);
    if (run >= pauseFrames) return close(Math.max(0, run - EDGE_FRAMES));
    if (frames.length < longestFrames) return undefined;
    // A steady noise has no quiet frame. Then its level is the new level of the noise, and it starts no more sentences
    noise = Math.max(noise, quietest);
    return close(0);
  };

  return {
    push(samples) {
      const events: SentenceEvent[] = [];
      for (let at = 0; at < samples.length; ) {
        const part = samples.subarray(at, at + FRAME - filled);
        open.set(part, filled);
        filled += part.length;
        at += part.length;
        if (filled < FRAME) break;
        const event = add(open);
        open = new Int16Array(FRAME);
        filled = 0;
        if (event !== undefined) events.push(event);
      }
      return events;
    },
    end() {
      if (!speaking) return [];
      return [close(Math.max(0, run - EDGE_FRAMES))];
    },
  };
}

/** This function gives the bytes of a WAV file with the samples: 16-bit PCM, mono, at 16 kHz. */
export function wavOfSamples(samples: Int16Array): Uint8Array {
  const bytes = new Uint8Array(44 + samples.length * 2);
  const view = new DataView(bytes.buffer);
  const tag = (at: number, text: string): void => {
    for (let index = 0; index < text.length; index++) bytes[at + index] = text.charCodeAt(index);
  };
  tag(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  tag(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, LIVE_SAMPLE_RATE, true);
  view.setUint32(28, LIVE_SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  tag(36, "data");
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((sample, index) => view.setInt16(44 + index * 2, sample, true));
  return bytes;
}
