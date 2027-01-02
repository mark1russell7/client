/**
 * The tests of the uploads that go on after a reload or a lost network. IndexedDB is `fake-indexeddb`: a "reload" is a
 * new journal with a new connection to the same databases, and no object of the first page.
 */

/// <reference types="node" />

import { fakeWallClock } from "@mark1russell7/algebra/clock";
import { blobStore, memoryBytes } from "@mark1russell7/backup";
import { sha256Hex } from "@mark1russell7/rigor-generators";
import type { Clock } from "@mark1russell7/service/clock";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import fc from "fast-check";
import { IDBFactory } from "fake-indexeddb";
import { afterEach, describe, expect, it, vi } from "vitest";
import { decodeBase64 } from "@mark1russell7/text/base64";
import type { MediaDocument } from "./document.js";
import { createOwnerToken } from "./media-store.js";
import { createMediaModule } from "./module.js";
import type { MediaNetwork } from "./network.js";
import {
  DEFAULT_UPLOAD_AGE_MS,
  DEFAULT_UPLOAD_DATABASE,
  indexedDbUploadJournal,
  keepUploadsGoing,
  memoryUploadJournal,
  resumeUploads,
  uploadKept,
  uploadLocks,
  type MediaUploadJournal,
  type OpenMediaUpload,
  type ResumedUpload,
} from "./resume.js";
import { mediaStore } from "./store.js";
import { addMedia } from "./transfer.js";
import type { MediaChunkInput } from "./types.js";
import { OFFLINE_WAIT_MS, uploadMedia, type MediaCall } from "./upload.js";

/** The start of each test: the uploads that go on read the clock of the computer for their age. */
const START = Date.now();

afterEach(() => vi.unstubAllGlobals());

/** Bytes of a seeded pattern, so each test has its own file. */
function bytesOf(size: number, seed: number): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(size);
  for (let at = 0; at < size; at += 1) bytes[at] = (at * 31 + seed * 17 + (at >> 6)) & 0xff;
  return bytes;
}

function documentWith(...files: readonly Uint8Array[]): MediaDocument {
  let document: MediaDocument = { $media: {}, $data: { photos: [] } };
  for (const bytes of files) document = addMedia(document, { path: "/photos/-", type: "image/jpeg", size: bytes.length, sha256: sha256Hex(bytes) });
  return document;
}

const filesOf = (...files: readonly Uint8Array<ArrayBuffer>[]) => files.map((bytes) => ({ id: sha256Hex(bytes), source: new Blob([bytes]) }));

/** A host with a memory store. `gate` runs before each call, and it can throw as a cut does. */
function host() {
  const clock = fakeWallClock(START);
  const store = mediaStore(blobStore(memoryBytes()), { clock });
  const registry = createRegistry(createMediaModule({ store }));
  const chunks: string[] = [];
  const calls: string[] = [];
  const state: { gate: (procedure: string) => void | Promise<void> } = { gate: () => undefined };
  const running = new Set<Promise<unknown>>();
  const serve: MediaCall = async (path, input) => {
    const output = await outputValue(await invokePath([...path], input, { registry }), [...path]);
    if (path[1] === "chunk") {
      const { id, offset, base64 } = input as MediaChunkInput;
      chunks.push(`${id.slice(0, 6)}:${offset}-${offset + decodeBase64(base64)!.length}`);
    }
    return JSON.parse(JSON.stringify(output)) as unknown;
  };
  const call: MediaCall = async (path, input) => {
    await state.gate(path[1]!);
    calls.push(path[1]!);
    const answer = serve(path, input);
    running.add(answer);
    return answer.finally(() => running.delete(answer));
  };
  /** The store ends the calls that it has. A chunk that is on its way when a page goes away goes again without this wait. */
  const idle = async (): Promise<unknown> => Promise.allSettled([...running]);
  return { call, idle, calls, chunks, clock, state, store, stored: async (id: string) => (await store.read(id, 0)).bytes };
}

/** This function makes the page of the test go away: each later call of the page has no answer and no effect. */
function page(call: MediaCall) {
  let gone = false;
  const never = new Promise<never>(() => undefined);
  return {
    call: (async (path, input) => (gone ? never : call(path, input))) as MediaCall,
    leave: (): Promise<never> => {
      gone = true;
      return never;
    },
  };
}

