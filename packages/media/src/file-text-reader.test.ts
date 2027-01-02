/** The worker of the texts: one file at a time, with a limit of time, and a new worker after a stop. */

import { Worker } from "node:worker_threads";
import { writeZipEntries } from "@mark1russell7/files/archive";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fileTextReader } from "./file-text-reader.js";
import type { FileText } from "./media-text.js";

const utf8 = (text: string): Uint8Array => new TextEncoder().encode(text);
const ready = (text: string): FileText => ({ state: "ready", text, cut: false });

describe("the worker of the texts", () => {
  it("reads files one after the other in its worker, with the limit of the characters", async () => {
    const read = fileTextReader({ maxChars: 4 });
    expect(await Promise.all([read("a.txt", utf8("one")), read("b.txt", utf8("three"))])).toEqual([ready("one"), { state: "ready", text: "thre", cut: true }]);
  });

  it("gives failed to a file over the time limit, and goes on with a new worker", async () => {
    // A limit of 0 ms ends before a new worker can answer
    const late = fileTextReader({ limitMs: 0 });
    expect(await late("a.txt", utf8("one"))).toMatchObject({ state: "failed", why: expect.stringContaining("took more than") });
    expect(await late("b.txt", utf8("two"))).toMatchObject({ state: "failed" });
  });

  it("stops the worker of a slow file at the time limit, and reads the next file", async () => {
    const terminate = vi.spyOn(Worker.prototype, "terminate");
    const tags = Buffer.alloc(60 * 1024 * 1024, "<a>");
    const slow = writeZipEntries(["document", "header1"].map((name) => ({ name: `word/${name}.xml`, bytes: tags })));
    const read = fileTextReader({ limitMs: 500 });
    expect(await read("slow.docx", slow)).toEqual({ state: "failed", why: "the read of the text took more than 0.5 seconds" });
    expect(terminate).toHaveBeenCalledTimes(1);
    // The start of a new worker is in the limit too. A computer with much load needs more than one try.
    await vi.waitFor(async () => expect(await read("b.txt", utf8("two"))).toEqual(ready("two")), { timeout: 20_000 });
    terminate.mockRestore();
  }, 30_000);

  it("stops the worker of a file that needs more heap than the limit, and reads the next file", async () => {
    // Each short text is an object of the heap: about 4 million objects
    const words = writeZipEntries([{ name: "word/document.xml", bytes: Buffer.alloc(60 * 1024 * 1024, "<w:t>ab</w:t>") }]);
    const read = fileTextReader({ memoryMb: 16, maxChars: 50_000_000 });
    expect(await read("words.docx", words)).toMatchObject({ state: "failed", why: expect.stringContaining("memory") });
    expect(await read("b.txt", utf8("two"))).toEqual(ready("two"));
  }, 30_000);

  it("gives failed to bytes that do not go to the worker, and reads the next files", async () => {
    const read = fileTextReader();
    const moved = utf8("one");
    structuredClone(moved, { transfer: [moved.buffer as ArrayBuffer] });
    const results = await Promise.all([read("a.txt", moved), read("b.txt", utf8("two")), read("c.txt", utf8("three"))]);
    expect(results).toEqual([{ state: "failed", why: expect.stringContaining("the reader stopped") }, ready("two"), ready("three")]);
  });

  it("refuses a file when too many files or bytes wait, and takes files again after that", async () => {
    const full = { state: "failed", why: "the reader has too many files: try again later" };
    const read = fileTextReader({ maxWaiting: 1 });
    expect(await Promise.all(["one", "two", "three"].map((text) => read("a.txt", utf8(text))))).toEqual([ready("one"), ready("two"), full]);
    expect(await Promise.all(["four", "five"].map((text) => read("a.txt", utf8(text))))).toEqual([ready("four"), ready("five")]);
    const small = fileTextReader({ maxWaitingBytes: 8 });
    // The first file does not wait, so the limit does not count it
    expect(await Promise.all(["the first file", "12345", "1234", "123"].map((text) => small("a.txt", utf8(text))))).toEqual([ready("the first file"), ready("12345"), full, ready("123")]);
  });

  it("ends the worker after the idle time, and starts a new one for the next file", async () => {
    const read = fileTextReader({ idleMs: 0 });
    expect(await read("a.txt", utf8("one"))).toEqual(ready("one"));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(await read("b.txt", utf8("two"))).toEqual(ready("two"));
  });
});

