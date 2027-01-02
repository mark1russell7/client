/**
 * The store after a crash, and a sweep together with an upload. A crash is a byte store that refuses each write from the
 * write `k` on. The test repeats the run for each `k`, so each place between two writes has its crash.
 */

import { fakeWallClock } from "@mark1russell7/algebra/clock";
import { blobStore, memoryBytes, type BlobStore, type ByteStore } from "@mark1russell7/backup";
import { mulberry32, seedOf, sha256Hex } from "@mark1russell7/rigor-generators";
import { describe, expect, it } from "vitest";
import { bytesOf, documentWith, names } from "../test/fixtures/media.js";
import { runMediaCopy, verifyMedia } from "./copy.js";
import { createOwnerToken } from "./media-store.js";
import { planChunks } from "./ranges.js";
import { mediaStore } from "./store.js";
import { mediaIds } from "./transfer.js";

const TOKEN = createOwnerToken();
const PHOTO = bytesOf(100, 1);
const SCAN = bytesOf(70, 2);
const DOCUMENT = documentWith(PHOTO, SCAN);
const BYTES = new Map([PHOTO, SCAN].map((bytes) => [sha256Hex(bytes), bytes]));
/** The size of the stored chunks, and the size of the parts. */
const CHUNK = 32;
const PART = 30;

class Crash extends Error {}

/** A byte store that refuses each write from the write `last` on, with a count of the writes. */
function crashing(bytes: ByteStore, last: number): ByteStore & { readonly writes: number } {
  let writes = 0;
  const write = async <T>(run: () => Promise<T>): Promise<T> => {
    writes += 1;
    if (writes > last) throw new Crash("the process ended");
    return run();
  };
  return {
    ...bytes,
    put: (key, value) => write(() => bytes.put(key, value)),
    delete: (key) => write(() => bytes.delete(key)),
    get writes() {
      return writes;
    },
  };
}

/** This function uploads the document as a client does: a put, a status, and each range that the store does not have. */
async function upload(blobs: BlobStore): Promise<void> {
  const store = mediaStore(blobs, { chunkBytes: CHUNK });
  await store.putDocument("shelf", DOCUMENT, TOKEN);
  for (const file of (await store.status("shelf", TOKEN)).files) {
    if (file.state === "complete") continue;
    for (const { start, end } of planChunks(file.size, PART, file.ranges)) await store.putChunk(file.id, start, BYTES.get(file.id)!.subarray(start, end), TOKEN);
  }
}

/** This function runs `run` with a crash at each write in turn, and then `after` on the bytes that the crash left. */
async function crashAtEach(prepare: (bytes: ByteStore) => Promise<void>, run: (blobs: BlobStore) => Promise<unknown>, after: (bytes: ByteStore, crash: number) => Promise<void>): Promise<number> {
  for (let crash = 0; ; crash += 1) {
    const bytes = memoryBytes();
    await prepare(bytes);
    const store = crashing(bytes, crash);
    const error: unknown = await run(blobStore(store)).then(() => undefined, (reason: unknown) => reason);
    if (error !== undefined && !(error instanceof Crash)) throw error;
    await after(bytes, crash);
    if (error === undefined) return crash;
  }
}

/** This function checks that each record of a file has each of its chunks. */
async function requireWholeFiles(blobs: BlobStore): Promise<void> {
  const store = mediaStore(blobs);
  for (const name of await names(blobs, "media/files/")) expect([name, await store.has(name.slice("media/files/".length))]).toEqual([name, true]);
}

