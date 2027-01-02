/**
 * The stream parsers of the HTTP procedures: the lines of NDJSON and the events of an event
 * stream (the `text/event-stream` format of the HTML standard). Each parser reads chunks of
 * bytes, so a line or a character can arrive in two chunks.
 */

import { HttpError } from "./errors.js";

/** One line of an NDJSON stream. */
export interface NdjsonLine {
  /** The number of the line: the first line is 1. Blank lines count. */
  readonly line: number;
  readonly text: string;
}

const LF = 0x0a;
const CR = 0x0d;
const BYTE_ORDER_MARK = 0xfeff;

function bytesOf(chunk: Uint8Array | string): Buffer {
  return typeof chunk === "string" ? Buffer.from(chunk) : Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength);
}

/**
 * This function gives each line of a stream of bytes that is not blank. A line ends at LF, and a
 * CR before the LF is removed. A line of more than `maxLineBytes` bytes throws `LINE_TOO_LARGE`.
 * The last line can end without LF. A byte order mark at the start is removed.
 */
export async function* ndjsonLines(chunks: AsyncIterable<Uint8Array | string>, maxLineBytes: number, label = "http.ndjson"): AsyncGenerator<NdjsonLine, void, undefined> {
  let pending: Buffer[] = [];
  let pendingSize = 0;
  let number = 0;
  const tooLarge = (): HttpError => new HttpError("LINE_TOO_LARGE", `${label}: line ${number + 1} has more than ${maxLineBytes} bytes (maxLineBytes)`);
  const finish = (last: Buffer): NdjsonLine | undefined => {
    let bytes = pending.length === 0 ? last : Buffer.concat([...pending, last]);
    pending = [];
    pendingSize = 0;
    if (bytes.length > 0 && bytes[bytes.length - 1] === CR) bytes = bytes.subarray(0, bytes.length - 1);
    if (bytes.length > maxLineBytes) throw tooLarge();
    number++;
    let text = bytes.toString("utf8");
    if (number === 1 && text.charCodeAt(0) === BYTE_ORDER_MARK) text = text.slice(1);
    return text.trim() === "" ? undefined : { line: number, text };
  };
  for await (const chunk of chunks) {
    const buffer = bytesOf(chunk);
    let start = 0;
    for (;;) {
      const end = buffer.indexOf(LF, start);
      if (end < 0) break;
      if (pendingSize + (end - start) > maxLineBytes + 1) throw tooLarge();
      const line = finish(buffer.subarray(start, end));
      if (line) yield line;
      start = end + 1;
    }
    if (start < buffer.length) {
      const rest = buffer.subarray(start);
      pendingSize += rest.length;
      // One more byte for a CR before the LF
      if (pendingSize > maxLineBytes + 1) throw tooLarge();
      pending.push(Buffer.from(rest));
    }
  }
  if (pendingSize > 0) {
    const line = finish(Buffer.alloc(0));
    if (line) yield line;
  }
}

/** One server-sent event. */
export interface ServerSentEvent {
  /** The type of the event: the `event` field, or `message`. */
  readonly event: string;
  /** The data: the `data` fields of the event, joined with LF. */
  readonly data: string;
  /** The last event ID: the last `id` field of the stream, when it is not empty. */
  readonly id?: string;
  /** The reconnection time that the event gave with a `retry` field, in milliseconds. */
  readonly retry?: number;
}

/** The fields of an event that the parser reads. It ignores each other field. */
const FIELDS: ReadonlySet<string> = new Set(["event", "data", "id", "retry"]);

/** The length of the longest name in `FIELDS`. */
const LONGEST_FIELD = 5;

/**
 * This function gives each event of an event stream. It obeys the parse rules of the HTML
 * standard: a line ends at CR, LF or CRLF, a blank line sends the event, a line that starts with a
 * colon is a comment, and an event without data is not sent. At the end of the stream, an event
 * without its blank line is not sent. A byte order mark at the start is removed.
 *
 * - The data of an event and the value of each other field have the limit of `maxEventBytes` bytes. A larger one throws
 *   `EVENT_TOO_LARGE`. The names of the fields, the comments and the unknown fields do not count.
 * - A `retry` field in a block without data goes to the next event.
 * - Each character is read one time. Thus the time does not depend on the size of the chunks.
 */
