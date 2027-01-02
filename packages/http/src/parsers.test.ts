/**
 * The stream parsers: the lines of NDJSON and the events of an event stream. The chunks break
 * lines, line ends and characters at each place.
 */

import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { HttpError } from "./errors.js";
import { ndjsonLines, sseEvents, type ServerSentEvent } from "./parsers.js";

async function* chunksOf(...chunks: Array<string | Uint8Array>): AsyncGenerator<Uint8Array | string> {
  for (const chunk of chunks) yield typeof chunk === "string" ? Buffer.from(chunk) : chunk;
}

async function collect<T>(items: AsyncIterable<T>): Promise<T[]> {
  const out: T[] = [];
  for await (const item of items) out.push(item);
  return out;
}

/** Each split of a text into two chunks, at each byte. */
function* splits(text: string): Generator<[Uint8Array, Uint8Array]> {
  const bytes = Buffer.from(text);
  for (let at = 0; at <= bytes.length; at++) yield [bytes.subarray(0, at), bytes.subarray(at)];
}

describe("ndjsonLines", () => {
  it("gives each line that is not blank, with its number", async () => {
    const lines = await collect(ndjsonLines(chunksOf('{"a":1}\n\n  \n[2]\r\n"three"'), 100));
    expect(lines).toEqual([
      { line: 1, text: '{"a":1}' },
      { line: 4, text: "[2]" },
      { line: 5, text: '"three"' },
    ]);
  });

  it("skips the keep-alive lines of a server: blank lines in their own chunks, between the parts of a line too", async () => {
    // The keep-alive line of wire protocol v1 is a lone LF (WIRE-PROTOCOL.md). A CRLF is blank too.
    const lines = await collect(ndjsonLines(chunksOf("\n", '{"a":1}\n', "\n", "\n", '{"b"', ":2}\n", "\r\n", "\n"), 100));
    expect(lines).toEqual([
      { line: 2, text: '{"a":1}' },
      { line: 5, text: '{"b":2}' },
    ]);
  });

  it("gives the same lines for each split of the bytes", async () => {
    const text = '﻿{"name":"Zoë 🎉"}\r\n{"b":2}\n';
    for (const [first, second] of splits(text)) {
      const lines = await collect(ndjsonLines(chunksOf(first, second), 100));
      expect(lines.map((line) => JSON.parse(line.text))).toEqual([{ name: "Zoë 🎉" }, { b: 2 }]);
    }
  });

  it("refuses a line of more than maxLineBytes bytes", async () => {
    await expect(collect(ndjsonLines(chunksOf("12345\n"), 5))).resolves.toHaveLength(1);
    await expect(collect(ndjsonLines(chunksOf("12345\r\n"), 5))).resolves.toHaveLength(1);
    await expect(collect(ndjsonLines(chunksOf("123456\n"), 5))).rejects.toMatchObject({ code: "LINE_TOO_LARGE" });
    await expect(collect(ndjsonLines(chunksOf("1\n", "23", "4567"), 5))).rejects.toThrow(/line 2 has more than 5 bytes/);
    // A line without its end: the limit applies before the end arrives
    const endless = async function* (): AsyncGenerator<Uint8Array> {
      for (;;) yield Buffer.alloc(1000, 0x61);
    };
    await expect(collect(ndjsonLines(endless(), 5000))).rejects.toBeInstanceOf(HttpError);
  });
});

