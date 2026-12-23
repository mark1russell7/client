import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { isIntegerRange } from "@mark1russell7/collections";
import { addRange, base64Size, decodeBase64, encodeBase64, isByteRange, missingRanges, normalizeRanges, planChunks, rangeBytes, type ByteRange } from "./index.js";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/** A second encoder of RFC 4648, bit by bit, as the oracle of the tests. It uses no `btoa`. */
function referenceBase64(bytes: Uint8Array): string {
  let bits = "";
  for (const byte of bytes) bits += byte.toString(2).padStart(8, "0");
  let text = "";
  for (let at = 0; at < bits.length; at += 6) text += ALPHABET[Number.parseInt(bits.slice(at, at + 6).padEnd(6, "0"), 2)];
  return text + "=".repeat((4 - (text.length % 4)) % 4);
}


// A fixed seed: each run draws the same ranges, so a change of the coverage is a change of the code (11-28).
const RUNS = { numRuns: 300, seed: 20_261_129 };

const rangeArb = fc.tuple(fc.nat(500), fc.nat(500)).map(([a, b]): ByteRange => ({ start: Math.min(a, b), end: Math.max(a, b) }));

/** The set of bytes of a list of ranges, as the reference model. */
function bytesOf(ranges: readonly ByteRange[], size = Infinity): Set<number> {
  const set = new Set<number>();
  for (const range of ranges) for (let at = range.start; at < Math.min(range.end, size); at += 1) set.add(at);
  return set;
}

function isNormal(ranges: readonly ByteRange[]): boolean {
  return ranges.every((range, at) => range.end > range.start && (at === 0 || range.start > ranges[at - 1]!.end));
}

