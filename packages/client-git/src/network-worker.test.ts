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
async function work(runCommand: (command: string, options: { signal: AbortSignal }) => Promise<CommandResult>, stop = false) {
  const done = new SharedArrayBuffer(4);
  const messages: CommandResult[] = [];
  let closes = 0;
  const port = { once: (_event: "message", listener: () => void) => void (stop && setTimeout(listener)), postMessage: (message: CommandResult) => messages.push(message), close: () => (closes += 1) };
  vi.doMock("node:worker_threads", () => ({ workerData: { command: { args: ["fetch"] }, done, port } }));
  vi.doMock("@procedures/shell/command", () => ({ runCommand }));
  await import("./network-worker.js");
  await vi.waitFor(() => expect(Atomics.load(new Int32Array(done), 0)).toBe(1));
  return { messages, closes };
}

describe("the worker of a blocking network call", () => {
  it("posts the result of git, closes its port and sets the flag of the blocked thread", async () => {
    const result: CommandResult = { exitCode: 0, stdout: "ok", stderr: "", success: true, duration: 1 };
    expect(await work(async () => result)).toEqual({ messages: [result], closes: 1 });
  });

  it("stops git at a message of the blocked thread, and then posts the result", async () => {
    const aborted: CommandResult = { exitCode: 1, stdout: "", stderr: "", success: false, duration: 1, aborted: true };
    const run = (_command: string, { signal }: { signal: AbortSignal }) => new Promise<CommandResult>((resolve) => signal.addEventListener("abort", () => resolve(aborted)));
    expect(await work(run, true)).toEqual({ messages: [aborted], closes: 1 });
  });

  it("posts a result also when the start throws, so the blocked thread always wakes", async () => {
    const error = await work(() => Promise.reject(new Error("spawn git ENOENT")));
    expect(error).toEqual({ messages: [{ exitCode: 1, stdout: "", stderr: "", success: false, duration: 0, error: "spawn git ENOENT" }], closes: 1 });
    vi.resetModules();
    expect((await work(() => Promise.reject("no start"))).messages[0]?.error).toBe("no start");
  });
});
