// The cost of an upload and of a document with many files. The tests count bytes, so they do not depend on a clock.
/// <reference types="node" />

import { Session } from "node:inspector/promises";
import { describe, expect, it } from "vitest";
import { blobStore, memoryBytes, type BlobStore } from "@mark1russell7/backup";
import { sha256Hex } from "@mark1russell7/rigor-generators";
import type { MediaDocument, MediaEntry } from "./document.js";
import { createOwnerToken } from "./media-store.js";
import { mediaStore } from "./store.js";
import { embedMedia } from "./transfer.js";

const KIB = 1024;
const token = createOwnerToken();
const owned = (id: string): string => `media/owned/${id}/${sha256Hex(token)}`;

/** Bytes with no repeat in a file of a test, so a part at the wrong place changes the hash. */
function bytesOf(size: number, seed: number): Uint8Array {
  const bytes = new Uint8Array(size);
  for (let at = 0; at < size; at += 1) bytes[at] = (at * 31 + seed * 17 + (at >> 8) * 7) & 0xff;
  return bytes;
}

/** A document with the files of the table, made with no check of each step. */
function documentOf(files: readonly { readonly id: string; readonly size: number }[]): MediaDocument {
  const $media: Record<string, MediaEntry> = {};
  files.forEach(({ id, size }, at) => ($media[id] = { path: `/photos/${at}`, type: "image/jpeg", size, sha256: id, state: "pending" }));
  return { $media, $data: { photos: files.map(({ id }) => id) } };
}

/** A store with one document that waits for one file. */
async function waiting(bytes: { readonly id: string; readonly size: number }, blobs: BlobStore = blobStore(memoryBytes())) {
  const store = mediaStore(blobs);
  await store.putDocument("one", documentOf([bytes]), token);
  const record = async () => JSON.parse(new TextDecoder().decode(await blobs.refs.get(`${owned(bytes.id)}/upload`))) as { readonly parts: unknown[]; readonly small?: number };
  return { store, blobs, record };
}

const codeOf = (promise: Promise<unknown>): Promise<unknown> => promise.then(() => "no error", (error: { readonly code?: unknown }) => error.code);

/** The bytes of all upload records that a file in `count` chunks writes. */
async function recordBytes(count: number): Promise<number> {
  const file = bytesOf(count * 4 * KIB, count);
  const id = sha256Hex(file);
  const inner = blobStore(memoryBytes());
  let written = 0;
  const refs: BlobStore["refs"] = {
    get: (name) => inner.refs.get(name),
    put: (name, bytes) => {
      if (name.endsWith("/upload")) written += bytes.length;
      return inner.refs.put(name, bytes);
    },
    delete: (name) => inner.refs.delete(name),
    names: (prefix) => inner.refs.names(prefix),
  };
  const blobs = new Proxy(inner, {
    get: (target, key) => {
      if (key === "refs") return refs;
      const value: unknown = Reflect.get(target, key);
      return typeof value === "function" ? (value as (...args: unknown[]) => unknown).bind(target) : value;
    },
  });
  const { store } = await waiting({ id, size: file.length }, blobs);
  for (let at = 0; at < count; at += 1) await store.putChunk(id, at * 4 * KIB, file.subarray(at * 4 * KIB, (at + 1) * 4 * KIB), token);
  expect(await store.has(id)).toBe(true);
  return written;
}

