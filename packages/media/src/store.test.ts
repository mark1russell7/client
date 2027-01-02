// The tests make a folder store in a temporary folder, so they need the types of Node.js. The package code does not.
/// <reference types="node" />

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { blobStore, folderBytes, memoryBytes, readChunks, type BlobStore, type ByteStore, type StoredBytes } from "@mark1russell7/backup";
import { sha256Hex } from "@mark1russell7/rigor-generators";
import { createRegistry, effectsOf, invokePath, outputValue } from "@procedures/client";
import { encodeBase64 } from "@mark1russell7/text/base64";
import type { MediaDocument } from "./document.js";
import { createOwnerToken, MediaStoreError } from "./media-store.js";
import { createMediaModule, mediaModule, registerMediaProcedures } from "./module.js";
import { planChunks } from "./ranges.js";
import { mediaStore } from "./store.js";
import { addMedia, embedMedia } from "./transfer.js";
import type { MediaChunkOutput, MediaPutOutput, MediaStatusOutput, MediaWantOutput } from "./types.js";

const folders: string[] = [];

afterEach(async () => {
  // On Windows a file that a test just closed can stay open for a short time, so rm can fail with ENOTEMPTY.
  // The retries let the folder go.
  await Promise.all(folders.splice(0).map((folder) => rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })));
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

/**
 * A registry with the procedures over the blob store, and a call through it, as the peer does. Each call sends the
 * owner token of the test, unless its input has the field `token`.
 */
function setup(blobs: BlobStore, chunkBytes?: number, token: string = createOwnerToken()) {
  const registry = createRegistry(createMediaModule({ store: mediaStore(blobs, { chunkBytes }) }));
  const call = async <T>(key: string, input: unknown): Promise<T> => {
    const path = key.split(".");
    const sent = typeof input === "object" && input !== null && !("token" in input) ? { ...input, token } : input;
    const output = await outputValue(await invokePath<T>(path, sent, { registry }), path);
    // Each answer goes over the wire as JSON.
    expect(JSON.parse(JSON.stringify(output))).toEqual(output);
    return output;
  };
  const chunk = (bytes: Uint8Array, start: number, end: number): Promise<MediaChunkOutput> =>
    call<MediaChunkOutput>("media.chunk", { id: sha256Hex(bytes), offset: start, base64: encodeBase64(bytes.subarray(start, end)) });
  return { registry, call, chunk, token };
}

/** The refs of the upload of a file of one owner. */
const owned = (id: string, token: string): string => `media/owned/${id}/${sha256Hex(token)}`;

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

/** The names of the parts of a file of each owner, and of the upload with no owner. */
async function partNames(blobs: BlobStore, id: string): Promise<string[]> {
  const names: string[] = [];
  for await (const name of blobs.refs.names(`media/parts/${id}/`)) names.push(name);
  for await (const name of blobs.refs.names(`media/owned/${id}/`)) if (name.includes("/parts/")) names.push(name);
  return names;
}