const range = (id: string, start: number, end: number): string => `${id.slice(0, 6)}:${start}-${end}`;

/** A clock whose timers run when the test says so. */
function handClock(): Clock & { readonly waits: { ms: number; run: () => void }[] } {
  const waits: { ms: number; run: () => void }[] = [];
  return {
    waits,
    now: () => 0,
    after(ms, run) {
      const forget = (): void => {
        const at = waits.indexOf(wait);
        if (at >= 0) waits.splice(at, 1);
      };
      // A timer that ran waits no more
      const wait = { ms, run: () => (forget(), run()) };
      waits.push(wait);
      return forget;
    },
  };
}

/** The network of a device that a test turns off and on. */
function switchNetwork(online = true): MediaNetwork & { set(online: boolean): void; readonly listeners: Set<() => void> } {
  const listeners = new Set<() => void>();
  let on = online;
  return {
    listeners,
    online: () => on,
    onOnline: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    set(value) {
      on = value;
      if (on) for (const listener of [...listeners]) listener();
    },
  };
}

const openUpload = (change: Partial<OpenMediaUpload> = {}): OpenMediaUpload => {
  const bytes = bytesOf(100, 1);
  return { name: "shelf", token: createOwnerToken(), document: documentWith(bytes), files: filesOf(bytes), stored: false, at: START, ...change };
};

