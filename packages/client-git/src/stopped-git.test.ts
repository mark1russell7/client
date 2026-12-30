/**
 * A git that a signal ended has the exit code 1 in its result, and 1 is also an answer of many git commands. These tests put a
 * `git` first on the PATH. It ends itself with SIGKILL for one subcommand, and it starts the real git for each other one.
 */

import { execFileSync } from "node:child_process";
import { chmodSync, mkdirSync, writeFileSync } from "node:fs";
import { delimiter, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { git as setup, useRepos } from "../test/repos.js";
import { askGit } from "./ask.js";
import { joinBranches } from "./join-branches.js";
import { checkJoin } from "./join-check.js";
import { gitBranchDelete } from "./procedures/git/branch/delete.js";
import { gitMergeFile } from "./procedures/git/mergeFile.js";
import { currentBranch } from "./procedures/git/refs.js";
import { git, gitAnswerCode, GitError, gitTry } from "./procedures/git/run.js";

const repos = useRepos();

/** The words of the error of a git that the signal ended. */
const ENDED = /^The signal SIGKILL ended git /;

// Windows has no SIGKILL for a program to send itself, and no shell script as a program
describe.skipIf(process.platform === "win32")("a git that a signal ended", () => {
  beforeEach(() => {
    const real = execFileSync("sh", ["-c", "command -v git"], { encoding: "utf8" }).trim();
    const bin = join(repos.base, "bin");
    mkdirSync(bin);
    writeFileSync(join(bin, "git"), `#!/bin/sh\nfor word in "$@"; do [ "$word" = "$ENDED_GIT" ] && kill -KILL $$; done\nexec "${real}" "$@"\n`);
    chmodSync(join(bin, "git"), 0o755);
    vi.stubEnv("PATH", `${bin}${delimiter}${process.env["PATH"]}`);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });
  /** This function names the subcommand whose git ends itself. */
  const end = (subcommand: string): void => void vi.stubEnv("ENDED_GIT", subcommand);

  it("has the signal in its result, and no exit code as an answer", async () => {
    end("symbolic-ref");
    const ended = await gitTry(["symbolic-ref", "HEAD"], { cwd: repos.repo });
    expect(ended).toMatchObject({ exitCode: 1, success: false, signal: "SIGKILL", aborted: false, timedOut: false });
    expect(gitAnswerCode(ended)).toBeUndefined();
    const failed = await gitTry(["rev-parse", "--verify", "--quiet", "no-such-ref"], { cwd: repos.repo });
    expect(failed).not.toHaveProperty("signal");
    expect(gitAnswerCode(failed)).toBe(1);
    const error = await git(["symbolic-ref", "HEAD"], { cwd: repos.repo }).catch((caught: unknown) => caught);
    expect(error).not.toBeInstanceOf(GitError);
    expect((error as Error).message).toMatch(ENDED);
  });

  it("gives no detached HEAD, no missing branch and no conflict", async () => {
    const run = { cwd: repos.repo };
    end("symbolic-ref");
    await expect(currentBranch(run)).rejects.toThrow(ENDED);
    end("rev-parse");
    await expect(gitBranchDelete({ ...run, name: "main" })).rejects.toThrow(ENDED);
    end("merge-file");
    await expect(gitMergeFile({ ours: "a\n", base: "b\n", theirs: "c\n" })).rejects.toThrow(GitError);
  });

  it("gives no answer to a question, and the record names the signal", async () => {
    end("symbolic-ref");
    expect(await askGit(["symbolic-ref", "HEAD"], { cwd: repos.repo })).toMatchObject({ kind: "fault", fault: { end: "signal SIGKILL" } });
  });

  it("gives no result of a join and of the check of a join", async () => {
    const run = { cwd: repos.repo };
    for (const name of ["first", "second"]) {
      setup(repos.repo, "checkout", "-q", "-b", name, "main");
      writeFileSync(join(repos.repo, `${name}.ts`), `export const ${name} = compute(1);\n`);
      setup(repos.repo, "add", "-A");
      setup(repos.repo, "commit", "-q", "-m", name);
    }
    end("merge-tree");
    await expect(joinBranches({ base: "first", members: [{ head: "second" }] }, run)).rejects.toThrow(ENDED);
    end("--is-ancestor");
    await expect(checkJoin({ join: "first", target: "main", members: [{ head: "second" }] }, run)).rejects.toThrow(ENDED);
    await expect(joinBranches({ base: "first", members: [{ head: "second" }] }, run)).rejects.toThrow(ENDED);
  });
});