describe("sseEvents", () => {
  const events = (text: string, max = 1000): Promise<ServerSentEvent[]> => collect(sseEvents(chunksOf(text), max));

  it("parses the events of the HTML standard", async () => {
    const text = ": a comment\n\ndata: first\ndata: second\n\nevent: add\ndata: 73857293\nid: 7\n\ndata\ndata\n\ndata:  two spaces\n\ndata:x\nretry: 3000\n\n";
    expect(await events(text)).toEqual([
      { event: "message", data: "first\nsecond" },
      { event: "add", data: "73857293", id: "7" },
      { event: "message", data: "\n", id: "7" },
      { event: "message", data: " two spaces", id: "7" },
      { event: "message", data: "x", id: "7", retry: 3000 },
    ]);
  });

  it("does not send an event without data, nor the last event without its blank line", async () => {
    expect(await events("event: ping\n\nid: 1\n\ndata: kept\n\ndata: lost")).toEqual([{ event: "message", data: "kept", id: "1" }]);
  });

  it("resets the event ID with an empty id, and ignores an id with NUL and a bad retry", async () => {
    expect(await events("id: 5\ndata: a\n\nid\ndata: b\n\nid: x\u0000y\nretry: 1s\ndata: c\n\n")).toEqual([
      { event: "message", data: "a", id: "5" },
      { event: "message", data: "b" },
      { event: "message", data: "c" },
    ]);
  });

  it("accepts CR, LF and CRLF as line ends, also across chunks", async () => {
    const text = "﻿data: a\rdata: é\r\n\r\ndata: b\n\ndata: c\r\r";
    const expected = [
      { event: "message", data: "a\né" },
      { event: "message", data: "b" },
      { event: "message", data: "c" },
    ];
    for (const [first, second] of splits(text)) {
      expect(await collect(sseEvents(chunksOf(first, second), 1000))).toEqual(expected);
    }
    // An empty chunk between a CR and its LF
    expect(await collect(sseEvents(chunksOf("data: a\r", "", "\n\r\n"), 1000))).toEqual([{ event: "message", data: "a" }]);
  });

  it("refuses an event of more than maxEventBytes bytes", async () => {
    await expect(events("data: 123\ndata: 456\n\n", 8)).resolves.toEqual([{ event: "message", data: "123\n456" }]);
    await expect(events("data: 1234\ndata: 5678\n\n", 8)).rejects.toMatchObject({ code: "EVENT_TOO_LARGE" });
    const endless = async function* (): AsyncGenerator<Uint8Array> {
      yield Buffer.from("data: ");
      for (;;) yield Buffer.alloc(1000, 0x61);
    };
    await expect(collect(sseEvents(endless(), 5000))).rejects.toBeInstanceOf(HttpError);
  });

  it("keeps the reconnection time of a block without data for the next event", async () => {
    expect(await events("retry: 3000\n\ndata: a\n\ndata: b\n\n")).toEqual([
      { event: "message", data: "a", retry: 3000 },
      { event: "message", data: "b" },
    ]);
  });

  it("ignores a reconnection time that is not a safe integer, and the stream goes on", async () => {
    for (const time of ["9007199254740993", "9".repeat(400)]) {
      expect(await events(`retry: ${time}\ndata: a\n\n`), time).toEqual([{ event: "message", data: "a" }]);
    }
    expect(await events("retry: 9007199254740991\ndata: a\n\n")).toEqual([{ event: "message", data: "a", retry: 9007199254740991 }]);
  });

  it("removes the byte order mark of text chunks, as it does of bytes", async () => {
    const texts = async function* (): AsyncGenerator<string> {
      yield* ["", "\uFEFFdata: a\n\n", "\uFEFFdata: b\n\n"];
    };
    // A mark after the start is a part of the name of the field
    expect(await collect(sseEvents(texts(), 1000))).toEqual([{ event: "message", data: "a" }]);
  });

  it("counts the bytes of a part of a line as it counts the bytes of a complete line", async () => {
    // 8 bytes of data in a line of 14 bytes
    const text = "data: 12345678\n\n";
    for (const [first, second] of splits(text)) expect(await collect(sseEvents(chunksOf(first, second), 8))).toEqual([{ event: "message", data: "12345678" }]);
    for (const [first, second] of splits("data: 123456789\n\n")) {
      await expect(collect(sseEvents(chunksOf(first, second), 8))).rejects.toMatchObject({ code: "EVENT_TOO_LARGE" });
    }
    // The value of another field has the same limit, in one chunk and in two
    for (const [first, second] of splits("id: 123456789\ndata: a\n\n")) {
      await expect(collect(sseEvents(chunksOf(first, second), 8))).rejects.toMatchObject({ code: "EVENT_TOO_LARGE" });
    }
  });

  it("does not count a comment or an unknown field, in one chunk or in many", async () => {
    const long = "c".repeat(100);
    const text = `: ${long}\n${long}\nother: ${long}\ndata: a\n\n`;
    for (const [first, second] of splits(text)) expect(await collect(sseEvents(chunksOf(first, second), 8))).toEqual([{ event: "message", data: "a" }]);
  });

  it("takes a CRLF whose bytes are in two chunks as one line end", async () => {
    // Two line ends would be a blank line: two events and not one
    expect(await collect(sseEvents(chunksOf("data: a\r", "\ndata: b\n\n"), 1000))).toEqual([{ event: "message", data: "a\nb" }]);
  });
});

