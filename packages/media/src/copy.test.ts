/** The second copy of a media store, on two local folders: the copy, the verify check, the repair, the procedures and the loop. */

import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fakeClock } from "@mark1russell7/algebra/clock";
import { blobStore, folderBytes, memoryBytes, sealCodec, type BlobStore } from "@mark1russell7/backup";
import { quantity } from "@mark1russell7/quantity";
import { sha256Hex } from "@mark1russell7/rigor-generators";
import type { LoopRecord } from "@mark1russell7/service/loop";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import fc from "fast-check";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { COPY_BROKEN, copyMedia, createMediaCopyModule, MAX_COPY_PROBLEMS, mediaCopyLoop, repairMedia, runMediaCopy, verifyMedia, type MediaCopyModuleOptions } from "./copy.js";
import { mediaStore } from "./store.js";
import { addMedia } from "./transfer.js";

const CHUNK = 4;
const A = new TextEncoder().encode("abcdefghij");
const B = new TextEncoder().encode("abcd-other");
const idA = sha256Hex(A);
const idB = sha256Hex(B);
/** The first chunk of the two files. */
const SHARED = sha256Hex(A.subarray(0, CHUNK));

let root: string;
let first: BlobStore;
let second: BlobStore;
const folderOf = (blobs: BlobStore): string => join(root, blobs === first ? "first" : "second");

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "media-copy-"));
  first = blobStore(folderBytes(join(root, "first")));
  second = blobStore(folderBytes(join(root, "second")));
});
afterEach(() => rm(root, { recursive: true, force: true }));

/** This function stores a document with one file, through the media store. It gives the owner token. */
async function add(blobs: BlobStore, name: string, bytes: Uint8Array): Promise<string> {
  const store = mediaStore(blobs, { chunkBytes: CHUNK });
  const id = sha256Hex(bytes);
  const { token, missing } = await store.putDocument(name, addMedia({ $media: {}, $data: { file: null } }, { path: "/file", type: "image/png", size: bytes.length, sha256: id }));
  if (missing.length > 0) await store.putChunk(id, 0, bytes, token);
  return token!;
}

/** This function changes the bytes of a blob in its folder, as a fault of the disk does. */
const corrupt = async (blobs: BlobStore, id: string): Promise<void> => writeFile(join(folderOf(blobs), await blobs.keyOf(id)), "wrong");

const lastChunk = (bytes: Uint8Array): string => sha256Hex(bytes.subarray(Math.floor((bytes.length - 1) / CHUNK) * CHUNK));

