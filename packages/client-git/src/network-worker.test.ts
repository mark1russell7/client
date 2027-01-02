/**
 * The worker of the blocking network call (`network-worker.ts`), started in the thread of the test with a fake runner. The tests
 * of `network.test.ts` start it in a real worker thread.
 */

import type { CommandResult } from "@procedures/shell/command";
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.doUnmock("node:worker_threads");
  vi.doUnmock("@procedures/shell/command");
  vi.resetModules();
});

/** This function starts the worker with a fake runner, and gives its messages, its flag and the closes of its port. */
async function work(runCommand: () => Promise<CommandResult>, first = 0) {
  const done = new SharedArrayBuffer(4);
  Atomics.store(new Int32Array(done), 0, first);
  const messages: CommandResult[] = [];
  let closes = 0;
  const port = { postMessage: (message: CommandResult) => messages.push(message), close: () => (closes += 1) };
  vi.doMock("node:worker_threads", () => ({ workerData: { command: { args: ["fetch"] }, done, port } }));
  vi.doMock("@procedures/shell/command", () => ({ runCommand }));
  await import("./network-worker.js");
  await vi.waitFor(() => expect(Atomics.load(new Int32Array(done), 0)).toBe(first === 0 ? 1 : first));
  return { messages, closes };
}

describe("the worker of a blocking network call", () => {
  it("posts the result of git, closes its port and sets the flag of the blocked thread", async () => {
    const result: CommandResult = { exitCode: 0, stdout: "ok", stderr: "", success: true, duration: 1 };
    expect(await work(async () => result)).toEqual({ messages: [result], closes: 1 });
  });

  it("starts no git when the blocked thread waits no more", async () => {
    let starts = 0;
    const late = await work(async () => ({ exitCode: starts++, stdout: "", stderr: "", success: true, duration: 1 }), 3);
    expect([starts, late.messages]).toEqual([0, []]);
  });

  it("posts a result also when the start throws, so the blocked thread always wakes", async () => {
    const error = await work(() => Promise.reject(new Error("spawn git ENOENT")));
    expect(error).toEqual({ messages: [{ exitCode: 1, stdout: "", stderr: "", success: false, duration: 0, error: "spawn git ENOENT" }], closes: 1 });
    vi.resetModules();
    expect((await work(() => Promise.reject("no start"))).messages[0]?.error).toBe("no start");
  });
});
