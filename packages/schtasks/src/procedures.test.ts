/**
 * The procedures of `@procedures/schtasks` with the fake shell of `@procedures/shell/testing`: no
 * program starts. The tests hold the argv of each procedure and the program of the host. They
 * also hold the answer of a query for a task that does not exist and the errors of a failed
 * command. Last, they hold the refusals of an input before a process starts.
 */

import { beforeEach, describe, expect, it } from "vitest";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRegistry, invokePath, outputValue, type ProcedureModule, type ProcedurePath } from "@procedures/client";
import { confineToRoot, rootDecisionOf } from "@procedures/fs/module";
import { fakeShell, type FakeShell, type FakeShellResults } from "@procedures/shell/testing";
import { createSchtasksModule, schtasksModule } from "./module.js";
import { schtasksExecutable, type QueryTasksOutput, type TaskCommandOutput } from "./procedures.js";

let shell: FakeShell;

/** This function gives the fake shell of a test. */
function useShell(results: FakeShellResults = { stdout: "SUCCESS: done.\r\n" }): FakeShell {
  shell = fakeShell(results);
  return shell;
}

/** This function calls a procedure of the module through a registry with the fake shell. */
async function call<T>(path: ProcedurePath, input: unknown, module: ProcedureModule = schtasksModule): Promise<T> {
  return outputValue(await invokePath<T>(path, input, { registry: createRegistry(shell.module, module) }));
}

const VERBOSE = readFileSync(new URL("../test/fixtures/query-verbose.csv", import.meta.url), "utf8").replaceAll("\n", "\r\n");

beforeEach(() => {
  useShell();
});

describe("the argv of each procedure", () => {
  it("is the schtasks command, and the output is the message of schtasks", async () => {
    const cases: [ProcedurePath, unknown, string[]][] = [
      [["schtasks", "create"], { name: "\\Tools\\Backup", xmlFile: "C:\\tasks\\backup.xml" }, ["/Create", "/TN", "\\Tools\\Backup", "/XML", "C:\\tasks\\backup.xml", "/F"]],
      [["schtasks", "run"], { name: "Backup" }, ["/Run", "/TN", "Backup"]],
      [["schtasks", "end"], { name: "Backup" }, ["/End", "/TN", "Backup"]],
      [["schtasks", "delete"], { name: "Backup" }, ["/Delete", "/TN", "Backup", "/F"]],
      [["schtasks", "change"], { name: "Backup", enabled: false }, ["/Change", "/TN", "Backup", "/DISABLE"]],
    ];
    for (const [path, input, argv] of cases) {
      const out = await call<TaskCommandOutput>(path, input);
      expect(out).toEqual({ name: (input as { name: string }).name, message: "SUCCESS: done." });
      expect(shell.args(shell.calls.length - 1)).toEqual(argv);
    }
    expect(shell.calls.map((input) => input.timeout)).toEqual(cases.map(() => 30_000));
  });

  it("keeps a task of the same name when replace is false, and passes the time limit", async () => {
    await call(["schtasks", "create"], { name: "Backup", xmlFile: "C:\\tasks\\backup.xml", replace: false, timeout: 5000 });
    expect(shell.args()).toEqual(["/Create", "/TN", "Backup", "/XML", "C:\\tasks\\backup.xml"]);
    expect(shell.calls[0]?.timeout).toBe(5000);
  });

  it("starts the program of the host: the option, else schtasks.exe of the System32 folder on Windows", async () => {
    await call(["schtasks", "run"], { name: "Backup" }, createSchtasksModule({ executable: "D:\\Windows\\System32\\schtasks.exe" }));
    expect(shell.calls[0]?.command).toBe("D:\\Windows\\System32\\schtasks.exe");
    await call(["schtasks", "run"], { name: "Backup" });
    expect(shell.calls[1]?.command).toBe(schtasksExecutable());
    if (process.platform === "win32") expect(schtasksExecutable()).toMatch(/\\System32\\schtasks\.exe$/i);
    else expect(schtasksExecutable()).toBe("schtasks");
  });
});