describe("uploadKept and resumeUploads", () => {
  it("cuts an upload at half, reloads the page, and ends the upload with no chunk sent two times", async () => {
    const indexedDB = new IDBFactory();
    const server = host();
    const photo = bytesOf(1000, 2);
    const id = sha256Hex(photo);
    const first = page(server.call);
    // The page goes away after the store took five of the ten chunks
    const half = new Promise<void>((resolve) => {
      void uploadKept(first.call, {
        journal: indexedDbUploadJournal({ indexedDB }),
        // The browser frees the locks of a page that goes away
        locks: { run: async (_, work) => ({ value: await work() }) },
        name: "shelf",
        document: documentWith(photo),
        files: filesOf(photo),
        chunkBytes: 100,
        onProgress: ({ received }) => {
          if (received < 500) return;
          void first.leave();
          resolve();
        },
      });
    });
    await half;
    expect(server.chunks).toHaveLength(5);

    const journal = indexedDbUploadJournal({ indexedDB });
    const [open] = await journal.list();
    expect(open).toMatchObject({ name: "shelf", stored: true });
    expect((await server.store.status("shelf", open!.token)).missing).toEqual([id]);
    server.calls.length = 0;
    const states = await resumeUploads(server.call, { journal, chunkBytes: 100 });

    expect(states).toMatchObject([{ name: "shelf", state: "done", result: { sentBytes: 500 } }]);
    expect(server.chunks).toEqual(Array.from({ length: 10 }, (_, at) => range(id, at * 100, at * 100 + 100)));
    // The document is in the store, so the new page does not send it again
    expect(server.calls).not.toContain("put");
    expect(await server.stored(id)).toEqual(photo);
    expect(await journal.list()).toEqual([]);
  });

  it("sends each byte one time for each place of the cuts", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 1, max: 900 }), fc.integer({ min: 30, max: 400 }), fc.array(fc.integer({ min: 0, max: 8 }), { maxLength: 4 }), async (size, chunkBytes, cuts) => {
        const server = host();
        const journal = memoryUploadJournal();
        const locks = { run: async <T>(_: string, work: () => Promise<T>) => ({ value: await work() }) };
        const [photo, scan] = [bytesOf(size, 3), bytesOf(size + 1, 4)];
        // Each number is the count of calls that one page makes before it goes away
        for (const [round, count] of [...cuts, Number.POSITIVE_INFINITY].entries()) {
          const now = page(server.call);
          let left = count;
          await new Promise<void>((resolve, reject) => {
            server.state.gate = () => {
              if (left > 0) return void (left -= 1);
              resolve();
              return now.leave();
            };
            const run =
              round === 0 ? uploadKept(now.call, { journal, locks, name: "shelf", document: documentWith(photo, scan), files: filesOf(photo, scan), chunkBytes }) : resumeUploads(now.call, { journal, locks, chunkBytes });
            run.then(() => resolve(), reject);
          });
          await server.idle();
        }
        expect(new Set(server.chunks).size).toBe(server.chunks.length);
        for (const bytes of [photo, scan]) expect(await server.stored(sha256Hex(bytes))).toEqual(bytes);
        expect(await journal.list()).toEqual([]);
      }),
      { numRuns: 60, seed: 1224 },
    );
  });

  it("sends the document when the store did not get it before the reload", async () => {
    const server = host();
    const journal = memoryUploadJournal();
    const upload = openUpload();
    await journal.put(upload);
    expect(await resumeUploads(server.call, { journal })).toMatchObject([{ state: "done", result: { token: upload.token, sentBytes: 100 } }]);
    expect(server.calls).toEqual(["put", "status", "chunk"]);
  });

  it("does not replace a newer document of the same owner", async () => {
    const server = host();
    const journal = memoryUploadJournal();
    const [old, both, other] = [bytesOf(100, 5), bytesOf(150, 6), bytesOf(90, 7)];
    const token = createOwnerToken();
    const newer = documentWith(both, other);
    await server.store.putDocument("shelf", newer, token);
    await journal.put(openUpload({ token, stored: true, document: documentWith(old, both), files: filesOf(old, both) }));
    expect(await resumeUploads(server.call, { journal })).toMatchObject([{ state: "done", result: { files: [sha256Hex(both)] } }]);
    expect(Object.keys((await server.store.status("shelf", token)).document.$media).sort()).toEqual(Object.keys(newer.$media).sort());
    expect(server.chunks).toEqual([range(sha256Hex(both), 0, 150)]);
  });

  it("goes on when the store swept the upload", async () => {
    const server = host();
    const journal = memoryUploadJournal();
    const photo = bytesOf(300, 8);
    const token = createOwnerToken();
    await server.store.putDocument("shelf", documentWith(photo), token);
    await server.store.putChunk(sha256Hex(photo), 0, photo.subarray(0, 100), token);
    await journal.put(openUpload({ token, stored: true, document: documentWith(photo), files: filesOf(photo) }));
    server.clock.set(START + 1000);
    expect((await server.store.sweep(500)).uploads).toBe(1);
    expect(await resumeUploads(server.call, { journal, chunkBytes: 100 })).toMatchObject([{ state: "done" }]);
    expect(await server.stored(sha256Hex(photo))).toEqual(photo);
  });

  it("keeps an upload that can end later, and drops an upload that cannot", async () => {
    const outcome = async (code: string, change: Partial<OpenMediaUpload> = {}) => {
      const journal = memoryUploadJournal();
      await journal.put(openUpload(change));
      const call: MediaCall = () => Promise.reject(Object.assign(new Error("no"), { code }));
      const [state] = await resumeUploads(call, { journal, tries: 1, wall: fakeWallClock(START + DEFAULT_UPLOAD_AGE_MS) });
      return [state?.state, (await journal.list()).length];
    };
    for (const code of ["CUT", "UNAUTHORIZED", "FORBIDDEN"]) expect([code, ...(await outcome(code))]).toEqual([code, "open", 1]);
    for (const code of ["NOT_OWNER", "NO_DOCUMENT", "SIZE_CONFLICT", "BAD_DOCUMENT"]) expect([code, ...(await outcome(code))]).toEqual([code, "ended", 0]);
    expect(await outcome("CUT", { at: START - 1 })).toEqual(["ended", 0]);
  });

  it("keeps the upload when the device does not give the file, and takes a file handle", async () => {
    const server = host();
    const journal = memoryUploadJournal();
    const photo = bytesOf(100, 1);
    let open = false;
    const getFile = vi.fn(async () => (open ? new Blob([photo]) : Promise.reject(new DOMException("no permission", "NotAllowedError"))));
    await journal.put(openUpload({ files: [{ id: sha256Hex(photo), source: { getFile } }] }));
    expect(await resumeUploads(server.call, { journal, tries: 1 })).toMatchObject([{ state: "open", error: { code: "NO_BYTES", id: sha256Hex(photo) } }]);
    open = true;
    getFile.mockClear();
    expect(await resumeUploads(server.call, { journal, chunkBytes: 30 })).toMatchObject([{ state: "done" }]);
    expect(getFile).toHaveBeenCalledTimes(1);
  });

  it("goes on with the next upload after a failure, and stops at the signal", async () => {
    const server = host();
    const journal = memoryUploadJournal();
    await journal.put(openUpload({ name: "a", files: [] }));
    await journal.put(openUpload({ name: "b", at: START + 1 }));
    expect((await resumeUploads(server.call, { journal })).map(({ name, state }) => [name, state])).toEqual([
      ["a", "open"],
      ["b", "done"],
    ]);
    const stop = AbortSignal.abort();
    expect(await resumeUploads(server.call, { journal, signal: stop })).toEqual([]);
  });

  it("uploads with a journal that fails, and tells that the upload is not kept", async () => {
    const full = (): Promise<never> => Promise.reject(new Error("the disk is full"));
    const journal: MediaUploadJournal = { put: full, list: full, remove: full, clear: full };
    const photo = bytesOf(100, 9);
    const server = host();
    const upload = { name: "shelf", document: documentWith(photo), files: filesOf(photo) };
    expect(await uploadKept(server.call, { ...upload, journal })).toMatchObject({ kept: false, sentBytes: 100 });
    expect(await uploadKept(server.call, { ...upload, name: "other", journal: memoryUploadJournal() })).toMatchObject({ kept: true });
  });

  it("does not replace the token of an open upload when the journal does not give its records", async () => {
    const memory = memoryUploadJournal();
    const photo = bytesOf(100, 9);
    const server = host();
    const upload = { name: "shelf", document: documentWith(photo), files: filesOf(photo) };
    const { token } = await server.store.putDocument("shelf", upload.document);
    await memory.put(openUpload({ token: token!, stored: true, document: upload.document, files: upload.files }));
    const journal: MediaUploadJournal = { ...memory, list: () => Promise.reject(new Error("one file is not readable")) };
    await expect(uploadKept(server.call, { ...upload, journal })).rejects.toMatchObject({ code: "NOT_OWNER" });
    expect(await memory.list()).toMatchObject([{ name: "shelf", token }]);
    expect(await uploadKept(server.call, { ...upload, journal: memory })).toMatchObject({ kept: true, token });
  });
});

