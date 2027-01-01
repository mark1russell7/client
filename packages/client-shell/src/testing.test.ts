/** The fake shell refuses what the real shell refuses, and it reads nothing of the host. */

import { describe, expect, it } from "vitest";
import { Client, createRegistry, LocalTransport } from "@procedures/client";
import { fakeShell, type FakeShellOptions } from "./testing.js";

const RUN = ["shell", "run"];

describe("the client of the fake shell", () => {
  it("refuses an input that the schema of shell.run or shell.stream refuses, and records no call", async () => {
    const shell = fakeShell();
    await expect(shell.client.call(RUN, { command: "git", args: [1] })).rejects.toThrow();
    await expect(shell.client.call(RUN, { command: "git", timeout: -1 })).rejects.toThrow();
    expect(() => shell.client.stream?.(["shell", "stream"], { args: [] })).toThrow();
    expect([shell.calls, shell.streams]).toEqual([[], []]);
  });

  it("records the input as the caller gave it, with an empty list for no arguments", async () => {
    const shell = fakeShell();
    await shell.client.call(RUN, { command: "git", cwd: "/repo" });
    expect(shell.calls).toEqual([{ command: "git", cwd: "/repo", args: [] }]);
  });
});

describe("shell.which of the fake shell", () => {
  const which = (command: string, options?: FakeShellOptions): Promise<unknown> =>
    new Client(new LocalTransport({ registry: createRegistry(fakeShell({}, options).module) })).call({ service: "shell", operation: "which" }, { command });

  it("gives the scripted answers", async () => {
    expect(await which("git", { which: { git: "/bin/git" } })).toEqual({ path: "/bin/git", found: true });
    expect(await which("toString", { which: { git: "/bin/git" } })).toEqual({ path: null, found: false });
  });

  it("refuses a call with no script, and does not read the host", async () => {
    await expect(which("node")).rejects.toThrow("needs its answers in the option");
  });
});
