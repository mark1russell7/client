/** The tests of the bytes over a byte store: the chunks, and an upload that continues after a cut and goes to a bucket. */

import { blobStore, memoryBytes, type ByteStore } from "@mark1russell7/backup";
import { sha256Hex } from "@mark1russell7/rigor-generators";
import { rejects } from "@mark1russell7/rigor-testkit";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { addMedia, createMediaModule, createOwnerToken } from "@procedures/media";
import { mediaStore } from "@procedures/media/store";
import { uploadMedia, type MediaCall } from "@procedures/media/upload";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { memoryRecords } from "../key/memory.js";
import { blobFileBytes, bucketFamily, fileFromMedia } from "./index.js";

/** This function gives bytes of a pattern. */
const pattern = (size: number): Uint8Array => Uint8Array.from({ length: size }, (_, at) => (at * 37 + (at >> 7)) & 0xff);

/** This function gives the bytes as chunks of a size. */
async function* chunksOf(bytes: Uint8Array, size: number): AsyncIterable<Uint8Array> {
  for (let at = 0; at < bytes.length; at += size) yield bytes.subarray(at, at + size);
}

/** This function makes a byte store in memory that tells the keys of its reads. */
function counted(): { readonly bytes: ByteStore; readonly reads: string[] } {
  const own = memoryBytes();
  const reads: string[] = [];
  return { reads, bytes: { ...own, get: async (key) => (reads.push(key), own.get(key)) } };
}

const keysOf = (bytes: ByteStore): Promise<string[]> => Array.fromAsync(bytes.keys(""));

describe("the bytes of a file in a byte store", () => {
  it("give each part of the file, for each size of a chunk", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 0, max: 40 }), fc.integer({ min: 1, max: 12 }), fc.integer({ min: 1, max: 12 }), fc.nat(40), fc.nat(40), async (size, chunkBytes, source, a, b) => {
        const [start, end] = [Math.min(a, b, size), Math.min(Math.max(a, b), size)];
        const files = blobFileBytes(memoryBytes(), "files/ctr-a", { chunkBytes });
        const own = pattern(size);
        const { size: written, parts } = await files.write("id", chunksOf(own, source));
        expect(written).toBe(size);
        expect(await files.read("id", JSON.parse(JSON.stringify(parts)), start, end)).toEqual(own.slice(start, end));
      }),
      { seed: 7, numRuns: 200 },
    );
  });

  it("read only the chunks of the part, and give nothing when a chunk is lost", async () => {
    const { bytes, reads } = counted();
    const files = blobFileBytes(bytes, "files/ctr-a", { chunkBytes: 4 });
    const { parts } = await files.write("id", chunksOf(pattern(20), 20));
    await files.read("id", parts, 5, 11);
    expect(reads).toHaveLength(2);
    await bytes.delete(reads[1]!);
    expect([await files.read("id", parts, 0, 8), await files.read("id", parts, 0, 12)]).toEqual([pattern(8), undefined]);
  });

  it("are apart for each version and each container, so a drop and a sweep remove no other bytes", async () => {
    const bytes = memoryBytes();
    const [a, b] = [blobFileBytes(bytes, "files/ctr-a"), blobFileBytes(bytes, "files/ctr-b")];
    const kept = await a.write("one", chunksOf(pattern(9), 9));
    await a.write("two", chunksOf(pattern(9), 9));
    await b.write("one", chunksOf(pattern(9), 9));
    expect([await a.ids(), await b.ids()]).toEqual([["one", "two"], ["one"]]);
    await a.drop("two");
    await b.drop("one");
    expect([await a.ids(), await b.ids(), await a.read("one", kept.parts, 0, 9)]).toEqual([["one"], [], pattern(9)]);
  });
});

describe("an upload to a bucket", () => {
  it("continues after a cut and sends no chunk two times, and the bucket gets the full file", async () => {
    const media = mediaStore(blobStore(memoryBytes()));
    const registry = createRegistry(createMediaModule({ store: media }));
    const bytes = memoryBytes();
    const files = bucketFamily(memoryRecords(Date.now), blobFileBytes(bytes, "files/ctr-a", { chunkBytes: 700 }), Date.now);
    const photo = pattern(3_000);
    const id = sha256Hex(photo);
    const offsets: number[] = [];
    let isCut = true;
    const call: MediaCall = async (path, input) => {
      if (path[1] === "chunk") {
        const { offset } = input as { readonly offset: number };
        if (isCut && offset === 1_000) throw new Error("the connection is cut");
        offsets.push(offset);
      }
      return outputValue(await invokePath([...path], input, { registry }), [...path]);
    };
    const upload = {
      name: "photo",
      document: addMedia({ $media: {}, $data: { photos: [] } }, { path: "/photos/-", type: "image/jpeg", size: photo.length, sha256: id }),
      bytesOf: (_id: string, { start, end }: { readonly start: number; readonly end: number }) => photo.subarray(start, end),
      chunkBytes: 500,
      token: createOwnerToken(),
    };
    expect(await rejects(() => uploadMedia(call, { ...upload, tries: 1 }), "the first upload")).toMatchObject({ code: "TOO_MANY_TRIES" });
    const put = () => files.put("photo.jpg", fileFromMedia(media, id), { type: "image/jpeg", keep: 1 });
    expect(await rejects(put, "a put of a part of the file")).toMatchObject({ code: "NOT_COMPLETE" });
    expect([await files.get("photo.jpg", {}), await keysOf(bytes)]).toEqual([undefined, []]);
    isCut = false;
    await uploadMedia(call, upload);
    expect(offsets).toEqual([0, 500, 1_000, 1_500, 2_000, 2_500]);
    const info = await put();
    expect([info.size, await files.get("photo.jpg", { range: { start: 600, end: 1_500 } })]).toEqual([3_000, { info, bytes: photo.slice(600, 1_500) }]);
  });

  it("can have no bytes", async () => {
    const media = mediaStore(blobStore(memoryBytes()));
    await media.putDocument("empty", addMedia({ $media: {}, $data: { files: [] } }, { path: "/files/-", type: "text/plain", size: 0, sha256: sha256Hex("") }), createOwnerToken());
    expect(await Array.fromAsync(fileFromMedia(media, sha256Hex("")))).toEqual([new Uint8Array(0)]);
  });
});
