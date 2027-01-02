// The tests use the TextDecoder of Node.js. The package code does not.
/// <reference types="node" />

import { describe, expect, it } from "vitest";
import { blobStore, memoryBytes, type BlobStore, type StoredBytes } from "@mark1russell7/backup";
import { sha256Hex } from "@mark1russell7/rigor-generators";
import { createRegistry, effectsOf, invokePath, outputValue } from "@procedures/client";
import { decodeBase64, encodeBase64 } from "@mark1russell7/text/base64";
import type { MediaDocument } from "./document.js";
import { MAX_READ_BYTES, MediaStoreError } from "./media-store.js";
import { createMediaModule } from "./module.js";
import { mediaStore } from "./store.js";
import { addMedia } from "./transfer.js";
import { MAX_CHUNK_BYTES, type MediaReadOutput } from "./types.js";

/** Bytes of a seeded pattern, so each test has its own file. */
function bytesOf(size: number, seed: number): Uint8Array {
  const bytes = new Uint8Array(size);
  for (let at = 0; at < size; at += 1) bytes[at] = (at * 29 + seed * 13 + (at >> 9)) & 0xff;
  return bytes;
}

function documentWith(files: readonly Uint8Array[]): MediaDocument {
  let document: MediaDocument = { $media: {}, $data: { photos: [] } };
  for (const bytes of files) document = addMedia(document, { path: "/photos/-", type: "image/jpeg", size: bytes.length, sha256: sha256Hex(bytes) });
  return document;
}

/** A store with blob chunks of `chunkBytes`, and a call of the procedures through a registry, as the peer does. */
function setup(chunkBytes?: number) {
  const blobs = blobStore(memoryBytes());
  const store = mediaStore(blobs, { chunkBytes });
  const registry = createRegistry(createMediaModule({ store }));
  const call = async <T>(key: string, input: unknown): Promise<T> => {
    const path = key.split(".");
    return outputValue(await invokePath<T>(path, input, { registry }), path);
  };
  /** This function keeps a complete file in the store. */
  const keep = async (name: string, bytes: Uint8Array): Promise<string> => {
    const { token } = await store.putDocument(name, documentWith([bytes]));
    if (bytes.length > 0) await store.putChunk(sha256Hex(bytes), 0, bytes, token);
    return sha256Hex(bytes);
  };
  return { blobs, store, registry, call, keep };
}

const read = (call: ReturnType<typeof setup>["call"], input: { id: string; offset?: number; length?: number }) => call<MediaReadOutput>("media.read", input);

async function codeOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    return error instanceof MediaStoreError ? error.code : `not a MediaStoreError: ${String(error)}`;
  }
  return "no error";
}

