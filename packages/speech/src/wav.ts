/**
 * The reader of the header of a WAV file.
 */

/** The facts of a WAV file. */
export interface WavFacts {
  readonly sampleRate: number;
  readonly seconds: number;
}

/**
 * This function reads the header of a WAV file. It gives `undefined` for bytes that are no WAV file, and for a file with
 * fewer samples than its header tells. A program that still writes the file gives such bytes.
 */
export function readWav(bytes: Uint8Array): WavFacts | undefined {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (at: number): string => String.fromCharCode(...bytes.subarray(at, at + 4));
  if (bytes.length < 12 || tag(0) !== "RIFF" || tag(8) !== "WAVE") return undefined;
  let format: { readonly sampleRate: number; readonly byteRate: number } | undefined;
  // A chunk is a tag of 4 bytes, a size of 4 bytes and the data. Data with an odd size has one more byte
  for (let at = 12; at + 8 <= bytes.length; ) {
    const size = view.getUint32(at + 4, true);
    const end = at + 8 + size;
    if (end > bytes.length) return undefined;
    if (tag(at) === "fmt " && size >= 16) format = { sampleRate: view.getUint32(at + 12, true), byteRate: view.getUint32(at + 16, true) };
    if (tag(at) === "data") return format === undefined || format.byteRate === 0 ? undefined : { sampleRate: format.sampleRate, seconds: size / format.byteRate };
    at = end + (size % 2);
  }
  return undefined;
}
