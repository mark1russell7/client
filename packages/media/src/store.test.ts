// The tests make a folder store in a temporary folder, so they need the types of Node.js. The package code does not.
/// <reference types="node" />

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { blobStore, folderBytes, memoryBytes, readChunks, type BlobStore, type StoredBytes } from "@mark1russell7/backup";
import { sha256Hex } from "@mark1russell7/rigor-generators";
import { createRegistry, effectsOf, invokePath, outputValue } from "@procedures/client";
import { encodeBase64 } from "./base64.js";
import type { MediaDocument } from "./document.js";
import { MediaStoreError } from "./media-store.js";
import { createMediaModule, mediaModule, registerMediaProcedures } from "./module.js";
import { planChunks } from "./ranges.js";
import { mediaStore } from "./store.js";
import { addMedia, embedMedia } from "./transfer.js";
import type { MediaChunkOutput, MediaPutOutput, MediaStatusOutput, MediaWantOutput } from "./types.js";

const folders: string[] = [];

afterEach(async () => {
  await Promise.all(folders.splice(0).map((folder) => rm(folder, { recursive: true, force: true })));
});

async function folderStore(): Promise<BlobStore> {
  const folder = await mkdtemp(join(tmpdir(), "media-store-"));
  folders.push(folder);
  return blobStore(folderBytes(folder));
}

/** Bytes of a seeded pattern, so each test has its own file. */
function bytesOf(size: number, seed: number): Uint8Array {
  const bytes = new Uint8Array(size);
  for (let at = 0; at < size; at += 1) bytes[at] = (at * 31 + seed * 17 + (at >> 8)) & 0xff;
  return bytes;
}

function documentWith(files: readonly { readonly path: string; readonly bytes: Uint8Array }[]): MediaDocument {
  let document: MediaDocument = { $media: {}, $data: { title: "Shelf 3", photos: [] } };
  for (const file of files) document = addMedia(document, { path: file.path, type: "image/jpeg", size: file.bytes.length, sha256: sha256Hex(file.bytes) });
  return document;
}

/** A registry with the procedures over the blob store, and a call through it, as the peer does. */
function setup(blobs: BlobStore, chunkBytes?: number) {
  const registry = createRegistry(createMediaModule({ store: mediaStore(blobs, { chunkBytes }) }));
  const call = async <T>(key: string, input: unknown): Promise<T> => {
    const path = key.split(".");
    const output = await outputValue(await invokePath<T>(path, input, { registry }), path);
    // Each answer goes over the wire as JSON.
    expect(JSON.parse(JSON.stringify(output))).toEqual(output);
    return output;
  };
  const chunk = (bytes: Uint8Array, start: number, end: number): Promise<MediaChunkOutput> =>
    call<MediaChunkOutput>("media.chunk", { id: sha256Hex(bytes), offset: start, base64: encodeBase64(bytes.subarray(start, end)) });
  return { registry, call, chunk };
}

async function storedBytes(blobs: BlobStore, id: string): Promise<Uint8Array> {
  const record = JSON.parse(new TextDecoder().decode(await blobs.refs.get(`media/files/${id}`))) as StoredBytes;
  const parts: Uint8Array[] = [];
  for await (const part of readChunks(blobs, record)) parts.push(part);
  const all = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.length;
  }
  return all;
}

async function partNames(blobs: BlobStore, id: string): Promise<string[]> {
  const names: string[] = [];
  for await (const name of blobs.refs.names(`media/parts/${id}/`)) names.push(name);
  return names;
}

async function codeOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    return error instanceof MediaStoreError ? error.code : `not a MediaStoreError: ${String(error)}`;
  }
  return "no error";
}

describe("the module", () => {
  it("has no procedure without a store, so an import or a register registers nothing", () => {
    expect(mediaModule.procedures).toHaveLength(0);
    const registry = createRegistry();
    registerMediaProcedures(registry);
    expect(registry.getByPrefix(["media"])).toHaveLength(0);
  });

  it("declares the effects of each procedure", () => {
    const { registry } = setup(blobStore(memoryBytes()));
    const keys = registry.getByPrefix(["media"]).map((procedure) => procedure.path.join("."));
    expect(keys.sort()).toEqual(["media.chunk", "media.put", "media.read", "media.status", "media.want"]);
    for (const procedure of registry.getByPrefix(["media"])) {
      const effects = effectsOf(procedure);
      expect(effects?.reads).toEqual(["media"]);
      expect(effects?.writes).toEqual(["want", "status", "read"].includes(procedure.path[1]!) ? [] : ["media"]);
    }
  });
});

