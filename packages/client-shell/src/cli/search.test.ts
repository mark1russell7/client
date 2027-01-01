import { describe, expect, it } from "vitest";
import type { CommandOutcome } from "../command/outcome.js";
import { findProgram, programCandidates, ProgramMissingError, programNotFound, requireProgram, type ProgramSpec } from "./index.js";

const SPEC: ProgramSpec = {
  name: "engine",
  env: ["ENGINE_EXE"],
  folderEnv: ["ENGINE_DIR"],
  installed: (platform) => (platform === "win32" ? ["C:\\Program Files\\Engine\\engine.exe"] : ["/opt/engine/bin/engine"]),
  install: "the engine",
};

describe("the program search", () => {
  it("gives the folder variables, the install paths, then the PATH, in order", () => {
    expect(programCandidates(SPEC, "linux", { ENGINE_DIR: "/e", PATH: "/usr/bin::/bin" })).toEqual(["/e/engine", "/opt/engine/bin/engine", "/usr/bin/engine", "/bin/engine"]);
    expect(programCandidates(SPEC, "win32", { Path: "C:\\bin" })).toEqual(["C:\\Program Files\\Engine\\engine.exe", "C:\\bin\\engine.exe"]);
  });

  it("takes the explicit path, then the env variable, then the first candidate that exists", () => {
    const exists = (path: string): boolean => path === "/usr/bin/engine";
    const options = { platform: "linux" as const, env: { PATH: "/usr/bin" }, exists };
    expect(findProgram(SPEC, { ...options, executable: "/x/engine" })).toBe("/x/engine");
    expect(findProgram(SPEC, { ...options, env: { ENGINE_EXE: "/y/engine", PATH: "/usr/bin" } })).toBe("/y/engine");
    expect(findProgram(SPEC, options)).toBe("/usr/bin/engine");
    expect(findProgram(SPEC, { ...options, exists: () => false })).toBeUndefined();
  });

  it("throws a ProgramMissingError with the paths of the search when it finds no program", () => {
    const options = { platform: "linux" as const, env: {}, exists: () => false };
    expect(requireProgram(SPEC, { ...options, exists: () => true })).toBe("/opt/engine/bin/engine");
    let error: unknown;
    try {
      requireProgram(SPEC, options);
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(ProgramMissingError);
    expect(error).toMatchObject({ code: "PROGRAM_MISSING", tool: "engine", searched: ["/opt/engine/bin/engine"], other: undefined });
    expect((error as Error).message).toBe("The program engine is not on this host. The search examined 1 paths. Install the engine, or set ENGINE_EXE or ENGINE_DIR.");
  });

  it("names no variable when the program has none", () => {
    expect(new ProgramMissingError({ ...SPEC, env: [], folderEnv: undefined }, ["/a"]).message).toMatch(/Install the engine\.$/);
  });

  it("names the cause of a failed start, or the other program with the same name", () => {
    expect(new ProgramMissingError(SPEC, ["/p/engine"], "spawn /p/engine ENOENT").message).toContain("It did not start: spawn /p/engine ENOENT.");
    expect(new ProgramMissingError(SPEC, ["/p/engine"], undefined, "Other").message).toMatch(/^The program engine at \/p\/engine is the program of Other/);
  });

  it("tells a start that failed because the program is not there from other failures", () => {
    expect(programNotFound({ errorCode: "ENOENT" })).toBe(true);
    expect(programNotFound({ errorCode: "EACCES" })).toBe(false);
    // A code wins over the words
    const written: CommandOutcome & { exitCode: number; stdout: string; stderr: string } = { errorCode: "EACCES", exitCode: 1, stdout: "", stderr: "spawn engine ENOENT" };
    expect(programNotFound(written)).toBe(false);
  });

  it("reads the words of a result with no code (deprecated)", () => {
    expect(programNotFound({ exitCode: 1, stdout: "", stderr: "spawn engine ENOENT\n" })).toBe(true);
    expect(programNotFound({ exitCode: 1, stdout: "x", stderr: "spawn engine ENOENT" })).toBe(false);
    expect(programNotFound({ exitCode: 2, stdout: "", stderr: "spawn engine ENOENT" })).toBe(false);
    expect(programNotFound({ exitCode: 1, stdout: "", stderr: "engine: bad flag" })).toBe(false);
  });
});
