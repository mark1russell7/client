/**
 * The tests of the synchronous reads of git files. Each test against git compares the result of the files with the answer
 * of git for the same repository.
 */

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseWorktrees } from "./procedures/git/worktree/list.js";
import { applyDelta, cleanFromFiles, GitRepoFiles, nodeGitFileAccess, parseIndex, worktreesFromFiles } from "./repo-files.js";

describe("applyDelta", () => {
  it("copies from the base and inserts new bytes, and refuses a delta for another base", () => {
    const base = Buffer.from("hello world");
    // Base size 11, result size 13. Copy 6 bytes from 0 ("hello "), insert "big ", copy 3 bytes from 6 ("wor").
    const delta = Buffer.from([11, 13, 0x91, 0, 6, 4, ...Buffer.from("big "), 0x91, 6, 3]);
    expect(applyDelta(base, delta)?.toString()).toBe("hello big wor");
    expect(applyDelta(Buffer.from("short"), delta)).toBeNull();
    expect(applyDelta(base, Buffer.from([11, 13, 0]))).toBeNull();
  });
});

describe("parseIndex", () => {
  it("gives null for a file that is not an index", () => {
    expect(parseIndex(Buffer.from("not an index of git, but long enough"))).toBeNull();
  });
});

/** The tests against git need git. */
const hasGit = ((): boolean => {
  try {
    execFileSync("git", ["--version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();

// The tests load no procedure module: each repository comes from git, with no global or system settings.
describe.skipIf(!hasGit)("the reads of git files, against git", { timeout: 180_000 }, () => {
  const repos = { base: "", repo: "" };
  let env: NodeJS.ProcessEnv = {};
  const git = (cwd: string, ...args: string[]): string => execFileSync("git", args, { cwd, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

  beforeEach(() => {
    repos.base = realpathSync(mkdtempSync(join(tmpdir(), "client-git-files-")));
    repos.repo = join(repos.base, "repo");
    const config = join(repos.base, "gitconfig");
    writeFileSync(config, ["[user]", "name = Test", "email = test@example.com", "[core]", "autocrlf = false", "[commit]", "gpgsign = false", "[maintenance]", "auto = false", "[gc]", "auto = 0", ""].join("\n"));
    env = { ...process.env, GIT_CONFIG_GLOBAL: config, GIT_CONFIG_NOSYSTEM: "1", GIT_CEILING_DIRECTORIES: tmpdir() };
    git(repos.base, "init", "-q", "--bare", "--initial-branch=main", "origin.git");
    git(repos.base, "init", "-q", "--initial-branch=main", "repo");
    writeFileSync(join(repos.repo, "a.txt"), "one\n");
    git(repos.repo, "add", "a.txt");
    git(repos.repo, "commit", "-q", "-m", "first");
    git(repos.repo, "remote", "add", "origin", join(repos.base, "origin.git"));
    git(repos.repo, "push", "-q", "-u", "origin", "main");
  });

  afterEach(() => rmSync(repos.base, { recursive: true, force: true, maxRetries: 5 }));

  const files = nodeGitFileAccess();

  /** The path with its links and short names resolved, so two spellings of one folder compare equal. */
  const real = (path: string): string => {
    try {
      return realpathSync.native(path);
    } catch {
      // A missing folder (a prunable tree) keeps its spelling, with the separators of git.
      return path.replace(/\\/g, "/");
    }
  };

  /** This function adds a pushed tree, and makes its files older than its index, as a tree that waited for a day. */
  const addTree = (branch: string): string => {
    const path = join(repos.base, "trees", branch);
    git(repos.repo, "worktree", "add", "-q", "-b", branch, path);
    git(path, "push", "-q", "origin", `HEAD:${branch}`);
    const old = new Date(Date.now() - 3_600_000);
    const stack = [path];
    while (stack.length > 0) {
      const folder = stack.pop() as string;
      for (const entry of readdirSync(folder, { withFileTypes: true })) {
        if (entry.name === ".git") continue;
        const child = join(folder, entry.name);
        if (entry.isDirectory()) stack.push(child);
        else utimesSync(child, old, old);
      }
    }
    // A mixed reset writes the new data of the files into the index, after the files.
    git(path, "reset", "-q");
    return path;
  };

  const repoOf = (): GitRepoFiles => new GitRepoFiles(join(repos.repo, ".git"), files);

  it("gives the worktrees of git worktree list, also a locked and a prunable tree", () => {
    addTree("one");
    const locked = addTree("locked");
    git(repos.repo, "worktree", "lock", locked);
    rmSync(addTree("gone"), { recursive: true, force: true });
    const byFiles = worktreesFromFiles(repos.repo, repoOf(), files);
    expect(byFiles).not.toBeNull();
    const byGit = parseWorktrees(git(repos.repo, "worktree", "list", "--porcelain", "-z"));
    const facts = (list: readonly { path: string; head?: string | null | undefined; branch?: string | null | undefined; locked: boolean; prunable: boolean }[]): unknown[] =>
      list.map((tree) => ({ path: real(tree.path), head: tree.head ?? null, branch: tree.branch ?? null, locked: tree.locked, prunable: tree.prunable }));
    expect(facts(byFiles ?? [])).toEqual(facts(byGit));
  });

  it("counts the commits on no remote as git rev-list does, with packed and loose objects", () => {
    const ahead = addTree("ahead");
    git(repos.repo, "gc", "-q");
    for (const text of ["second\n", "third\n"]) {
      writeFileSync(join(ahead, "a.txt"), text);
      git(ahead, "add", "a.txt");
      git(ahead, "commit", "-q", "-m", text.trim());
    }
    const repo = repoOf();
    const head = git(ahead, "rev-parse", "HEAD").trim();
    const byGit = Number(git(ahead, "rev-list", "--count", head, "--not", "--remotes").trim());
    expect(byGit).toBe(2);
    expect(repo.unpushed(head)).toBe(byGit);
    expect(repo.ref("refs/heads/ahead")).toBe(head);
    expect(repo.commit(head)?.tree).toBe(git(ahead, "rev-parse", "HEAD^{tree}").trim());
  });

  it("tells a clean tree only when git status gives no line, and is never sure of a wrong answer", () => {
    writeFileSync(join(repos.repo, ".gitignore"), "node_modules\n*.log\n");
    git(repos.repo, "add", ".gitignore");
    git(repos.repo, "commit", "-q", "-m", "ignore");
    git(repos.repo, "push", "-q", "origin", "HEAD:main");
    const trees = { clean: addTree("clean"), ignored: addTree("ignored"), changed: addTree("changed"), untracked: addTree("untracked"), staged: addTree("staged") };
    mkdirSync(join(trees.ignored, "node_modules", "x"), { recursive: true });
    writeFileSync(join(trees.ignored, "node_modules", "x", "index.js"), "");
    writeFileSync(join(trees.ignored, "debug.log"), "");
    writeFileSync(join(trees.changed, ".gitignore"), "other\n");
    writeFileSync(join(trees.untracked, "new.txt"), "");
    writeFileSync(join(trees.staged, "new.txt"), "");
    git(trees.staged, "add", "new.txt");
    const repo = repoOf();
    for (const [name, path] of Object.entries(trees)) {
      const clean = git(path, "status", "--porcelain", "--untracked-files=normal") === "";
      const byFiles = cleanFromFiles(path, repo, files);
      // A sure answer must be the answer of git. `null` sends the tree to git status.
      if (byFiles !== null) expect([name, byFiles]).toEqual([name, clean]);
      expect([name, clean]).toEqual([name, name === "clean" || name === "ignored"]);
    }
    expect(cleanFromFiles(trees.clean, repo, files)).toBe(true);
    expect(cleanFromFiles(trees.ignored, repo, files)).toBe(true);
  });
});
