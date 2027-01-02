/**
 * The option `proof` of the store: with `"bytes"`, the id of a file gives a new owner no right to the stored file.
 */

import { describe, expect, it } from "vitest";
import { fakeWallClock } from "@mark1russell7/algebra/clock";
import { BackupError, blobStore, memoryBytes, type BlobStore } from "@mark1russell7/backup";
import { sha256Hex } from "@mark1russell7/rigor-generators";
import { encodeBase64 } from "@mark1russell7/text/base64";
import type { MediaDocument, MediaEntry } from "./document.js";
import { createOwnerToken, MediaStoreError } from "./media-store.js";
import { mediaStore, type MediaStoreOptions } from "./store.js";
import { copyMedia } from "./copy.js";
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

  it("keeps the right of an owner from before the option for its later documents too", async () => {
    const { blobs, ada } = await setup(undefined);
    const store = mediaStore(blobs, { proof: "bytes" });
    expect((await store.putDocument("ada-2", documentWith(FILE), ada.token)).missing).toEqual([]);
    await store.dropDocument("ada", ada.token);
    expect((await store.putDocument("ada-3", documentWith(FILE), ada.token)).missing).toEqual([]);
    expect((await store.putDocument("ben", documentWith(FILE))).missing).toEqual([ID]);
  });

  it.each(["linked", "pending"] as const)("gives no right through an entry that was %s before", async (state) => {
    const { store } = await setup("bytes");
    const pending = documentWith(FILE);
    const entry = { ...pending.$media[ID]!, state: "linked", url: "https://example.com/a.png" } as MediaEntry;
    const ben = await store.putDocument("ben", state === "linked" ? { ...pending, $media: { [ID]: entry } } : pending);
    expect((await store.putDocument("ben", pending, ben.token)).missing).toEqual([ID]);
    expect((await store.status("ben", ben.token)).files[0]).toMatchObject({ state: "pending", received: 0 });
  });

  it("gives the right through an embedded entry, because the store checked its bytes", async () => {
    const { store } = await setup("bytes");
    const pending = documentWith(FILE);
    const entry = { ...pending.$media[ID]!, state: "embedded", base64: encodeBase64(FILE) } as MediaEntry;
    const ben = await store.putDocument("ben", { ...pending, $media: { [ID]: entry } });
    expect((await store.putDocument("ben", pending, ben.token)).missing).toEqual([]);
  });

  it("gives no right to an owner whose file was open before the option", async () => {
    const blobs = blobStore(memoryBytes());
    const ben = await mediaStore(blobs).putDocument("ben", documentWith(FILE));
    const store = mediaStore(blobs, { proof: "bytes" });
    const ada = await store.putDocument("ada", documentWith(FILE));
    await store.putChunk(ID, 0, FILE, ada.token);
    expect((await store.status("ben", ben.token)).missing).toEqual([ID]);
    expect((await store.putDocument("ben", documentWith(FILE), ben.token)).missing).toEqual([ID]);
    await store.putChunk(ID, 0, FILE, ben.token);
    expect((await store.status("ben", ben.token)).missing).toEqual([]);
  });

  it("gives no right to an owner whose open upload from before the option went", async () => {
    const blobs = blobStore(memoryBytes());
    const clock = fakeWallClock(1_700_000_000_000);
    const old = mediaStore(blobs, { clock });
    const ben = await old.putDocument("ben", documentWith(FILE));
    clock.set(1_700_000_060_000);
    await old.sweep(1000);
    const store = mediaStore(blobs, { proof: "bytes", clock });
    const ada = await store.putDocument("ada", documentWith(FILE));
    await store.putChunk(ID, 0, FILE, ada.token);
    expect((await store.status("ben", ben.token)).missing).toEqual([ID]);
    expect((await store.putDocument("ben", documentWith(FILE), ben.token)).missing).toEqual([ID]);
  });

  it.each(["a sweep", "a restore", "a drop of a second document"])("gives no right from before the option after %s", async (step) => {
    const blobs = blobStore(memoryBytes());
    const clock = fakeWallClock(1_700_000_000_000);
    const old = mediaStore(blobs, { clock });
    const ben = await old.putDocument("ben", documentWith(FILE));
    await old.putDocument("ben-2", documentWith(FILE), ben.token);
    let store = mediaStore(blobs, { proof: "bytes", clock });
    const ada = await store.putDocument("ada", documentWith(FILE));
    await store.putChunk(ID, 0, FILE, ada.token);
    clock.set(1_700_000_060_000);
    if (step === "a sweep") expect(await store.sweep(1000)).toMatchObject({ uploads: 1 });
    else if (step === "a restore") {
      const second = blobStore(memoryBytes());
      await copyMedia(blobs, second);
      store = mediaStore(second, { proof: "bytes", clock });
    } else expect((await store.dropDocument("ben-2", ben.token)).dropped).toEqual([ID]);
    expect((await store.status("ben", ben.token)).missing).toEqual([ID]);
    expect((await store.putDocument("ben", documentWith(FILE), ben.token)).missing).toEqual([ID]);
  });

  it("examines the documents again after a time without the option", async () => {
    const { blobs, store, ada } = await setup("bytes");
    await store.dropDocument("ada", ada.token);
    const other = documentWith(new TextEncoder().encode("a second file"));
    const id = Object.keys(other.$media)[0]!;
    const ben = await mediaStore(blobs).putDocument("ben", other);
    const again = mediaStore(blobs, { proof: "bytes" });
    const eve = await again.putDocument("eve", other);
    await again.putChunk(id, 0, new TextEncoder().encode("a second file"), eve.token);
    await again.sweep(0);
    expect((await again.status("ben", ben.token)).missing).toEqual([id]);
  });

  it.each(["EIO at each read", "a damaged record"])("starts when one document has %s, and asks only its owner for the bytes", async (fault) => {
    const blobs = blobStore(memoryBytes());
    const old = mediaStore(blobs);
    const ada = await old.putDocument("ada", documentWith(FILE));
    await old.putChunk(ID, 0, FILE, ada.token);
    const ben = await old.putDocument("ben", documentWith(FILE));
    let broken = true;
    const get = async (name: string) => {
      if (!broken || name !== "media/docs/ben") return blobs.refs.get(name);
      if (fault === "a damaged record") return new TextEncoder().encode("{");
      throw new Error("EIO");
    };
    const store = mediaStore({ ...blobs, refs: { ...blobs.refs, get } }, { proof: "bytes" });
    expect((await store.status("ada", ada.token)).missing).toEqual([]);
    expect(await store.sweep(0)).toEqual({ uploads: 0, parts: 0, stamped: 0 });
    await expect(store.status("ben", ben.token)).rejects.toThrow();
    broken = false;
    expect((await store.status("ben", ben.token)).missing).toEqual([ID]);
    // The copy of the store has the mark of the step, so it does not examine the document a second time
    const second = blobStore(memoryBytes());
    await copyMedia(blobs, second);
    expect((await mediaStore(second, { proof: "bytes" }).status("ben", ben.token)).missing).toEqual([ID]);
  });

  it("does not take the mark of an earlier copy for documents from a time without the option", async () => {
    const { blobs, ada } = await setup("bytes");
    const second = blobStore(memoryBytes());
    await copyMedia(blobs, second);
    const ben = await mediaStore(blobs).putDocument("ben", documentWith(FILE));
    await copyMedia(blobs, second);
    const restored = mediaStore(second, { proof: "bytes" });
    // The file was complete for Ben, because the id was the right at that time
    expect((await restored.status("ben", ben.token)).missing).toEqual([]);
    expect((await restored.status("ada", ada.token)).missing).toEqual([]);
  });

  it("tells an error of the mark as a problem of its copy, and copies the files and documents", async () => {
    const { blobs, ada } = await setup("bytes");
    const fault = Object.assign(new Error("a fault of the disk"), { code: "EIO" });
    const mark = "media/proof";
    const sick = (store: BlobStore, method: "get" | "put" | "delete"): BlobStore => {
      const call = store.refs[method] as (name: string, ...rest: unknown[]) => Promise<unknown>;
      return { ...store, refs: { ...store.refs, [method]: (name: string, ...rest: unknown[]) => (name === mark ? Promise.reject(fault) : call(name, ...rest)) } };
    };
    const problem = (copy: "first" | "second") => ({ files: 1, documents: 1, problems: [{ copy, state: "unreadable", error: "EIO" }] });
    expect(await copyMedia(sick(blobs, "get"), blobStore(memoryBytes()))).toMatchObject(problem("first"));
    const second = blobStore(memoryBytes());
    expect(await copyMedia(blobs, sick(second, "put"))).toMatchObject(problem("second"));
    expect((await mediaStore(second, { proof: "bytes" }).status("ada", ada.token)).missing).toEqual([]);
    // The mark of an earlier copy does not go
    await blobs.refs.delete(mark);
    for (const method of ["get", "delete"] as const) {
      const target = blobStore(memoryBytes());
      await target.refs.put(mark, EMPTY);
      expect(await copyMedia(blobs, sick(target, method))).toMatchObject(problem("second"));
      expect(await target.refs.get(mark)).toBeDefined();
    }
  });

  it("keeps the open upload of an owner when a document with no owner gets the last byte", async () => {
    const blobs = blobStore(memoryBytes());
    const json = (value: unknown) => new TextEncoder().encode(JSON.stringify(value));
    // The records of an earlier version: a plain document, and its upload with no owner
    await blobs.refs.put("media/docs/old", json(documentWith(FILE)));
    await blobs.refs.put(`media/uploads/${ID}`, json({ format: "media-upload/1", size: FILE.length, parts: [] }));
    const store = mediaStore(blobs, { proof: "bytes" });
    const ben = await store.putDocument("ben", documentWith(FILE));
    await store.putChunk(ID, 0, FILE.subarray(0, 20), ben.token);
    expect(await store.putChunk(ID, 0, FILE)).toMatchObject({ state: "complete" });
    expect((await store.status("old")).missing).toEqual([]);
    expect((await store.status("ben", ben.token)).files[0]).toMatchObject({ state: "partial", received: 20 });
    expect(await store.putChunk(ID, 20, FILE.subarray(20), ben.token)).toMatchObject({ state: "complete" });
  });

  it("tries the first step again after an error of the list of the documents", async () => {
    const blobs = blobStore(memoryBytes());
    const ben = await mediaStore(blobs).putDocument("ben", documentWith(FILE));
    let fail = true;
    const names = (prefix: string) => {
      if (fail) throw new Error("EIO");
      return blobs.refs.names(prefix);
    };
    const store = mediaStore({ ...blobs, refs: { ...blobs.refs, names } }, { proof: "bytes" });
    await expect(store.status("ben", ben.token)).rejects.toThrow("EIO");
    fail = false;
    expect((await store.status("ben", ben.token)).missing).toEqual([ID]);
  });

  it("stays after a restore from the second copy, and an open upload stays open", async () => {
    const { blobs, store, ada } = await setup("bytes");
    const ben = await store.putDocument("ben", documentWith(FILE));
    const second = blobStore(memoryBytes());
    await copyMedia(blobs, second);
    const restored = mediaStore(second, { proof: "bytes" });
    expect((await restored.status("ada", ada.token)).missing).toEqual([]);
    expect((await restored.status("ben", ben.token)).missing).toEqual([ID]);
  });
});

