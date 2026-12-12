/**
 * The search for the two PowerShell programs, with a made-up host: no file and no process is
 * necessary. The install paths come before the folders of the `PATH`, so a program of the same
 * name early on the `PATH` cannot replace an installed PowerShell.
 */

import { describe, expect, it } from "vitest";
import { programCandidates, ProgramMissingError } from "@procedures/shell/cli";
import { defaultEdition, findPowershell, POWERSHELL_CORE, requirePowershell, WINDOWS_POWERSHELL } from "./programs.js";

const WINDOWS_ENV = { SystemRoot: "C:\\Windows", ProgramFiles: "C:\\Program Files", "ProgramFiles(x86)": "C:\\Program Files (x86)", Path: "C:\\tools;C:\\Windows\\System32\\WindowsPowerShell\\v1.0" };
const LINUX_ENV = { PATH: "/home/user/bin:/usr/bin" };

/** A host with only these files */
const filesOf = (...files: string[]) => (path: string): boolean => files.includes(path);

describe("the default edition", () => {
  it("is desktop on Windows and core on each other system", () => {
    expect(defaultEdition("win32")).toBe("desktop");
    expect(defaultEdition("linux")).toBe("core");
    expect(defaultEdition("darwin")).toBe("core");
  });
});

describe("the program of each edition", () => {
  it("is powershell.exe of the System32 folder for Windows PowerShell, before the PATH", () => {
    const candidates = programCandidates(WINDOWS_POWERSHELL, "win32", WINDOWS_ENV);
    expect(candidates[0]).toBe("C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe");
    expect(candidates.slice(1)).toEqual(["C:\\tools\\powershell.exe", "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe"]);
    const exists = filesOf("C:\\tools\\powershell.exe", "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe");
    expect(findPowershell("desktop", { platform: "win32", env: WINDOWS_ENV, exists })).toBe("C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe");
  });

  it("has no install path for Windows PowerShell on other systems", () => {
    expect(WINDOWS_POWERSHELL.installed("linux", LINUX_ENV)).toEqual([]);
    expect(findPowershell("desktop", { platform: "linux", env: LINUX_ENV, exists: filesOf() })).toBeUndefined();
  });

  it("is pwsh of the install folder of each system for PowerShell 7", () => {
    expect(POWERSHELL_CORE.installed("win32", WINDOWS_ENV)).toEqual(["C:\\Program Files\\PowerShell\\7\\pwsh.exe", "C:\\Program Files (x86)\\PowerShell\\7\\pwsh.exe"]);
    expect(POWERSHELL_CORE.installed("linux", LINUX_ENV)).toEqual(["/usr/bin/pwsh", "/opt/microsoft/powershell/7/pwsh", "/snap/bin/pwsh"]);
    expect(POWERSHELL_CORE.installed("darwin", {})).toEqual(["/opt/homebrew/bin/pwsh", "/usr/local/bin/pwsh", "/usr/local/microsoft/powershell/7/pwsh"]);
    const exists = filesOf("/home/user/bin/pwsh", "/opt/microsoft/powershell/7/pwsh");
    expect(findPowershell("core", { platform: "linux", env: LINUX_ENV, exists })).toBe("/opt/microsoft/powershell/7/pwsh");
  });

  it("is the explicit program, then the variable of the host, with no file check", () => {
    expect(findPowershell("core", { executable: "/custom/pwsh", platform: "linux", env: { PWSH_EXE: "/env/pwsh" }, exists: filesOf() })).toBe("/custom/pwsh");
    expect(findPowershell("core", { platform: "linux", env: { PWSH_EXE: "/env/pwsh" }, exists: filesOf() })).toBe("/env/pwsh");
    expect(findPowershell("desktop", { platform: "win32", env: { POWERSHELL_EXE: "D:\\ps\\powershell.exe" }, exists: filesOf() })).toBe("D:\\ps\\powershell.exe");
  });

  it("throws an error with the searched paths and the install text when the host does not have it", () => {
    let error: unknown;
    try {
      requirePowershell("core", { platform: "linux", env: LINUX_ENV, exists: filesOf() });
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(ProgramMissingError);
    expect(error).toMatchObject({ code: "PROGRAM_MISSING", tool: "pwsh", searched: ["/usr/bin/pwsh", "/opt/microsoft/powershell/7/pwsh", "/snap/bin/pwsh", "/home/user/bin/pwsh", "/usr/bin/pwsh"] });
    expect((error as Error).message).toMatch(/Install PowerShell 7: .*, or set PWSH_EXE\./);
  });
});
