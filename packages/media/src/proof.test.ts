/**
 * The option `proof` of the store: with `"bytes"`, the id of a file gives a new owner no right to the stored file.
 */

import { describe, expect, it } from "vitest";
import { fakeWallClock } from "@mark1russell7/algebra/clock";
import { blobStore, memoryBytes } from "@mark1russell7/backup";
import { sha256Hex } from "@mark1russell7/rigor-generators";
import type { MediaDocument } from "./document.js";
import { createOwnerToken, MediaStoreError } from "./media-store.js";
import { mediaStore, type MediaStoreOptions } from "./store.js";
import { addMedia } from "./transfer.js";

const FILE = new TextEncoder().encode("the bytes that one person sent");
const ID = sha256Hex(FILE);
const EMPTY = new Uint8Array(0);

const documentWith = (...files: readonly Uint8Array[]): MediaDocument =>
  files.reduce((document, bytes) => addMedia(document, { path: "/files/-", type: "image/png", size: bytes.length, sha256: sha256Hex(bytes) }), { $media: {}, $data: { files: [] } } as MediaDocument);

async function codeOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof MediaStoreError) return error.code;
    throw error;
  }
  return "no error";
}

/** A store with the file of Ada, complete. */
async function setup(proof: MediaStoreOptions["proof"]) {
  const blobs = blobStore(memoryBytes());
  const clock = fakeWallClock(1_700_000_000_000);
  const store = mediaStore(blobs, { proof, clock });
  const ada = await store.putDocument("ada", documentWith(FILE));
  await store.putChunk(ID, 0, FILE, ada.token);
  return { blobs, clock, store, ada };
}

describe("a stored file in the document of a new owner", () => {
  it("is complete at once with the default, because the id is the right to the file", async () => {
    const { store } = await setup(undefined);
    const ben = await store.putDocument("ben", documentWith(FILE));
    expect(ben.missing).toEqual([]);
    expect((await store.status("ben", ben.token)).files[0]).toMatchObject({ state: "complete" });
  });

  it("waits for the bytes of that owner with the proof of the bytes", async () => {
    const { store, ada } = await setup("bytes");
    expect((await store.status("ada", ada.token)).missing).toEqual([]);
    const ben = await store.putDocument("ben", documentWith(FILE));
    expect(ben.missing).toEqual([ID]);
    expect(await store.status("ben", ben.token)).toMatchObject({ missing: [ID], files: [{ state: "pending", received: 0 }] });
    expect(await store.open("ben")).toMatchObject({ missing: [ID] });
    // A part of the bytes, and a token with no document, give no right and do not tell that the file is there
    expect(await store.putChunk(ID, 0, FILE.subarray(0, 5), ben.token)).toMatchObject({ state: "partial", received: 5 });
    expect(await codeOf(store.putChunk(ID, 0, FILE.subarray(0, 5), createOwnerToken()))).toBe("NOT_OWNER");
    expect(await codeOf(store.putChunk(ID, 0, FILE.subarray(0, 5)))).toBe("NOT_OWNER");
    expect(await store.putChunk(ID, 5, FILE.subarray(5), ben.token)).toMatchObject({ state: "complete" });
    expect((await store.status("ben", ben.token)).files[0]).toMatchObject({ state: "complete", received: FILE.length });
  });

  it("gives no right after bytes with a wrong hash, and keeps the file of the first owner", async () => {
    const { store, ada } = await setup("bytes");
    const ben = await store.putDocument("ben", documentWith(FILE));
    expect(await codeOf(store.putChunk(ID, 0, new Uint8Array(FILE.length), ben.token))).toBe("BAD_HASH");
    expect((await store.status("ben", ben.token)).missing).toEqual([ID]);
    expect((await store.status("ada", ada.token)).missing).toEqual([]);
    expect((await store.read(ID)).bytes).toEqual(FILE);
  });

  it("gives no right when the sweep drops the open upload", async () => {
    const { store, clock } = await setup("bytes");
    const ben = await store.putDocument("ben", documentWith(FILE));
    clock.set(1_700_000_060_000);
    expect(await store.sweep(1000)).toMatchObject({ uploads: 1 });
    expect((await store.status("ben", ben.token)).missing).toEqual([ID]);
    expect((await store.putDocument("ben", documentWith(FILE), ben.token)).missing).toEqual([ID]);
  });

  it("asks an owner for the bytes one time, for each document and each new put", async () => {
    const { store, ada } = await setup("bytes");
    expect((await store.putDocument("ada", documentWith(FILE), ada.token)).missing).toEqual([]);
    expect((await store.putDocument("ada-2", documentWith(FILE), ada.token)).missing).toEqual([]);
    expect((await store.status("ada-2", ada.token)).missing).toEqual([]);
  });

  it("keeps the uploads of two owners apart when one of them ends first", async () => {
    const store = mediaStore(blobStore(memoryBytes()), { proof: "bytes" });
    const ada = await store.putDocument("ada", documentWith(FILE));
    const ben = await store.putDocument("ben", documentWith(FILE));
    await store.putChunk(ID, 0, FILE.subarray(0, 9), ben.token);
    await store.putChunk(ID, 0, FILE, ada.token);
    expect((await store.status("ben", ben.token)).files[0]).toMatchObject({ state: "partial", received: 9 });
    expect(await store.putChunk(ID, 9, FILE.subarray(9), ben.token)).toMatchObject({ state: "complete" });
    expect((await store.status("ben", ben.token)).missing).toEqual([]);
  });

  it("keeps the right of an owner from before the option, and needs no proof for 0 bytes", async () => {
    const blobs = blobStore(memoryBytes());
    const ada = await mediaStore(blobs).putDocument("ada", documentWith(FILE));
    await mediaStore(blobs).putChunk(ID, 0, FILE, ada.token);
    const store = mediaStore(blobs, { proof: "bytes" });
    expect((await store.status("ada", ada.token)).missing).toEqual([]);
    expect((await store.putDocument("ada", documentWith(FILE), ada.token)).missing).toEqual([]);
    const empty = await store.putDocument("empty", documentWith(EMPTY));
    expect(empty.missing).toEqual([]);
    expect((await store.status("empty", empty.token)).files[0]).toMatchObject({ state: "complete" });
  });
});