describe("the copy and the verify check", () => {
  it("finds each file in both copies with the right hash", async () => {
    const token = await add(first, "a", A);
    await add(first, "b", B);
    const { copied, verified } = await runMediaCopy(first, second);
    // Three chunks for each file, and the first chunk is the same blob
    expect(copied).toEqual({ ids: [idA, idB].sort(), files: 2, chunks: 5, bytes: 16, documents: 2, documentNames: ["a", "b"], problems: [] });
    expect(verified).toEqual({ ok: true, files: 2, chunks: 12, problems: [] });
    const restored = mediaStore(second);
    expect((await restored.read!(idA)).bytes).toEqual(A);
    expect((await restored.status("a", token)).missing).toEqual([]);
  });

  it("writes nothing in a second round", async () => {
    await add(first, "a", A);
    await runMediaCopy(first, second);
    expect((await runMediaCopy(first, second)).copied).toMatchObject({ files: 0, chunks: 0, bytes: 0, documents: 0 });
  });

  it.each(["first", "second"] as const)("fails when the %s copy loses a blob", async (copy) => {
    await add(first, "a", A);
    await runMediaCopy(first, second, { strict: true });
    const chunk = lastChunk(A);
    await (copy === "first" ? first : second).delete(chunk);
    const problems = [{ copy, file: idA, chunk, state: "missing" }];
    expect(await verifyMedia(first, second)).toMatchObject({ ok: false, problems });
    // The next round does not repair the blob without a word: it fails
    await expect(runMediaCopy(first, second, { strict: true })).rejects.toMatchObject({ name: "MediaCopyError", code: COPY_BROKEN, problems });
  });

  it.each(["first", "second"] as const)("fails when a blob of the %s copy has wrong bytes", async (copy) => {
    await add(first, "a", A);
    await runMediaCopy(first, second);
    await corrupt(copy === "first" ? first : second, lastChunk(A));
    expect((await verifyMedia(first, second)).problems).toEqual([{ copy, file: idA, chunk: lastChunk(A), state: "bad" }]);
  });

  it("finds a lost record and a wrong record", async () => {
    await add(first, "a", A);
    await runMediaCopy(first, second);
    await first.refs.delete(`media/files/${idA}`);
    expect((await runMediaCopy(first, second)).verified.problems).toEqual([{ copy: "first", file: idA, state: "missing" }]);
    for (const text of ["{", JSON.stringify({ id: idA, size: 99, chunks: [] }), JSON.stringify({ id: idA, size: 0, chunks: [] })]) {
      await first.refs.put(`media/files/${idA}`, new TextEncoder().encode(text));
      expect((await verifyMedia(first, second)).problems).toEqual([{ copy: "first", file: idA, state: "bad" }]);
    }
  });

  it("copies no record of a file with a lost blob, and copies the other files", async () => {
    await add(first, "a", A);
    await add(first, "b", B);
    await first.delete(lastChunk(A));
    const { copied, verified } = await runMediaCopy(first, second);
    expect(copied).toMatchObject({ files: 1, problems: [{ copy: "first", file: idA, chunk: lastChunk(A), state: "missing" }] });
    expect(verified.problems).toEqual([
      { copy: "first", file: idA, chunk: lastChunk(A), state: "missing" },
      { copy: "second", file: idA, state: "missing" },
    ]);
  });

  it("gives no problem for a file that completes after the copy", async () => {
    await add(first, "a", A);
    const { ids, documentNames: documents } = await copyMedia(first, second);
    await add(first, "b", B);
    expect((await verifyMedia(first, second, { ids })).ok).toBe(true);
    expect((await verifyMedia(first, second, { ids, documents })).ok).toBe(true);
    expect((await verifyMedia(first, second)).problems).toEqual([
      { copy: "second", file: idB, state: "missing" },
      { copy: "second", document: "b", state: "missing" },
    ]);
  });

  it("copies a changed document, and leaves the bytes of an open upload", async () => {
    const token = await add(first, "a", A);
    await runMediaCopy(first, second);
    const store = mediaStore(first, { chunkBytes: CHUNK });
    await store.putDocument("a", addMedia({ $media: {}, $data: { file: null } }, { path: "/file", type: "image/png", size: B.length, sha256: idB }), token);
    await store.putChunk(idB, 0, B.subarray(0, 4), token);
    expect((await runMediaCopy(first, second)).copied).toMatchObject({ files: 0, documents: 1 });
    expect((await mediaStore(second).status("a", token)).files).toMatchObject([{ id: idB, state: "pending", received: 0 }]);
  });

  it("goes on after a stop in the middle, and no record comes before its chunks", async () => {
    await add(first, "a", A);
    const stop = new AbortController();
    const stopped: BlobStore = {
      ...second,
      put: async (bytes) => {
        const put = await second.put(bytes);
        stop.abort(new Error("stop"));
        return put;
      },
    };
    await expect(copyMedia(first, stopped, { signal: stop.signal })).rejects.toThrow("stop");
    expect(await second.refs.get(`media/files/${idA}`)).toBeUndefined();
    const { copied, verified } = await runMediaCopy(first, second);
    expect([copied.files, copied.chunks, verified.ok]).toEqual([1, 2, true]);
  });

  it("gives an error of the store as an unreadable file, and does not take it for a lost blob", async () => {
    await add(first, "a", A);
    await runMediaCopy(first, second);
    const down: BlobStore = { ...second, get: () => Promise.reject(new Error("the disk is away")) };
    const { ok, problems } = await verifyMedia(first, down);
    expect([ok, [...new Set(problems.map(({ copy, file, state, error }) => `${copy} ${file} ${state} ${error}`))]]).toEqual([false, [`second ${idA} unreadable Error`]]);
  });

  it("goes on with the other files and documents after an error of one file, in each round", async () => {
    await add(first, "a", A);
    await add(first, "b", B);
    const eio = Object.assign(new Error("EIO: i/o error, read"), { code: "EIO" });
    const sick: BlobStore = { ...first, get: (id) => (id === lastChunk(A) ? Promise.reject(eio) : first.get(id)) };
    for (const documents of [2, 0]) {
      const copied = await copyMedia(sick, second);
      expect(copied).toMatchObject({ documents, problems: [{ copy: "first", file: idA, chunk: lastChunk(A), state: "unreadable", error: "EIO" }] });
    }
    expect((await mediaStore(second).read!(idB)).bytes).toEqual(B);
    expect(await second.refs.get(`media/files/${idA}`)).toBeUndefined();
    await expect(runMediaCopy(sick, second, { strict: true })).rejects.toMatchObject({ code: COPY_BROKEN });
    // A record with an error does not stop the others too
    const refs = { ...first.refs, get: (name: string) => (name.endsWith(idB) || name === "media/docs/a" ? Promise.reject(eio) : first.refs.get(name)) };
    const third = blobStore(memoryBytes());
    expect(await copyMedia({ ...first, refs }, third)).toMatchObject({
      files: 1,
      documents: 1,
      problems: [
        { copy: "first", file: idB, state: "unreadable", error: "EIO" },
        { copy: "first", document: "a", state: "unreadable", error: "EIO" },
      ],
    });
  });

  it("tells an error of a write as a problem of the second copy, and goes on", async () => {
    await add(first, "a", A);
    const full = Object.assign(new Error("no space"), { code: "ENOSPC" });
    const refs = { ...second.refs, put: () => Promise.reject(full) };
    const { problems, files, documents } = await copyMedia(first, { ...second, refs });
    expect([files, documents, problems]).toEqual([0, 0, [
      { copy: "second", file: idA, state: "unreadable", error: "ENOSPC" },
      { copy: "second", document: "a", state: "unreadable", error: "ENOSPC" },
    ]]);
  });

  it.each(["{", "", '{"format":"media-owned/1","owner":"x"}', "{}", '{"$media":{"x":1},"$data":{}}'])("keeps the good document of the second copy when the record of the first is damaged: %s", async (text) => {
    const token = await add(first, "a", A);
    await add(first, "b", B);
    await runMediaCopy(first, second, { strict: true });
    const good = await second.refs.get("media/docs/a");
    await first.refs.put("media/docs/a", new TextEncoder().encode(text));
    const problems = [{ copy: "first", document: "a", state: "bad" }];
    expect(await copyMedia(first, second)).toMatchObject({ documents: 0, problems });
    expect(await second.refs.get("media/docs/a")).toEqual(good);
    expect((await mediaStore(second).status("a", token)).missing).toEqual([]);
    expect(await verifyMedia(first, second)).toMatchObject({ ok: false, problems });
    await expect(runMediaCopy(first, second, { strict: true })).rejects.toMatchObject({ code: COPY_BROKEN, problems });
  });

  it("writes a good document over a damaged record of the second copy, and finds a lost one", async () => {
    await add(first, "a", A);
    await runMediaCopy(first, second);
    await second.refs.put("media/docs/a", new TextEncoder().encode("{"));
    expect((await verifyMedia(first, second)).problems).toEqual([{ copy: "second", document: "a", state: "bad" }]);
    expect((await runMediaCopy(first, second, { strict: true })).copied.documents).toBe(1);
    await second.refs.delete("media/docs/a");
    expect((await verifyMedia(first, second)).problems).toEqual([{ copy: "second", document: "a", state: "missing" }]);
    // A document that goes from the first store stays in the second copy, and it is no problem
    await runMediaCopy(first, second);
    await first.refs.delete("media/docs/a");
    expect((await verifyMedia(first, second)).ok).toBe(true);
  });

  it("refuses one store as the two copies", async () => {
    await expect(runMediaCopy(first, first)).rejects.toThrow(RangeError);
  });

  it("operates with a sealed second copy", async () => {
    await add(first, "a", A);
    const sealed = blobStore(memoryBytes(), await sealCodec(new Uint8Array(32).fill(7)));
    expect((await runMediaCopy(first, sealed)).verified.ok).toBe(true);
  });

  it("finds exactly the damaged blobs", async () => {
    const files = fc.uniqueArray(fc.uint8Array({ minLength: 1, maxLength: 20 }), { minLength: 1, maxLength: 4, selector: (bytes) => sha256Hex(bytes) });
    await fc.assert(
      fc.asyncProperty(files, fc.array(fc.tuple(fc.nat(), fc.boolean()), { maxLength: 4 }), async (contents, damage) => {
        const one = blobStore(memoryBytes());
        const two = blobStore(memoryBytes());
        for (const [at, bytes] of contents.entries()) await add(one, `doc-${at}`, bytes);
        await runMediaCopy(one, two, { strict: true });
        const chunksOf = (bytes: Uint8Array) => Array.from({ length: Math.ceil(bytes.length / CHUNK) }, (_, at) => sha256Hex(bytes.subarray(at * CHUNK, (at + 1) * CHUNK)));
        const all = [...new Set(contents.flatMap(chunksOf))];
        const lost = new Set<string>();
        for (const [pick, inFirst] of damage) {
          const chunk = all[pick % all.length]!;
          await (inFirst ? one : two).delete(chunk);
          lost.add(`${inFirst ? "first" : "second"} ${chunk}`);
        }
        const { ok, problems } = await verifyMedia(one, two);
        expect(ok).toBe(lost.size === 0);
        expect(new Set(problems.map(({ copy, chunk }) => `${copy} ${chunk}`))).toEqual(lost);
      }),
      { numRuns: 60 },
    );
  });
});

