// The tests use the timers and the AbortController of Node.js. The package code does not.
/// <reference types="node" />

import { describe, expect, it, vi } from "vitest";
import { blobStore, memoryBytes } from "@mark1russell7/backup";
import { sha256Hex } from "@mark1russell7/rigor-generators";
import type { Clock } from "@mark1russell7/service/clock";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { decodeBase64 } from "@mark1russell7/text/base64";
import type { MediaDocument } from "./document.js";
import { createOwnerToken, MAX_READ_BYTES } from "./media-store.js";
import { createMediaModule } from "./module.js";
import type { ByteRange } from "./ranges.js";
import { mediaStore } from "./store.js";
import { addMedia, embedMedia } from "./transfer.js";
import type { MediaChunkInput } from "./types.js";
import { isRetryableUploadError, MediaUploadError, uploadMedia, type MediaCall, type MediaUploadProgress } from "./upload.js";

/** Bytes of a seeded pattern, so each test has its own file. */
function bytesOf(size: number, seed: number): Uint8Array {
  const bytes = new Uint8Array(size);
  for (let at = 0; at < size; at += 1) bytes[at] = (at * 37 + seed * 11 + (at >> 7)) & 0xff;
  return bytes;
}

function documentWith(files: readonly Uint8Array[]): MediaDocument {
  let document: MediaDocument = { $media: {}, $data: { photos: [] } };
  for (const bytes of files) document = addMedia(document, { path: "/photos/-", type: "image/jpeg", size: bytes.length, sha256: sha256Hex(bytes) });
  return document;
}

/** The function `bytesOf` of the helper over a map of files. */
function reader(files: readonly Uint8Array[]) {
  const byId = new Map(files.map((bytes) => [sha256Hex(bytes), bytes]));
  return (id: string, range: ByteRange): Uint8Array => byId.get(id)!.subarray(range.start, range.end);
}

/** A clock that starts each timer at once, and keeps each delay. */
function instantClock(): Clock & { readonly delays: number[] } {
  const delays: number[] = [];
  return {
    delays,
    now: () => 0,
    after(ms, run) {
      delays.push(ms);
      void Promise.resolve().then(run);
      return () => undefined;
    },
  };
}

/** A chunk that reached the store: its file and its range. */
interface Sent {
  readonly id: string;
  readonly start: number;
  readonly end: number;
}

/**
 * A call of the procedures over a memory store, as the peer does. `fault` can throw before a chunk reaches the store
 * (a cut of the request) or after it (a cut of the answer).
 */
function wire(fault?: (chunk: number, input: MediaChunkInput) => "before" | "after" | undefined) {
  const store = mediaStore(blobStore(memoryBytes()));
  const registry = createRegistry(createMediaModule({ store }));
  const sent: Sent[] = [];
  const calls: string[] = [];
  let chunks = 0;
  const call: MediaCall = async (path, input) => {
    calls.push(path.join("."));
    let cut: "before" | "after" | undefined;
    if (path[1] === "chunk") {
      chunks += 1;
      cut = fault?.(chunks, input as MediaChunkInput);
      if (cut === "before") throw new Error("cut before the store");
    }
    const output = await outputValue(await invokePath([...path], input, { registry }), [...path]);
    if (path[1] === "chunk") {
      const chunk = input as MediaChunkInput;
      sent.push({ id: chunk.id, start: chunk.offset, end: chunk.offset + decodeBase64(chunk.base64)!.length });
    }
    if (cut === "after") throw new Error("cut after the store");
    return JSON.parse(JSON.stringify(output)) as unknown;
  };
  const stored = async (id: string): Promise<Uint8Array> => (await store.read(id, 0)).bytes;
  return { store, call, sent, calls, stored };
}

const ranges = (sent: readonly Sent[], id: string): string[] =>
  sent.filter((chunk) => chunk.id === id).map((chunk) => `${chunk.start}-${chunk.end}`);

