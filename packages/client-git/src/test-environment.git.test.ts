/** The tests of this package do not read the configuration of the machine, and do not use the repository of a git hook. */

import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { isolateGit } from "../test/environment.js";

let folder: string;
beforeAll(() => {
  folder = mkdtempSync(join(tmpdir(), "git-environment-"));
});
afterAll(() => {
  rmSync(folder, { recursive: true, force: true });
});

const git = (cwd: string, env: NodeJS.ProcessEnv, ...args: string[]): string => execFileSync("git", args, { cwd, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

describe("the environment of git in the tests", () => {
  it("has only the configuration of the tests, also in a file with no temporary repositories", () => {
    const lines = git(folder, process.env, "config", "--list", "--show-origin").split("\n").filter((line) => line !== "");
    expect(lines).toHaveLength(3);
    for (const line of lines) expect(line).toMatch(/test\/gitconfig"?\t(maintenance\.auto|gc\.auto|gc\.autodetach)=/);
  });

  it("does not write to the repository that the variables of a git hook name", () => {
    const real = join(folder, "real");
    const other = join(folder, "other");
    const clean = { ...process.env };
    for (const path of [real, other]) git(folder, clean, "init", "-q", path);
    const hook: NodeJS.ProcessEnv = { ...clean, GIT_DIR: join(real, ".git"), GIT_WORK_TREE: real, GIT_INDEX_FILE: join(real, ".git", "index"), GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "user.name", GIT_CONFIG_VALUE_0: "Hook" };
    isolateGit(hook);
    git(other, hook, "config", "user.name", "Test");
    expect(git(other, clean, "config", "--local", "user.name")).toBe("Test\n");
    expect(() => git(real, clean, "config", "--local", "user.name")).toThrow();
  });
});
