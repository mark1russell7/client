/**
 * The procedures of `@procedures/powershell` with the fake shell of `@procedures/shell/testing`: no
 * program starts. The tests hold the fixed argument list and the environment of each procedure,
 * the program of each edition, and the search on a made-up host. They also hold the errors of a
 * failed script, the answer found false, and the refusals of an input before a process starts.
 */

import { beforeEach, describe, expect, it } from "vitest";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRegistry, invokePath, outputValue, type ProcedureModule, type ProcedurePath } from "@procedures/client";
import { confineToRoot, rootDecisionOf } from "@procedures/fs/module";
import { fakeShell, type FakeShell, type FakeShellResult, type FakeShellResults } from "@procedures/shell/testing";
import { createPowershellModule, powershellModule } from "./module.js";
import type { InvokeOutput, ProcessesOutput, VersionOutput } from "./procedures.js";
import { DEPTH_VARIABLE, MAX_DEPTH, MAX_VALUE_LENGTH, PARAMS_VARIABLE, PROCESSES_SCRIPT, SCRIPT_VARIABLE, VERSION_SCRIPT, WRAPPER_ARGS } from "./script.js";

/** The programs of the two editions in the tests. The paths do not have to exist. */
const DESKTOP = "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe";
const CORE = "/opt/microsoft/powershell/7/pwsh";
const module = createPowershellModule({ edition: "core", executables: { desktop: DESKTOP, core: CORE } });

const RUNS = JSON.parse(readFileSync(new URL("../test/fixtures/runs.json", import.meta.url), "utf8")) as Record<string, FakeShellResult>;

let shell: FakeShell;

/** The result of a run of the wrapper with these values and messages */
const ok = (values: unknown[], messages: unknown[] = []): FakeShellResult => ({ stdout: `${JSON.stringify({ ok: true, values, messages })}\r\n` });

/** This function gives the fake shell of a test. */
function useShell(results: FakeShellResults = ok([])): FakeShell {
  shell = fakeShell(results);
  return shell;
}

/** This function calls a procedure of a module through a registry with the fake shell. */
async function call<T>(path: ProcedurePath, input: unknown, from: ProcedureModule = module): Promise<T> {
  return outputValue(await invokePath<T>(path, input, { registry: createRegistry(shell.module, from) }));
}

/** The environment of a `shell.run` call */
const envOf = (index = 0): Record<string, string> | undefined => shell.calls[index]?.env;

beforeEach(() => {
  useShell();
});

describe("the command line and the environment of each procedure", () => {
  it("is the fixed argument list for each procedure, with the script and its parameters in the environment", async () => {
    useShell(ok([42], [{ stream: "warning", text: "w1" }]));
    const out = await call<InvokeOutput>(["powershell", "invoke"], { script: "$params.n * 2", params: { n: 21 } });
    expect(out).toEqual({ values: [42], messages: [{ stream: "warning", text: "w1" }] });
    expect(shell.calls[0]).toMatchObject({ command: CORE, args: [...WRAPPER_ARGS], timeout: 30_000 });
    expect(shell.calls[0]?.cwd).toBeUndefined();
    expect(envOf()).toEqual({ [SCRIPT_VARIABLE]: "$params.n * 2", [PARAMS_VARIABLE]: '{"n":21}', [DEPTH_VARIABLE]: "4" });
  });

  it("runs the fixed scripts of processes and version, with the depth 2", async () => {
    useShell([ok([]), ok([]), ok([{ version: "7.5.4", edition: "Core", os: "Ubuntu 24.04.3 LTS", platform: "Unix" }])]);
    expect(await call<ProcessesOutput>(["powershell", "processes"], { pid: 4 })).toEqual({ processes: [] });
    expect(await call<ProcessesOutput>(["powershell", "processes"], {})).toEqual({ processes: [] });
    expect(await call<VersionOutput>(["powershell", "version"], {})).toEqual({ found: true, version: "7.5.4", edition: "core", os: "Ubuntu 24.04.3 LTS", platform: "Unix" });
    expect(shell.calls.map((input) => input.args)).toEqual([0, 1, 2].map(() => [...WRAPPER_ARGS]));
    expect([envOf(0), envOf(1), envOf(2)]).toEqual([
      { [SCRIPT_VARIABLE]: PROCESSES_SCRIPT, [PARAMS_VARIABLE]: '{"pid":4}', [DEPTH_VARIABLE]: "2" },
      { [SCRIPT_VARIABLE]: PROCESSES_SCRIPT, [PARAMS_VARIABLE]: "{}", [DEPTH_VARIABLE]: "2" },
      { [SCRIPT_VARIABLE]: VERSION_SCRIPT, [PARAMS_VARIABLE]: "{}", [DEPTH_VARIABLE]: "2" },
    ]);
  });

  it("passes the time limit and the depth of the input", async () => {
    await call(["powershell", "invoke"], { script: "Get-Date", depth: 10, timeout: 5000 });
    expect(shell.calls[0]?.timeout).toBe(5000);
    expect(envOf()?.[DEPTH_VARIABLE]).toBe("10");
  });
});