describe("a crash at each write", () => {
  it("of an upload leaves no record of a file with a lost chunk, and the next upload ends with no part left", async () => {
    const writes = await crashAtEach(async () => undefined, upload, async (bytes) => {
      const blobs = blobStore(bytes);
      await requireWholeFiles(blobs);
      await upload(blobs);
      const store = mediaStore(blobs);
      expect((await store.status("shelf", TOKEN)).missing).toEqual([]);
      for (const [id, file] of BYTES) expect((await store.read(id)).bytes).toEqual(file);
      // A crash can leave parts of a complete file. The sweep removes them, and it leaves the files.
      await store.sweep(0);
      expect(await names(blobs, "media/owned/")).toEqual([]);
      expect(await names(blobs, "media/files/")).toEqual(mediaIds(DOCUMENT).map((id) => `media/files/${id}`));
    });
    expect(writes).toBeGreaterThan(20);

    // With no crash, the end of each upload removes its parts, and no sweep is necessary.
    const blobs = blobStore(memoryBytes());
    await upload(blobs);
    expect(await names(blobs, "media/owned/")).toEqual([]);
  });

  it("of a drop keeps the document until its uploads are gone, and a second drop ends the work", async () => {
    const half = async (bytes: ByteStore): Promise<void> => {
      const store = mediaStore(blobStore(bytes));
      await store.putDocument("shelf", DOCUMENT, TOKEN);
      for (const [id, file] of BYTES) await store.putChunk(id, 0, file.subarray(0, PART), TOKEN);
    };
    const writes = await crashAtEach(half, (blobs) => mediaStore(blobs).dropDocument("shelf", TOKEN), async (bytes) => {
      const blobs = blobStore(bytes);
      const left = await names(blobs, "media/owned/");
      const documents = await names(blobs, "media/docs/");
      if (left.length > 0) expect(documents).toEqual(["media/docs/shelf"]);
      if (documents.length > 0) await mediaStore(blobs).dropDocument("shelf", TOKEN);
      expect(await names(blobs, "media/")).toEqual([]);
    });
    expect(writes).toBe(5);
  });

  it("of a copy leaves no record before its chunks, and the next round ends the copy", async () => {
    const first = blobStore(memoryBytes());
    await upload(first);
    const writes = await crashAtEach(async () => undefined, (second) => runMediaCopy(first, second, { strict: true }), async (bytes) => {
      const second = blobStore(bytes);
      await requireWholeFiles(second);
      expect((await runMediaCopy(first, second, { strict: true })).verified.ok).toBe(true);
      expect((await verifyMedia(first, second)).files).toBe(2);
      expect((await mediaStore(second).status("shelf", TOKEN)).missing).toEqual([]);
    });
    expect(writes).toBeGreaterThan(8);
  });
});

describe("a sweep together with an upload", () => {
  it("in each order of a seed leaves a good state: each part has its record, and the upload can end", async () => {
    for (let round = 0; round < 60; round += 1) {
      const random = mulberry32(seedOf(`media: a sweep and a chunk ${String(round)}`));
      const slow = memoryBytes();
      /** Each call of the byte store waits for some turns, so the calls of the sweep and of the upload mix. */
      const wait = async (): Promise<void> => {
        for (let turn = Math.floor(random() * 6); turn > 0; turn -= 1) await Promise.resolve();
      };
      const mixed: ByteStore = {
        ...slow,
        get: async (key) => (await wait(), slow.get(key)),
        put: async (key, value) => (await wait(), slow.put(key, value)),
        delete: async (key) => (await wait(), slow.delete(key)),
      };
      const blobs = blobStore(mixed);
      const store = mediaStore(blobs, { chunkBytes: CHUNK, clock: fakeWallClock(1000) });
      await store.putDocument("shelf", DOCUMENT, TOKEN);
      // Each second round sends no first chunk. The upload then does not end, so a record with a lost part stays in sight.
      const chunks = planChunks(PHOTO.length, PART).slice(round % 2).map(({ start, end }) => () => store.putChunk(sha256Hex(PHOTO), start, PHOTO.subarray(start, end), TOKEN).catch((error: { readonly code?: unknown }) => expect(error.code).toBe("NOT_OWNER")));
      // The sweep takes each upload at any age, so it can come before, between and after the chunks.
      const work: (() => Promise<unknown>)[] = [...chunks, () => store.sweep(0)];
      for (let at = work.length - 1; at > 0; at -= 1) {
        const other = Math.floor(random() * (at + 1));
        [work[at], work[other]] = [work[other]!, work[at]!];
      }
      await Promise.all(work.map((run) => run()));

      await requireWholeFiles(blobs);
      const left = await names(blobs, "media/owned/");
      for (const name of left.filter((ref) => ref.includes("/parts/"))) expect([round, left.includes(name.replace(/parts\/\d+$/, "upload"))]).toEqual([round, true]);
      for (const name of left.filter((ref) => ref.endsWith("/upload"))) {
        const { parts } = JSON.parse(new TextDecoder().decode(await blobs.refs.get(name))) as { readonly parts: readonly { readonly start: number }[] };
        for (const { start } of parts) expect([round, left.includes(name.replace(/upload$/, `parts/${String(start)}`))]).toEqual([round, true]);
      }
      await upload(blobs);
      expect((await store.read(sha256Hex(PHOTO))).bytes).toEqual(PHOTO);
    }
  });
});
