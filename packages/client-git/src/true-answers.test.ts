/**
 * Each git procedure gives a true answer, or an error. Each test makes one state of a real repository where a procedure gave
 * a usual answer that was not true, for example a fast-forward for a pull that made a merge commit.
 */

import { existsSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { call, git, initRepo, useRepos } from "../test/repos.js";
import type {
  GitAddOutput,
  GitBranchListOutput,
  GitCloneOutput,
  GitCommitOutput,
  GitPredicateOutput,
  GitPullOutput,
  GitPushOutput,
  GitStashApplyOutput,
  GitStashDropOutput,
  GitStashPopOutput,
  GitStatusOutput,
} from "./types.js";

const repos = useRepos();
let base: string;
let repo: string;
let origin: string;

beforeEach(() => {
  ({ base, repo, origin } = repos);
});

/** This function writes a file, and makes a commit with it. It gives the hash. */
function commit(cwd: string, file: string, text: string): string {
  writeFileSync(join(cwd, file), text);
  git(cwd, "add", "--", file);
  git(cwd, "commit", "-q", "-m", `write ${file}`);
  return git(cwd, "rev-parse", "HEAD").trim();
}

/** This function pushes a commit of another clone to origin. It gives the hash. */
function remoteCommit(file: string, text: string): string {
  const other = existsSync(join(base, "other")) ? join(base, "other") : repos.otherClone();
  const hash = commit(other, file, text);
  git(other, "push", "-q", "origin", "HEAD");
  return hash;
}

/** The count of the parents of HEAD. */
const parents = (): number => git(repo, "rev-list", "--parents", "-1", "HEAD").trim().split(" ").length - 1;

describe("git.commit", () => {
  /** This function starts a merge with a conflict, and keeps our side of the file. */
  function mergeWithOurSide(): void {
    git(repo, "checkout", "-q", "-b", "side");
    commit(repo, "a.txt", "side\n");
    git(repo, "checkout", "-q", "main");
    commit(repo, "a.txt", "ours\n");
    expect(() => git(repo, "merge", "side")).toThrow();
    writeFileSync(join(repo, "a.txt"), "ours\n");
    git(repo, "add", "a.txt");
  }

  it("concludes a merge whose files are equal to our side", async () => {
    mergeWithOurSide();
    const result = await call<GitCommitOutput>(["git", "commit"], { cwd: repo, message: "merge side" });
    expect(result.skipped).toBeUndefined();
    expect(result.hash).toBe(git(repo, "rev-parse", "HEAD").trim());
    expect(parents()).toBe(2);
    expect(existsSync(join(repo, ".git", "MERGE_HEAD"))).toBe(false);
  });

  it("gives the error of git for a cherry-pick with no change, and does not report a skip", async () => {
    git(repo, "checkout", "-q", "-b", "side");
    commit(repo, "a.txt", "side\n");
    git(repo, "checkout", "-q", "main");
    commit(repo, "a.txt", "ours\n");
    expect(() => git(repo, "cherry-pick", "side")).toThrow();
    writeFileSync(join(repo, "a.txt"), "ours\n");
    git(repo, "add", "a.txt");
    await expect(call(["git", "commit"], { cwd: repo, message: "x" })).rejects.toThrow(/cherry-pick/);
  });
});

describe("git.pull", () => {
  it("gives no fast-forward for a merge commit, and counts only the commits of the remote", async () => {
    remoteCommit("b.txt", "b\n");
    commit(repo, "c.txt", "c\n");
    git(repo, "config", "pull.rebase", "false");
    expect(await call<GitPullOutput>(["git", "pull"], { cwd: repo })).toEqual({ remote: "origin", branch: "main", commits: 1, fastForward: false });
    expect(parents()).toBe(2);
  });

  it("gives no fast-forward for a rebase that the configuration starts", async () => {
    remoteCommit("b.txt", "b\n");
    commit(repo, "c.txt", "c\n");
    git(repo, "config", "pull.rebase", "true");
    expect(await call<GitPullOutput>(["git", "pull"], { cwd: repo })).toEqual({ remote: "origin", branch: "main", commits: 1, fastForward: false });
    expect(parents()).toBe(1);
  });

  it("gives no commits and no fast-forward when the branch is up to date", async () => {
    expect(await call<GitPullOutput>(["git", "pull"], { cwd: repo })).toEqual({ remote: "origin", branch: "main", commits: 0, fastForward: false });
  });

  it("gives a conflict as an answer with the files, for a merge and for a rebase", async () => {
    remoteCommit("a.txt", "theirs\n");
    commit(repo, "a.txt", "ours\n");
    git(repo, "config", "pull.rebase", "false");
    const conflict = { remote: "origin", branch: "main", commits: 1, fastForward: false, conflict: true, conflicts: ["a.txt"] };
    expect(await call<GitPullOutput>(["git", "pull"], { cwd: repo })).toEqual(conflict);
    await call(["git", "merge", "abort"], { cwd: repo });
    expect(await call<GitPullOutput>(["git", "pull"], { cwd: repo, rebase: true })).toEqual(conflict);
    await call(["git", "rebase", "abort"], { cwd: repo });
  });

  it("still throws for a failure that is no conflict", async () => {
    remoteCommit("a.txt", "theirs\n");
    writeFileSync(join(repo, "a.txt"), "not committed\n");
    await expect(call(["git", "pull"], { cwd: repo })).rejects.toThrow(/overwritten by merge/);
  });

  it("pulls the upstream of a branch with a different name", async () => {
    git(repo, "checkout", "-q", "-b", "local", "--track", "origin/main");
    const hash = remoteCommit("b.txt", "b\n");
    expect(await call<GitPullOutput>(["git", "pull"], { cwd: repo })).toEqual({ remote: "origin", branch: "main", commits: 1, fastForward: true });
    expect(git(repo, "rev-parse", "HEAD").trim()).toBe(hash);
  });

  it("pulls from the remote of the upstream when that is not origin", async () => {
    git(repo, "remote", "rename", "origin", "up");
    remoteCommit("b.txt", "b\n");
    expect(await call<GitPullOutput>(["git", "pull"], { cwd: repo })).toMatchObject({ remote: "up", branch: "main", commits: 1 });
    await expect(call(["git", "pull"], { cwd: repo, remote: "origin" })).rejects.toThrow(/origin/);
  });

  it("pulls a branch that the caller names from the remote of the current branch, and not from origin", async () => {
    git(repo, "remote", "rename", "origin", "up");
    remoteCommit("b.txt", "b\n");
    expect(await call<GitPullOutput>(["git", "pull"], { cwd: repo, branch: "main" })).toMatchObject({ remote: "up", branch: "main", commits: 1 });
  });

  it("pulls a branch that the caller names from origin when the upstream is a local branch", async () => {
    git(repo, "checkout", "-q", "-b", "local", "--track", "main");
    remoteCommit("b.txt", "b\n");
    expect(await call<GitPullOutput>(["git", "pull"], { cwd: repo, branch: "main" })).toMatchObject({ remote: "origin", branch: "main", commits: 1 });
  });

  it("refuses a detached HEAD with no branch, and pulls the branch that the caller names", async () => {
    git(repo, "checkout", "-q", "--detach");
    remoteCommit("b.txt", "b\n");
    await expect(call(["git", "pull"], { cwd: repo })).rejects.toThrow(/HEAD is detached/);
    expect(existsSync(join(repo, "b.txt"))).toBe(false);
    expect(await call<GitPullOutput>(["git", "pull"], { cwd: repo, branch: "main" })).toMatchObject({ branch: "main", commits: 1 });
  });

  it("pulls into a repository with no commit", async () => {
    const fresh = join(base, "fresh");
    initRepo(fresh);
    git(fresh, "remote", "add", "origin", origin);
    expect(await call<GitPullOutput>(["git", "pull"], { cwd: fresh })).toEqual({ remote: "origin", branch: "main", commits: 1, fastForward: true });
    expect(readFileSync(join(fresh, "a.txt"), "utf8")).toBe("one\n");
  });
});

describe("git.push", () => {
  const push = (input: object): Promise<GitPushOutput> => call<GitPushOutput>(["git", "push"], { cwd: repo, ...input });

  it("counts the commits of the pushed branch, and not of HEAD", async () => {
    git(repo, "checkout", "-q", "-b", "topic");
    commit(repo, "b.txt", "b\n");
    commit(repo, "c.txt", "c\n");
    git(repo, "checkout", "-q", "main");
    // A new branch of the remote: only the two commits are new there, and not the history
    expect(await push({ branch: "topic" })).toEqual({ remote: "origin", branch: "topic", commits: 2 });
    expect(await push({ branch: "topic" })).toMatchObject({ commits: 0 });
    git(repo, "checkout", "-q", "topic");
    commit(repo, "d.txt", "d\n");
    git(repo, "checkout", "-q", "main");
    expect(await push({ branch: "topic" })).toMatchObject({ commits: 1 });
    expect(await push({ branch: "topic:renamed" })).toMatchObject({ commits: 0 });
    expect(await push({ branch: ":renamed" })).toMatchObject({ commits: 0 });
  });

  it("counts from the commit that the remote had, after a forced push and with an old remote ref", async () => {
    commit(repo, "b.txt", "b\n");
    await push({});
    git(repo, "reset", "-q", "--hard", "HEAD~1");
    commit(repo, "c.txt", "c\n");
    commit(repo, "d.txt", "d\n");
    expect(await push({ force: true })).toMatchObject({ commits: 2 });
    // The remote moved, and this repository did not fetch: it does not have the old commit of the remote
    remoteCommit("z.txt", "z\n");
    commit(repo, "e.txt", "e\n");
    expect(await push({ force: true })).toMatchObject({ commits: 1 });
  });

  it("pushes the current branch also when a tag has the same name", async () => {
    git(repo, "checkout", "-q", "-b", "v1");
    git(repo, "tag", "v1");
    const hash = commit(repo, "b.txt", "b\n");
    expect(await push({})).toEqual({ remote: "origin", branch: "v1", commits: 1 });
    expect(git(origin, "rev-parse", "refs/heads/v1").trim()).toBe(hash);
  });

  it("gives the error of git for a branch that does not exist", async () => {
    await expect(push({ branch: "nothing" })).rejects.toThrow(/src refspec nothing does not match any/);
  });
});

describe("a repository that git cannot read", () => {
  const PREDICATES = ["hasChanges", "hasStagedChanges", "hasUnstagedChanges", "hasUntrackedFiles"];

  it("is an error of each change predicate with a damaged index, and not the answer false", async () => {
    writeFileSync(join(repo, "a.txt"), "changed\n");
    writeFileSync(join(repo, ".git", "index"), "no index\n");
    for (const name of [...PREDICATES, "isClean"]) await expect(call(["git", name], { cwd: repo }), name).rejects.toThrow(/index file|bad signature/);
  });

  it("is an error of each predicate and of git.stash.list for a repository of another user", async () => {
    writeFileSync(join(repo, "a.txt"), "changed\n");
    git(repo, "stash", "push", "-q");
    vi.stubEnv("GIT_TEST_ASSUME_DIFFERENT_OWNER", "1");
    try {
      for (const name of [...PREDICATES, "hasLocalCommits"]) await expect(call(["git", name], { cwd: repo }), name).rejects.toThrow(/git .* failed/);
      await expect(call(["git", "stash", "list"], { cwd: repo })).rejects.toThrow(/dubious ownership/);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("is an error of each predicate with a damaged HEAD, also from a folder in it", async () => {
    mkdirSync(join(repo, "sub"));
    writeFileSync(join(repo, ".git", "HEAD"), "");
    for (const name of [...PREDICATES, "hasLocalCommits"]) await expect(call(["git", name], { cwd: join(repo, "sub") }), name).rejects.toThrow(/git .* failed .*(?:not a git repository|unknown option)/is);
  });
});

describe("git.stash.*", () => {
  it("give the error of git when pop, apply and drop fail", async () => {
    const error = expect.stringMatching(/stash@\{4\}|only has|not a valid reference|No stash entries/i);
    expect(await call<GitStashPopOutput>(["git", "stash", "pop"], { cwd: repo, index: 4 })).toEqual({ applied: false, ref: "stash@{4}", dropped: false, error });
    expect(await call<GitStashApplyOutput>(["git", "stash", "apply"], { cwd: repo, index: 4 })).toEqual({ applied: false, ref: "stash@{4}", error });
    expect(await call<GitStashDropOutput>(["git", "stash", "drop"], { cwd: repo, index: 4 })).toEqual({ dropped: false, ref: "stash@{4}", error });
  });
});

describe("git.branch.list", () => {
  it("gives only the branches that exist, with their exact names", async () => {
    git(repo, "branch", "a|b");
    git(repo, "branch", "v1");
    git(repo, "tag", "v1");
    git(repo, "remote", "set-head", "origin", "main");
    git(repo, "checkout", "-q", "--detach");
    const { branches, current } = await call<GitBranchListOutput>(["git", "branch", "list"], { cwd: repo, remote: true });
    expect(current).toBe("HEAD");
    expect(branches).toEqual([
      { name: "a|b", current: false, remote: false },
      { name: "main", current: false, remote: false, tracking: "origin/main" },
      { name: "v1", current: false, remote: false },
      { name: "origin/main", current: false, remote: true },
    ]);
    // Each local name is a branch that git checks out
    for (const branch of branches.filter((item) => !item.remote)) git(repo, "switch", "-q", branch.name);
    expect((await call<GitBranchListOutput>(["git", "branch", "list"], { cwd: repo })).current).toBe("v1");
  });
});

describe("git.status", () => {
  it("marks a file with a conflict as unmerged", async () => {
    git(repo, "checkout", "-q", "-b", "side");
    commit(repo, "a.txt", "side\n");
    git(repo, "checkout", "-q", "main");
    commit(repo, "a.txt", "ours\n");
    expect(() => git(repo, "merge", "side")).toThrow();
    expect((await call<GitStatusOutput>(["git", "status"], { cwd: repo })).files).toEqual([{ path: "a.txt", status: "unmerged", staged: false }]);
  });

  it("gives the change in the index and the change in the working tree of one file", async () => {
    git(repo, "mv", "a.txt", "b.txt");
    writeFileSync(join(repo, "b.txt"), "one\nmore\n");
    const { files } = await call<GitStatusOutput>(["git", "status"], { cwd: repo });
    // git calls it a rename only when the staged text is equal: the index has the old text
    expect(files).toEqual([{ path: "b.txt", from: "a.txt", status: "renamed", staged: true, index: "renamed", worktree: "modified" }]);
  });

  it("gives paths from cwd that git.add and git.restore take", async () => {
    mkdirSync(join(repo, "sub", "deep"), { recursive: true });
    commit(repo, "sub/a", "a\n");
    writeFileSync(join(repo, "sub", "a"), "changed\n");
    writeFileSync(join(repo, "top.txt"), "new\n");
    mkdirSync(join(repo, "other"));
    writeFileSync(join(repo, "other", "x"), "x\n");
    const cwd = join(repo, "sub");
    const paths = async (input: object): Promise<string[]> => (await call<GitStatusOutput>(["git", "status"], { cwd, ...input })).files.map((file) => file.path);
    expect(await paths({})).toEqual(["sub/a", "other/", "top.txt"]);
    const fromCwd = await paths({ pathsFrom: "cwd" });
    expect(fromCwd).toEqual(["a", "../other/", "../top.txt"]);
    expect((await call<GitAddOutput>(["git", "add"], { cwd, paths: fromCwd })).staged).toEqual(["other/x", "sub/a", "top.txt"]);
    await call(["git", "restore"], { cwd, paths: ["a"], staged: true, worktree: true });
    expect(readFileSync(join(cwd, "a"), "utf8")).toBe("a\n");
  });
});

describe("git.hasUntrackedFiles", () => {
  it("sees the whole repository from a folder of it, as git.hasChanges does", async () => {
    mkdirSync(join(repo, "sub"));
    commit(repo, "sub/a", "a\n");
    const cwd = join(repo, "sub");
    const value = async (name: string): Promise<boolean> => (await call<GitPredicateOutput>(["git", name], { cwd })).value;
    expect([await value("hasUntrackedFiles"), await value("hasChanges"), await value("isClean")]).toEqual([false, false, true]);
    writeFileSync(join(repo, "top.txt"), "new\n");
    expect([await value("hasUntrackedFiles"), await value("hasChanges"), await value("isClean")]).toEqual([true, true, false]);
  });
});

describe("git.clone", () => {
  it("gives the folder of an absolute dest with a cwd", async () => {
    const dest = join(realpathSync(base), "elsewhere");
    expect(await call<GitCloneOutput>(["git", "clone"], { cwd: repo, url: origin, dest })).toEqual({ path: dest, branch: "main" });
  });

  it("gives the branch of a clone of a repository with no commit", async () => {
    const empty = join(base, "empty.git");
    git(base, "init", "-q", "--bare", "--initial-branch=trunk", empty);
    expect(await call<GitCloneOutput>(["git", "clone"], { cwd: base, url: empty, dest: "copy" })).toEqual({ path: join(base, "copy"), branch: "trunk" });
    rmSync(join(base, "copy"), { recursive: true });
  });
});