describe("the record of an open upload", () => {
  for (const kind of ["memory", "indexeddb", "a journal with no update"]) {
    it(`does not come back after a sign-out (${kind})`, async () => {
      const { update: _update, ...simple } = memoryUploadJournal();
      const journal = kind === "memory" ? memoryUploadJournal() : kind === "indexeddb" ? indexedDbUploadJournal({ indexedDB: new IDBFactory() }) : simple;
      const server = host();
      // The sign-out comes while the store has the put, and this host gives no signal
      let during: number | undefined;
      let before: number | undefined;
      server.state.gate = async (procedure) => {
        if (procedure === "chunk") during = (await journal.list()).length;
        if (procedure !== "put") return;
        before = (await journal.list()).length;
        await journal.clear();
      };
      const photo = bytesOf(100, 30);
      await uploadKept(server.call, { journal, name: "shelf", document: documentWith(photo), files: filesOf(photo) });
      expect(before).toBe(1);
      expect(during).toBe(0);
    });
  }

  it("is not written by an upload that starts after the stop", async () => {
    const journal = memoryUploadJournal();
    const photo = bytesOf(100, 31);
    const upload = { journal, name: "shelf", document: documentWith(photo), files: filesOf(photo) };
    await expect(uploadKept(host().call, { ...upload, signal: AbortSignal.abort() })).rejects.toMatchObject({ name: "AbortError" });
    expect(await journal.list()).toEqual([]);
  });

  it("gives its token to a new start with the same name", async () => {
    const server = host();
    const journal = memoryUploadJournal();
    const photo = bytesOf(300, 32);
    const upload = { journal, name: "shelf", document: documentWith(photo), files: filesOf(photo), chunkBytes: 100, tries: 1 };
    let down = true;
    server.state.gate = (procedure) => {
      if (down && procedure === "chunk" && server.chunks.length === 1) throw new Error("cut");
    };
    await expect(uploadKept(server.call, upload)).rejects.toMatchObject({ code: "TOO_MANY_TRIES" });
    const [open] = await journal.list();
    down = false;
    expect(await uploadKept(server.call, upload)).toMatchObject({ token: open!.token, sentBytes: 200, kept: true });
    expect(await server.stored(sha256Hex(photo))).toEqual(photo);
    expect(await journal.list()).toEqual([]);
  });

  it("stays when a new start has another token", async () => {
    const server = host();
    const journal = memoryUploadJournal();
    const open = openUpload();
    await journal.put(open);
    const other = { journal, name: open.name, document: open.document, files: open.files, token: createOwnerToken() };
    const refused = await uploadKept(server.call, other).catch((error: unknown) => error);
    expect(refused).toMatchObject({ code: "OPEN_UPLOAD" });
    expect(String(refused)).not.toContain(open.token);
    expect(await journal.list()).toEqual([open]);
    expect(server.calls).toEqual([]);
    expect(await uploadKept(server.call, { ...other, token: open.token })).toMatchObject({ token: open.token });
  });

  it("frees the lock of an upload that stopped with no answer", async () => {
    const server = host();
    const journal = memoryUploadJournal();
    const photo = bytesOf(100, 33);
    const upload = { journal, name: "phone", document: documentWith(photo), files: filesOf(photo) };
    const controller = new AbortController();
    server.state.gate = (procedure) => (procedure === "chunk" ? (setTimeout(() => controller.abort(), 0), new Promise(() => undefined)) : undefined);
    await expect(uploadKept(server.call, { ...upload, signal: controller.signal })).rejects.toMatchObject({ name: "AbortError" });
    server.state.gate = () => undefined;
    expect(await uploadKept(server.call, upload)).toMatchObject({ sentBytes: 100 });
  });
});

