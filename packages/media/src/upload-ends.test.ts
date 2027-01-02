/** The ends of an upload: the fault of one file in the wait of another one, an error of `onProgress`, and an upload that the store forgot. */

import { fakeClock, fakeWallClock } from "@mark1russell7/algebra/clock";
import { blobStore, memoryBytes } from "@mark1russell7/backup";
import { sha256Hex } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { describe, expect, it } from "vitest";
import { bytesOf, documentWith } from "../test/fixtures/media.js";
import { createOwnerToken } from "./media-store.js";
import { createMediaModule } from "./module.js";
import { mediaStore } from "./store.js";
import type { MediaChunkInput } from "./types.js";
import { uploadMedia, type MediaCall, type MediaUploadProgress, type UploadMediaOptions } from "./upload.js";

const START = 1_700_000_000_000;
const [PHOTO, SCAN] = [bytesOf(300, 1), bytesOf(200, 2)];
const [photo, scan] = [sha256Hex(PHOTO), sha256Hex(SCAN)];
const BY_ID = new Map([[photo, PHOTO], [scan, SCAN]]);

/** A call over a memory store. `gate` runs before each call, and it can throw as a cut does. */
function host() {
  const clock = fakeWallClock(START);
  const store = mediaStore(blobStore(memoryBytes()), { clock });
  const registry = createRegistry(createMediaModule({ store }));
  const calls: string[] = [];
  const state: { gate: (procedure: string, input: unknown) => unknown } = { gate: () => undefined };
  const call: MediaCall = async (path, input) => {
    calls.push(path[1]!);
    await state.gate(path[1]!, input);
    return outputValue(await invokePath([...path], input, { registry }), [...path]);
  };
  return { call, calls, clock, state, store };
}

const options = (change: Partial<UploadMediaOptions> = {}): UploadMediaOptions => ({
  name: "shelf",
  document: documentWith(PHOTO),
  bytesOf: (id, { start, end }) => BY_ID.get(id)!.subarray(start, end),
  chunkBytes: 100,
  ...change,
});

describe("the fault of one file", () => {
  it("ends the wait of another file at once, with no more call of it", async () => {
    const { call, calls, state } = host();
    const clock = fakeClock();
    let waits: () => void = () => undefined;
    const waiting = new Promise<void>((resolve) => (waits = resolve));
    state.gate = (procedure, input) => {
      if (procedure !== "chunk" || (input as MediaChunkInput).id !== photo) return;
      queueMicrotask(waits);
      throw new Error("cut");
    };
    // The first file waits for its backoff. The time of the test does not move, so only the fault can end the wait.
    const bytes: UploadMediaOptions["bytesOf"] = async (id, { start, end }) => {
      if (id === scan) await waiting.then(() => new Promise((resolve) => setTimeout(resolve, 1)));
      return id === scan ? new Uint8Array(1) : PHOTO.subarray(start, end);
    };
    await expect(uploadMedia(call, options({ document: documentWith(PHOTO, SCAN), bytesOf: bytes, clock }))).rejects.toMatchObject({ code: "BAD_BYTES", id: scan });
    expect(calls).toEqual(["put", "status", "chunk"]);
  });
});

describe("an error of onProgress", () => {
  it("is no failed chunk: the upload goes on with no new try, and the first error gets one log record", async () => {
    const capture = captureTelemetry();
    const unregister = capture.register();
    const { call, calls } = host();
    const fault = new Error("the page is gone");
    const onProgress = (): void => {
      throw fault;
    };
    expect(await uploadMedia(call, options({ onProgress, backoff: { base: 0 } }))).toMatchObject({ files: [photo], sentBytes: 300, retries: 0 });
    expect(calls.filter((name) => name === "chunk")).toHaveLength(3);
    const records = (await capture.logRecords()).filter((record) => record.body?.toString().startsWith("The function onProgress"));
    expect(records.map((record) => [record.severityText, record.attributes["error.type"]])).toEqual([["WARN", "Error"]]);
    unregister();
    await capture.shutdown();
  });

  it("does not count a complete file two times", async () => {
    const { call, state } = host();
    const steps: MediaUploadProgress[] = [];
    // The answer of each last chunk does not come, so a status tells that the file is complete.
    const lossy: MediaCall = async (path, input) => {
      const answer = await call(path, input);
      if (path[1] === "chunk" && (answer as { state: string }).state === "complete") throw new Error("cut after the store");
      return answer;
    };
    state.gate = () => undefined;
    await uploadMedia(lossy, options({ document: documentWith(PHOTO, SCAN), backoff: { base: 0 }, onProgress: (step) => steps.push(step) }));
    expect(steps.filter(({ state: end }) => end === "complete").map(({ complete, files }) => [complete, files])).toEqual([[1, 2], [2, 2]]);
  });
});

describe("an upload that the store forgot", () => {
  /** An upload whose document is in the store, after a sweep of its parts. */
  async function swept() {
    const server = host();
    const token = createOwnerToken();
    await server.store.putDocument("shelf", documentWith(PHOTO), token);
    await server.store.putChunk(photo, 0, PHOTO.subarray(0, 100), token);
    server.clock.advance(1000);
    expect((await server.store.sweep(0)).uploads).toBe(1);
    return { ...server, token };
  }

  it("does not replace a document that another client puts between the status and the put", async () => {
    const { call, state, store, token } = await swept();
    const newer = documentWith(PHOTO, SCAN);
    state.gate = async (procedure) => {
      if (procedure === "put") await store.putDocument("shelf", newer, token);
    };
    expect(await uploadMedia(call, options({ token, start: "status" }))).toMatchObject({ files: [photo], sentBytes: 300 });
    expect(Object.keys((await store.status("shelf", token)).document.$media).sort()).toEqual([photo, scan].sort());
  });

  it("starts the wait of the store again only one time", async () => {
    const { call, calls, state, token } = await swept();
    state.gate = (procedure) => {
      if (procedure === "chunk") throw Object.assign(new Error("no"), { code: "NOT_OWNER" });
    };
    await expect(uploadMedia(call, options({ token, start: "status" }))).rejects.toMatchObject({ code: "NOT_OWNER" });
    expect(calls).toEqual(["status", "chunk", "status", "put", "status", "chunk"]);
  });
});