describe("the repair", () => {
  it.each(["first", "second"] as const)("writes the lost and bad blobs of the %s copy", async (copy) => {
    await add(first, "a", A);
    await add(first, "b", B);
    await runMediaCopy(first, second);
    const broken = copy === "first" ? first : second;
    await broken.delete(lastChunk(A));
    await corrupt(broken, SHARED);
    await broken.refs.delete(`media/files/${idB}`);
    expect(await repairMedia(first, second, copy)).toEqual({ files: 2, problems: [] });
    expect((await verifyMedia(first, second)).ok).toBe(true);
    expect(await repairMedia(first, second, copy)).toEqual({ files: 0, problems: [] });
  });

  it("changes nothing for a file that is bad in the other copy too", async () => {
    await add(first, "a", A);
    await runMediaCopy(first, second);
    await second.delete(lastChunk(A));
    await corrupt(first, SHARED);
    expect(await repairMedia(first, second, "second")).toEqual({ files: 0, problems: [{ copy: "first", file: idA, chunk: SHARED, state: "bad" }] });
    expect(await second.check(SHARED)).toBe("ok");
    expect(await second.check(lastChunk(A))).toBe("missing");
  });
});

describe("the procedures", () => {
  const call = async (path: string[], input: unknown, options: Partial<MediaCopyModuleOptions> = {}) =>
    outputValue(await invokePath(path, input, { registry: createRegistry(createMediaCopyModule({ first, second, ...options })) }), path);

  it("copy, verify and repair the two stores", async () => {
    await add(first, "a", A);
    expect(await call(["media", "copy"], { strict: true })).toEqual({ ok: true, files: 1, chunks: 6, problemCount: 0, problems: [], copied: { files: 1, chunks: 3, bytes: 10, documents: 1 } });
    await second.delete(SHARED);
    const problems = [{ copy: "second", file: idA, chunk: SHARED, state: "missing" }];
    expect(await call(["media", "verify"], {})).toEqual({ ok: false, files: 1, chunks: 6, problemCount: 1, problems });
    await expect(call(["media", "verify"], { strict: true })).rejects.toMatchObject({ code: COPY_BROKEN });
    await expect(call(["media", "copy"], { strict: true })).rejects.toMatchObject({ code: COPY_BROKEN });
    expect(await call(["media", "repair"], { copy: "second" })).toEqual({ files: 1, problemCount: 0, problems: [] });
    expect(await call(["media", "verify"], { strict: true })).toMatchObject({ ok: true });
  });

  it("give the count of all problems and at most 100 of them", async () => {
    const many = Uint8Array.from({ length: (MAX_COPY_PROBLEMS + 1) * CHUNK }, (_, at) => (at % CHUNK === 0 ? at / CHUNK : 1));
    await add(first, "many", many);
    await call(["media", "copy"], {});
    for (let at = 0; at < many.length; at += CHUNK) await second.delete(sha256Hex(many.subarray(at, at + CHUNK)));
    const answer = (await call(["media", "verify"], {})) as { problemCount: number; problems: unknown[] };
    expect([answer.problemCount, answer.problems.length]).toEqual([MAX_COPY_PROBLEMS + 1, MAX_COPY_PROBLEMS]);
  });

  it.each(["copy", "verify", "repair"] as const)("let the host refuse media.%s before it changes a store", async (procedure) => {
    await add(first, "a", A);
    const before: MediaCopyModuleOptions["before"] = (_ctx, refused) => {
      throw new Error(`no ${refused.procedure}`);
    };
    await expect(call(["media", procedure], procedure === "repair" ? { copy: "second" } : {}, { before })).rejects.toThrow(`no ${procedure}`);
    expect(await second.refs.get(`media/files/${idA}`)).toBeUndefined();
  });
});

describe("the scheduled run", () => {
  it("copies in each round, and its round fails when one copy loses a blob", async () => {
    await add(first, "a", A);
    const ends: { outcome: string; error: unknown }[] = [];
    let ended: () => void = () => undefined;
    const record = (entry: LoopRecord): void => {
      if (entry.kind !== "end") return;
      ends.push({ outcome: entry.outcome, error: entry.error });
      ended();
    };
    const clock = fakeClock();
    const runner = mediaCopyLoop(first, second, { clock, record, interval: quantity(1, "h"), random: () => 0.5 });
    /** This function starts one round and waits for its end, because a round reads real folders. */
    const round = async (start: () => unknown): Promise<unknown> => {
      const end = new Promise<void>((resolve) => (ended = resolve));
      await start();
      await end;
      return ends.at(-1);
    };
    expect(
      await round(async () => {
        runner.start();
        await clock.advance(1);
      }),
    ).toMatchObject({ outcome: "pass" });
    expect((await verifyMedia(first, second)).ok).toBe(true);
    await second.delete(lastChunk(A));
    expect(await round(() => clock.advance(60 * 60 * 1000))).toMatchObject({ outcome: "fail", error: { code: COPY_BROKEN } });
    await runner.stop();
  });
});
