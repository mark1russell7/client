/**
 * The command line and the environment of each run, with no process. The argument list is fixed
 * and holds no value of a caller. The script, the parameters and the depth go in three
 * environment variables, and the wrapper removes them before the script runs.
 */

import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { seedOf } from "@mark1russell7/rigor-generators";
import {
  DEPTH_VARIABLE,
  encodeCommand,
  MAX_DEPTH,
  MAX_VALUE_LENGTH,
  PARAMS_VARIABLE,
  PowershellInputError,
  PROCESSES_SCRIPT,
  SCRIPT_VARIABLE,
  scriptEnv,
  VERSION_SCRIPT,
  WRAPPER_ARGS,
  WRAPPER_COMMAND,
  WRAPPER_SCRIPT,
} from "./script.js";

/** The parameters of each property: a seed from the name of the test, and 100 runs. */
const params = <T>(name: string): fc.Parameters<T> => ({ seed: seedOf(`powershell script: ${name}`), numRuns: 100 });

/** The text of a value of `-EncodedCommand` */
const decode = (command: string): string => Buffer.from(command, "base64").toString("utf16le");

describe("the argument list", () => {
  it("is fixed: no profile, no prompts and the wrapper as an encoded command", () => {
    expect(WRAPPER_ARGS).toEqual(["-NoProfile", "-NonInteractive", "-EncodedCommand", WRAPPER_COMMAND]);
    expect(decode(WRAPPER_COMMAND)).toBe(WRAPPER_SCRIPT);
  });

  it("fits in the command line of Windows (32767 characters), with room for a long program path", () => {
    expect(WRAPPER_ARGS.join(" ").length).toBeLessThan(32_767 - 1_024);
  });

  it("gives the bytes of each text back after the encoding", () => {
    fc.assert(
      fc.property(fc.string({ unit: "grapheme", maxLength: 200 }), (text) => {
        expect(decode(encodeCommand(text))).toBe(text);
      }),
      params("encoding")
    );
  });
});

describe("the wrapper", () => {
  it("reads the three variables, then removes them before the script runs", () => {
    const remove = WRAPPER_SCRIPT.indexOf("Remove-Item -Path Env:");
    const run = WRAPPER_SCRIPT.indexOf("& $__wrap_block");
    for (const variable of [SCRIPT_VARIABLE, PARAMS_VARIABLE, DEPTH_VARIABLE]) {
      expect(WRAPPER_SCRIPT.indexOf(`$env:${variable}`)).toBeLessThan(remove);
      expect(WRAPPER_SCRIPT.slice(remove).split("\n")[0]).toContain(`Env:${variable}`);
    }
    expect(remove).toBeLessThan(run);
  });

  it("stops at the first error, puts each stream in the pipeline, and writes one compressed document", () => {
    expect(WRAPPER_SCRIPT.split("\n")[0]).toBe("$ErrorActionPreference = 'Stop'");
    expect(WRAPPER_SCRIPT).toContain("*>&1");
    expect(WRAPPER_SCRIPT.match(/ConvertTo-Json -InputObject/g)).toHaveLength(2);
    expect(WRAPPER_SCRIPT.match(/-Compress/g)).toHaveLength(2);
    expect(WRAPPER_SCRIPT).toContain("exit 1");
  });

  it("parses the script before the run, so a syntax error has the phase parse", () => {
    const parse = WRAPPER_SCRIPT.indexOf("[scriptblock]::Create($__wrap_script)");
    expect(parse).toBeGreaterThan(0);
    expect(parse).toBeLessThan(WRAPPER_SCRIPT.indexOf("$__wrap_phase = 'run'"));
  });

  it("has fixed scripts for the processes and the version", () => {
    expect(PROCESSES_SCRIPT).toContain("Win32_Process");
    expect(PROCESSES_SCRIPT).toContain("[uint32]$params.pid");
    expect(VERSION_SCRIPT).toContain("$PSVersionTable");
  });
});

describe("the environment of a run", () => {
  it("holds the script, the JSON of the parameters and the depth", () => {
    expect(scriptEnv({ script: "Get-Date", params: { name: "x", list: [1, 2] }, depth: 3 })).toEqual({
      [SCRIPT_VARIABLE]: "Get-Date",
      [PARAMS_VARIABLE]: '{"name":"x","list":[1,2]}',
      [DEPTH_VARIABLE]: "3",
    });
    expect(scriptEnv({ script: "1" })).toEqual({ [SCRIPT_VARIABLE]: "1", [PARAMS_VARIABLE]: "{}", [DEPTH_VARIABLE]: "4" });
  });

  it("keeps each script and each parameter as it is: the JSON gives the same value back", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 300 }), fc.dictionary(fc.string({ maxLength: 8 }), fc.jsonValue({ maxDepth: 3 })), (script, values) => {
        const env = scriptEnv({ script, params: values });
        expect(env[SCRIPT_VARIABLE]).toBe(script);
        expect(JSON.parse(env[PARAMS_VARIABLE] ?? "")).toEqual(JSON.parse(JSON.stringify(values)));
      }),
      params("round trip")
    );
  });

  it("refuses a script or parameters over the limit, and a depth out of range", () => {
    expect(() => scriptEnv({ script: "x".repeat(MAX_VALUE_LENGTH) })).not.toThrow();
    expect(() => scriptEnv({ script: "x".repeat(MAX_VALUE_LENGTH + 1) })).toThrow(PowershellInputError);
    expect(() => scriptEnv({ script: "1", params: { text: "x".repeat(MAX_VALUE_LENGTH) } })).toThrow(/JSON of the parameters/);
    for (const depth of [0, MAX_DEPTH + 1, 1.5]) expect(() => scriptEnv({ script: "1", depth })).toThrow(/depth/);
    expect(scriptEnv({ script: "1", depth: MAX_DEPTH })[DEPTH_VARIABLE]).toBe(String(MAX_DEPTH));
  });

  it("refuses parameters that JSON cannot hold", () => {
    expect(() => scriptEnv({ script: "1", params: { count: 1n } })).toThrow();
  });
});
