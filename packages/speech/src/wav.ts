/**
 * The reader of the header of a WAV file.
 */

/** The facts of a WAV file. */
export interface WavFacts {
  readonly sampleRate: number;
  readonly seconds: number;
}

/** The header of a WAV file, up to the first byte of its samples. */
export interface WavHeader {
  /** The format code. For an extensible header it is the code of the sub-format. */
  readonly format: number;
  readonly bitsPerSample: number;
  readonly sampleRate: number;
  readonly byteRate: number;
  /** The place of the first sample, in bytes from the start of the file. */
  readonly start: number;
  /** The length of the samples in bytes, as the header tells it. The file can have fewer bytes. */
  readonly size: number;
}

/** The format code that puts the real code in the sub-format. */
const EXTENSIBLE = 0xfffe;

/**
 * This function reads the header of a WAV file from its first bytes. It gives `undefined` for bytes that are no WAV
 * file, for samples with no format before them, and when the header does not end in these bytes.
 */
export function readWavHeader(head: Uint8Array): WavHeader | undefined {
  const view = new DataView(head.buffer, head.byteOffset, head.byteLength);
  const tag = (at: number): string => String.fromCharCode(...head.subarray(at, at + 4));
  if (head.length < 12 || tag(0) !== "RIFF" || tag(8) !== "WAVE") return undefined;
  let format: Omit<WavHeader, "start" | "size"> | undefined;
  // A chunk is a tag of 4 bytes, a size of 4 bytes and the data. Data with an odd size has one more byte
  for (let at = 12; at + 8 <= head.length; ) {
    const size = view.getUint32(at + 4, true);
    const start = at + 8;
    if (tag(at) === "data") return format === undefined ? undefined : { ...format, start, size };
    if (tag(at) === "fmt ") {
      if (size < 16 || start + size > head.length) return undefined;
      const code = view.getUint16(start, true);
      format = {
        format: code === EXTENSIBLE && size >= 26 ? view.getUint16(start + 24, true) : code,
        bitsPerSample: view.getUint16(start + 14, true),
        sampleRate: view.getUint32(start + 4, true),
        byteRate: view.getUint32(start + 8, true),
      };
    }
    at = start + size + (size % 2);
  }
  return undefined;
}

/**
 * This function reads the facts of a whole WAV file. It gives `undefined` for bytes that are no WAV file, and for a file
 * with fewer samples than its header tells. A program that still writes the file gives such bytes.
 */
export function readWav(bytes: Uint8Array): WavFacts | undefined {
  const header = readWavHeader(bytes);
  if (header === undefined || header.byteRate === 0 || header.start + header.size > bytes.length) return undefined;
  return { sampleRate: header.sampleRate, seconds: header.size / header.byteRate };
}
