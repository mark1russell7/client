/** `ps.list` with the fake shell of `@procedures/shell/testing`: no program starts. */

import { describe, expect, it } from "vitest";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { fakeShell, type FakeShell } from "@procedures/shell/testing";
import { createPsModule } from "./module.js";

const module = createPsModule({ executable: "/usr/bin/ps", platform: "linux" });

const COLUMNS = "   42     1    42  1000 Sl   2048    01:00 node\n   43    42    42  1000 S     100    00:05 sh\n";
// test-ports: the command line of a recorded process, and no server binds it
const COMMANDS = "   42 node server.js --port 80\n";

async function list(shell: FakeShell, input: unknown, chosen = module): Promise<unknown> {
  return outputValue(await invokePath(["ps", "list"], input, { registry: createRegistry(shell.module, chosen) }));
}

describe("ps.list", () => {
  it("starts the two runs with fixed argument lists and joins them by the process id", async () => {
    const shell = fakeShell([{ stdout: COLUMNS }, { stdout: COMMANDS }]);
    const output = await list(shell, {});
    expect(shell.calls.map((call) => [call.command, call.args.join(" "), call.env])).toEqual([
      ["/usr/bin/ps", "-ww -o pid= -o ppid= -o pgid= -o uid= -o stat= -o rss= -o etime= -o comm= -A", { LC_ALL: "C" }],
      ["/usr/bin/ps", "-ww -o pid= -o args= -A", { LC_ALL: "C" }],
    ]);
    // test-ports: the command line of a recorded process, and no server binds it
    expect(output).toMatchObject({ processes: [{ pid: 42, name: "node", commandLine: "node server.js --port 80" }, { pid: 43, ppid: 42 }] });
    expect(output).not.toHaveProperty(["processes", 1, "commandLine"]);
  });

  it("selects the ids with -p, and leaves out the command run on request", async () => {
    const shell = fakeShell({ stdout: COLUMNS });
    await list(shell, { pids: [42, 43], commandLine: false });
    expect(shell.calls).toHaveLength(1);
    expect(shell.args().slice(-2)).toEqual(["-p", "42,43"]);
  });

  it("gives no row for ids with no process, and an error for another failure", async () => {
    expect(await list(fakeShell({ exitCode: 1 }), { pids: [99] })).toEqual({ processes: [] });
    await expect(list(fakeShell({ exitCode: 1, stderr: "error: unknown option" }), { pids: [99] })).rejects.toThrow("ps failed (exit 1)");
    await expect(list(fakeShell({ exitCode: 1 }), {})).rejects.toThrow("ps failed (exit 1)");
  });

  it("reads no answer from a ps that a time limit or a signal stopped", async () => {
    // The exit code of a stopped ps is 1 with no output: the form of the answer "no process with these ids"
    const late = fakeShell({ timedOut: true, timeLimitMs: 50, signal: "SIGTERM" });
    await expect(list(late, { pids: [99] })).rejects.toMatchObject({ message: "ps failed (the time limit of 50 ms stopped it):", end: { timedOut: true } });
    await expect(list(fakeShell({ signal: "SIGKILL" }), { pids: [99] })).rejects.toThrow("the signal SIGKILL ended it");
    await expect(list(fakeShell({ exitCode: 0, stdout: COLUMNS, timedOut: true, signal: "SIGTERM" }), { pids: [42] })).rejects.toThrow("the time limit stopped it");
  });

  it("refuses a program of the input, a bad id and Windows", async () => {
    const shell = fakeShell();
    await expect(list(shell, { executable: "/tmp/ps" })).rejects.toThrow("from the host");
    await expect(list(shell, { pids: [0] })).rejects.toThrow();
    await expect(list(shell, {}, createPsModule({ platform: "win32" }))).rejects.toThrow("powershell.processes");
    expect(shell.calls).toEqual([]);
  });
});