describe("uploadMedia", () => {
  it("uploads the missing files in chunks, and keeps an embedded file in the document", async () => {
    const { call, calls, sent, stored } = wire();
    const photo = bytesOf(1000, 1);
    const scan = bytesOf(700, 2);
    const icon = bytesOf(20, 3);
    const document = embedMedia(documentWith([photo, scan, icon]), new Map([[sha256Hex(icon), icon]]), { maxBytes: 100 });
    const progress: MediaUploadProgress[] = [];
    const result = await uploadMedia(call, { name: "shelf", document, bytesOf: reader([photo, scan]), chunkBytes: 300, onProgress: (step) => progress.push(step) });

    expect(result).toEqual({ name: "shelf", files: [sha256Hex(photo), sha256Hex(scan)].sort(), sentBytes: 1700, retries: 0, token: expect.stringMatching(/^[0-9a-f]{64}$/) });
    expect(await stored(sha256Hex(photo))).toEqual(photo);
    expect(await stored(sha256Hex(scan))).toEqual(scan);
    expect(ranges(sent, sha256Hex(photo))).toEqual(["0-300", "300-600", "600-900", "900-1000"]);
    expect(calls.filter((key) => key !== "media.chunk")).toEqual(["media.put", "media.status"]);
    expect(progress.at(-1)).toMatchObject({ files: 2, complete: 2, state: "complete" });
    expect(progress.filter((step) => step.id === sha256Hex(scan)).map((step) => step.received)).toEqual([300, 600, 700]);
  });

  it("resumes after a cut in the middle, and sends only the missing ranges", async () => {
    // Chunk 3 is cut before the store, and the answer of chunk 5 is cut after the store.
    const { call, sent, calls, stored } = wire((chunk) => (chunk === 3 ? "before" : chunk === 5 ? "after" : undefined));
    const photo = bytesOf(3000, 4);
    const clock = instantClock();
    const result = await uploadMedia(call, { name: "cut", document: documentWith([photo]), bytesOf: reader([photo]), chunkBytes: 500, clock, random: () => 0 });

    expect(result.retries).toBe(2);
    // The answer of chunk 5 did not come, so its bytes do not count.
    expect(result.sentBytes).toBe(2500);
    // Each range reached the store one time: the status after the cut of the answer has the range of chunk 5.
    expect(ranges(sent, sha256Hex(photo))).toEqual(["0-500", "500-1000", "1000-1500", "1500-2000", "2000-2500", "2500-3000"]);
    expect(calls.filter((key) => key === "media.status")).toHaveLength(3);
    // An accepted chunk starts the count of failures again, so each wait is the first backoff.
    expect(clock.delays).toEqual([250, 250]);
    expect(await stored(sha256Hex(photo))).toEqual(photo);
  });

  it("continues an upload that a signal stopped, with a new call", async () => {
    const { call, sent, stored } = wire();
    const photo = bytesOf(2000, 5);
    const id = sha256Hex(photo);
    const document = documentWith([photo]);
    const controller = new AbortController();
    const stop = new Error("the user left the page");
    const onProgress = (step: MediaUploadProgress): void => {
      if (step.received >= 800) controller.abort(stop);
    };
    // The client makes the token first and keeps it, so a new process resumes the upload.
    const token = createOwnerToken();
    await expect(uploadMedia(call, { name: "stop", document, bytesOf: reader([photo]), chunkBytes: 400, signal: controller.signal, onProgress, token })).rejects.toBe(stop);
    expect(ranges(sent, id)).toEqual(["0-400", "400-800"]);

    // A new token is not the owner token of the document: the store refuses the put, and the helper does not try again.
    await expect(uploadMedia(call, { name: "stop", document, bytesOf: reader([photo]), chunkBytes: 400 })).rejects.toMatchObject({ code: "NOT_OWNER" });
    const again = await uploadMedia(call, { name: "stop", document, bytesOf: reader([photo]), chunkBytes: 400, token });
    expect(again.token).toBe(token);
    expect(again.sentBytes).toBe(1200);
    expect(ranges(sent, id)).toEqual(["0-400", "400-800", "800-1200", "1200-1600", "1600-2000"]);
    expect(await stored(id)).toEqual(photo);
  });

  it("sends several files in parallel, up to the limit", async () => {
    const files = [0, 1, 2, 3, 4].map((seed) => bytesOf(600, 10 + seed));
    for (const parallel of [1, 3]) {
      const { call } = wire();
      let open = 0;
      let most = 0;
      const slow: MediaCall = async (path, input) => {
        open += 1;
        most = Math.max(most, open);
        await new Promise((resolve) => setTimeout(resolve, 1));
        try {
          return await call(path, input);
        } finally {
          open -= 1;
        }
      };
      const result = await uploadMedia(slow, { name: `parallel-${parallel}`, document: documentWith(files), bytesOf: reader(files), chunkBytes: 200, parallel });
      expect(result.files).toHaveLength(5);
      expect(most).toBe(parallel);
    }
  });

  it("stops at a wrong SHA-256 with no new try", async () => {
    const { call, calls, sent } = wire();
    const photo = bytesOf(900, 6);
    const id = sha256Hex(photo);
    const wrong = photo.slice();
    wrong[899] = wrong[899]! ^ 1;
    const error = await uploadMedia(call, { name: "bad", document: documentWith([photo]), bytesOf: (_, range) => wrong.subarray(range.start, range.end), chunkBytes: 300 }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(MediaUploadError);
    expect(error).toMatchObject({ code: "BAD_HASH", id });
    expect((error as MediaUploadError).cause).toMatchObject({ code: "BAD_HASH" });
    // The store refused the last chunk, and the helper did not send it again.
    expect(ranges(sent, id)).toEqual(["0-300", "300-600"]);
    expect(calls.filter((key) => key === "media.chunk")).toHaveLength(3);
  });

  it("stops the other files after a fault of one file", async () => {
    const { call } = wire();
    const good = bytesOf(3000, 7);
    const bad = bytesOf(100, 8);
    const read = reader([good, bad]);
    const error = await uploadMedia(call, {
      name: "two",
      document: documentWith([good, bad]),
      bytesOf: (id, range) => (id === sha256Hex(bad) ? new Uint8Array(range.end - range.start) : read(id, range)),
      chunkBytes: 100,
      parallel: 2,
    }).catch((caught: unknown) => caught);
    expect(error).toMatchObject({ code: "BAD_HASH", id: sha256Hex(bad) });
  });

  it("stops after the tries of a chunk, and after the tries of a call", async () => {
    const photo = bytesOf(500, 9);
    const { call } = wire(() => "before");
    const clock = instantClock();
    const error = await uploadMedia(call, { name: "down", document: documentWith([photo]), bytesOf: reader([photo]), tries: 3, clock, random: () => 0 }).catch((caught: unknown) => caught);
    expect(error).toMatchObject({ code: "TOO_MANY_TRIES", id: sha256Hex(photo) });
    expect((error as MediaUploadError).cause).toMatchObject({ message: "cut before the store" });
    expect(clock.delays).toEqual([250, 500]);

    const down: MediaCall = () => Promise.reject(new Error("no route"));
    await expect(uploadMedia(down, { name: "down", document: documentWith([photo]), bytesOf: reader([photo]), tries: 2, clock })).rejects.toMatchObject({ code: "TOO_MANY_TRIES" });
  });

  it("tries a call again after a cut, but not after a final refusal", async () => {
    const photo = bytesOf(50, 10);
    const { call, calls } = wire();
    let puts = 0;
    const flaky: MediaCall = async (path, input) => {
      if (path[1] === "put" && (puts += 1) === 1) throw new Error("cut");
      return call(path, input);
    };
    // A backoff of 0 ms with the clock and the random numbers of the platform.
    const result = await uploadMedia(flaky, { name: "flaky", document: documentWith([photo]), bytesOf: reader([photo]), backoff: { base: 0 } });
    expect(result).toMatchObject({ retries: 1, sentBytes: 50 });
    expect(calls[0]).toBe("media.put");

    // The store keeps the first put, but its answer is lost. The new try has the same token, so the store takes it.
    let lost = 0;
    const lostAnswer: MediaCall = async (path, input) => {
      const output = await call(path, input);
      if (path[1] === "put" && (lost += 1) === 1) throw new Error("cut after the store");
      return output;
    };
    const kept = await uploadMedia(lostAnswer, { name: "lost-answer", document: documentWith([bytesOf(60, 15)]), bytesOf: reader([bytesOf(60, 15)]), backoff: { base: 0 } });
    expect(kept).toMatchObject({ retries: 1, sentBytes: 60 });

    const refusal = Object.assign(new Error("no"), { code: "FORBIDDEN" });
    let tried = 0;
    const forbidden: MediaCall = () => {
      tried += 1;
      return Promise.reject(refusal);
    };
    await expect(uploadMedia(forbidden, { name: "no", document: documentWith([photo]), bytesOf: reader([photo]) })).rejects.toBe(refusal);
    expect(tried).toBe(1);
  });

  it("does nothing more when the store has each file", async () => {
    const photo = bytesOf(80, 11);
    const { call, calls } = wire();
    await uploadMedia(call, { name: "first", document: documentWith([photo]), bytesOf: reader([photo]) });
    calls.length = 0;
    const token = createOwnerToken();
    expect(await uploadMedia(call, { name: "second", document: documentWith([photo]), bytesOf: reader([photo]), token })).toEqual({ name: "second", files: [], sentBytes: 0, retries: 0, token });
    expect(calls).toEqual(["media.put"]);
  });

  it("gives typed errors for wrong bytes, a file that left the document and a store that loses parts", async () => {
    const photo = bytesOf(300, 12);
    const id = sha256Hex(photo);
    const document = documentWith([photo]);
    const { call } = wire();
    await expect(uploadMedia(call, { name: "short", document, bytesOf: () => new Uint8Array(1) })).rejects.toMatchObject({ code: "BAD_BYTES", id });

    const pending = { id, path: "/photos/0", type: "image/jpeg", size: 300, state: "pending", received: 0, ranges: [] };
    let statuses = 0;
    const fake = (onChunk: () => unknown, files: () => unknown[]): MediaCall =>
      async (path) => {
        if (path[1] === "put") return { name: "fake", missing: [id] };
        if (path[1] === "status") return { name: "fake", document, files: files(), missing: [id] };
        return onChunk();
      };
    // The second status has no entry of the file: another client replaced the document.
    const gone = fake(
      () => Promise.reject(new Error("cut")),
      () => ((statuses += 1) === 1 ? [pending] : []),
    );
    await expect(uploadMedia(gone, { name: "fake", document, bytesOf: reader([photo]), clock: instantClock() })).rejects.toMatchObject({ code: "NO_FILE", id });

    // Each chunk is accepted, but the store loses a part each time.
    const losing = fake(
      () => ({ id, size: 300, state: "partial", received: 100, ranges: [{ start: 0, end: 100 }] }),
      () => [pending],
    );
    await expect(uploadMedia(losing, { name: "fake", document, bytesOf: reader([photo]), chunkBytes: 100, tries: 2 })).rejects.toMatchObject({ code: "TOO_MANY_TRIES", id });

    // A file that another client completed after the put needs no chunk.
    const done = fake(
      () => Promise.reject(new Error("no chunk")),
      () => [{ ...pending, state: "complete", received: 300, ranges: [{ start: 0, end: 300 }] }],
    );
    const progress: MediaUploadProgress[] = [];
    expect(await uploadMedia(done, { name: "fake", document, bytesOf: reader([photo]), onProgress: (step) => progress.push(step) })).toMatchObject({ sentBytes: 0, files: [id] });
    expect(progress).toEqual([{ id, size: 300, received: 300, state: "complete", files: 1, complete: 1 }]);
  });

  it("stops in a wait when the signal stops, and before the first call", async () => {
    const photo = bytesOf(100, 13);
    const { call } = wire(() => "before");
    const controller = new AbortController();
    let cancels = 0;
    const clock: Clock = {
      now: () => 0,
      after() {
        setTimeout(() => controller.abort(), 0);
        return () => {
          cancels += 1;
        };
      },
    };
    await expect(uploadMedia(call, { name: "wait", document: documentWith([photo]), bytesOf: reader([photo]), clock, signal: controller.signal })).rejects.toMatchObject({ name: "AbortError" });
    expect(cancels).toBe(1);

    const stopped = { aborted: true, reason: undefined, addEventListener: () => undefined, removeEventListener: () => undefined };
    await expect(uploadMedia(call, { name: "wait", document: documentWith([photo]), bytesOf: reader([photo]), signal: stopped })).rejects.toMatchObject({ code: "ABORTED" });
  });

  it("stops at once while a call or the read of a file gives no answer, and gives the signal to the call", async () => {
    const photo = bytesOf(100, 21);
    const document = documentWith([photo]);
    const hang = new Promise<never>(() => undefined);
    for (const step of ["put", "status", "chunk", "bytesOf"]) {
      const { call } = wire();
      const controller = new AbortController();
      const stop = new Error("the person stopped the upload");
      const signals = new Set<unknown>();
      const onStored = vi.fn();
      const reached = (): Promise<never> => {
        setTimeout(() => controller.abort(stop), 0);
        return hang;
      };
      const slow = (path: readonly string[], input: unknown, signal: AbortSignal): Promise<unknown> => {
        signals.add(signal);
        return path[1] === step ? reached() : call(path, input);
      };
      const upload = uploadMedia(slow, { name: step, document, bytesOf: step === "bytesOf" ? reached : reader([photo]), signal: controller.signal, onStored });
      await expect(upload).rejects.toBe(stop);
      expect([...signals]).toEqual([controller.signal]);
      expect(onStored).toHaveBeenCalledTimes(step === "put" ? 0 : 1);
    }
  });

  it("tells the host nothing when the signal stops the upload with the answer of the put", async () => {
    const photo = bytesOf(100, 22);
    const { call } = wire();
    const controller = new AbortController();
    const onStored = vi.fn();
    const stopsAtPut: MediaCall = async (path, input) => {
      const answer = await call(path, input);
      if (path[1] === "put") queueMicrotask(() => queueMicrotask(() => controller.abort()));
      return answer;
    };
    await expect(uploadMedia(stopsAtPut, { name: "late", document: documentWith([photo]), bytesOf: reader([photo]), signal: controller.signal, onStored })).rejects.toMatchObject({ name: "AbortError" });
    expect(onStored).not.toHaveBeenCalled();
  });

  it("goes on after the store swept the upload in the middle", async () => {
    const photos = [bytesOf(900, 23), bytesOf(800, 24)];
    const { call, calls, store, stored } = wire();
    let chunks = 0;
    const swept: MediaCall = async (path, input) => {
      if (path[1] === "chunk" && (chunks += 1) === 4) await store.sweep(0);
      return call(path, input);
    };
    const result = await uploadMedia(swept, { name: "asleep", document: documentWith(photos), bytesOf: reader(photos), chunkBytes: 200, parallel: 2 });
    expect(result.retries).toBe(0);
    for (const photo of photos) expect(await stored(sha256Hex(photo))).toEqual(photo);
    // One more put for the two files
    expect(calls.filter((name) => name === "media.put")).toHaveLength(2);
  });

  it("tries again after an answer that the network cut", async () => {
    const photo = bytesOf(600, 25);
    for (const step of ["put", "status", "chunk"]) {
      for (const answer of ['{"name":"cu', {}, null, { missing: [1], files: [{}], document: {}, state: "partial" }]) {
        const { call, stored } = wire();
        let cuts = 0;
        const cut: MediaCall = async (path, input) => {
          const output = await call(path, input);
          return path[1] === step && (cuts += 1) === 1 ? answer : output;
        };
        const progress: MediaUploadProgress[] = [];
        const result = await uploadMedia(cut, { name: "cut", document: documentWith([photo]), bytesOf: reader([photo]), chunkBytes: 200, clock: instantClock(), onProgress: (now) => progress.push(now) });
        expect(result.retries).toBe(1);
        expect(progress.every(({ received }) => Number.isSafeInteger(received))).toBe(true);
        expect(await stored(sha256Hex(photo))).toEqual(photo);
      }
    }
    const never: MediaCall = async () => "<html>";
    await expect(uploadMedia(never, { name: "cut", document: documentWith([photo]), bytesOf: reader([photo]), clock: instantClock(), tries: 2 })).rejects.toMatchObject({ code: "TOO_MANY_TRIES", cause: { code: "BAD_ANSWER" } });
  });

  it("checks its options", async () => {
    const photo = bytesOf(10, 14);
    const { call } = wire();
    const base = { name: "options", document: documentWith([photo]), bytesOf: reader([photo]) };
    await expect(uploadMedia(call, { ...base, chunkBytes: 0 })).rejects.toThrow(RangeError);
    await expect(uploadMedia(call, { ...base, chunkBytes: MAX_READ_BYTES + 1 })).rejects.toThrow(RangeError);
    await expect(uploadMedia(call, { ...base, parallel: 0 })).rejects.toThrow(/parallel/);
    await expect(uploadMedia(call, { ...base, tries: 1.5 })).rejects.toThrow(/tries/);
    await expect(uploadMedia(call, { ...base, token: "short" })).rejects.toThrow(/token/);
  });
});

describe("isRetryableUploadError", () => {
  it("tells a cut from a final refusal", () => {
    expect(isRetryableUploadError(new Error("cut"))).toBe(true);
    expect(isRetryableUploadError("cut")).toBe(true);
    expect(isRetryableUploadError({ code: "BAD_CHUNK", retryable: false })).toBe(true);
    expect(isRetryableUploadError({ code: "NETWORK_ERROR", retryable: true })).toBe(true);
    expect(isRetryableUploadError({ code: "BAD_HASH" })).toBe(false);
    expect(isRetryableUploadError({ code: "SIZE_CONFLICT" })).toBe(false);
    expect(isRetryableUploadError({ code: "NOT_OWNER" })).toBe(false);
    expect(isRetryableUploadError({ code: "INTERNAL_ERROR", retryable: false })).toBe(false);
  });
});
