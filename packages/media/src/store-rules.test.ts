/** The rules of the store for one file: its size, its waiting documents, its records, and a read during the end of an upload. */

import { blobStore, memoryBytes, type BlobStore } from "@mark1russell7/backup";
import { fakeWallClock } from "@mark1russell7/algebra/clock";
import { sha256Hex } from "@mark1russell7/rigor-generators";
import { describe, expect, it } from "vitest";
import { codeOf, documentWith, names, bytesOf } from "../test/fixtures/media.js";
import { readAllMedia } from "./media-bytes.js";
import { createOwnerToken, MAX_READ_BYTES } from "./media-store.js";
import { mediaStore } from "./store.js";
import { addMedia } from "./transfer.js";

const START = 1_700_000_000_000;
const TOKEN = createOwnerToken();
const PHOTO = bytesOf(300, 1);
const ID = sha256Hex(PHOTO);

/** A document that names the photo with another size. */
const wrongSize = (size: number) => addMedia({ $media: {}, $data: { photos: [] } }, { path: "/photos/-", type: "image/jpeg", size, sha256: ID });

function setup() {
  const blobs = blobStore(memoryBytes());
  const clock = fakeWallClock(START);
  return { blobs, clock, store: mediaStore(blobs, { clock }) };
}

describe("the size of a file", () => {
  it("takes the correct size after a wrong size, while the upload has no part", async () => {
    const { store } = setup();
    await store.putDocument("shelf", wrongSize(301), TOKEN);
    expect((await store.putDocument("shelf", documentWith(PHOTO), TOKEN)).missing).toEqual([ID]);
    expect(await store.putChunk(ID, 0, PHOTO, TOKEN)).toMatchObject({ state: "complete", size: 300 });
  });

  it("takes the correct size after the store dropped the bytes of a wrong hash", async () => {
    const { store } = setup();
    await store.putDocument("shelf", wrongSize(200), TOKEN);
    expect(await codeOf(store.putChunk(ID, 0, PHOTO.subarray(0, 200), TOKEN))).toBe("BAD_HASH");
    await store.putDocument("shelf", documentWith(PHOTO), TOKEN);
    expect(await store.putChunk(ID, 0, PHOTO, TOKEN)).toMatchObject({ state: "complete" });
  });

  it("refuses another size while the upload has a part, and keeps the part", async () => {
    const { store } = setup();
    await store.putDocument("shelf", documentWith(PHOTO), TOKEN);
    await store.putChunk(ID, 0, PHOTO.subarray(0, 100), TOKEN);
    expect(await codeOf(store.putDocument("shelf", wrongSize(301), TOKEN))).toBe("SIZE_CONFLICT");
    expect((await store.status("shelf", TOKEN)).files[0]).toMatchObject({ size: 300, received: 100 });
  });

  it("refuses a document that gives a complete file another size, and keeps nothing of it", async () => {
    const { blobs, store } = setup();
    await store.putDocument("shelf", documentWith(PHOTO), TOKEN);
    await store.putChunk(ID, 0, PHOTO, TOKEN);
    expect(await codeOf(store.putDocument("other", wrongSize(301), TOKEN))).toBe("SIZE_CONFLICT");
    expect(await names(blobs, "media/docs/")).toEqual(["media/docs/shelf"]);
  });
});

describe("two documents of one owner", () => {
  it("keeps the upload of a file while another document waits for it", async () => {
    const { blobs, store } = setup();
    await store.putDocument("one", documentWith(PHOTO), TOKEN);
    await store.putDocument("two", documentWith(PHOTO), TOKEN);
    await store.putChunk(ID, 0, PHOTO.subarray(0, 100), TOKEN);
    expect(await store.dropDocument("one", TOKEN)).toEqual({ name: "one", dropped: [] });
    expect(await store.putChunk(ID, 100, PHOTO.subarray(100, 200), TOKEN)).toMatchObject({ state: "partial", received: 200 });
    expect(await store.dropDocument("two", TOKEN)).toEqual({ name: "two", dropped: [ID] });
    expect(await names(blobs, "media/")).toEqual([]);
  });

  it("drops the upload with its only document, also after two puts of the document", async () => {
    const { blobs, store } = setup();
    await store.putDocument("one", documentWith(PHOTO), TOKEN);
    await store.putDocument("one", documentWith(PHOTO), TOKEN);
    expect(await store.dropDocument("one", TOKEN)).toEqual({ name: "one", dropped: [ID] });
    expect(await names(blobs, "media/")).toEqual([]);
  });
});

