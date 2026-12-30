/**
 * The rule for a recording with no sound. A speech model can write words for such a recording, for
 * example a polite phrase that nobody said. The JSON of `whisper-cli` 1.9.6 has no probability of
 * no speech, so this rule reads the audio.
 *
 * - The rule reads WAV files with 16-bit PCM samples, the input of a whisper.cpp build with no
 *   ffmpeg. For each other file it gives no answer, and the text of the engine stays.
 * - The rule is about sound, not about speech. A recording of noise has sound, so its text stays.
 */

import { open } from "node:fs/promises";

/**
 * The largest sample of a recording with no sound, in steps of a 16-bit sample. Full scale is
 * 32768 steps, so 3 steps are 81 dB below it. The rounding and the dither of a converter stay in
 * this range. The number is a bound from the format, not a fit on recordings of speech.
 */
export const SILENT_PEAK = 3;

/** The part of a WAV file that holds its samples, in bytes from the start of the file. */
export interface WavSamples {
  readonly start: number;
  /** The end of the samples. It is `Infinity` when the header of a stream gives no length. */
  readonly end: number;
}

/** The format code of PCM samples, and the code that puts the real code in the sub-format. */
const PCM = 1;
const EXTENSIBLE = 0xfffe;

/** The length that a program writes when it does not know the length of its stream. */
const UNKNOWN_LENGTH = 0xffffffff;

/**
 * This function finds the 16-bit PCM samples of a WAV file from its first bytes. It gives
 * `undefined` for each other format, and when the header does not end in these bytes.
 */
export function wavSamples(head: Uint8Array): WavSamples | undefined {
  const view = new DataView(head.buffer, head.byteOffset, head.byteLength);
  const tag = (at: number): string => String.fromCharCode(...head.subarray(at, at + 4));
  if (head.length < 12 || tag(0) !== "RIFF" || tag(8) !== "WAVE") return undefined;
  let pcm16 = false;
  // Each chunk has a name of 4 bytes, a length of 4 bytes, and its bytes with an even count
  for (let at = 12; at + 8 <= head.length; ) {
    const name = tag(at);
    const length = view.getUint32(at + 4, true);
    const start = at + 8;
    if (name === "data") return pcm16 ? { start, end: length === UNKNOWN_LENGTH ? Infinity : start + length } : undefined;
    if (name === "fmt ") {
      if (length < 16 || start + length > head.length) return undefined;
      const code = view.getUint16(start, true);
      const format = code === EXTENSIBLE && length >= 26 ? view.getUint16(start + 24, true) : code;
      pcm16 = format === PCM && view.getUint16(start + 14, true) === 16;
    }
    at = start + length + (length % 2);
  }
  return undefined;
}

/** The bytes of one read of the file. The header must end in the first read. */
const READ_BYTES = 65_536;

/**
 * This function tells whether a recording has no sound: no sample is larger than `SILENT_PEAK`. It
 * gives `undefined` when it cannot read the samples, or when the file has none. The read ends at the first larger sample, so
 * a recording with sound costs one short read.
 */
export async function isSilentRecording(path: string): Promise<boolean | undefined> {
  let file;
  try {
    file = await open(path, "r");
  } catch {
    // The engine reads the file first, and its error is the error of the call
    return undefined;
  }
  try {
    const buffer = Buffer.alloc(READ_BYTES);
    const head = await file.read(buffer, 0, READ_BYTES, 0);
    const samples = wavSamples(buffer.subarray(0, head.bytesRead));
    if (samples === undefined) return undefined;
    let at = samples.start;
    while (at < samples.end) {
      const { bytesRead } = await file.read(buffer, 0, Math.min(READ_BYTES, samples.end - at), at);
      const whole = bytesRead - (bytesRead % 2);
      if (whole === 0) break;
      for (let offset = 0; offset < whole; offset += 2) if (Math.abs(buffer.readInt16LE(offset)) > SILENT_PEAK) return false;
      at += whole;
    }
    // A program that stops early leaves the length 0 in the header, and the file can have speech
    return at > samples.start ? true : undefined;
  } catch {
    return undefined;
  } finally {
    await file.close();
  }
}
