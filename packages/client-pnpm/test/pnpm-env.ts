/**
 * The environment of pnpm for a test file: a pnpm that is a script with no code, temporary folders, and a false platform.
 * After each test, the variables and the platform of the process come back, and the folders go.
 */

import { afterEach } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** The variables that the package reads */
const VARIABLES = ["npm_execpath", "PATH", "PNPM_HOME", "LOCALAPPDATA", "APPDATA", "USERPROFILE", "HOME", "XDG_DATA_HOME"] as const;

/** The environment that `usePnpmEnv()` gives. */
export interface PnpmEnv {
  /** This function makes a temporary folder. */
  folder(): string;
  /** This function makes an empty `pnpm.cjs`, sets it as the pnpm of the process (`npm_execpath`), and gives its path. */
  script(): string;
  /** This function sets `process.platform` for the rest of the test. */
  platform(value: string): void;
}

/** This function gives the environment of a test file, and restores the process after each test. */
export function usePnpmEnv(): PnpmEnv {
  const saved = VARIABLES.map((name) => [name, process.env[name]] as const);
  const platform = Object.getOwnPropertyDescriptor(process, "platform")!;
  const folders: string[] = [];

  afterEach(() => {
    for (const [name, value] of saved) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    Object.defineProperty(process, "platform", platform);
    for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true });
  });

  const folder = (): string => {
    const made = mkdtempSync(join(tmpdir(), "pnpm-test-"));
    folders.push(made);
    return made;
  };
  return {
    folder,
    script: () => {
      const script = join(folder(), "pnpm.cjs");
      writeFileSync(script, "");
      process.env["npm_execpath"] = script;
      return script;
    },
    platform: (value) => void Object.defineProperty(process, "platform", { ...platform, value }),
  };
}