describe("an upload over a folder store", () => {
  it("keeps the document at once, takes the chunks in any order and checks the SHA-256", async () => {
    const blobs = await folderStore();
    const { call, chunk } = setup(blobs, 1000);
    const photo = bytesOf(5000, 1);
    const icon = bytesOf(40, 2);
    const document = embedMedia(documentWith([{ path: "/photos/-", bytes: photo }, { path: "/photos/-", bytes: icon }]), new Map([[sha256Hex(icon), icon]]), { maxBytes: 100 });
    const id = sha256Hex(photo);

    const put = await call<MediaPutOutput>("media.put", { name: "shelf-3", document });
    expect(put).toEqual({ name: "shelf-3", missing: [id] });
    const before = await call<MediaStatusOutput>("media.status", { name: "shelf-3" });
    expect(before.files.map((file) => file.state).sort()).toEqual(["embedded", "pending"]);

    // The chunks go in parallel, in reverse order.
    const plan = planChunks(photo.length, 512).reverse();
    const answers = await Promise.all(plan.map((range) => chunk(photo, range.start, range.end)));
    expect(answers.filter((answer) => answer.state === "complete")).toHaveLength(1);

    const after = await call<MediaStatusOutput>("media.status", { name: "shelf-3" });
    expect(after.missing).toEqual([]);
    expect(after.document.$media[id]).toMatchObject({ state: "complete" });
    expect(after.files.find((file) => file.id === id)).toMatchObject({ state: "complete", received: 5000, ranges: [{ start: 0, end: 5000 }] });
    expect(await call<MediaWantOutput>("media.want", { name: "shelf-3" })).toEqual({ name: "shelf-3", missing: [] });
    expect(await storedBytes(blobs, id)).toEqual(photo);
    // The parts and the record of the upload went after the last byte.
    expect(await partNames(blobs, id)).toEqual([]);
    expect(await blobs.refs.get(`media/uploads/${id}`)).toBeUndefined();
  });

  it("continues after a cut with the ranges that the store does not have", async () => {
    const blobs = await folderStore();
    const { call, chunk } = setup(blobs);
    const photo = bytesOf(3000, 3);
    const id = sha256Hex(photo);
    await call("media.put", { name: "cut", document: documentWith([{ path: "/photos/-", bytes: photo }]) });
    expect(await chunk(photo, 0, 1000)).toMatchObject({ state: "partial", received: 1000 });
    expect(await chunk(photo, 2000, 2500)).toMatchObject({ state: "partial", received: 1500 });

    // The cut: the client asks for the ranges, and sends only the other bytes.
    const status = await call<MediaStatusOutput>("media.status", { name: "cut" });
    const file = status.files.find((entry) => entry.id === id)!;
    expect(file).toMatchObject({ state: "partial", received: 1500 });
    expect(status.document.$media[id]).toMatchObject({ state: "partial", received: 1500 });
    const rest = planChunks(photo.length, 1000, file.ranges);
    expect(rest).toEqual([{ start: 1000, end: 2000 }, { start: 2500, end: 3000 }]);
    for (const range of rest) await chunk(photo, range.start, range.end);
    expect(await storedBytes(blobs, id)).toEqual(photo);
  });

  it("refuses a file with a wrong SHA-256, drops its bytes and takes the right bytes after it", async () => {
    const blobs = blobStore(memoryBytes());
    const { call, chunk } = setup(blobs);
    const photo = bytesOf(2000, 4);
    const id = sha256Hex(photo);
    await call("media.put", { name: "bad", document: documentWith([{ path: "/photos/-", bytes: photo }]) });
    const wrong = photo.slice();
    wrong[1999] = wrong[1999]! ^ 1;
    await call("media.chunk", { id, offset: 0, base64: encodeBase64(wrong.subarray(0, 1000)) });
    expect(await codeOf(call("media.chunk", { id, offset: 1000, base64: encodeBase64(wrong.subarray(1000)) }))).toBe("BAD_HASH");
    expect(await partNames(blobs, id)).toEqual([]);
    expect(await blobs.refs.get(`media/files/${id}`)).toBeUndefined();
    const status = await call<MediaStatusOutput>("media.status", { name: "bad" });
    expect(status.files[0]).toMatchObject({ state: "pending", received: 0, ranges: [] });
    // No blob of the wrong bytes is in the store: the check comes before a write of a blob.
    const keys: string[] = [];
    for await (const key of blobs.blobKeys()) keys.push(key);
    expect(keys).toEqual([]);

    await chunk(photo, 0, 2000);
    expect(await storedBytes(blobs, id)).toEqual(photo);
  });
});