describe("a worker that stops", () => {
  afterEach(() => {
    vi.doUnmock("node:worker_threads");
    vi.resetModules();
  });

  it("gives failed to the file of the worker that stopped, and reads the next file", async () => {
    type Listener = (value: unknown) => void;
    let started = 0;
    class FakeWorker {
      readonly listeners = new Map<string, Set<Listener>>();
      readonly turn = (started += 1);
      on(name: string, listener: Listener): void {
        this.listeners.set(name, (this.listeners.get(name) ?? new Set()).add(listener));
      }
      off(name: string, listener: Listener): void {
        this.listeners.get(name)?.delete(listener);
      }
      unref(): void {}
      async terminate(): Promise<number> {
        return 0;
      }
      postMessage(job: { readonly id: number }): void {
        const [name, value] = this.turn === 1 ? ["error", new Error("out of memory")] : this.turn === 2 ? ["exit", 1] : ["message", { id: job.id, result: ready("next") }];
        queueMicrotask(() => [...(this.listeners.get(name as string) ?? [])].forEach((listener) => listener(value)));
      }
    }
    vi.doMock("node:worker_threads", () => ({ Worker: FakeWorker }));
    vi.resetModules();
    const read = (await import("./file-text-reader.js")).fileTextReader();
    expect(await read("a", utf8("a"))).toEqual({ state: "failed", why: "the reader stopped: out of memory" });
    expect(await read("b", utf8("b"))).toEqual({ state: "failed", why: "the reader stopped: the worker ended" });
    expect(await read("c", utf8("c"))).toEqual(ready("next"));
    expect(started).toBe(3);
  });
});

describe("a worker that does not start", () => {
  afterEach(() => {
    vi.doUnmock("node:worker_threads");
    vi.resetModules();
  });

  it("gives failed to the file, and starts a worker for the next file", async () => {
    const real = await vi.importActual<typeof import("node:worker_threads")>("node:worker_threads");
    let started = 0;
    const Starts = function (...args: ConstructorParameters<typeof Worker>): Worker {
      started += 1;
      if (started === 1) throw new Error("no free thread");
      return new real.Worker(...args);
    };
    vi.doMock("node:worker_threads", () => ({ ...real, Worker: Starts }));
    vi.resetModules();
    const read = (await import("./file-text-reader.js")).fileTextReader();
    expect(await Promise.all([read("a.txt", utf8("one")), read("b.txt", utf8("two"))])).toEqual([{ state: "failed", why: "the reader stopped: no free thread" }, ready("two")]);
  });
});

describe("the worker thread", () => {
  afterEach(() => {
    vi.doUnmock("node:worker_threads");
    vi.resetModules();
  });

  it("posts the text of each file with the id of its message", async () => {
    const posted: unknown[] = [];
    let listen: (job: unknown) => void = () => undefined;
    vi.doMock("node:worker_threads", () => ({ workerData: { maxChars: 2 }, parentPort: { on: (_name: string, listener: (job: unknown) => void) => (listen = listener), postMessage: (value: unknown) => posted.push(value) } }));
    vi.resetModules();
    await import("./file-text-worker.js");
    listen({ id: 7, name: "a.txt", bytes: utf8("abc") });
    await vi.waitFor(() => expect(posted).toEqual([{ id: 7, result: { state: "ready", text: "ab", cut: true } }]));
  });
});