describe("media.read", () => {
  it("has the cap of a chunk, and declares a read of the store", () => {
    expect(MAX_READ_BYTES).toBe(MAX_CHUNK_BYTES);
    const { registry } = setup();
    const procedure = registry.getByPrefix(["media"]).find((entry) => entry.path[1] === "read")!;
    expect(effectsOf(procedure)).toMatchObject({ reads: ["media"], writes: [], idempotent: true, destructive: false });
  });

  it("is not a procedure over a store without a read", () => {
    const { store } = setup();
    const { read: _read, ...older } = store;
    const registry = createRegistry(createMediaModule({ store: older }));
    expect(registry.getByPrefix(["media"]).map((entry) => entry.path[1]).sort()).toEqual(["chunk", "put", "status", "want"]);
  });

  it("gives each range edge of a file of many blob chunks", async () => {
    const { call, keep } = setup(1000);
    const photo = bytesOf(5000, 1);
    const id = await keep("edges", photo);
    const cases: { offset?: number; length?: number; start: number; end: number }[] = [
      { start: 0, end: 5000 },
      { offset: 0, length: 1, start: 0, end: 1 },
      { offset: 999, length: 2, start: 999, end: 1001 },
      { offset: 1000, length: 1000, start: 1000, end: 2000 },
      { offset: 999, length: 3002, start: 999, end: 4001 },
      { offset: 4999, start: 4999, end: 5000 },
      { offset: 4999, length: 1, start: 4999, end: 5000 },
      { offset: 1234, start: 1234, end: 5000 },
      { offset: 5000, start: 5000, end: 5000 },
      { offset: 2500, length: 0, start: 2500, end: 2500 },
    ];
    for (const { start, end, ...input } of cases) {
      const answer = await read(call, { id, ...input });
      expect(answer).toEqual({ id, size: 5000, offset: start, base64: encodeBase64(photo.subarray(start, end)) });
      // Each answer goes over the wire as JSON.
      expect(JSON.parse(JSON.stringify(answer))).toEqual(answer);
    }
  });

  it("refuses a range past the end of the file", async () => {
    const { call, store, keep } = setup(1000);
    const photo = bytesOf(3000, 2);
    const id = await keep("past", photo);
    expect(await codeOf(read(call, { id, offset: 3001 }))).toBe("BAD_RANGE");
    expect(await codeOf(read(call, { id, offset: 2000, length: 1001 }))).toBe("BAD_RANGE");
    expect(await codeOf(read(call, { id, offset: 3000, length: 1 }))).toBe("BAD_RANGE");
    // The store checks the range also without the schema of the procedure.
    expect(await codeOf(store.read(id, -1))).toBe("BAD_RANGE");
    expect(await codeOf(store.read(id, 0.5))).toBe("BAD_RANGE");
    expect(await codeOf(store.read(id, 0, -1))).toBe("BAD_RANGE");
    expect(await codeOf(store.read(id, 0, MAX_READ_BYTES + 1))).toBe("BAD_RANGE");
    // The schema refuses a length over 4 MiB and a negative offset before the store.
    await expect(read(call, { id, length: MAX_READ_BYTES + 1 })).rejects.toThrow();
    await expect(read(call, { id, offset: -1 })).rejects.toThrow();
  });

  it("gives at most 4 MiB without a length", async () => {
    const { store, keep } = setup();
    const large = bytesOf(MAX_READ_BYTES + 10, 3);
    const id = await keep("large", large);
    const first = await store.read(id);
    expect(first.bytes.length).toBe(MAX_READ_BYTES);
    expect(first.size).toBe(MAX_READ_BYTES + 10);
    const rest = await store.read(id, MAX_READ_BYTES);
    expect(rest.bytes).toEqual(large.subarray(MAX_READ_BYTES));
  });

  it("gives the 0 bytes of an empty file", async () => {
    const { call, keep } = setup();
    const id = await keep("empty", new Uint8Array(0));
    expect(await read(call, { id })).toEqual({ id, size: 0, offset: 0, base64: "" });
    expect(await codeOf(read(call, { id, offset: 1 }))).toBe("BAD_RANGE");
  });

  it("refuses an unknown id, a file that is not complete and a bad id", async () => {
    const { call, store } = setup();
    const photo = bytesOf(800, 4);
    const id = sha256Hex(photo);
    expect(await codeOf(read(call, { id }))).toBe("NO_FILE");
    const { token } = await store.putDocument("wait", documentWith([photo]));
    expect(await codeOf(read(call, { id }))).toBe("NOT_COMPLETE");
    await store.putChunk(id, 0, photo.subarray(0, 400), token);
    expect(await codeOf(read(call, { id }))).toBe("NOT_COMPLETE");
    // The read needs no owner token: the host guards media.read.
    await store.putChunk(id, 400, photo.subarray(400), token);
    expect(decodeBase64((await read(call, { id })).base64)).toEqual(photo);
    await expect(read(call, { id: "abc" })).rejects.toThrow();
    await expect(store.read("abc")).rejects.toThrow(RangeError);
  });

  it("reads only the blob chunks of the range, and fails for a chunk that went from the store", async () => {
    const { blobs, store, keep } = setup(100);
    const photo = bytesOf(300, 5);
    const id = await keep("lost", photo);
    const record = JSON.parse(new TextDecoder().decode(await blobs.refs.get(`media/files/${id}`))) as StoredBytes;
    expect(record.chunks).toHaveLength(3);
    await (blobs as BlobStore).delete(record.chunks[1]!.id);
    expect((await store.read(id, 0, 100)).bytes).toEqual(photo.subarray(0, 100));
    expect((await store.read(id, 200)).bytes).toEqual(photo.subarray(200));
    await expect(store.read(id, 150, 10)).rejects.toMatchObject({ code: "DAMAGED", message: `A chunk of the file ${id} is missing or damaged in the store` });
  });
});
