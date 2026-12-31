/** A script that a stop could not end: the error of `node.run` names the stop, not a failed start. */

import { runCommand, type CommandResult } from "@procedures/shell/command";
import { describe, expect, it, vi } from "vitest";
import { nodeRun } from "./procedures/node/run.js";

vi.mock("@procedures/shell/command", async (original) => ({ ...(await original<typeof import("@procedures/shell/command")>()), runCommand: vi.fn() }));

const ended = (end: Partial<CommandResult>): void => {
  vi.mocked(runCommand).mockResolvedValueOnce({ exitCode: 1, stdout: "", stderr: "", success: false, duration: 1, ...end });
};
const noEnd = { error: "the process 7 did not end after SIGKILL", errorCode: "ERR_NO_END" };

describe("node.run for a script that did not end after SIGKILL", () => {
  it("names the time limit", async () => {
    ended({ timedOut: true, ...noEnd });
    await expect(nodeRun({ script: "a.js", timeout: 50 })).rejects.toThrow("Process timed out after 50ms");
  });

  it("names the abort", async () => {
    ended({ aborted: true, ...noEnd });
    await expect(nodeRun({ script: "a.js" })).rejects.toThrow("node.run was aborted");
  });

  it("still names a failed start", async () => {
    ended({ error: "spawn node ENOENT", errorCode: "ENOENT" });
    await expect(nodeRun({ script: "a.js" })).rejects.toThrow("node did not start: spawn node ENOENT");
  });
});