describe("the chunks", () => {
  it("keeps each of many parallel chunks of one file", async () => {
    const blobs = blobStore(memoryBytes());
    const { call, chunk } = setup(blobs);
    const photo = bytesOf(6400, 5);
    await call("media.put", { name: "many", document: documentWith([{ path: "/photos/-", bytes: photo }]) });
    const answers = await Promise.all(planChunks(photo.length, 100).map((range) => chunk(photo, range.start, range.end)));
    expect(answers.map((answer) => answer.state).filter((state) => state === "complete")).toHaveLength(1);
    expect(await storedBytes(blobs, sha256Hex(photo))).toEqual(photo);
  });

  it("takes a chunk that the store has again with no change, and refuses an overlap", async () => {
    const blobs = blobStore(memoryBytes());
    const { call, chunk } = setup(blobs);
    const photo = bytesOf(1000, 6);
    const id = sha256Hex(photo);
    await call("media.put", { name: "again", document: documentWith([{ path: "/photos/-", bytes: photo }]) });
    await chunk(photo, 0, 400);
    expect(await chunk(photo, 0, 400)).toMatchObject({ state: "partial", received: 400, ranges: [{ start: 0, end: 400 }] });
    expect(await chunk(photo, 100, 200)).toMatchObject({ state: "partial", received: 400 });
    expect(await codeOf(chunk(photo, 300, 600))).toBe("BAD_CHUNK");
    await chunk(photo, 400, 1000);
    // A chunk of a complete file changes nothing.
    expect(await chunk(photo, 0, 10)).toMatchObject({ state: "complete", received: 1000 });
    expect(await storedBytes(blobs, id)).toEqual(photo);
  });

  it("refuses a chunk of a file that no document names, a chunk outside the file and a bad base64 text", async () => {
    const blobs = blobStore(memoryBytes());
    const { call, chunk } = setup(blobs);
    const photo = bytesOf(100, 7);
    expect(await codeOf(chunk(photo, 0, 100))).toBe("NO_UPLOAD");
    await call("media.put", { name: "edges", document: documentWith([{ path: "/photos/-", bytes: photo }]) });
    expect(await codeOf(call("media.chunk", { id: sha256Hex(photo), offset: 90, base64: encodeBase64(photo.subarray(0, 20)) }))).toBe("BAD_CHUNK");
    // "AB==" has bits after its last byte, and "A#==" has a character outside the alphabet.
    for (const base64 of ["AB==", "A#==", "AAAA AAA"]) {
      await expect(call("media.chunk", { id: sha256Hex(photo), offset: 0, base64 })).rejects.toThrow(/canonical base64/);
    }
    expect((await call<MediaStatusOutput>("media.status", { name: "edges" })).files[0]).toMatchObject({ received: 0 });
    await expect(call("media.chunk", { id: "abc", offset: 0, base64: "AAAA" })).rejects.toThrow();
  });

  it("ends an upload that has all its parts but no record of the file, after a crash", async () => {
    const blobs = blobStore(memoryBytes());
    const { call, chunk } = setup(blobs);
    const photo = bytesOf(800, 8);
    const id = sha256Hex(photo);
    await call("media.put", { name: "crash", document: documentWith([{ path: "/photos/-", bytes: photo }]) });
    // The state after a crash in the check: all the parts are on the store, and no record of the file is.
    await blobs.refs.put(`media/parts/${id}/0`, photo.slice(0, 500));
    await blobs.refs.put(`media/parts/${id}/500`, photo.slice(500));
    const parts = [{ start: 0, end: 500 }, { start: 500, end: 800 }];
    await blobs.refs.put(`media/uploads/${id}`, new TextEncoder().encode(JSON.stringify({ format: "media-upload/1", size: 800, parts })));

    const status = await call<MediaStatusOutput>("media.status", { name: "crash" });
    expect(status.missing).toEqual([id]);
    // The status asks for all the bytes, and any chunk of them starts the check again.
    expect(status.files[0]).toMatchObject({ state: "pending", ranges: [] });
    expect(await chunk(photo, 0, 256)).toMatchObject({ state: "complete" });
    expect(await storedBytes(blobs, id)).toEqual(photo);
  });

  it("asks again for a part that went from the store", async () => {
    const blobs = blobStore(memoryBytes());
    const { call, chunk } = setup(blobs);
    const photo = bytesOf(600, 9);
    const id = sha256Hex(photo);
    await call("media.put", { name: "lost", document: documentWith([{ path: "/photos/-", bytes: photo }]) });
    await chunk(photo, 0, 300);
    await blobs.refs.delete(`media/parts/${id}/0`);
    expect(await chunk(photo, 300, 600)).toMatchObject({ state: "partial", received: 300, ranges: [{ start: 300, end: 600 }] });
    expect(await chunk(photo, 0, 300)).toMatchObject({ state: "complete" });
  });
});