describe("the program of each call", () => {
  it("is the program of the edition: the input, then the option, then the default of the host", async () => {
    await call(["powershell", "invoke"], { script: "1", edition: "desktop" });
    await call(["powershell", "invoke"], { script: "1" });
    await call(["powershell", "version"], { edition: "desktop" }).catch(() => undefined);
    expect(shell.calls.map((input) => input.command)).toEqual([DESKTOP, CORE, DESKTOP]);
  });

  it("is the result of the search on the host: System32 on Windows, the install folder of pwsh on Linux", async () => {
    const windows = createPowershellModule({ platform: "win32", env: { SystemRoot: "D:\\Windows" }, exists: (path) => path === "D:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe" });
    await call(["powershell", "invoke"], { script: "1" }, windows);
    const linux = createPowershellModule({ platform: "linux", env: { PATH: "/usr/local/bin:/usr/bin" }, exists: (path) => path === "/usr/bin/pwsh" || path === "/usr/local/bin/pwsh" });
    await call(["powershell", "invoke"], { script: "1" }, linux);
    expect(shell.calls.map((input) => input.command)).toEqual(["D:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe", "/usr/bin/pwsh"]);
  });

  it("is missing on a host with no program: invoke fails before a run, and version gives found false", async () => {
    const empty = createPowershellModule({ platform: "linux", env: { PATH: "/usr/bin" }, exists: () => false });
    await expect(call(["powershell", "invoke"], { script: "1" }, empty)).rejects.toMatchObject({ code: "PROGRAM_MISSING", tool: "pwsh", searched: ["/usr/bin/pwsh", "/opt/microsoft/powershell/7/pwsh", "/snap/bin/pwsh", "/usr/bin/pwsh"] });
    await expect(call(["powershell", "processes"], {}, empty)).rejects.toMatchObject({ code: "PROGRAM_MISSING" });
    expect(await call<VersionOutput>(["powershell", "version"], {}, empty)).toEqual({ found: false });
    expect(await call<VersionOutput>(["powershell", "version"], { edition: "desktop" }, empty)).toEqual({ found: false });
    expect(shell.calls).toEqual([]);
  });

  it("is the default module without options", () => {
    expect(createPowershellModule()).toBe(powershellModule);
    expect(createPowershellModule({ edition: undefined })).toBe(powershellModule);
    expect(createPowershellModule({ edition: "core" })).not.toBe(powershellModule);
  });
});