/** The bytes that a run allocates, from the samples of V8. The sum has the objects that the collector removed. */
async function allocatedBytes(run: () => Promise<unknown> | unknown): Promise<number> {
  const session = new Session();
  session.connect();
  try {
    await session.post("HeapProfiler.startSampling", { samplingInterval: 4096, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
    await run();
    const { profile } = await session.post("HeapProfiler.stopSampling");
    let sum = 0;
    const open = [profile.head];
    for (let node = open.pop(); node !== undefined; node = open.pop()) {
      sum += node.selfSize;
      open.push(...node.children);
    }
    return sum;
  } finally {
    session.disconnect();
  }
}

describe("the record of an upload", () => {
  it("writes less than three times the bytes for two times the chunks", async () => {
    expect((await recordBytes(200)) / (await recordBytes(100))).toBeLessThan(3);
  });

  it("has one range for the parts that touch", async () => {
    const file = bytesOf(40 * KIB, 1);
    const id = sha256Hex(file);
    const { store, record } = await waiting({ id, size: file.length });
    for (const at of [0, 8, 4, 12, 24]) await store.putChunk(id, at * KIB, file.subarray(at * KIB, (at + 4) * KIB), token);
    expect((await record()).parts).toEqual([{ start: 0, end: 16 * KIB }, { start: 24 * KIB, end: 28 * KIB }]);
  });

  it("goes on from a record of an earlier version, with one range for each part", async () => {
    const file = bytesOf(900, 2);
    const id = sha256Hex(file);
    const { store, blobs } = await waiting({ id, size: 900 });
    await blobs.refs.put(`${owned(id)}/parts/300`, file.slice(300, 600));
    await blobs.refs.put(`${owned(id)}/parts/0`, file.slice(0, 300));
    const parts = [{ start: 300, end: 600 }, { start: 0, end: 300 }];
    await blobs.refs.put(`${owned(id)}/upload`, new TextEncoder().encode(JSON.stringify({ format: "media-upload/1", size: 900, parts })));
    expect(await codeOf(store.putChunk(id, 500, file.subarray(500, 900), token))).toBe("BAD_CHUNK");
    expect(await store.putChunk(id, 600, file.subarray(600), token)).toMatchObject({ state: "complete" });
  });

  it("does not use a part that a crash left inside a later part", async () => {
    const file = bytesOf(900, 3);
    const id = sha256Hex(file);
    const { store, blobs } = await waiting({ id, size: 900 });
    await blobs.refs.put(`${owned(id)}/parts/100`, new Uint8Array(50));
    await store.putChunk(id, 0, file.subarray(0, 600), token);
    expect(await store.putChunk(id, 600, file.subarray(600), token)).toMatchObject({ state: "complete" });
  });

  it("asks only for the bytes that went from the store, also for a part with fewer bytes", async () => {
    const file = bytesOf(900, 4);
    const id = sha256Hex(file);
    const { store, blobs } = await waiting({ id, size: 900 });
    await store.putChunk(id, 0, file.subarray(0, 300), token);
    await store.putChunk(id, 300, file.subarray(300, 600), token);
    await blobs.refs.put(`${owned(id)}/parts/300`, file.slice(300, 400));
    expect(await store.putChunk(id, 600, file.subarray(600), token)).toMatchObject({ state: "partial", ranges: [{ start: 0, end: 400 }, { start: 600, end: 900 }] });
    expect(await store.putChunk(id, 400, file.subarray(400, 600), token)).toMatchObject({ state: "complete" });
  });
});

describe("the limits of the chunks of an upload", () => {
  it("takes 1024 small chunks, then only a chunk of 4 KiB or more or a chunk that fills its gap", async () => {
    const file = bytesOf(16 * KIB, 5);
    const id = sha256Hex(file);
    const { store, record } = await waiting({ id, size: file.length });
    for (let at = 0; at < 1024; at += 1) await store.putChunk(id, at, file.subarray(at, at + 1), token);
    expect((await record()).small).toBe(1024);
    expect(await codeOf(store.putChunk(id, 1024, file.subarray(1024, 1025), token))).toBe("BAD_CHUNK");
    expect(await codeOf(store.putChunk(id, 1024, file.subarray(1024, 1024 + 4 * KIB - 1), token))).toBe("BAD_CHUNK");
    expect(await store.putChunk(id, 1024, file.subarray(1024, 1024 + 4 * KIB), token)).toMatchObject({ state: "partial", received: 5 * KIB });
    expect(await store.putChunk(id, 6 * KIB, file.subarray(6 * KIB), token)).toMatchObject({ state: "partial" });
    expect(await store.putChunk(id, 5 * KIB, file.subarray(5 * KIB, 6 * KIB), token)).toMatchObject({ state: "complete" });
  });

  it("takes 4096 separate ranges, then only a chunk that touches one of them", async () => {
    const id = sha256Hex("many ranges");
    const size = 4200 * 16 * KIB;
    const { store, blobs, record } = await waiting({ id, size });
    const parts = Array.from({ length: 4095 }, (_, at) => ({ start: at * 16 * KIB, end: at * 16 * KIB + 4 * KIB }));
    await blobs.refs.put(`${owned(id)}/upload`, new TextEncoder().encode(JSON.stringify({ format: "media-upload/1", size, parts })));
    const chunk = new Uint8Array(4 * KIB);
    await store.putChunk(id, 4095 * 16 * KIB, chunk, token);
    expect(await codeOf(store.putChunk(id, 4097 * 16 * KIB, chunk, token))).toBe("BAD_CHUNK");
    await store.putChunk(id, 4095 * 16 * KIB + 4 * KIB, chunk, token);
    expect((await record()).parts).toHaveLength(4096);
  });
});

describe("a document with many files", () => {
  const files = (count: number): { id: string; size: number }[] => Array.from({ length: count }, (_, at) => ({ id: sha256Hex(`file ${at}`), size: 10 }));

  /** The allocated bytes for each file of a run with 1000 files, divided by the same number of a run with 250 files. */
  async function growth(run: (count: number) => Promise<() => Promise<unknown> | unknown>): Promise<number> {
    // The first run compiles the functions, and the samples have those bytes too.
    await (await run(50))();
    const few = (await allocatedBytes(await run(250))) / 250;
    return (await allocatedBytes(await run(1000))) / 1000 / few;
  }

  it("does the same work for each file, also with many files: put", { timeout: 30_000 }, async () => {
    expect(await growth(async (count) => {
      const store = mediaStore(blobStore(memoryBytes()));
      const document = documentOf(files(count));
      return () => store.putDocument("many", document, token);
    })).toBeLessThan(3);
  });

  it("does the same work for each file, also with many files: status", { timeout: 30_000 }, async () => {
    expect(await growth(async (count) => {
      const store = mediaStore(blobStore(memoryBytes()));
      await store.putDocument("many", documentOf(files(count)), token);
      return () => store.status("many", token);
    })).toBeLessThan(3);
  });

  it("does the same work for each file, also with many files: embed", { timeout: 30_000 }, async () => {
    expect(await growth(async (count) => {
      const list = files(count);
      const document = documentOf(list);
      const bytes = new Map(list.map(({ id, size }) => [id, new Uint8Array(size)]));
      return () => embedMedia(document, bytes);
    })).toBeLessThan(3);
  });
});