export async function* sseEvents(chunks: AsyncIterable<Uint8Array | string>, maxEventBytes: number, label = "http.sse"): AsyncGenerator<ServerSentEvent, void, undefined> {
  // The decoder keeps a character whose bytes are in two chunks
  const decoder = new TextDecoder("utf-8", { ignoreBOM: true });
  let started = false;
  let skipLf = false;
  // The line that is not complete. The parser keeps nothing of a comment and of an unknown field
  let part: "name" | "value" | "skip" = "name";
  let name = "";
  let value = "";
  let valueBytes = 0;
  let spaceRead = false;
  // The event that is not sent
  let data = "";
  let dataBytes = 0;
  let eventType = "";
  let lastEventId = "";
  let retry: number | undefined;

  /** The event of a blank line, or undefined. */
  const dispatch = (): ServerSentEvent | undefined => {
    const type = eventType;
    eventType = "";
    if (data === "") return undefined;
    const event: ServerSentEvent = {
      event: type === "" ? "message" : type,
      data: data.slice(0, -1),
      ...(lastEventId !== "" ? { id: lastEventId } : {}),
      ...(retry !== undefined ? { retry } : {}),
    };
    data = "";
    dataBytes = 0;
    retry = undefined;
    return event;
  };

  /** This function adds a part of a line. The same rule counts the bytes of a complete line and of a part. */
  const append = (segment: string): void => {
    if (part === "skip") return;
    let rest = segment;
    if (part === "name") {
      const colon = rest.indexOf(":");
      const end = colon < 0 ? rest.length : colon;
      if (name.length + end <= LONGEST_FIELD) name += rest.slice(0, end);
      else part = "skip";
      if (colon < 0 || part === "skip") return;
      if (!FIELDS.has(name)) {
        part = "skip";
        return;
      }
      part = "value";
      rest = rest.slice(colon + 1);
      if (rest === "") return;
    }
    // One space after the colon is not a part of the value
    if (!spaceRead) {
      spaceRead = true;
      if (rest.startsWith(" ")) rest = rest.slice(1);
    }
    value += rest;
    valueBytes += Buffer.byteLength(rest);
    if (valueBytes + (name === "data" ? dataBytes : 0) > maxEventBytes) {
      throw new HttpError("EVENT_TOO_LARGE", `${label}: an event has more than ${maxEventBytes} bytes (maxEventBytes)`);
    }
  };

  /** This function ends a line. It gives the event of a blank line. */
  const endLine = (): ServerSentEvent | undefined => {
    const event = part === "name" && name === "" ? dispatch() : undefined;
    if (part !== "skip") {
      switch (name) {
        case "event":
          eventType = value;
          break;
        case "data":
          data += `${value}\n`;
          dataBytes += valueBytes + 1;
          break;
        case "id":
          if (!value.includes("\u0000")) lastEventId = value;
          break;
        case "retry":
          // A larger number is not a time that the output can have
          if (/^[0-9]+$/.test(value) && Number.isSafeInteger(Number(value))) retry = Number(value);
          break;
        default:
          break;
      }
    }
    part = "name";
    name = "";
    value = "";
    valueBytes = 0;
    spaceRead = false;
    return event;
  };

  for await (const chunk of chunks) {
    const text = typeof chunk === "string" ? chunk : decoder.decode(chunk, { stream: true });
    if (text === "") continue;
    let at = 0;
    if (!started) {
      started = true;
      if (text.charCodeAt(0) === BYTE_ORDER_MARK) at = 1;
    } else if (skipLf && text.charCodeAt(0) === LF) {
      at = 1;
    }
    skipLf = false;
    const lineEnd = /[\r\n]/g;
    while (at < text.length) {
      lineEnd.lastIndex = at;
      const end = lineEnd.exec(text)?.index;
      append(text.slice(at, end));
      if (end === undefined) break;
      const event = endLine();
      if (event) yield event;
      at = end + 1;
      if (text.charCodeAt(end) !== CR) continue;
      // A CR at the end of a chunk: an LF at the start of the next chunk is the same line end
      if (at === text.length) skipLf = true;
      else if (text.charCodeAt(at) === LF) at++;
    }
  }
}