describe("byte ranges", () => {
  it("the normal form has the same bytes, and the order of the input does not count", () => {
    fc.assert(
      fc.property(fc.array(rangeArb, { maxLength: 12 }), fc.nat(), (ranges, seed) => {
        const normal = normalizeRanges(ranges);
        expect(isNormal(normal)).toBe(true);
        expect(bytesOf(normal)).toEqual(bytesOf(ranges));
        expect(normalizeRanges(normal)).toEqual(normal);
        const turned = [...ranges.slice(seed % (ranges.length + 1)), ...ranges.slice(0, seed % (ranges.length + 1))].reverse();
        expect(normalizeRanges(turned)).toEqual(normal);
        expect(rangeBytes(ranges)).toBe(bytesOf(ranges).size);
      }),
      RUNS,
    );
  });

  it("the missing ranges are the bytes of 0 to size that the set does not have", () => {
    fc.assert(
      fc.property(fc.nat(600), fc.array(rangeArb, { maxLength: 12 }), (size, ranges) => {
        const missing = missingRanges(size, ranges);
        expect(isNormal(missing)).toBe(true);
        const have = bytesOf(ranges, size);
        const gaps = bytesOf(missing);
        for (let at = 0; at < size; at += 1) expect(gaps.has(at)).toBe(!have.has(at));
        expect(gaps.size + have.size).toBe(size);
      }),
      RUNS,
    );
  });

  it("the chunks cover the missing bytes once, each in one cell of the grid", () => {
    fc.assert(
      fc.property(fc.nat(600), fc.integer({ min: 1, max: 64 }), fc.array(rangeArb, { maxLength: 6 }), (size, chunkSize, received) => {
        const chunks = planChunks(size, chunkSize, received);
        expect(bytesOf(chunks)).toEqual(bytesOf(missingRanges(size, received)));
        expect(rangeBytes(chunks)).toBe(chunks.reduce((total, chunk) => total + chunk.end - chunk.start, 0));
        for (const chunk of chunks) {
          expect(chunk.end - chunk.start).toBeGreaterThan(0);
          expect(Math.floor(chunk.start / chunkSize)).toBe(Math.floor((chunk.end - 1) / chunkSize));
        }
      }),
      RUNS,
    );
  });

  it("after a cut, the plan is the chunks that did not arrive, with the same bounds", () => {
    fc.assert(
      fc.property(fc.nat(600), fc.integer({ min: 1, max: 64 }), fc.func(fc.boolean()), fc.nat(), (size, chunkSize, arrived, seed) => {
        const plan = planChunks(size, chunkSize);
        // The chunks arrive in an order that is not the plan order.
        const order = [...plan.slice(seed % (plan.length + 1)), ...plan.slice(0, seed % (plan.length + 1))].reverse();
        const got = order.filter((chunk) => arrived(chunk.start));
        const received = got.reduce<ByteRange[]>((set, chunk) => addRange(set, chunk), []);
        const key = (chunk: ByteRange): string => `${chunk.start}-${chunk.end}`;
        const done = new Set(got.map(key));
        expect(planChunks(size, chunkSize, received)).toEqual(plan.filter((chunk) => !done.has(key(chunk))));
        const all = plan.reduce<ByteRange[]>((set, chunk) => addRange(set, chunk), []);
        expect(missingRanges(size, all)).toEqual([]);
        expect(rangeBytes(all)).toBe(size);
      }),
      RUNS,
    );
  });

  it("keeps the rule of bytes on the shared range set: no function accepts a byte before 0", () => {
    const before: ByteRange = { start: -1, end: 2 };
    expect(isIntegerRange(before)).toBe(true);
    expect(isByteRange(before)).toBe(false);
    for (const value of [null, 3, {}, { start: 0 }, { start: 0.5, end: 1 }, { start: 2, end: 1 }]) expect(isByteRange(value)).toBe(false);
    expect(() => normalizeRanges([before])).toThrow("not a byte range");
    expect(() => addRange([], before)).toThrow("not a byte range");
    expect(() => rangeBytes([before])).toThrow("not a byte range");
    expect(() => missingRanges(10, [before])).toThrow("not a byte range");
    expect(() => planChunks(10, 4, [before])).toThrow("not a byte range");
    expect(() => missingRanges(-1, [])).toThrow("not a safe integer of 0 or more");
    expect(() => planChunks(-1, 4)).toThrow("not a safe integer of 0 or more");
  });

  it("refuses a bad range, size or chunk size", () => {
    expect(() => normalizeRanges([{ start: 3, end: 2 }])).toThrow(RangeError);
    expect(() => normalizeRanges([{ start: -1, end: 2 }])).toThrow(RangeError);
    expect(() => missingRanges(1.5, [])).toThrow(RangeError);
    expect(() => planChunks(10, 0)).toThrow(RangeError);
  });
});

describe("base64", () => {
  it("the decode of the encode gives the bytes, and the size needs no decode", () => {
    fc.assert(
      fc.property(fc.uint8Array({ maxLength: 300 }), (bytes) => {
        const text = encodeBase64(bytes);
        expect(Array.from(decodeBase64(text)!)).toEqual(Array.from(bytes));
        expect(base64Size(text)).toBe(bytes.length);
        expect(text).toBe(referenceBase64(bytes));
      }),
      RUNS,
    );
  });

  it("refuses each text that is not canonical", () => {
    for (const text of ["A", "AB", "ABC", "AB=", "A===", "AB==AB==", "ab-_", "AB C", "AB\n==", "QR==", "QUJ="]) {
      expect(decodeBase64(text)).toBeUndefined();
    }
    expect(Array.from(decodeBase64("QQ==")!)).toEqual([65]);
    expect(decodeBase64("")!.length).toBe(0);
  });

  it("decodes a text of more than 4 MiB, and refuses it with one bad character", () => {
    const bytes = new Uint8Array(4 * 1024 * 1024 + 1);
    const text = encodeBase64(bytes);
    expect(decodeBase64(text)!.length).toBe(bytes.length);
    expect(decodeBase64(`${text.slice(0, -8)}-${text.slice(-7)}`)).toBeUndefined();
  });

  it("encodes a file larger than one block of String.fromCharCode", () => {
    const bytes = new Uint8Array(0x8000 * 2 + 5).map((_, at) => at % 251);
    expect(encodeBase64(bytes)).toBe(referenceBase64(bytes));
  });
});
