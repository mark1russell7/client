/**
 * The tests of `dropDocument()` and `sweep()` of the store, and of the hook `before` of the procedures.
 */

import { describe, expect, it } from "vitest";
import { fakeWallClock } from "@mark1russell7/algebra/clock";
import { blobStore, memoryBytes, type BlobStore } from "@mark1russell7/backup";
import { sha256Hex } from "@mark1russell7/rigor-generators";
import { createRegistry, invokePath, outputValue, type ProcedureContext } from "@procedures/client";
import type { MediaDocument } from "./document.js";
import { createOwnerToken, MediaStoreError } from "./media-store.js";
import { createMediaModule, type MediaCall } from "./module.js";
import { mediaStore } from "./store.js";
import { addMedia } from "./transfer.js";

/** The start of the fake clock, in milliseconds from the epoch. */
const START = 1_700_000_000_000;
const MINUTE = 60_000;

/** Bytes of a seeded pattern, so each test has its own file. */
function bytesOf(size: number, seed: number): Uint8Array {
  const bytes = new Uint8Array(size);
  for (let at = 0; at < size; at += 1) bytes[at] = (at * 29 + seed * 13 + (at >> 7)) & 0xff;
  return bytes;
}

function documentWith(...files: readonly Uint8Array[]): MediaDocument {
  let document: MediaDocument = { $media: {}, $data: { photos: [] } };
  for (const bytes of files) document = addMedia(document, { path: "/photos/-", type: "image/jpeg", size: bytes.length, sha256: sha256Hex(bytes) });
  return document;
}

async function names(blobs: BlobStore, prefix: string): Promise<string[]> {
  const found: string[] = [];
  for await (const name of blobs.refs.names(prefix)) found.push(name);
  return found.sort();
}

async function codeOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof MediaStoreError) return error.code;
    throw error;
  }
  throw new Error("The call did not fail");
}

function setup() {
  const blobs = blobStore(memoryBytes());
  const clock = fakeWallClock(START);
  const store = mediaStore(blobs, { clock });
  return { blobs, clock, store };
}

describe("sweep", () => {
  it("drops each upload with no write for the time, and keeps the newer uploads", async () => {
    const { blobs, clock, store } = setup();
    const old = bytesOf(300, 1);
    const fresh = bytesOf(200, 2);
    const a = await store.putDocument("a", documentWith(old));
    clock.set(START + 10 * MINUTE);
    const b = await store.putDocument("b", documentWith(fresh));
    expect(await store.sweep(5 * MINUTE)).toEqual({ uploads: 1, parts: 0, stamped: 0 });
    expect(await names(blobs, `media/owned/${sha256Hex(old)}/`)).toEqual([]);
    expect(await names(blobs, `media/owned/${sha256Hex(fresh)}/`)).toHaveLength(1);
    // The store waits for no bytes of the file now. The document stays, and a new put of it resumes the upload.
    expect(await codeOf(store.putChunk(sha256Hex(old), 0, old.subarray(0, 100), a.token))).toBe("NOT_OWNER");
    expect((await store.status("a", a.token)).files[0]).toMatchObject({ state: "pending", received: 0 });
    await store.putDocument("a", documentWith(old), a.token);
    expect(await store.putChunk(sha256Hex(old), 0, old, a.token)).toMatchObject({ state: "complete" });
    expect(await store.putChunk(sha256Hex(fresh), 0, fresh, b.token)).toMatchObject({ state: "complete" });
  });

  it("counts a chunk as a write, so an upload in progress stays", async () => {
    const { blobs, clock, store } = setup();
    const photo = bytesOf(400, 3);
    const put = await store.putDocument("doc", documentWith(photo));
    clock.set(START + 8 * MINUTE);
    await store.putChunk(sha256Hex(photo), 0, photo.subarray(0, 100), put.token);
    clock.set(START + 10 * MINUTE);
    expect(await store.sweep(5 * MINUTE)).toEqual({ uploads: 0, parts: 0, stamped: 0 });
    clock.set(START + 13 * MINUTE);
    expect(await store.sweep(5 * MINUTE)).toEqual({ uploads: 1, parts: 1, stamped: 0 });
    expect(await names(blobs, "media/owned/")).toEqual([]);
  });

  it("counts a new put of the document as a write, so an upload that starts again stays", async () => {
    const { clock, store } = setup();
    const photo = bytesOf(400, 9);
    const id = sha256Hex(photo);
    const token = createOwnerToken();
    await store.putDocument("shelf", documentWith(photo), token);
    await store.putChunk(id, 0, photo.subarray(0, 100), token);
    clock.set(START + 24 * 60 * MINUTE);
    await store.putDocument("shelf", documentWith(photo), token);
    clock.set(START + 24 * 60 * MINUTE + 1_000);
    expect(await store.sweep(60 * MINUTE)).toMatchObject({ uploads: 0 });
    expect(await store.putChunk(id, 100, photo.subarray(100), token)).toMatchObject({ state: "complete" });
  });

  it("drops the parts that a crash left with no upload, at each age", async () => {
    const { blobs, store } = setup();
    const id = sha256Hex(bytesOf(50, 4));
    const owner = sha256Hex(createOwnerToken());
    await blobs.refs.put(`media/owned/${id}/${owner}/parts/0`, bytesOf(10, 5));
    await blobs.refs.put(`media/parts/${id}/10`, bytesOf(10, 6));
    expect(await store.sweep(1_000 * MINUTE)).toEqual({ uploads: 0, parts: 2, stamped: 0 });
    expect(await names(blobs, "media/")).toEqual([]);
  });

  it("gives the time now to an upload of an earlier version, and drops it at a later sweep", async () => {
    const { blobs, clock, store } = setup();
    const photo = bytesOf(120, 7);
    const id = sha256Hex(photo);
    await blobs.refs.put(`media/docs/old`, new TextEncoder().encode(JSON.stringify(documentWith(photo))));
    await blobs.refs.put(`media/uploads/${id}`, new TextEncoder().encode(JSON.stringify({ format: "media-upload/1", size: photo.length, parts: [] })));
    expect(await store.sweep(0)).toEqual({ uploads: 0, parts: 0, stamped: 1 });
    clock.set(START + 2 * MINUTE);
    expect(await store.sweep(5 * MINUTE)).toEqual({ uploads: 0, parts: 0, stamped: 0 });
    clock.set(START + 5 * MINUTE);
    expect(await store.sweep(5 * MINUTE)).toEqual({ uploads: 1, parts: 0, stamped: 0 });
    expect(await names(blobs, "media/uploads/")).toEqual([]);
  });

  it("refuses a time that is not a safe integer of 0 or more", async () => {
    const { store } = setup();
    await expect(store.sweep(-1)).rejects.toThrow(RangeError);
    await expect(store.sweep(1.5)).rejects.toThrow(RangeError);
  });
});