describe("the output of a run", () => {
  it("gives the process rows of powershell.processes", async () => {
    useShell(RUNS["processes"]);
    const out = await call<ProcessesOutput>(["powershell", "processes"], {});
    expect(out.processes.map((row) => [row.pid, row.ppid, row.name, row.path ?? null])).toEqual([
      [0, 0, "System Idle Process", null],
      [4, 0, "System", null],
      [7752, 3820, "node.exe", "C:\\Program Files\\nodejs\\node.exe"],
    ]);
  });

  it("gives the version of Windows PowerShell with no OS and platform", async () => {
    useShell(RUNS["versionDesktop"]);
    expect(await call<VersionOutput>(["powershell", "version"], { edition: "desktop" })).toEqual({ found: true, version: "5.1.26100.9818", edition: "desktop" });
  });

  it("gives the console text and the standard error as messages", async () => {
    useShell({ stdout: `raw line\r\n${JSON.stringify({ ok: true, values: [7], messages: [] })}\r\n`, stderr: "raw error\r\n" });
    expect(await call<InvokeOutput>(["powershell", "invoke"], { script: "7" })).toEqual({
      values: [7],
      messages: [
        { stream: "console", text: "raw line" },
        { stream: "stderr", text: "raw error" },
      ],
    });
  });
});

describe("the failures", () => {
  it("throw the error record of a failed script, with its phase, line and messages", async () => {
    useShell(RUNS["parseError"]);
    await expect(call(["powershell", "invoke"], { script: "1\n2 + (" })).rejects.toMatchObject({ code: "POWERSHELL_SCRIPT", exitCode: 1, record: { phase: "parse", line: 2, column: 6 } });
    useShell(RUNS["errorAfterMessages"]);
    await expect(call(["powershell", "invoke"], { script: "Write-Debug 'd1' -Debug" })).rejects.toMatchObject({ code: "POWERSHELL_SCRIPT", record: { phase: "run" }, messages: [{ stream: "warning" }, { stream: "information" }, { stream: "debug" }] });
    useShell(RUNS["exit"]);
    await expect(call(["powershell", "invoke"], { script: "exit 3" })).rejects.toMatchObject({ code: "POWERSHELL_SCRIPT", exitCode: 3, record: { phase: "exit" } });
  });

  it("throw the script error of processes on a host with no Win32_Process", async () => {
    const message = "The command Get-CimInstance is not on this host. The class Win32_Process is only on Windows.";
    useShell({ exitCode: 1, stdout: `${JSON.stringify({ ok: false, error: { phase: "run", message, type: "System.Management.Automation.RuntimeException", line: 1, column: 83 }, messages: [] })}\n` });
    await expect(call(["powershell", "processes"], {})).rejects.toMatchObject({ code: "POWERSHELL_SCRIPT", record: { phase: "run", message } });
  });

  it("throw an output error for a broken result document", async () => {
    useShell({ stdout: '{"ok":true,"values":[1' });
    await expect(call(["powershell", "invoke"], { script: "1" })).rejects.toMatchObject({ code: "POWERSHELL_OUTPUT" });
    useShell(ok([{ version: "x" }]));
    await expect(call(["powershell", "version"], {})).rejects.toMatchObject({ code: "POWERSHELL_OUTPUT" });
  });

  it("throw PROGRAM_MISSING for a program that is gone at the start, and version gives found false", async () => {
    useShell({ error: `spawn ${CORE} ENOENT`, errorCode: "ENOENT" });
    await expect(call(["powershell", "invoke"], { script: "1" })).rejects.toMatchObject({ code: "PROGRAM_MISSING", tool: "pwsh", searched: [CORE] });
    expect(await call<VersionOutput>(["powershell", "version"], {})).toEqual({ found: false });
    useShell({ error: `spawn ${CORE} EACCES`, errorCode: "EACCES" });
    await expect(call(["powershell", "invoke"], { script: "1" })).rejects.toThrow(`pwsh did not start: spawn ${CORE} EACCES`);
    await expect(call(["powershell", "version"], {})).rejects.toThrow(/did not start/);
  });
});

