/** The cut of a live sound into sentences: the pauses, the noise of a room, the longest sentence, and chunks of each size. */

import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { soundOf, type Part } from "../test/sounds.js";
import { createSentenceCutter, LIVE_SAMPLE_RATE, wavOfSamples, type SentenceEvent, type SentenceOptions } from "./sentence.js";

/** The events of a sound in chunks of the sizes, and then of 20 ms. */
function cut(sound: Int16Array, sizes: readonly number[] = [], options: SentenceOptions = {}): SentenceEvent[] {
  const cutter = createSentenceCutter(options);
  const events: SentenceEvent[] = [];
  for (let at = 0, index = 0; at < sound.length; index++) {
    const size = sizes[index] ?? 320;
    events.push(...cutter.push(sound.subarray(at, at + size)));
    at += size;
  }
  return [...events, ...cutter.end()];
}

/** The kind and the times of each event, with two digits. */
const times = (events: readonly SentenceEvent[]): unknown[] => events.map((event) => [event.kind, Number(event.start.toFixed(2)), ...(event.kind === "sentence" ? [Number(event.end.toFixed(2))] : [])]);

describe("the cut of a live sound into sentences", () => {
  it("gives each sentence after its pause, with 200 ms of quiet sound on each side", () => {
    const events = cut(soundOf([[1000, 0], [1000, 3000], [800, 0], [500, 3000], [700, 0]]));
    expect(times(events)).toEqual([["speech", 1], ["sentence", 0.8, 2.2], ["speech", 2.8], ["sentence", 2.6, 3.5]]);
  });

  it("gives the exact samples of the sentence", () => {
    const sound = soundOf([[400, 0], [600, 3000], [900, 0]]);
    const [, sentence] = cut(sound) as [SentenceEvent, Extract<SentenceEvent, { kind: "sentence" }>];
    expect(sentence.samples).toEqual(sound.slice(0.2 * LIVE_SAMPLE_RATE, 1.2 * LIVE_SAMPLE_RATE));
  });

  it("keeps a short pause in the sentence, and the option pauseMs sets the pause", () => {
    const sound = soundOf([[300, 0], [500, 3000], [400, 0], [500, 3000], [900, 0]]);
    expect(cut(sound).filter(({ kind }) => kind === "sentence")).toHaveLength(1);
    expect(cut(sound, [], { pauseMs: 300 }).filter(({ kind }) => kind === "sentence")).toHaveLength(2);
  });

  it("gives nothing for silence, a quiet room and a click", () => {
    expect(cut(soundOf([[3000, 0]]))).toEqual([]);
    expect(cut(soundOf([[3000, 150]]))).toEqual([]);
    expect(cut(soundOf([[500, 0], [40, 9000], [900, 0]]))).toEqual([]);
  });

  it("hears a person above the noise of a loud room", () => {
    // The noise comes up slowly, and it stays below three times the level before
    const noise: Part[] = [150, 190, 300, 420].map((level) => [1000, level] as const);
    const events = cut(soundOf([...noise, [1000, 4000], [1000, 420]]));
    expect(times(events)).toEqual([["speech", 4], ["sentence", 3.8, 5.2]]);
  });

  it("cuts a sentence with no pause at the longest length, and a steady noise starts no second one", () => {
    const options = { longestSeconds: 2 };
    expect(times(cut(soundOf([[200, 0], [6000, 3000]]), [], options))).toEqual([["speech", 0.2], ["sentence", 0, 2]]);
    // Speech has quiet moments, so it goes on in the next sentence
    const speech: Part[] = Array.from({ length: 8 }, () => [[500, 3000], [100, 0]] as Part[]).flat();
    expect(cut(soundOf(speech), [], options).filter(({ kind }) => kind === "sentence").length).toBeGreaterThan(1);
  });

  it("gives the open sentence at the end of the sound", () => {
    expect(times(cut(soundOf([[200, 0], [500, 3000]])))).toEqual([["speech", 0.2], ["sentence", 0, 0.7]]);
  });

  it("gives the same events for chunks of each size", () => {
    const sound = soundOf([[300, 0], [700, 3000], [800, 100], [400, 2000], [900, 0]]);
    const expected = cut(sound);
    expect(expected).toHaveLength(4);
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 1, max: 9000 }), { maxLength: 60 }), (sizes) => {
        expect(cut(sound, sizes)).toEqual(expected);
      }),
      { seed: 502, numRuns: 60 },
    );
  });

  it("writes a WAV file that has the samples", () => {
    const samples = Int16Array.from([0, 1, -1, 32767, -32768]);
    const wav = Buffer.from(wavOfSamples(samples));
    expect([wav.toString("latin1", 0, 4), wav.readUInt32LE(4), wav.toString("latin1", 8, 16)]).toEqual(["RIFF", wav.length - 8, "WAVEfmt "]);
    // PCM, one channel, 16 kHz, 32000 bytes each second, 2 bytes for each sample, 16 bits
    expect([wav.readUInt16LE(20), wav.readUInt16LE(22), wav.readUInt32LE(24), wav.readUInt32LE(28), wav.readUInt16LE(32), wav.readUInt16LE(34)]).toEqual([1, 1, 16000, 32000, 2, 16]);
    expect([wav.toString("latin1", 36, 40), wav.readUInt32LE(40)]).toEqual(["data", 10]);
    expect(Array.from(samples, (_, index) => wav.readInt16LE(44 + index * 2))).toEqual([...samples]);
  });
});