describe("the parsers at each cut and at the limit", () => {
  /** The items before the end, and the code of the error. */
  async function outcome<T>(items: AsyncIterable<T>): Promise<{ items: T[]; code: string | undefined }> {
    const out: T[] = [];
    try {
      for await (const item of items) out.push(item);
    } catch (error) {
      if (!(error instanceof HttpError)) throw error;
      return { items: out, code: error.code };
    }
    return { items: out, code: undefined };
  }

  /** The bytes of a text in chunks. Each cut is a number that the length of the text brings into its range. */
  function cutAt(text: string, cuts: readonly number[]): Uint8Array[] {
    const bytes = Buffer.from(text);
    const places = [0, ...cuts.map((cut) => cut % (bytes.length + 1)).sort((a, b) => a - b), bytes.length];
    return places.slice(1).map((end, index) => bytes.subarray(places[index], end));
  }

  const cuts = fc.array(fc.nat(), { maxLength: 8 });
  const limit = fc.integer({ min: 1, max: 12 });
  const joinedPieces = (...pieces: string[]) => fc.array(fc.constantFrom(...pieces), { maxLength: 30 }).map((list) => list.join(""));

  it("gives the same events and the same error for each list of cuts", async () => {
    const text = joinedPieces("data: ", "data", ":", "id:", "event: ", "retry: 12", "\n", "\r", "\r\n", "\n\n", "é", "🎉", "a", " ", "\uFEFF", "other");
    await fc.assert(
      fc.asyncProperty(text, cuts, limit, async (stream, at, max) => {
        const whole = await outcome(sseEvents(chunksOf(stream), max));
        expect(await outcome(sseEvents(chunksOf(...cutAt(stream, at)), max))).toEqual(whole);
      }),
      { numRuns: 500 },
    );
  });

  it("gives the same lines and the same error for each list of cuts", async () => {
    const text = joinedPieces("[1]", "\n", "\r\n", "\r", "é", "🎉", "a", " ", "\uFEFF", "12345");
    await fc.assert(
      fc.asyncProperty(text, cuts, limit, async (stream, at, max) => {
        const whole = await outcome(ndjsonLines(chunksOf(stream), max));
        expect(await outcome(ndjsonLines(chunksOf(...cutAt(stream, at)), max))).toEqual(whole);
      }),
      { numRuns: 500 },
    );
  });
});

describe("the work for one long line in small chunks", () => {
  /** This function counts the characters and the bytes that the search functions get during the work. */
  async function countWork(work: () => Promise<void>): Promise<number> {
    let count = 0;
    const restore: Array<() => void> = [];
    const watch = <K extends string>(owner: Record<K, (...args: never[]) => unknown>, name: K, cost: (self: unknown, args: readonly unknown[]) => number): void => {
      const original = owner[name];
      restore.push(() => (owner[name] = original));
      owner[name] = function (this: unknown, ...args: never[]): unknown {
        count += cost(this, args);
        return original.apply(this, args);
      };
    };
    const ownSize = (self: unknown): number => (self as string).length;
    const firstSize = (_self: unknown, args: readonly unknown[]): number => (args[0] as string).length;
    watch(String.prototype, "charCodeAt", () => 1);
    watch(String.prototype, "indexOf", ownSize);
    watch(RegExp.prototype, "exec", firstSize);
    watch(Buffer, "byteLength", firstSize);
    watch(Buffer, "concat", (_self, args) => (args[0] as readonly Uint8Array[]).reduce((sum, part) => sum + part.length, 0));
    watch(Buffer.prototype, "indexOf", ownSize);
    try {
      await work();
    } finally {
      for (const undo of restore) undo();
    }
    return count;
  }

  it.each(["sse", "ndjson"] as const)("grows as the line does in %s, not as its square", async (format) => {
    const work = (size: number): Promise<number> => {
      const line = Buffer.from(format === "sse" ? `data: ${"x".repeat(size)}\n\n` : `"${"x".repeat(size)}"\n`);
      const chunks = async function* (): AsyncGenerator<Uint8Array> {
        for (let at = 0; at < line.length; at += 16) yield line.subarray(at, at + 16);
      };
      return countWork(async () => {
        let items = 0;
        for await (const item of format === "sse" ? sseEvents(chunks(), 1_000_000) : ndjsonLines(chunks(), 1_000_000)) items += item === undefined ? 0 : 1;
        if (items !== 1) throw new Error(`${items} items`);
      });
    };
    const growth = (await work(8_000)) / (await work(2_000));
    expect(growth).toBeGreaterThan(3);
    expect(growth).toBeLessThan(5);
  });
});
