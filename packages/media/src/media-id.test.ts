import { createHash } from "node:crypto";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { MAX_READ_BYTES } from "./media-store.js";
import type { ByteRange } from "./ranges.js";
import { DEFAULT_HASH_CHUNK_BYTES, mediaIdOf } from "./upload.js";

/** The oracle: the hash of Node.js over all the bytes in one part. */
const whole = (bytes: Uint8Array): string => createHash("sha256").update(bytes).digest("hex");

describe("mediaIdOf", () => {
  it("gives the SHA-256 of the whole file for each size and each size of a part", async () => {
    await fc.assert(
      fc.asyncProperty(fc.uint8Array({ maxLength: 400 }), fc.integer({ min: 1, max: 500 }), async (bytes, chunkBytes) => {
        const id = await mediaIdOf((range) => bytes.subarray(range.start, range.end), { size: bytes.length, chunkBytes });
        return id === whole(bytes);
      }),
      { seed: 1222, numRuns: 200 },
    );
  });

  it("holds one part at a time, in order, and tells the progress", async () => {
    const size = 2 * DEFAULT_HASH_CHUNK_BYTES + 5;
    const file = new Uint8Array(size).fill(7);
    const read: ByteRange[] = [];
    const hashed: number[] = [];
    let open = 0;
    const id = await mediaIdOf(
      async (range) => {
        open += 1;
        expect(open).toBe(1);
        read.push(range);
        await Promise.resolve();
        open -= 1;
        return file.slice(range.start, range.end);
      },
      { size, onProgress: (bytes) => hashed.push(bytes) },
    );
    expect(id).toBe(whole(file));
    expect(read).toEqual([
      { start: 0, end: DEFAULT_HASH_CHUNK_BYTES },
      { start: DEFAULT_HASH_CHUNK_BYTES, end: 2 * DEFAULT_HASH_CHUNK_BYTES },
      { start: 2 * DEFAULT_HASH_CHUNK_BYTES, end: size },
    ]);
    expect(hashed).toEqual(read.map((range) => range.end));
  });

  it("stops before the next part when the signal stops", async () => {
    const stop = new AbortController();
    let reads = 0;
    const reason = new Error("the page closed");
    const run = mediaIdOf(
      ({ start, end }) => {
        reads += 1;
        if (reads === 2) stop.abort(reason);
        return new Uint8Array(end - start);
      },
      { size: 100, chunkBytes: 10, signal: stop.signal },
    );
    await expect(run).rejects.toBe(reason);
    expect(reads).toBe(2);
    await expect(mediaIdOf(() => new Uint8Array(1), { size: 1, signal: { aborted: true } })).rejects.toThrow("the signal stopped the hash");
  });

  it("refuses a short part and a wrong option", async () => {
    await expect(mediaIdOf(() => new Uint8Array(3), { size: 10 })).rejects.toThrow("the part from 0 to 10 has 3 bytes");
    for (const size of [-1, 1.5, Number.NaN]) await expect(mediaIdOf(() => new Uint8Array(0), { size })).rejects.toThrow(RangeError);
    for (const chunkBytes of [0, 1.5, MAX_READ_BYTES + 1]) await expect(mediaIdOf(() => new Uint8Array(0), { size: 1, chunkBytes })).rejects.toThrow(RangeError);
  });
});
