/**
 * The commands that run before the command of a call: the examination of a repository under a root or under limits, and the
 * files of this process for them. A `git` first on the PATH sleeps for the examination, so a stop has something to stop.
 */

import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readdirSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { delimiter, join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Capability } from "@procedures/client";
import { useRepos } from "../test/repos.js";
import { underGitLimits } from "./procedures/git/limits.js";
import { gitRootSetup, removeGitRootSetup, underGitRoot } from "./procedures/git/root.js";
import { git, gitTry } from "./procedures/git/run.js";

const repos = useRepos();

afterEach(() => {
  vi.unstubAllEnvs();
  removeGitRootSetup();
});

describe("a working folder that is not there", () => {
  it("is in the error of the start, and a folder that is a file too", async () => {
    for (const cwd of [join(repos.base, "gone"), join(repos.repo, "a.txt")]) {
      const result = await gitTry(["status"], { cwd });
      expect(result).toMatchObject({ success: false, exitCode: 1 });
      expect(result.error).toContain(`the working folder ${cwd} does not exist`);
      await expect(git(["status"], { cwd })).rejects.toThrow("git did not start: the working folder");
    }
  });
});

// Windows has no shell script as a program
describe.skipIf(process.platform === "win32")("the examination of a repository", () => {
  /** This function puts a git first on the PATH that sleeps when one of its words is the word. */
  const slowFor = (word: string): void => {
    const real = execFileSync("sh", ["-c", "command -v git"], { encoding: "utf8" }).trim();
    const bin = join(repos.base, "bin");
    mkdirSync(bin);
    writeFileSync(join(bin, "git"), `#!/bin/sh\nfor word in "$@"; do [ "$word" = "$SLOW_GIT" ] && exec sleep 20; done\nexec "${real}" "$@"\n`);
    chmodSync(join(bin, "git"), 0o755);
    vi.stubEnv("PATH", `${bin}${delimiter}${process.env["PATH"]}`);
    vi.stubEnv("SLOW_GIT", word);
  };
  const noProcess: Capability = { effects: { writes: [] } };
  const contexts: readonly [string, string, <T>(handler: () => Promise<T>) => Promise<T>][] = [
    ["a root", "--git-common-dir", (handler) => underGitRoot(repos.base, ["git", "status"], handler)],
    ["limits", "--show-scope", (handler) => underGitLimits(noProcess, ["git", "status"], handler)],
  ];

  for (const [name, word, under] of contexts) {
    it(`has the time limit and the signal of the command under ${name}, and a stopped one is not kept`, async () => {
      slowFor(word);
      await under(async () => {
        const run = { cwd: repos.repo };
        const start = performance.now();
        expect(await gitTry(["status", "--porcelain"], { ...run, timeout: 300 })).toMatchObject({ success: false, timedOut: true, aborted: false });
        await expect(git(["status"], { ...run, timeout: 300 })).rejects.toThrow("git status passed its time limit of 300 ms");
        await expect(git(["status"], { ...run, signal: AbortSignal.timeout(300) })).rejects.toMatchObject({ name: "AbortError" });
        expect(performance.now() - start).toBeLessThan(15_000);
        vi.stubEnv("SLOW_GIT", "");
        expect(await git(["status", "--porcelain"], run)).toBe("");
      });
    });
  }
});

describe("the files of git under a root", () => {
  it("are made again when another program removed them or put a hook there", async () => {
    const first = await gitRootSetup();
    expect(await gitRootSetup()).toBe(first);
    rmSync(first.globalConfig);
    const second = await gitRootSetup();
    expect(second).not.toEqual(first);
    writeFileSync(join(second.hooks, "post-checkout"), "");
    const [third, same] = await Promise.all([gitRootSetup(), gitRootSetup()]);
    expect(third).not.toEqual(second);
    expect(same).toBe(third);
    expect(readdirSync(third.hooks)).toEqual([]);
    expect(existsSync(third.globalConfig)).toBe(true);
    // The process leaves no folder behind
    expect([first, second].map(({ hooks }) => existsSync(hooks))).toEqual([false, false]);
  });

  it("go away when the process that made them ended with no cleanup", async () => {
    const folder = join(repos.base, "temporary");
    vi.stubEnv("TMPDIR", folder);
    vi.stubEnv("TEMP", folder);
    // This process ended, and its id is free or has no old folder of this test
    const ended = Number(execFileSync(process.execPath, ["-p", "process.pid"], { encoding: "utf8" }));
    const names = [`procedures-git-root-${ended}-oldone`, `procedures-git-root-${ended}-newone`, `procedures-git-root-${process.pid}-oldone`, "other-oldone"];
    for (const name of names) {
      mkdirSync(join(folder, name), { recursive: true });
      if (name.endsWith("oldone")) utimesSync(join(folder, name), new Date(0), new Date(0));
    }
    await gitRootSetup();
    expect(names.filter((name) => existsSync(join(folder, name)))).toEqual(names.slice(1));
  });
});