describe("a put that keeps the document of the store", () => {
  it("does not replace a document, and waits for its files again after a sweep", async () => {
    const { clock, store } = setup();
    const other = bytesOf(50, 2);
    await store.putDocument("shelf", documentWith(PHOTO), TOKEN);
    clock.set(START + 1000);
    expect((await store.sweep(0)).uploads).toBe(1);
    const kept = await store.putDocument("shelf", documentWith(other), TOKEN, { keep: true });
    expect(kept.missing).toEqual([ID]);
    expect(Object.keys((await store.status("shelf", TOKEN)).document.$media)).toEqual([ID]);
    expect(await store.putChunk(ID, 0, PHOTO, TOKEN)).toMatchObject({ state: "complete" });
  });

  it("takes the given document when the store has none, and refuses another owner", async () => {
    const { store } = setup();
    expect((await store.putDocument("shelf", documentWith(PHOTO), TOKEN, { keep: true })).missing).toEqual([ID]);
    expect(await codeOf(store.putDocument("shelf", documentWith(PHOTO), createOwnerToken(), { keep: true }))).toBe("NOT_OWNER");
  });
});

describe("a record that the store cannot read", () => {
  it.each(["{", "[]", JSON.stringify({ format: "media-upload/1", size: "300", parts: [] })])("goes at the next sweep, and the sweep goes on with the others: %j", async (text) => {
    const { blobs, clock, store } = setup();
    const photos = [PHOTO, bytesOf(200, 3), bytesOf(100, 4)];
    await store.putDocument("shelf", documentWith(photos), TOKEN);
    const upload = `media/owned/${ID}/${sha256Hex(TOKEN)}/upload`;
    await blobs.refs.put(upload, new TextEncoder().encode(text));
    clock.set(START + 1000);
    expect(await store.sweep(0)).toEqual({ uploads: 2, parts: 0, stamped: 0, damaged: 1 });
    expect(await names(blobs, "media/owned/")).toEqual([]);
    // The next put makes a good record, so its owner can send the bytes.
    await store.putDocument("shelf", documentWith(photos), TOKEN);
    expect(await store.putChunk(ID, 0, PHOTO, TOKEN)).toMatchObject({ state: "complete" });
  });
});

describe("a call during the end of an upload", () => {
  /** A store whose first look at the record of the file is before the end of the upload. Each later look is after it. */
  function endsAfterTheFirstLook(blobs: BlobStore, end: () => Promise<unknown>): BlobStore {
    let looks = 0;
    return {
      ...blobs,
      refs: {
        ...blobs.refs,
        get: async (name) => {
          const found = await blobs.refs.get(name);
          if (name === `media/files/${ID}` && (looks += 1) === 1) await end();
          return found;
        },
      },
    };
  }

  it("gives the bytes to a read, and the state complete to a status", async () => {
    for (const ask of ["read", "status"] as const) {
      const { blobs, store } = setup();
      await store.putDocument("shelf", documentWith(PHOTO), TOKEN);
      const late = mediaStore(endsAfterTheFirstLook(blobs, () => store.putChunk(ID, 0, PHOTO, TOKEN)));
      if (ask === "read") expect((await late.read(ID)).bytes).toEqual(PHOTO);
      else expect(await late.status("shelf", TOKEN)).toMatchObject({ missing: [], files: [{ state: "complete", received: 300 }] });
    }
  });
});

describe("the chunks of a complete file", () => {
  it("gets each stored chunk one time for a read of the full file", async () => {
    const bytes = new Uint8Array(MAX_READ_BYTES + 1000).fill(7);
    const id = sha256Hex(bytes);
    const blobs = blobStore(memoryBytes());
    const store = mediaStore(blobs);
    await store.putDocument("large", documentWith(bytes), TOKEN);
    await store.putChunk(id, 0, bytes.subarray(0, MAX_READ_BYTES), TOKEN);
    await store.putChunk(id, MAX_READ_BYTES, bytes.subarray(MAX_READ_BYTES), TOKEN);
    const got: string[] = [];
    const counted = mediaStore({ ...blobs, get: (chunk) => (got.push(chunk), blobs.get(chunk)) });
    let size = 0;
    for await (const part of readAllMedia(counted, id)) size += part.length;
    expect(size).toBe(bytes.length);
    expect([got.length, new Set(got).size]).toEqual([2, 2]);
  });

  it.each([0, 1, 299])("refuses a stored chunk of %i bytes in place of 300", async (length) => {
    const { blobs, store } = setup();
    await store.putDocument("shelf", documentWith(PHOTO), TOKEN);
    await store.putChunk(ID, 0, PHOTO, TOKEN);
    const short = mediaStore({ ...blobs, get: async (chunk) => (await blobs.get(chunk))?.subarray(0, length) });
    await expect(short.read(ID)).rejects.toThrow(/is not on/);
  });
});

it("refuses an id that is not a SHA-256 in each call with an id", async () => {
  const { store } = setup();
  for (const id of ["abc", ID.toUpperCase(), `../${ID}`]) {
    await expect(store.putChunk(id, 0, PHOTO, TOKEN)).rejects.toThrow(RangeError);
    await expect(store.has(id)).rejects.toThrow(/not a SHA-256/);
    await expect(store.read(id)).rejects.toThrow(/not a SHA-256/);
  }
});