describe("the proof of an owner", () => {
  const proofs = async (blobs: BlobStore): Promise<number> => {
    let count = 0;
    for await (const _ of blobs.refs.names("media/proved/")) count += 1;
    return count;
  };

  it("goes at a sweep when no document of that owner has the file", async () => {
    const { blobs, store, ada } = await setup("bytes");
    await store.putDocument("ada-2", documentWith(FILE), ada.token);
    const ben = await store.putDocument("ben", documentWith(FILE));
    await store.putChunk(ID, 0, FILE, ben.token);
    expect(await proofs(blobs)).toBe(2);
    await store.dropDocument("ada", ada.token);
    await store.sweep(0);
    expect(await proofs(blobs)).toBe(2);
    expect((await store.status("ada-2", ada.token)).missing).toEqual([]);
    await store.dropDocument("ada-2", ada.token);
    await store.sweep(0);
    expect(await proofs(blobs)).toBe(1);
    expect((await store.status("ben", ben.token)).missing).toEqual([]);
    expect((await store.putDocument("ada", documentWith(FILE), ada.token)).missing).toEqual([ID]);
  });

  it("stays while a record of a document is damaged, because that document can have the file", async () => {
    const { blobs, store, ada } = await setup("bytes");
    await store.dropDocument("ada", ada.token);
    await blobs.refs.put("media/docs/other", new TextEncoder().encode("{"));
    await store.sweep(0);
    expect(await proofs(blobs)).toBe(1);
    // A wrong seal gives an error at the read, and the sweep also goes on
    await blobs.refs.put("media/docs/other", new TextEncoder().encode("{}"));
    const get = async (name: string) => {
      if (name === "media/docs/other") throw new BackupError("bad-seal", "The seal is wrong");
      return blobs.refs.get(name);
    };
    expect(await mediaStore({ ...blobs, refs: { ...blobs.refs, get } }, { proof: "bytes" }).sweep(0)).toEqual({ uploads: 0, parts: 0, stamped: 0 });
    expect(await proofs(blobs)).toBe(1);
    await blobs.refs.delete("media/docs/other");
    await store.sweep(0);
    expect(await proofs(blobs)).toBe(0);
  });
});