describe("dropDocument", () => {
  it("removes the document and the uploads of its owner, and keeps the complete files", async () => {
    const { blobs, store } = setup();
    const done = bytesOf(90, 8);
    const waiting = bytesOf(260, 9);
    const put = await store.putDocument("shelf", documentWith(done, waiting));
    await store.putChunk(sha256Hex(done), 0, done, put.token);
    await store.putChunk(sha256Hex(waiting), 0, waiting.subarray(0, 60), put.token);
    expect(await codeOf(store.dropDocument("shelf", createOwnerToken()))).toBe("NOT_OWNER");
    expect(await codeOf(store.dropDocument("shelf"))).toBe("NOT_OWNER");
    expect(await store.dropDocument("shelf", put.token)).toEqual({ name: "shelf", dropped: [sha256Hex(waiting)] });
    expect(await names(blobs, "media/docs/")).toEqual([]);
    expect(await names(blobs, "media/owned/")).toEqual([]);
    expect(await codeOf(store.status("shelf", put.token))).toBe("NOT_OWNER");
    // A file is content-addressed, so other documents can name it: its bytes stay.
    expect((await store.read(sha256Hex(done))).bytes).toEqual(done);
  });

  it("gives the same error for a name that the store does not have", async () => {
    const { store } = setup();
    expect(await codeOf(store.dropDocument("none", createOwnerToken()))).toBe("NOT_OWNER");
    await expect(store.dropDocument("../x", createOwnerToken())).rejects.toThrow(RangeError);
  });

  it("keeps the uploads of a document with no owner for the sweep", async () => {
    const { blobs, store } = setup();
    const photo = bytesOf(70, 10);
    const id = sha256Hex(photo);
    await blobs.refs.put(`media/docs/old`, new TextEncoder().encode(JSON.stringify(documentWith(photo))));
    await blobs.refs.put(`media/uploads/${id}`, new TextEncoder().encode(JSON.stringify({ format: "media-upload/1", size: photo.length, parts: [] })));
    expect(await store.dropDocument("old")).toEqual({ name: "old", dropped: [] });
    expect(await names(blobs, "media/docs/")).toEqual([]);
    expect(await names(blobs, "media/uploads/")).toEqual([`media/uploads/${id}`]);
  });
});

describe("the hook before", () => {
  it("gets the context and the call, and a throw refuses the call before the store", async () => {
    const { blobs, store } = setup();
    const seen: { readonly path: readonly string[]; readonly call: MediaCall }[] = [];
    const before = (ctx: ProcedureContext, call: MediaCall): void => {
      seen.push({ path: [...ctx.path], call });
      if (call.procedure === "put" && ctx.metadata["user"] !== "allowed") throw new Error("The host refuses this caller");
    };
    const registry = createRegistry(createMediaModule({ store, before }));
    const document = documentWith(bytesOf(40, 11));
    // The throw of the hook ends the call: the promise of the call rejects, so the store gets nothing.
    const refused = (async () => outputValue(await invokePath(["media", "put"], { name: "x", document }, { registry }), ["media", "put"]))();
    await expect(refused).rejects.toThrow(/refuses this caller/);
    expect(await names(blobs, "media/")).toEqual([]);
    const output = await outputValue(await invokePath<{ token: string }>(["media", "put"], { name: "x", document }, { registry, metadata: { user: "allowed" } }), ["media", "put"]);
    await outputValue(await invokePath(["media", "status"], { name: "x", token: output.token }, { registry }), ["media", "status"]);
    expect(seen.map((entry) => [entry.path.join("."), entry.call.procedure])).toEqual([
      ["media.put", "put"],
      ["media.put", "put"],
      ["media.status", "status"],
    ]);
    expect(seen[0]!.call.input).toMatchObject({ name: "x" });
  });
});