describe("the locks of the uploads", () => {
  it("lets one call send a name, and gives BUSY to the other", async () => {
    const server = host();
    const journal = memoryUploadJournal();
    let free: () => void = () => undefined;
    server.state.gate = () => new Promise((resolve) => (free = resolve));
    const photo = bytesOf(50, 10);
    const upload = { journal, name: "busy", document: documentWith(photo), files: filesOf(photo) };
    const first = uploadKept(server.call, upload);
    await vi.waitFor(async () => expect(await journal.list()).toHaveLength(1));
    await expect(uploadKept(server.call, upload)).rejects.toMatchObject({ code: "BUSY" });
    expect(await resumeUploads(server.call, { journal })).toEqual([{ name: "busy", state: "busy" }]);
    server.state.gate = () => undefined;
    free();
    expect(await first).toMatchObject({ sentBytes: 50 });
    expect(await resumeUploads(server.call, { journal })).toEqual([]);
  });

  it("uses the Web Locks API of the browser", async () => {
    const held = new Set<string>();
    const request = vi.fn(async (name: string, _: object, work: (lock: unknown) => Promise<unknown>) => work(held.has(name) ? null : { name }));
    vi.stubGlobal("navigator", { locks: { request } });
    expect(await uploadLocks().run("shelf", async () => 7)).toEqual({ value: 7 });
    held.add("procedures-media-upload:shelf");
    expect(await uploadLocks().run("shelf", async () => 7)).toBeUndefined();
    expect(request.mock.calls[0]?.[1]).toEqual({ ifAvailable: true });
  });

  it("does not send an upload that another tab ended after the list", async () => {
    const server = host();
    const journal = memoryUploadJournal();
    await journal.put(openUpload());
    const locks = { run: async <T>(_: string, work: () => Promise<T>) => (await journal.clear(), { value: await work() }) };
    expect(await resumeUploads(server.call, { journal, locks })).toEqual([]);
    expect(server.calls).toEqual([]);
  });
});