describe("schtasks.query", () => {
  it("gives the tasks of the verbose CSV", async () => {
    useShell({ stdout: VERBOSE });
    const out = await call<QueryTasksOutput>(["schtasks", "query"], { name: "\\Microsoft\\Windows\\Defrag\\ScheduledDefrag" });
    expect(shell.args()).toEqual(["/Query", "/TN", "\\Microsoft\\Windows\\Defrag\\ScheduledDefrag", "/FO", "CSV", "/V"]);
    expect(out.found).toBe(true);
    expect(out.tasks.map((task) => [task.name, task.status, task.enabled, task.lastResult])).toEqual([["\\Microsoft\\Windows\\Defrag\\ScheduledDefrag", "ready", true, 0]]);
  });

  it("queries a folder or all the tasks, with or without the verbose columns", async () => {
    await call(["schtasks", "query"], { name: "\\Tools\\", verbose: false });
    await call(["schtasks", "query"], {});
    expect([shell.args(0), shell.args(1)]).toEqual([
      ["/Query", "/TN", "\\Tools\\", "/FO", "CSV"],
      ["/Query", "/FO", "CSV", "/V"],
    ]);
  });

  it("gives found false for exit code 1 of a query of one name", async () => {
    useShell({ exitCode: 1, stderr: "ERROR: The system cannot find the file specified.\r\r\n" });
    const out = await call<QueryTasksOutput>(["schtasks", "query"], { name: "\\Tools\\Backup" });
    expect(out).toEqual({ found: false, tasks: [], message: "ERROR: The system cannot find the file specified." });
  });

  it("reads no answer from a query that something stopped", async () => {
    useShell({ timedOut: true, timeLimitMs: 50, signal: "SIGTERM" });
    await expect(call(["schtasks", "query"], { name: "\\Tools\\Backup" })).rejects.toThrow("schtasks /Query failed (the time limit of 50 ms stopped it)");
    useShell({ exitCode: 0, aborted: true, signal: "SIGTERM" });
    await expect(call(["schtasks", "query"], { name: "\\Tools\\Backup" })).rejects.toThrow("schtasks /Query failed (an abort stopped it)");
  });

  it("throws for a failure of a query of all the tasks, and for a program that did not start", async () => {
    useShell({ exitCode: 1, stderr: "ERROR: Access is denied.\r\n" });
    await expect(call(["schtasks", "query"], {})).rejects.toThrow(/schtasks \/Query failed \(exit 1\): ERROR: Access is denied\./);
    useShell({ error: "spawn schtasks ENOENT", errorCode: "ENOENT" });
    await expect(call(["schtasks", "query"], { name: "Backup" })).rejects.toThrow(/schtasks did not start: spawn schtasks ENOENT/);
  });
});

describe("the failures and the refusals", () => {
  it("throw the error of schtasks for a command that failed", async () => {
    useShell({ exitCode: 1, stderr: "ERROR: The system cannot find the file specified.\r\n" });
    await expect(call(["schtasks", "delete"], { name: "Backup" })).rejects.toThrow(/exit 1\): ERROR: The system cannot find the file specified\./);
  });

  it("refuse a value that schtasks can read as a switch, and start no program", async () => {
    for (const [path, input] of [
      [["schtasks", "run"], { name: "/F" }],
      [["schtasks", "delete"], { name: "-x" }],
      [["schtasks", "end"], { name: "a/b" }],
      [["schtasks", "create"], { name: "Backup", xmlFile: "/XML" }],
      [["schtasks", "create"], { name: "Backup", xmlFile: "backup.xml" }],
      [["schtasks", "query"], { name: "/V" }],
      [["schtasks", "run"], { name: "Backup", executable: "C:\\other.exe" }],
    ] as [ProcedurePath, unknown][]) {
      await expect(call(path, input), JSON.stringify(input)).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    }
    expect(shell.calls).toEqual([]);
  });

  it("each call shell.run and read Task Scheduler", () => {
    expect(schtasksModule.procedures.map((procedure) => procedure.path.join("."))).toEqual(["schtasks.create", "schtasks.run", "schtasks.end", "schtasks.delete", "schtasks.change", "schtasks.query"]);
    for (const procedure of schtasksModule.procedures) {
      const metadata = procedure.metadata as { calls?: readonly string[]; effects?: { reads?: readonly string[]; writes?: readonly string[] } };
      expect(metadata.calls, procedure.path.join(".")).toEqual(["shell.run"]);
      expect(metadata.effects?.reads).toContain("schtasks");
      expect(metadata.effects?.writes).toBeDefined();
    }
  });
});

describe("the procedures under the root of a host", () => {
  it("are all refused: a task runs a program as a user of the host, outside each root", async () => {
    expect([...new Set(schtasksModule.procedures.map((procedure) => rootDecisionOf(procedure).kind))]).toEqual(["refused"]);
    const registry = createRegistry(shell.module, schtasksModule);
    const root = mkdtempSync(join(tmpdir(), "schtasks-root-"));
    try {
      confineToRoot(registry, root);
      for (const [key, input] of [
        ["schtasks.create", { name: "Backup", xmlFile: "C:\\tasks\\backup.xml" }],
        ["schtasks.run", { name: "Backup" }],
        ["schtasks.query", {}],
      ] as const) {
        await expect(invokePath(key.split("."), input, { registry }), key).rejects.toMatchObject({ code: "FORBIDDEN", reason: "outside-root" });
      }
      expect(shell.calls).toEqual([]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