describe("the documents", () => {
  it("refuses a value that is not a media document, with its issues", async () => {
    const { call } = setup(blobStore(memoryBytes()));
    const error = await call("media.put", { name: "x", document: { $data: {} } }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(MediaStoreError);
    expect((error as MediaStoreError).code).toBe("BAD_DOCUMENT");
    expect(((error as MediaStoreError).cause as { issues: unknown[] }).issues.length).toBeGreaterThan(0);
    await expect(call("media.put", { name: "../x", document: documentWith([]) })).rejects.toThrow();
    expect(await codeOf(call("media.status", { name: "none" }))).toBe("NO_DOCUMENT");
  });

  it("refuses embedded bytes with a wrong SHA-256 and keeps nothing", async () => {
    const { call } = setup(blobStore(memoryBytes()));
    const icon = bytesOf(30, 10);
    const other = bytesOf(30, 11);
    const document = embedMedia(documentWith([{ path: "/photos/-", bytes: icon }]), new Map([[sha256Hex(icon), other]]));
    expect(await codeOf(call("media.put", { name: "lie", document }))).toBe("BAD_HASH");
    expect(await codeOf(call("media.status", { name: "lie" }))).toBe("NO_DOCUMENT");
  });

  it("makes a file of 0 bytes complete at once, and refuses 0 bytes with another id", async () => {
    const { call } = setup(blobStore(memoryBytes()));
    const empty = new Uint8Array(0);
    expect(await call("media.put", { name: "empty", document: documentWith([{ path: "/photos/-", bytes: empty }]) })).toEqual({ name: "empty", missing: [] });
    const status = await call<MediaStatusOutput>("media.status", { name: "empty" });
    expect(status.files[0]).toMatchObject({ state: "complete", size: 0, received: 0 });
    expect(status.document.$media[sha256Hex(empty)]).toMatchObject({ state: "complete" });

    const liar = addMedia({ $media: {}, $data: { photos: [] } }, { path: "/photos/-", type: "image/jpeg", size: 0, sha256: sha256Hex(bytesOf(5, 12)) });
    expect(await codeOf(call("media.put", { name: "liar", document: liar }))).toBe("BAD_HASH");
  });

  it("does not trust the state from the client", async () => {
    const { call } = setup(blobStore(memoryBytes()));
    const photo = bytesOf(50, 13);
    const id = sha256Hex(photo);
    const pending = documentWith([{ path: "/photos/-", bytes: photo }]);
    const claimed: MediaDocument = { $media: { [id]: { ...pending.$media[id]!, state: "complete" } }, $data: pending.$data };
    expect(await call("media.put", { name: "claim", document: claimed })).toEqual({ name: "claim", missing: [id] });
    expect((await call<MediaStatusOutput>("media.status", { name: "claim" })).files[0]).toMatchObject({ state: "pending" });
  });

  it("shares the bytes of one file between two documents", async () => {
    const blobs = blobStore(memoryBytes());
    const { call, chunk } = setup(blobs);
    const photo = bytesOf(120, 14);
    await call("media.put", { name: "first", document: documentWith([{ path: "/photos/-", bytes: photo }]) });
    await chunk(photo, 0, 120);
    expect(await call("media.put", { name: "second", document: documentWith([{ path: "/photos/-", bytes: photo }]) })).toEqual({ name: "second", missing: [] });
  });

  it("refuses a second size for the bytes of one id", async () => {
    const { call } = setup(blobStore(memoryBytes()));
    const photo = bytesOf(70, 15);
    await call("media.put", { name: "one", document: documentWith([{ path: "/photos/-", bytes: photo }]) });
    const other = addMedia({ $media: {}, $data: { photos: [] } }, { path: "/photos/-", type: "image/jpeg", size: 71, sha256: sha256Hex(photo) });
    expect(await codeOf(call("media.put", { name: "two", document: other }))).toBe("SIZE_CONFLICT");
  });
});