/** The names of each ref of the uploads of a file. */
async function uploadNames(blobs: BlobStore, id: string): Promise<string[]> {
  const names: string[] = [];
  for await (const name of blobs.refs.names(`media/owned/${id}/`)) names.push(name);
  if ((await blobs.refs.get(`media/uploads/${id}`)) !== undefined) names.push(`media/uploads/${id}`);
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

describe("a deep document", () => {
  it("is refused by media.put as BAD_DOCUMENT, and the store keeps nothing", async () => {
    const blobs = blobStore(memoryBytes());
    const { call } = setup(blobs);
    const depth = 100_000;
    const document = JSON.parse(`{"$media":{},"$data":${"[".repeat(depth)}${"]".repeat(depth)}}`) as unknown;
    expect(await codeOf(call("media.put", { name: "deep", document }))).toBe("BAD_DOCUMENT");
    expect(await blobs.refs.get("media/docs/deep")).toBeUndefined();
  });
});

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

// The folder store of backup syncs each write to the disk (flush: true). On the Windows runners each sync is slow, and
// one test of this group took 5.5 s against the default limit of 5 s. So the group has a longer limit.
describe("an upload over a folder store", { timeout: 30_000 }, () => {
  it("keeps the document at once, takes the chunks in any order and checks the SHA-256", async () => {
    const blobs = await folderStore();
    const { call, chunk } = setup(blobs, 1000);
    const photo = bytesOf(5000, 1);
    const icon = bytesOf(40, 2);
    const document = embedMedia(documentWith([{ path: "/photos/-", bytes: photo }, { path: "/photos/-", bytes: icon }]), new Map([[sha256Hex(icon), icon]]), { maxBytes: 100 });
    const id = sha256Hex(photo);

    const put = await call<MediaPutOutput>("media.put", { name: "shelf-3", document });
    expect(put).toEqual({ name: "shelf-3", missing: [id], token: expect.any(String) });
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
    expect(await uploadNames(blobs, id)).toEqual([]);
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
    expect(await codeOf(chunk(photo, 0, 100))).toBe("NOT_OWNER");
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
    const { call, chunk, token } = setup(blobs);
    const photo = bytesOf(800, 8);
    const id = sha256Hex(photo);
    await call("media.put", { name: "crash", document: documentWith([{ path: "/photos/-", bytes: photo }]) });
    // The state after a crash in the check: all the parts are on the store, and no record of the file is.
    await blobs.refs.put(`${owned(id, token)}/parts/0`, photo.slice(0, 500));
    await blobs.refs.put(`${owned(id, token)}/parts/500`, photo.slice(500));
    const parts = [{ start: 0, end: 500 }, { start: 500, end: 800 }];
    await blobs.refs.put(`${owned(id, token)}/upload`, new TextEncoder().encode(JSON.stringify({ format: "media-upload/1", size: 800, parts })));

    const status = await call<MediaStatusOutput>("media.status", { name: "crash" });
    expect(status.missing).toEqual([id]);
    // The status asks for all the bytes, and any chunk of them starts the check again.
    expect(status.files[0]).toMatchObject({ state: "pending", ranges: [] });
    expect(await chunk(photo, 0, 256)).toMatchObject({ state: "complete" });
    expect(await storedBytes(blobs, id)).toEqual(photo);
  });

  it("asks again for a part that went from the store", async () => {
    const blobs = blobStore(memoryBytes());
    const { call, chunk, token } = setup(blobs);
    const photo = bytesOf(600, 9);
    const id = sha256Hex(photo);
    await call("media.put", { name: "lost", document: documentWith([{ path: "/photos/-", bytes: photo }]) });
    await chunk(photo, 0, 300);
    await blobs.refs.delete(`${owned(id, token)}/parts/0`);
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
    expect(await codeOf(call("media.status", { name: "none" }))).toBe("NOT_OWNER");
  });

  it("refuses embedded bytes with a wrong SHA-256 and keeps nothing", async () => {
    const { call } = setup(blobStore(memoryBytes()));
    const icon = bytesOf(30, 10);
    const other = bytesOf(30, 11);
    const document = embedMedia(documentWith([{ path: "/photos/-", bytes: icon }]), new Map([[sha256Hex(icon), other]]));
    expect(await codeOf(call("media.put", { name: "lie", document }))).toBe("BAD_HASH");
    expect(await codeOf(call("media.status", { name: "lie" }))).toBe("NOT_OWNER");
  });

  it("makes a file of 0 bytes complete at once, and refuses 0 bytes with another id", async () => {
    const { call } = setup(blobStore(memoryBytes()));
    const empty = new Uint8Array(0);
    expect(await call("media.put", { name: "empty", document: documentWith([{ path: "/photos/-", bytes: empty }]) })).toMatchObject({ name: "empty", missing: [] });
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
    expect(await call("media.put", { name: "claim", document: claimed })).toMatchObject({ name: "claim", missing: [id] });
    expect((await call<MediaStatusOutput>("media.status", { name: "claim" })).files[0]).toMatchObject({ state: "pending" });
  });

  it("shares the bytes of one file between two documents", async () => {
    const blobs = blobStore(memoryBytes());
    const { call, chunk } = setup(blobs);
    const photo = bytesOf(120, 14);
    await call("media.put", { name: "first", document: documentWith([{ path: "/photos/-", bytes: photo }]) });
    await chunk(photo, 0, 120);
    expect(await call("media.put", { name: "second", document: documentWith([{ path: "/photos/-", bytes: photo }]) })).toMatchObject({ name: "second", missing: [] });
  });

  it("refuses a second size for the bytes of one id", async () => {
    const { call } = setup(blobStore(memoryBytes()));
    const photo = bytesOf(70, 15);
    await call("media.put", { name: "one", document: documentWith([{ path: "/photos/-", bytes: photo }]) });
    const other = addMedia({ $media: {}, $data: { photos: [] } }, { path: "/photos/-", type: "image/jpeg", size: 71, sha256: sha256Hex(photo) });
    expect(await codeOf(call("media.put", { name: "two", document: other }))).toBe("SIZE_CONFLICT");
  });
});

describe("the owner token", () => {
  const photoDocument = (bytes: Uint8Array): MediaDocument => documentWith([{ path: "/photos/-", bytes }]);

  it("gives a new token to a put with no token, and takes the chunks and the status of its owner", async () => {
    const blobs = blobStore(memoryBytes());
    const { call } = setup(blobs);
    const photo = bytesOf(400, 20);
    const id = sha256Hex(photo);
    const put = await call<MediaPutOutput>("media.put", { name: "own", document: photoDocument(photo), token: undefined });
    expect(put.token).toMatch(/^[0-9a-f]{64}$/);
    const token = put.token!;
    expect(await call("media.chunk", { id, offset: 0, base64: encodeBase64(photo.subarray(0, 200)), token })).toMatchObject({ state: "partial", received: 200 });
    expect((await call<MediaStatusOutput>("media.status", { name: "own", token })).files[0]).toMatchObject({ state: "partial", received: 200 });
    expect(await call<MediaWantOutput>("media.want", { name: "own", token })).toEqual({ name: "own", missing: [id] });
    expect(await call("media.chunk", { id, offset: 200, base64: encodeBase64(photo.subarray(200)), token })).toMatchObject({ state: "complete" });
    // The owner replaces its document with its token, and keeps the token.
    expect(await call("media.put", { name: "own", document: photoDocument(photo), token })).toEqual({ name: "own", missing: [], token });
  });

  it("refuses a wrong token and a missing token with NOT_OWNER, and changes nothing", async () => {
    const blobs = blobStore(memoryBytes());
    const { call, token } = setup(blobs);
    const photo = bytesOf(300, 21);
    const id = sha256Hex(photo);
    await call("media.put", { name: "mine", document: photoDocument(photo) });
    await call("media.chunk", { id, offset: 0, base64: encodeBase64(photo.subarray(0, 100)) });
    const wrong = createOwnerToken();
    for (const other of [wrong, undefined]) {
      expect(await codeOf(call("media.status", { name: "mine", token: other }))).toBe("NOT_OWNER");
      expect(await codeOf(call("media.want", { name: "mine", token: other }))).toBe("NOT_OWNER");
      expect(await codeOf(call("media.put", { name: "mine", document: documentWith([]), token: other }))).toBe("NOT_OWNER");
      // A bad chunk with the wrong token cannot force a drop of the parts of the owner.
      const bad = new Uint8Array(200);
      expect(await codeOf(call("media.chunk", { id, offset: 100, base64: encodeBase64(bad), token: other }))).toBe("NOT_OWNER");
    }
    const status = await call<MediaStatusOutput>("media.status", { name: "mine" });
    expect(status.files).toHaveLength(1);
    expect(status.files[0]).toMatchObject({ state: "partial", received: 100, ranges: [{ start: 0, end: 100 }] });
    expect(await partNames(blobs, id)).toEqual([`${owned(id, token)}/parts/0`]);
    // A malformed token is refused before the store.
    await expect(call("media.status", { name: "mine", token: "short" })).rejects.toThrow();
    await expect(mediaStore(blobs).putDocument("mine", documentWith([]), "short")).rejects.toThrow(RangeError);
  });

  it("gives the same error for an unknown name and for a wrong token", async () => {
    const { call } = setup(blobStore(memoryBytes()));
    await call("media.put", { name: "known", document: documentWith([]) });
    const errorOf = (name: string): Promise<unknown> => call("media.status", { name, token: createOwnerToken() }).catch((caught: unknown) => caught);
    const known = (await errorOf("known")) as MediaStoreError;
    const unknown = (await errorOf("other")) as MediaStoreError;
    expect(known.code).toBe("NOT_OWNER");
    expect(unknown.code).toBe("NOT_OWNER");
    expect(unknown.message.replace("other", "known")).toBe(known.message);
  });

  it("refuses the token of another document", async () => {
    const blobs = blobStore(memoryBytes());
    const first = setup(blobs);
    const second = setup(blobs);
    const photo = bytesOf(200, 22);
    const id = sha256Hex(photo);
    await first.call("media.put", { name: "first", document: documentWith([]) });
    await second.call("media.put", { name: "second", document: photoDocument(photo) });
    expect(await codeOf(first.call("media.status", { name: "second" }))).toBe("NOT_OWNER");
    expect(await codeOf(first.call("media.chunk", { id, offset: 0, base64: encodeBase64(photo) }))).toBe("NOT_OWNER");
    expect(await second.call("media.chunk", { id, offset: 0, base64: encodeBase64(photo) })).toMatchObject({ state: "complete" });
  });

  it("keeps the parts of one owner when another owner of the same file sends bad bytes", async () => {
    const blobs = blobStore(memoryBytes());
    const owner = setup(blobs);
    const other = setup(blobs);
    const photo = bytesOf(600, 23);
    const id = sha256Hex(photo);
    await owner.call("media.put", { name: "owner", document: photoDocument(photo) });
    await owner.chunk(photo, 0, 300);
    // The other caller knows the id, puts a document of its own with it, and sends wrong bytes.
    await other.call("media.put", { name: "other", document: photoDocument(photo) });
    expect(await codeOf(other.call("media.chunk", { id, offset: 0, base64: encodeBase64(new Uint8Array(600)) }))).toBe("BAD_HASH");
    expect((await owner.call<MediaStatusOutput>("media.status", { name: "owner" })).files[0]).toMatchObject({ received: 300 });
    expect(await owner.chunk(photo, 300, 600)).toMatchObject({ state: "complete" });
    expect(await storedBytes(blobs, id)).toEqual(photo);
    // The complete file ends the upload of each owner.
    expect(await uploadNames(blobs, id)).toEqual([]);
    expect((await other.call<MediaStatusOutput>("media.status", { name: "other" })).files[0]).toMatchObject({ state: "complete" });
  });

  it("takes the token of the caller for a new name, so a new try of a put with a lost answer succeeds", async () => {
    const { call, token } = setup(blobStore(memoryBytes()));
    const photo = bytesOf(100, 24);
    expect(await call("media.put", { name: "retry", document: photoDocument(photo) })).toEqual({ name: "retry", missing: [sha256Hex(photo)], token });
    expect(await call("media.put", { name: "retry", document: photoDocument(photo) })).toEqual({ name: "retry", missing: [sha256Hex(photo)], token });
  });

  it("keeps the SHA-256 of the token in the store, and not the token", async () => {
    const blobs = blobStore(memoryBytes());
    const { call, chunk, token } = setup(blobs);
    const photo = bytesOf(500, 25);
    await call("media.put", { name: "secret", document: photoDocument(photo) });
    await chunk(photo, 0, 200);
    const made = (await call<MediaPutOutput>("media.put", { name: "made", document: photoDocument(bytesOf(50, 26)), token: undefined })).token!;
    let all = "";
    for await (const name of blobs.refs.names("")) all += `${name}\n${new TextDecoder("latin1").decode(await blobs.refs.get(name))}\n`;
    for await (const key of blobs.blobKeys()) all += `${key}\n`;
    for (const secret of [token, made]) {
      expect(all).not.toContain(secret);
      expect(all).toContain(sha256Hex(secret));
    }
  });
});

describe("the open of a host", () => {
  it("gives the status of the owner with no token, and no procedure reaches it", async () => {
    const store = mediaStore(await folderStore());
    const bytes = bytesOf(10, 5);
    const document = documentWith([{ path: "/photos/0", bytes }]);
    const { token } = await store.putDocument("shelf-7", document, createOwnerToken());
    expect(await store.open("shelf-7")).toEqual(await store.status("shelf-7", token));
    const id = sha256Hex(bytes);
    await store.putChunk(id, 0, bytes, token);
    const opened = await store.open("shelf-7");
    expect(opened).toEqual(await store.status("shelf-7", token));
    expect(opened?.files).toMatchObject([{ id, state: "complete", received: 10 }]);
    expect(JSON.stringify(opened)).not.toContain(token);
    expect(createMediaModule({ store }).procedures.map(({ path }) => path.join("."))).not.toContain("media.open");
  });

  it("gives a document of an earlier version with more levels than a new put can have", async () => {
    const blobs = blobStore(memoryBytes());
    const store = mediaStore(blobs);
    const bytes = bytesOf(10, 5);
    const id = sha256Hex(bytes);
    const document = documentWith([{ path: "/photos/0", bytes }]);
    const { token } = await store.putDocument("deep", document);
    let levels: unknown = 0;
    for (let level = 0; level < 1_200; level += 1) levels = [levels];
    const deep = { ...document, $data: { ...(document.$data as object), levels } } as MediaDocument;
    expect(await store.putDocument("new", deep).catch((error: unknown) => error)).toMatchObject({ code: "BAD_DOCUMENT" });
    const record = JSON.parse(new TextDecoder().decode(await blobs.refs.get("media/docs/deep"))) as object;
    await blobs.refs.put("media/docs/deep", new TextEncoder().encode(JSON.stringify({ ...record, document: deep })));
    expect(await store.status("deep", token)).toMatchObject({ missing: [id] });
    await store.putChunk(id, 0, bytes, token);
    expect((await store.open("deep"))?.document.$data).toEqual(deep.$data);
    expect((await store.dropDocument("deep", token)).name).toBe("deep");
  });

  it("gives undefined for an unknown name, and refuses a name that is not a name of a document", async () => {
    const store = mediaStore(await folderStore());
    expect(await store.open("nothing")).toBeUndefined();
    await expect(store.open("../shelf-7")).rejects.toThrow(RangeError);
  });
});

describe("the check of a host", () => {
  /** A byte store that only reads, as the view of a snapshot of a backup. It records each key that a caller gets. */
  function readOnly(bytes: ByteStore, got: string[]): ByteStore {
    const refuse = async (): Promise<never> => {
      throw new Error("This byte store only reads");
    };
    return {
      label: "view",
      get: async (key) => {
        got.push(key);
        return bytes.get(key);
      },
      has: (key) => bytes.has(key),
      keys: (prefix) => bytes.keys(prefix),
      put: refuse,
      delete: refuse,
    };
  }

  /** A store with one complete file of three chunks, and the keys of its blobs. */
  async function complete() {
    const source = memoryBytes();
    const bytes = bytesOf(25, 9);
    const id = sha256Hex(bytes);
    const store = mediaStore(blobStore(source), { chunkBytes: 10 });
    const { token } = await store.putDocument("shelf-8", documentWith([{ path: "/photos/0", bytes }]));
    const waiting = await store.has(id);
    await store.putChunk(id, 0, bytes, token);
    const blobs: string[] = [];
    for await (const key of source.keys("blobs/")) blobs.push(key);
    return { source, bytes, id, waiting, blobs };
  }

  it("tells that a file is there over a byte store that only reads, and gets no chunk", async () => {
    const { source, bytes, id, waiting, blobs } = await complete();
    expect(waiting).toBe(false);
    expect(blobs).toHaveLength(3);
    const got: string[] = [];
    const view = mediaStore(blobStore(readOnly(source, got)));
    expect(await view.has(id)).toBe(true);
    expect(got).toEqual([`refs/media/files/${id}`]);
    expect((await view.open("shelf-8"))?.missing).toEqual([]);
    expect((await view.read(id)).bytes).toEqual(bytes);
  });

  it("gives false for each chunk that is not there, for a broken record and for an unknown file", async () => {
    const { source, id, blobs } = await complete();
    const store = mediaStore(blobStore(source));
    for (const key of blobs) {
      const chunk = (await source.get(key))!;
      await source.delete(key);
      expect(await store.has(id), key).toBe(false);
      await source.put(key, chunk);
    }
    expect(await store.has(id)).toBe(true);
    expect(await store.has(sha256Hex(bytesOf(3, 1)))).toBe(false);
    for (const text of ["{", "{}", JSON.stringify({ id, size: 26, chunks: [] })]) {
      await source.put(`refs/media/files/${id}`, new TextEncoder().encode(text));
      expect(await store.has(id), text).toBe(false);
    }
  });

  it("gives the error of the byte store, refuses a bad id, and no procedure reaches it", async () => {
    const source = memoryBytes();
    const down: ByteStore = { ...source, get: () => Promise.reject(new Error("The disk is away")) };
    await expect(mediaStore(blobStore(down)).has(sha256Hex(bytesOf(3, 1)))).rejects.toThrow("The disk is away");
    const store = mediaStore(blobStore(source));
    await expect(store.has("../x")).rejects.toThrow(RangeError);
    expect(createMediaModule({ store }).procedures.map(({ path }) => path.join("."))).not.toContain("media.has");
  });
});

describe("a document of an earlier version, with no owner", () => {
  /** This function keeps a document and an upload as an earlier version of the store did: with no owner. */
  async function legacy(blobs: BlobStore, name: string, bytes: Uint8Array): Promise<string> {
    const id = sha256Hex(bytes);
    const document = documentWith([{ path: "/photos/-", bytes }]);
    await blobs.refs.put(`media/docs/${name}`, new TextEncoder().encode(JSON.stringify(document)));
    await blobs.refs.put(`media/uploads/${id}`, new TextEncoder().encode(JSON.stringify({ format: "media-upload/1", size: bytes.length, parts: [] })));
    return id;
  }

  it("takes its status and its chunks with no token", async () => {
    const blobs = blobStore(memoryBytes());
    const { call } = setup(blobs);
    const photo = bytesOf(400, 27);
    const id = await legacy(blobs, "old", photo);
    expect((await call<MediaStatusOutput>("media.status", { name: "old", token: undefined })).files[0]).toMatchObject({ state: "pending" });
    expect(await call("media.chunk", { id, offset: 0, base64: encodeBase64(photo.subarray(0, 100)), token: undefined })).toMatchObject({ received: 100 });
    expect((await call<MediaStatusOutput>("media.status", { name: "old", token: undefined })).files[0]).toMatchObject({ state: "partial", received: 100 });
    expect(await codeOf(mediaStore(blobs).read(id))).toBe("NOT_COMPLETE");
    expect(await call("media.chunk", { id, offset: 100, base64: encodeBase64(photo.subarray(100)), token: undefined })).toMatchObject({ state: "complete" });
    expect(await uploadNames(blobs, id)).toEqual([]);
    expect(await partNames(blobs, id)).toEqual([]);
  });

  it("gets an owner at its next put, and then needs the token", async () => {
    const blobs = blobStore(memoryBytes());
    const { call } = setup(blobs);
    const photo = bytesOf(100, 28);
    await legacy(blobs, "upgrade", photo);
    const put = await call<MediaPutOutput>("media.put", { name: "upgrade", document: documentWith([{ path: "/photos/-", bytes: photo }]), token: undefined });
    expect(put.token).toMatch(/^[0-9a-f]{64}$/);
    expect(await codeOf(call("media.status", { name: "upgrade", token: undefined }))).toBe("NOT_OWNER");
    expect((await call<MediaStatusOutput>("media.status", { name: "upgrade", token: put.token })).files[0]).toMatchObject({ state: "pending" });
  });

  it("refuses a broken record of a document with an owner", async () => {
    const blobs = blobStore(memoryBytes());
    const { call } = setup(blobs);
    await blobs.refs.put("media/docs/broken", new TextEncoder().encode(JSON.stringify({ format: "media-owned/1", owner: "x", document: {} })));
    await expect(call("media.status", { name: "broken" })).rejects.toMatchObject({ code: "DAMAGED", cause: { message: expect.stringContaining("not a record of a document with an owner") } });
  });
});
