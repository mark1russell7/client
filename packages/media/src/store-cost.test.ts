/** The work of the store for 2n parts and files is at most two times the work for n. The counts are exact, so no clock is in the test. */

import { blobStore, memoryBytes, type ByteStore } from "@mark1russell7/backup";
import { sha256Hex } from "@mark1russell7/rigor-generators";
import { expect, it } from "vitest";
import { bytesOf, documentWith } from "../test/fixtures/media.js";
import { mediaStore } from "./store.js";

const CHUNK = 10_000;

/** A store in memory that counts its calls and the bytes that it gives and takes. */
function counted() {
  const inner = memoryBytes();
  const work = { calls: 0, read: 0, written: 0 };
  const bytes: ByteStore = {
    ...inner,
    async get(key) {
      const found = await inner.get(key);
      work.calls += 1;
      work.read += found?.length ?? 0;
      return found;
    },
    async put(key, value, ...rest) {
      work.calls += 1;
      work.written += value.length;
      return inner.put(key, value, ...rest);
    },
    has: (key) => ((work.calls += 1), inner.has(key)),
    delete: (key) => ((work.calls += 1), inner.delete(key)),
    keys: (prefix) => ((work.calls += 1), inner.keys(prefix)),
  };
  /** This function runs one step, and gives its work only. */
  const of = async (run: () => Promise<unknown>) => {
    Object.assign(work, { calls: 0, read: 0, written: 0 });
    await run();
    return { ...work };
  };
  return { store: mediaStore(blobStore(bytes), { chunkBytes: CHUNK }), of };
}

it("takes and gives a file with work that grows with its chunks only", async () => {
  const cost = async (chunks: number) => {
    const { store, of } = counted();
    const file = bytesOf(chunks * CHUNK, 1);
    const id = sha256Hex(file);
    const { token } = await store.putDocument("shelf", documentWith(file));
    const sent = await of(async () => {
      for (let at = 0; at < file.length; at += CHUNK) await store.putChunk(id, at, file.subarray(at, at + CHUNK), token);
    });
    return { sent, read: await of(() => store.read(id)), size: file.length };
  };
  const [one, two] = [await cost(20), await cost(40)];
  expect(two.sent.calls).toBeLessThanOrEqual(2 * one.sent.calls);
  expect(two.read.calls).toBeLessThanOrEqual(2 * one.read.calls);
  for (const { sent, read, size } of [one, two]) {
    // Each byte goes in a part and then in a chunk of the file. The records take less than half of the size of the file.
    expect(sent.written).toBeLessThan(2.5 * size);
    expect(sent.read).toBeLessThan(2.5 * size);
    expect(read.read).toBeLessThan(1.5 * size);
  }
});

it("takes a document with work that grows with its files only", async () => {
  const cost = async (files: number) => {
    const { store, of } = counted();
    const document = documentWith(Array.from({ length: files }, (_, seed) => bytesOf(50, seed)));
    const put = await of(() => store.putDocument("shelf", document, "t".repeat(32)));
    return { put, status: await of(() => store.status("shelf", "t".repeat(32))) };
  };
  const [one, two] = [await cost(20), await cost(40)];
  for (const step of ["put", "status"] as const) {
    expect(two[step].calls).toBeLessThanOrEqual(2 * one[step].calls);
    expect(two[step].written).toBeLessThanOrEqual(2 * one[step].written);
    expect(two[step].read).toBeLessThanOrEqual(2 * one[step].read);
  }
});
