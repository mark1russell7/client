/**
 * The split of a stream of output into lines. The output comes in chunks, and a chunk can end in
 * the middle of a line or of a character. The splitter keeps that part until the rest comes. The
 * splitter is pure state with no I/O, so a caller with its own pipes uses it too.
 */

import { StringDecoder } from "node:string_decoder";
import { byteLimitFault } from "./byte-limit.js";

/** The longest line of a splitter by default: 1 MiB of characters. */
export const DEFAULT_MAX_LINE_LENGTH: number = 1024 * 1024;

/** The options of `createLineSplitter`. */
export interface LineSplitterOptions {
  /** A longer line comes out in parts of this many characters (default: 1 MiB). The least is 1. */
  maxLineLength?: number | undefined;
  /** The encoding of a chunk of bytes (default: utf8). A chunk of text is not decoded. */
  encoding?: BufferEncoding | undefined;
}

/** The splitter of a stream of output into lines. */
export interface LineSplitter {
  /** This method adds one chunk, and gives each complete line in it. A line has no line end. */
  push(chunk: string | Uint8Array): string[];
  /** This method gives the last part of the stream, at the end of the stream. The splitter is then empty. */
  flush(): string[];
}

/**
 * This function gives the index where a part ends that starts at `from` and has `max` characters. A character of two UTF-16
 * units stays whole. Then the part is one unit shorter, or one unit longer when `max` is 1.
 */
function partEnd(text: string, from: number, max: number): number {
  const to = from + max;
  const cuts = (text.charCodeAt(to - 1) & 0xfc00) === 0xd800 && (text.charCodeAt(to) & 0xfc00) === 0xdc00;
  return cuts ? to + (max > 1 ? -1 : 1) : to;
}

const withoutReturn = (line: string): string => (line.endsWith("\r") ? line.slice(0, -1) : line);

/**
 * This function makes a splitter of a stream into lines.
 *
 * - A line ends at `\n` or at `\r\n`. At the end of the stream, a last part with no line end is a line.
 * - A chunk of bytes uses `encoding`. A character that a chunk cuts waits for the next chunk.
 * - A line longer than `maxLineLength` comes out in parts of `maxLineLength` characters. A full part
 *   comes out before the end of its line arrives, so one line cannot fill the memory. A part does not
 *   cut a character of two UTF-16 units, for example an emoji.
 *
 * The function throws a `TypeError` for an encoding that `Buffer` does not know. It throws a `RangeError` for a
 * `maxLineLength` that is less than 1 or `NaN`.
 */
export function createLineSplitter(options: LineSplitterOptions = {}): LineSplitter {
  const fault = byteLimitFault("maxLineLength", options.maxLineLength, 1);
  if (fault !== undefined) throw new RangeError(fault);
  const maxLineLength = Math.floor(options.maxLineLength ?? DEFAULT_MAX_LINE_LENGTH);
  const encoding = options.encoding ?? "utf8";
  if (!Buffer.isEncoding(encoding)) throw new TypeError("Unknown encoding: " + String(encoding));
  const decoder = new StringDecoder(encoding);
  // The open line, in the pieces that came. A join at each chunk makes the time grow with the square of the line.
  let open: string[] = [];
  let length = 0;
  const keep = (text: string): void => {
    if (text === "") return;
    open.push(text);
    length += text.length;
  };
  const takeOpen = (): string => {
    const line = open.length === 1 ? open[0]! : open.join("");
    open = [];
    length = 0;
    return line;
  };
  /** This function gives the full parts of `line` before the index `end`. The result is the index of the rest, which is not empty. */
  const fullParts = (line: string, end: number, lines: string[]): number => {
    let at = 0;
    while (end - at > maxLineLength) {
      const to = partEnd(line, at, maxLineLength);
      if (to >= end) break;
      lines.push(line.slice(at, to));
      at = to;
    }
    return at;
  };
  const whole = (line: string, lines: string[]): void => {
    lines.push(line.slice(fullParts(line, line.length, lines)));
  };
  return {
    push(chunk) {
      const text = typeof chunk === "string" ? chunk : decoder.write(Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength));
      const lines: string[] = [];
      let from = 0;
      for (let at = text.indexOf("\n"); at >= 0; at = text.indexOf("\n", from)) {
        keep(text.slice(from, at));
        whole(withoutReturn(takeOpen()), lines);
        from = at + 1;
      }
      keep(text.slice(from));
      // A line without its end yet: give its full parts now, but keep a part that is not empty. Thus the
      // end of a line that fills its last part adds no empty line. A last \r waits, because a \n can follow it.
      if (length > maxLineLength) {
        const rest = takeOpen();
        keep(rest.slice(fullParts(rest, withoutReturn(rest).length, lines)));
      }
      return lines;
    },
    flush() {
      keep(decoder.end());
      const rest = withoutReturn(takeOpen());
      const lines: string[] = [];
      if (rest.length > 0) whole(rest, lines);
      return lines;
    },
  };
}