describe("the journals", () => {
  for (const kind of ["memory", "indexeddb"]) {
    it(`keeps, lists and removes the records in the ${kind} journal`, async () => {
      const journal = kind === "memory" ? memoryUploadJournal() : indexedDbUploadJournal({ indexedDB: new IDBFactory() });
      const [late, early] = [openUpload({ name: "late", at: START + 5 }), openUpload({ name: "early" })];
      await journal.put(late);
      await journal.put(early);
      expect((await journal.list()).map(({ name }) => name)).toEqual(["early", "late"]);
      // The record of a newer upload has another token
      await journal.remove("late", early.token);
      expect(await journal.list()).toHaveLength(2);
      await journal.remove("late", late.token);
      expect((await journal.list()).map(({ name }) => name)).toEqual(["early"]);
      await journal.clear();
      expect(await journal.list()).toEqual([]);
    });
  }

  it("gives no record that it cannot read", async () => {
    const indexedDB = new IDBFactory();
    const journal = indexedDbUploadJournal({ indexedDB });
    const good = openUpload();
    const wrong = [{ token: "short" }, { files: [{ id: "x", source: new Blob([]) }] }, { files: [{ id: good.files[0]!.id, source: {} }] }, { document: {} }, { at: "now" }, { stored: 1 }];
    for (const [at, change] of wrong.entries()) await journal.put({ ...good, name: `wrong-${at}`, ...change } as unknown as OpenMediaUpload);
    await journal.put(good);
    expect((await journal.list()).map(({ name }) => name)).toEqual(["shelf"]);
    await journal.close();
    await expect(journal.list()).rejects.toThrow(DEFAULT_UPLOAD_DATABASE);
  });
});

describe("a lost network", () => {
  it("waits for the network, does not count the tries, and sends no chunk again", async () => {
    const server = host();
    const network = switchNetwork();
    const clock = handClock();
    const photo = bytesOf(400, 11);
    let count = 0;
    server.state.gate = (procedure) => {
      if (procedure === "chunk" && (count += 1) === 3) network.set(false);
      if (!network.online()) throw new Error("no network");
    };
    const upload = uploadMedia(server.call, { name: "shelf", document: documentWith(photo), bytesOf: (_, { start, end }) => photo.subarray(start, end), chunkBytes: 100, tries: 1, network, clock });
    // The wait has a limit, because a host on this computer answers with no network. No answer comes here.
    for (let round = 0; round < 3; round += 1) {
      await vi.waitFor(() => expect(clock.waits.map(({ ms }) => ms)).toEqual([OFFLINE_WAIT_MS]));
      clock.waits.splice(0, 1)[0]!.run();
    }
    await vi.waitFor(() => expect(clock.waits).toHaveLength(1));
    network.set(true);
    expect(await upload).toMatchObject({ sentBytes: 400, retries: 4 });
    expect(server.chunks).toEqual([0, 100, 200, 300].map((start) => range(sha256Hex(photo), start, start + 100)));
    expect([clock.waits.length, network.listeners.size]).toEqual([0, 0]);
  });

  it("reads the network state of the browser", async () => {
    const { browserNetwork } = await import("./network.js");
    vi.stubGlobal("addEventListener", undefined);
    expect(browserNetwork()).toBeUndefined();
    const target = new EventTarget();
    const navigator = { onLine: false };
    vi.stubGlobal("navigator", navigator);
    vi.stubGlobal("addEventListener", target.addEventListener.bind(target));
    vi.stubGlobal("removeEventListener", target.removeEventListener.bind(target));
    const network = browserNetwork()!;
    expect(network.online()).toBe(false);
    const heard = vi.fn();
    const forget = network.onOnline(heard);
    navigator.onLine = true;
    target.dispatchEvent(new Event("online"));
    forget();
    target.dispatchEvent(new Event("online"));
    expect([network.online(), heard.mock.calls.length]).toEqual([true, 1]);
  });
});