describe("a PowerShell that something stopped", () => {
  it("gives the cause of the stop, and not the values of the script", async () => {
    useShell({ ...ok([42]), exitCode: 0, timedOut: true, timeLimitMs: 50, signal: "SIGTERM" });
    await expect(call(["powershell", "invoke"], { script: "42" })).rejects.toThrow("pwsh invoke failed (the time limit of 50 ms stopped it)");
  });
});

describe("the refusals of an input", () => {
  it("refuse a program, an empty or long script, long parameters, a bad depth, a bad pid and an unknown edition, and start no program", async () => {
    for (const [path, input] of [
      [["powershell", "invoke"], { script: "1", executable: "C:\\other.exe" }],
      [["powershell", "processes"], { executable: "/bin/sh" }],
      [["powershell", "version"], { executable: "/bin/sh" }],
      [["powershell", "invoke"], { script: "" }],
      [["powershell", "invoke"], { script: "x".repeat(MAX_VALUE_LENGTH + 1) }],
      [["powershell", "invoke"], { script: "1", params: { text: "x".repeat(MAX_VALUE_LENGTH) } }],
      [["powershell", "invoke"], { script: "1", params: ["a"] }],
      [["powershell", "invoke"], { script: "1", depth: 0 }],
      [["powershell", "invoke"], { script: "1", depth: MAX_DEPTH + 1 }],
      [["powershell", "invoke"], { script: "1", timeout: 0 }],
      [["powershell", "processes"], { pid: -1 }],
      [["powershell", "processes"], { pid: 1.5 }],
      [["powershell", "processes"], { pid: 2 ** 32 }],
      [["powershell", "version"], { edition: "ise" }],
    ] as [ProcedurePath, unknown][]) {
      await expect(call(path, input), JSON.stringify(input).slice(0, 80)).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    }
    expect(shell.calls).toEqual([]);
  });

  it("take the largest values at their limits", async () => {
    await call(["powershell", "invoke"], { script: "x".repeat(MAX_VALUE_LENGTH), depth: MAX_DEPTH });
    await call(["powershell", "processes"], { pid: 2 ** 32 - 1 });
    expect(envOf(0)?.[SCRIPT_VARIABLE]).toHaveLength(MAX_VALUE_LENGTH);
    expect(envOf(0)?.[DEPTH_VARIABLE]).toBe(String(MAX_DEPTH));
    expect(envOf(1)?.[PARAMS_VARIABLE]).toBe('{"pid":4294967295}');
  });
});

describe("the metadata", () => {
  it("names the nested call shell.run and the effects on the processes of the host", () => {
    expect(powershellModule.procedures.map((procedure) => procedure.path.join("."))).toEqual(["powershell.invoke", "powershell.processes", "powershell.version"]);
    const effects = powershellModule.procedures.map((procedure) => {
      const metadata = procedure.metadata as { calls?: readonly string[]; output?: string; effects?: { reads?: readonly string[]; writes?: readonly string[]; idempotent?: boolean } };
      expect(metadata.calls, procedure.path.join(".")).toEqual(["shell.run"]);
      expect(metadata.output).toBe("json");
      return [metadata.effects?.writes, metadata.effects?.idempotent === true];
    });
    expect(effects).toEqual([
      [["process"], false],
      [[], true],
      [[], true],
    ]);
  });
});

describe("the procedures under the root of a host", () => {
  it("are all refused: a script reads and changes the whole host, outside each root", async () => {
    expect([...new Set(powershellModule.procedures.map((procedure) => rootDecisionOf(procedure).kind))]).toEqual(["refused"]);
    const registry = createRegistry(shell.module, module);
    const root = mkdtempSync(join(tmpdir(), "powershell-root-"));
    try {
      confineToRoot(registry, root);
      for (const [key, input] of [
        ["powershell.invoke", { script: "Get-ChildItem" }],
        ["powershell.processes", {}],
        ["powershell.version", {}],
      ] as const) {
        await expect(invokePath(key.split("."), input, { registry }), key).rejects.toMatchObject({ code: "FORBIDDEN", reason: "outside-root" });
      }
      expect(shell.calls).toEqual([]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
