/**
 * `cli.run` starts the `mark` CLI of its workspace with Node, through `shell.run`. The shell is the
 * fake shell of `@procedures/shell/testing`, so no process starts. The test controls the files that
 * the search for `mark` finds, so it gives the same result with and without a built `mark`.
 */

import { existsSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ProcedureContext } from "@procedures/client";
import { fakeShell, type FakeShellResult } from "@procedures/shell/testing";
import { cliRun } from "./run.js";

vi.mock("node:fs", async (importOriginal) => ({
  ...(await importOriginal<typeof import("node:fs")>()),
  existsSync: vi.fn(),
}));

/** The root of this repository: five folders above this file. */
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../../../../..");
const MARK_CLI = join(ROOT, "packages", "mark", "dist", "cli.js");
const WORKSPACE_FILE = join(ROOT, "pnpm-workspace.yaml");

/** This function makes `existsSync` find only the files of `found`. */
function findOnly(...found: string[]): void {
  vi.mocked(existsSync).mockImplementation((path) => found.includes(String(path)));
}

/** This function gives a fake shell with one result, and a context that calls it. */
function setup(result: FakeShellResult = {}) {
  const shell = fakeShell(result);
  return { shell, ctx: { client: shell.client } as unknown as ProcedureContext };
}

describe("cli.run", () => {
  beforeEach(() => findOnly(WORKSPACE_FILE, MARK_CLI));

  it("starts the mark CLI of the workspace with Node, the argv of the input, the folder and the time limit", async () => {
    const { shell, ctx } = setup({ exitCode: 0, stdout: "done\n" });

    const output = await cliRun({ path: ["git", "log"], args: { count: 3 }, positional: ["-x"], cwd: "/work", timeout: 5000 }, ctx);

    expect(shell.calls).toEqual([
      { command: process.execPath, args: [MARK_CLI, "git", "log", "--count=3", "--", "-x"], cwd: "/work", timeout: 5000 },
    ]);
    expect(output).toMatchObject({ exitCode: 0, stdout: "done\n", success: true });
  });

  it("gives the exit code and the standard error of a failed command", async () => {
    const { ctx } = setup({ exitCode: 2, stderr: "no such command" });

    const output = await cliRun({ path: ["x"] }, ctx);

    expect(output).toMatchObject({ exitCode: 2, stderr: "no such command", success: false });
  });

  it.each([
    ["the workspace has no built mark", [WORKSPACE_FILE]],
    ["no folder above the package is a workspace", []],
  ])("starts no process when %s, and gives the way to fix it", async (_case, found) => {
    findOnly(...found);
    const { shell, ctx } = setup();

    const output = await cliRun({ path: ["lib", "scan"] }, ctx);

    expect(shell.calls).toEqual([]);
    expect(output).toMatchObject({ exitCode: 1, success: false });
    expect(output.stderr).toContain(`${basename(MARK_CLI)} in the workspace). Run pnpm build.`);
  });
});
