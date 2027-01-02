/** The worker of the texts: one file at a time, with a limit of time, and a new worker after a stop. */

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

  it("ends the worker after the idle time, and starts a new one for the next file", async () => {
    const read = fileTextReader({ idleMs: 0 });
    expect(await read("a.txt", utf8("one"))).toEqual(ready("one"));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(await read("b.txt", utf8("two"))).toEqual(ready("two"));
  });
});

it.each([
  ["limitMs", [-1, Number.NaN, Infinity, 2 ** 31]],
  ["idleMs", [-1, Number.NaN, Infinity, 2 ** 31]],
  ["memoryMb", [0, -1, Number.NaN, Infinity]],
] as const)("refuses a wrong %s before it starts a worker", (name, values) => {
  for (const value of values) expect(() => fileTextReader({ [name]: value })).toThrow(new RegExp(`${name} is a number`));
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