describe("keepUploadsGoing", () => {
  it("starts at the load, again after a wait, and when the network is back", async () => {
    const server = host();
    const journal = memoryUploadJournal();
    const [clock, network] = [handClock(), switchNetwork()];
    const states: string[] = [];
    let down = true;
    server.state.gate = () => {
      if (down) throw Object.assign(new Error("no session"), { code: "UNAUTHORIZED" });
    };
    await journal.put(openUpload());
    const going = keepUploadsGoing(server.call, { journal, clock, network, againMs: 5000, onResumed: (now) => states.push(now.map(({ state }) => state).join()) });
    await vi.waitFor(() => expect(clock.waits.map(({ ms }) => ms)).toEqual([5000]));
    clock.waits[0]!.run();
    await vi.waitFor(() => expect(states).toEqual(["open", "open"]));
    down = false;
    network.set(true);
    await vi.waitFor(() => expect(states).toEqual(["open", "open", "done"]));
    // Each upload ended, so no timer waits
    expect(clock.waits).toEqual([]);
    going.stop();
    expect(network.listeners.size).toBe(0);
    await going.resume();
    expect(states).toHaveLength(3);
  });

  it("stops the upload at a stop, and keeps it in the journal", async () => {
    const server = host();
    const journal = memoryUploadJournal();
    const stop = new AbortController();
    await journal.put(openUpload());
    const onResumed = vi.fn<(states: readonly ResumedUpload[]) => void>();
    const going = keepUploadsGoing(server.call, { journal, chunkBytes: 10, signal: stop.signal, onResumed, onProgress: () => stop.abort() });
    await going.resume();
    expect(server.chunks).toHaveLength(1);
    expect(await journal.list()).toHaveLength(1);
    expect(onResumed).not.toHaveBeenCalled();
    keepUploadsGoing(server.call, { journal, signal: stop.signal, onResumed });
    expect(onResumed).not.toHaveBeenCalled();
  });

  it("tries an upload of this page again after the wait, but not an upload that the person stopped", async () => {
    const server = host();
    const journal = memoryUploadJournal();
    const clock = handClock();
    const states: string[] = [];
    const going = keepUploadsGoing(server.call, { journal, clock, againMs: 5000, onResumed: (now) => states.push(now.map(({ state }) => state).join()) });
    await vi.waitFor(() => expect(states).toEqual([""]));
    const photo = bytesOf(100, 34);
    const upload = { journal, name: "shelf", document: documentWith(photo), files: filesOf(photo), tries: 1 };
    server.state.gate = () => Promise.reject(new Error("the server starts again"));
    const controller = new AbortController();
    const stopped = uploadKept(server.call, { ...upload, signal: controller.signal });
    controller.abort();
    await expect(stopped).rejects.toMatchObject({ name: "AbortError" });
    expect(clock.waits).toEqual([]);
    await expect(uploadKept(server.call, upload)).rejects.toMatchObject({ code: "TOO_MANY_TRIES" });
    await expect(uploadKept(server.call, upload)).rejects.toMatchObject({ code: "TOO_MANY_TRIES" });
    expect(clock.waits.map(({ ms }) => ms)).toEqual([5000]);
    server.state.gate = () => undefined;
    clock.waits[0]!.run();
    await vi.waitFor(() => expect(states).toEqual(["", "done"]));
    expect(await server.stored(sha256Hex(photo))).toEqual(photo);
    going.stop();
    // A loop that stopped gets no word of a later upload
    clock.waits.length = 0;
    server.state.gate = () => Promise.reject(new Error("the server starts again"));
    await expect(uploadKept(server.call, { ...upload, name: "after" })).rejects.toMatchObject({ code: "TOO_MANY_TRIES" });
    expect(clock.waits).toEqual([]);
  });

  it("gives the error of a journal that does not open", async () => {
    const onError = vi.fn();
    const journal = { ...memoryUploadJournal(), list: () => Promise.reject(new Error("no IndexedDB")) };
    const clock = handClock();
    const going = keepUploadsGoing(host().call, { journal, onError, clock, againMs: 5000 });
    await vi.waitFor(() => expect(onError).toHaveBeenCalledOnce());
    // The journal can open at a later time, so the loop goes on
    expect(clock.waits.map(({ ms }) => ms)).toEqual([5000]);
    clock.waits[0]!.run();
    await vi.waitFor(() => expect(onError).toHaveBeenCalledTimes(2));
    going.stop();
    expect(clock.waits).toEqual([]);
  });
});
