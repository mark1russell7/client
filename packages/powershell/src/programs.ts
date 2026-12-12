/**
 * The search for the two PowerShell programs on the host, with no process: Windows PowerShell 5.1
 * (`powershell.exe`, the edition Desktop) and PowerShell 7 (`pwsh`, the edition Core). The search
 * examines the install paths before the folders of the `PATH`. So a program of the same name in
 * the working folder or early on the `PATH` cannot replace an installed PowerShell.
 */

import { posix, win32 } from "node:path";
import { findProgram, HOMEBREW_FOLDERS, programFilesFolders, requireProgram, type FindProgramOptions, type ProgramSpec } from "@procedures/shell/cli";

/** The edition of PowerShell: `desktop` is Windows PowerShell 5.1, `core` is PowerShell 7 (`pwsh`). */
export type PowershellEdition = "desktop" | "core";

/** The editions, in order */
export const POWERSHELL_EDITIONS: readonly PowershellEdition[] = ["desktop", "core"];

/** Windows PowerShell 5.1. It is a part of Windows, in the `System32` folder. */
export const WINDOWS_POWERSHELL: ProgramSpec = {
  name: "powershell",
  env: ["POWERSHELL_EXE"],
  installed: (platform, env) => {
    if (platform !== "win32") return [];
    const root = env["SystemRoot"] ?? env["SYSTEMROOT"] ?? "C:\\Windows";
    return [win32.join(root, "System32", "WindowsPowerShell", "v1.0", "powershell.exe")];
  },
  install: "Windows PowerShell 5.1, a part of Windows",
};

/** PowerShell 7 (`pwsh`). Its installers put it in a folder of each operating system. */
export const POWERSHELL_CORE: ProgramSpec = {
  name: "pwsh",
  env: ["PWSH_EXE"],
  installed: (platform, env) => {
    if (platform === "win32") return programFilesFolders(env).map((folder) => win32.join(folder, "PowerShell", "7", "pwsh.exe"));
    if (platform === "darwin") return [...HOMEBREW_FOLDERS.map((folder) => posix.join(folder, "pwsh")), "/usr/local/microsoft/powershell/7/pwsh"];
    return ["/usr/bin/pwsh", "/opt/microsoft/powershell/7/pwsh", "/snap/bin/pwsh"];
  },
  install: "PowerShell 7: the package powershell on Linux, brew install powershell on macOS, or winget install Microsoft.PowerShell on Windows",
};

/** The program of each edition */
export const POWERSHELL_PROGRAMS: Readonly<Record<PowershellEdition, ProgramSpec>> = { desktop: WINDOWS_POWERSHELL, core: POWERSHELL_CORE };

/** This function gives the default edition of an operating system: `desktop` on Windows, else `core`. */
export function defaultEdition(platform: NodeJS.Platform = process.platform): PowershellEdition {
  return platform === "win32" ? "desktop" : "core";
}

/** The options of the search: an explicit program, then the environment, the operating system and the file check of the host. */
export type PowershellSearchOptions = FindProgramOptions & { readonly executable?: string | undefined };

/** This function finds the program of an edition. It gives `undefined` when the host does not have it. */
export function findPowershell(edition: PowershellEdition, options: PowershellSearchOptions = {}): string | undefined {
  return findProgram(POWERSHELL_PROGRAMS[edition], options);
}

/** This function finds the program of an edition. It throws a `ProgramMissingError` when the host does not have it. */
export function requirePowershell(edition: PowershellEdition, options: PowershellSearchOptions = {}): string {
  return requireProgram(POWERSHELL_PROGRAMS[edition], options);
}
