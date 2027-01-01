/**
 * Recordings with no speech, made from seeds. The repository thus holds no voice of a person and no
 * audio file. Each run of the tests, on each computer, makes the same samples.
 */

import { random, type Random } from "@mark1russell7/rigor-generators";

/** The sample rate that whisper.cpp reads. */
export const RATE = 16_000;

/** One recording: its name and its 16-bit samples, mono at `RATE`. */
export interface Recording {
  readonly name: string;
  readonly samples: Int16Array;
}

/** This function gives the amplitude of a level in dB below full scale. */
const amplitude = (db: number): number => 32_768 * 10 ** (db / 20);

function made(name: string, seconds: number, sample: (at: number, r: Random) => number): Recording {
  const r = random(`speech recording: ${name}`);
  const samples = Int16Array.from({ length: Math.round(seconds * RATE) }, (_, at) => Math.max(-32_768, Math.min(32_767, Math.round(sample(at, r)))));
  return { name, samples };
}

/** This function gives noise as a fan makes it: white noise through a low-pass filter of one pole at 200 Hz, and the tone of the blades. */
function fan(): (at: number, r: Random) => number {
  const keep = Math.exp((-2 * Math.PI * 200) / RATE);
  let low = 0;
  return (at, r) => {
    low = keep * low + (1 - keep) * r.normal(0, amplitude(-18));
    return low + amplitude(-50) * Math.sin((2 * Math.PI * 120 * at) / RATE);
  };
}

/** The recordings with no sound: the rule gives no text for them. */
export const SILENT: readonly Recording[] = [
  made("silence, 1 s", 1, () => 0),
  made("silence, 10 s", 10, () => 0),
  made("dither of 1 step, 3 s", 3, (_, r) => r.int(-1, 1)),
  made("hum of 50 Hz at the limit, 3 s", 3, (at) => 3 * Math.sin((2 * Math.PI * 50 * at) / RATE)),
];

/** The recordings with sound and no speech. The rule for silence does not reach them. */
export const NOISE: readonly Recording[] = [
  made("white noise at -60 dB, 3 s", 3, (_, r) => r.normal(0, amplitude(-60))),
  made("white noise at -30 dB, 3 s", 3, (_, r) => r.normal(0, amplitude(-30))),
  made("hum of 50 Hz, 3 s", 3, (at) => amplitude(-30) * Math.sin((2 * Math.PI * 50 * at) / RATE)),
  made("hum of 60 Hz, 3 s", 3, (at) => amplitude(-30) * Math.sin((2 * Math.PI * 60 * at) / RATE)),
  made("clicks, 2 in 1 s, 3 s", 3, (at) => (at % (RATE / 2) < 16 ? amplitude(-12) : 0)),
  made("fan, 3 s", 3, fan()),
];

/** This function gives the bytes of a WAV file with 16-bit PCM samples, mono. */
export function wavOf(samples: Int16Array, rate = RATE): Buffer {
  const head = Buffer.alloc(44);
  head.write("RIFF", 0, "latin1");
  head.writeUInt32LE(36 + samples.length * 2, 4);
  head.write("WAVEfmt ", 8, "latin1");
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(1, 22);
  head.writeUInt32LE(rate, 24);
  head.writeUInt32LE(rate * 2, 28);
  head.writeUInt16LE(2, 32);
  head.writeUInt16LE(16, 34);
  head.write("data", 36, "latin1");
  head.writeUInt32LE(samples.length * 2, 40);
  const body = Buffer.alloc(samples.length * 2);
  samples.forEach((sample, at) => body.writeInt16LE(sample, at * 2));
  return Buffer.concat([head, body]);
}
