/**
 * The procedures with the real shell and the real PowerShell of the host, for each edition that the
 * host has. The ubuntu runners of CI have PowerShell 7, and the Windows runners have the two
 * editions. Each script only reads: it computes values, writes messages, throws, or reads the
 * process list. No script changes the host. A host with no PowerShell skips the tests.
 */

import { describe, expect, it } from "vitest";
import { createRegistry, invokePath, outputValue, type ProcedurePath } from "@procedures/client";
import shellModule from "@procedures/shell/module";
import { powershellModule } from "./module.js";
import type { InvokeOutput, ProcessesOutput, VersionOutput } from "./procedures.js";
import { findPowershell, POWERSHELL_EDITIONS, type PowershellEdition } from "./programs.js";

/** The time limit of each test. A cold start of PowerShell on a CI runner can take some seconds. */
const LIMIT = 90_000;

const registry = createRegistry(shellModule, powershellModule);

async function call<T>(path: ProcedurePath, input: Record<string, unknown>): Promise<T> {
  return outputValue(await invokePath<T>(path, { timeout: 60_000, ...input }, { registry }));
}

/** This function gives the error of a call that must fail. */
async function failureOf(path: ProcedurePath, input: Record<string, unknown>): Promise<unknown> {
  try {
    await call(path, input);
  } catch (error) {
    return error;
  }
  throw new Error("the call did not fail");
}

describe.each(POWERSHELL_EDITIONS.map((edition): [PowershellEdition, string | undefined] => [edition, findPowershell(edition)]))("the real PowerShell, edition %s", (edition, program) => {
  it.runIf(program !== undefined)(
    "gives its version and its edition",
    async () => {
      const out = await call<VersionOutput>(["powershell", "version"], { edition });
      expect(out).toMatchObject({ found: true, edition });
      expect(out.version).toMatch(edition === "desktop" ? /^5\.1\./ : /^\d+\.\d+\.\d+/);
    },
    LIMIT
  );

  it.runIf(program !== undefined)(
    "gives the values of the pipeline and the messages, with the parameters and Unicode text as they are",
    async () => {
      const text = "a 'b' \"c\" $x `n é日本";
      const out = await call<InvokeOutput>(["powershell", "invoke"], {
        edition,
        script: "Write-Warning 'w1'; $params.n * 2; $params.list.Count; $params.text; Write-Information 'i1'; [ordered]@{ a = 1; b = @('x', 'y') }",
        params: { n: 21, list: [1, 2, 3], text },
      });
      expect(out).toEqual({
        values: [42, 3, text, { a: 1, b: ["x", "y"] }],
        messages: [
          { stream: "warning", text: "w1" },
          { stream: "information", text: "i1" },
        ],
      });
    },
    LIMIT
  );

  it.runIf(program !== undefined)(
    "removes the variables of the wrapper before the script runs",
    async () => {
      const out = await call<InvokeOutput>(["powershell", "invoke"], { edition, script: "@(Get-ChildItem -Path Env: | Where-Object { $_.Name -like 'PROCEDURES_POWERSHELL_*' }).Count" });
      expect(out.values).toEqual([0]);
    },
    LIMIT
  );

  it.runIf(program !== undefined)(
    "gives the phase, the line and the column of a syntax error and of a thrown error",
    async () => {
      expect(await failureOf(["powershell", "invoke"], { edition, script: "1\n2 + (" })).toMatchObject({ code: "POWERSHELL_SCRIPT", exitCode: 1, record: { phase: "parse", line: 2 } });
      expect(await failureOf(["powershell", "invoke"], { edition, script: "1\nthrow 'boom'" })).toMatchObject({ code: "POWERSHELL_SCRIPT", record: { phase: "run", message: "boom", line: 2, column: 1 } });
      expect(await failureOf(["powershell", "invoke"], { edition, script: "1; exit 3" })).toMatchObject({ code: "POWERSHELL_SCRIPT", exitCode: 3, record: { phase: "exit" } });
    },
    LIMIT
  );

  it.runIf(program !== undefined)(
    "gives the row of this process on Windows, and a script error on another system",
    async () => {
      if (process.platform === "win32") {
        const out = await call<ProcessesOutput>(["powershell", "processes"], { edition, pid: process.pid });
        expect(out.processes).toHaveLength(1);
        expect(out.processes[0]).toMatchObject({ pid: process.pid, ppid: process.ppid, name: expect.stringMatching(/^node(\.exe)?$/i) });
        expect(out.processes[0]?.startTime).toBeLessThanOrEqual(Date.now());
      } else {
        expect(await failureOf(["powershell", "processes"], { edition })).toMatchObject({ code: "POWERSHELL_SCRIPT", record: { phase: "run", message: expect.stringContaining("Win32_Process") } });
      }
    },
    LIMIT
  );
});
