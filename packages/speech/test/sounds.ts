/** Sounds for the tests, made from numbers: the repository holds no voice of a person. */

import { LIVE_SAMPLE_RATE } from "../src/sentence.js";

/** One part of a sound: its length in milliseconds and its level. A tone stands for speech. */
export type Part = readonly [ms: number, level: number];

/** This function gives the samples of the parts, each one a tone of 220 Hz with the level as its root mean square. */
export function soundOf(parts: readonly Part[]): Int16Array {
  const samples = parts.flatMap(([ms, level]) => Array.from({ length: (ms * LIVE_SAMPLE_RATE) / 1000 }, (_, index) => Math.round(level * Math.SQRT2 * Math.sin((2 * Math.PI * 220 * index) / LIVE_SAMPLE_RATE))));
  return Int16Array.from(samples);
}

/** This function gives the samples as the base64 text of a push. */
export function base64Of(samples: Int16Array): string {
  const bytes = Buffer.alloc(samples.length * 2);
  samples.forEach((sample, index) => bytes.writeInt16LE(sample, index * 2));
  return bytes.toString("base64");
}
