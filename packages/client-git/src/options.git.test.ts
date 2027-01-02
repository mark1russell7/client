/**
 * The effect of the options. Each case starts the procedure two times in two equal copies of the repositories: with the
 * option, and without it. The two answers are different. A procedure that ignores the option thus fails its case, and a case
 * that does not depend on its option fails too.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import type { ProcedurePath } from "@procedures/client";
import { call, git, initRepo, useRepos } from "../test/repos.js";
import type { GitBranchOutput, GitDiffOutput, GitInitOutput, GitLogOutput, GitMergeOutput, GitNameStatusOutput, GitPullOutput, GitStashExportOutput, GitStatusOutput, GitWorktreeAddOutput } from "./types.js";

const repos = useRepos();

interface OptionCase {
  readonly path: ProcedurePath;
  /** The option, and the value that the case gives it. */
  readonly option: string;
  readonly value: unknown;
  /** The other fields of the input. */
  readonly input?: Record<string, unknown>;
  /** This function changes the repositories before the start of the procedure. */
  readonly setup?: () => void;
  /** This function gives the fact that the option changes. The output is undefined when the procedure failed. */
  readonly see: (output: unknown) => unknown;
  readonly expected: unknown;
  readonly without: unknown;
}

const at = (...parts: string[]): string => join(repos.repo, ...parts);
const write = (name: string, text: string): void => writeFileSync(at(name), text);
const run = (...args: string[]): string => git(repos.repo, ...args).trim();
const commit = (name: string, text: string, message: string): void => {
  write(name, text);
  run("add", name);
  run("commit", "-q", "-m", message);
};
const subjects = (...args: string[]): string[] => git(repos.repo, "log", "--format=%s", ...args).split("\n").filter(Boolean);
const has = (folder: string, ref: string): boolean => git(folder, "for-each-ref", "--format=%(refname)", ref) !== "";
const text = (name: string): string | undefined => (existsSync(at(name)) ? readFileSync(at(name), "utf8") : undefined);

/** A branch `topic` with one more commit, and `main` checked out. */
const topic = (): void => {
  run("checkout", "-q", "-b", "topic");
  commit("topic.txt", "topic\n", "on topic");
  run("checkout", "-q", "main");
};
/** A branch `topic` with one more commit, and one other commit on `main`. */
const fork = (): void => {
  topic();
  commit("main.txt", "main\n", "on main");
};
/** Two stashes of two days: `stash@{0}` has the text "new", and `stash@{1}` has the text "old". */
const stashes = (): void => {
  for (const name of ["old", "new"]) {
    write("a.txt", `${name}\n`);
    process.env["GIT_COMMITTER_DATE"] = name === "old" ? "2026-01-01T00:00:00Z" : "2026-01-02T00:00:00Z";
    run("stash", "push", "-q", "-m", name);
    delete process.env["GIT_COMMITTER_DATE"];
  }
};
/** One new commit in origin on the branch, from another clone. */
const inOrigin = (branch: string): void => {
  const other = repos.otherClone();
  git(other, "checkout", "-q", "-B", branch);
  writeFileSync(join(other, "other.txt"), "other\n");
  git(other, "add", "other.txt");
  git(other, "commit", "-q", "-m", "from other");
  git(other, "push", "-q", "origin", branch);
};
/**
 * A second remote `backup`, an empty bare repository, or one with the branch `main`. The push is before the remote, because
 * a push to the path of a remote can write the tracking reference of that remote.
 */
const backup = (withMain = false): void => {
  initRepo(join(repos.base, "backup.git"), "--bare");
  if (withMain) run("push", "-q", join(repos.base, "backup.git"), "main");
  run("remote", "add", "backup", join(repos.base, "backup.git"));
};
/** A patch of `a.txt` for `git.stash.import`. `git apply` reads the times of the index, and `git status` makes them new after the copy. */
const PATCH = {
  input: { patch: "diff --git a/a.txt b/a.txt\n--- a/a.txt\n+++ b/a.txt\n@@ -1 +1 @@\n-one\n+two\n" },
  setup: (): void => void run("status"),
};
const messages = (output: unknown): string[] => (output as GitLogOutput).commits.map((one) => one.message);
const files = (output: unknown): string[] => (output as GitDiffOutput).files.map((file) => file.path);
const stashList = (): string[] => git(repos.repo, "stash", "list", "--format=%gs").split("\n").filter(Boolean);

const CASES: readonly OptionCase[] = [
  { path: ["git", "status"], option: "short", value: true, setup: () => write("a.txt", "two\n"), see: (output) => (output as GitStatusOutput).lines, expected: [" M a.txt"], without: undefined },
  {
    path: ["git", "add"], option: "all", value: true, see: () => run("diff", "--cached", "--name-only"), expected: "a.txt\nsub/new.txt", without: "sub/new.txt",
    setup: () => {
      mkdirSync(at("sub"));
      write("sub/new.txt", "new\n");
      write("a.txt", "two\n");
    },
    get input() {
      return { cwd: at("sub") };
    },
  },
  { path: ["git", "log"], option: "oneline", value: true, see: (output) => (output as GitLogOutput).lines?.map((line) => line.replace(/^[0-9a-f]+ /, "")), expected: ["first"], without: undefined },
  { path: ["git", "nameStatus"], option: "to", value: "HEAD~1", input: { ref: "HEAD~2" }, setup: () => (commit("b.txt", "b\n", "b"), commit("c.txt", "c\n", "c")), see: (output) => (output as GitNameStatusOutput).entries.map((entry) => entry.path), expected: ["b.txt"], without: ["b.txt", "c.txt"] },
  { path: ["git", "nameStatus"], option: "staged", value: true, setup: () => write("a.txt", "two\n"), see: (output) => (output as GitNameStatusOutput).entries.length, expected: 0, without: 1 },
  {
    path: ["git", "clone"], option: "depth", value: 1, setup: () => inOrigin("main"), see: () => git(join(repos.base, "copy"), "rev-list", "--count", "HEAD").trim(), expected: "1", without: "2",
    get input() {
      return { cwd: repos.base, url: pathToFileURL(repos.origin).href, dest: "copy" };
    },
  },
  { path: ["git", "branch"], option: "list", value: true, input: { name: "topic" }, see: (output) => [(output as GitBranchOutput).branches?.length, has(repos.repo, "refs/heads/topic")], expected: [1, false], without: [undefined, true] },
  { path: ["git", "log"], option: "ref", value: "topic", setup: topic, see: messages, expected: ["on topic", "first"], without: ["first"] },
  { path: ["git", "log"], option: "count", value: 1, setup: () => commit("a.txt", "two\n", "second"), see: messages, expected: ["second"], without: ["second", "first"] },
  { path: ["git", "diff"], option: "ref", value: "HEAD~1", setup: () => commit("a.txt", "two\n", "second"), see: files, expected: ["a.txt"], without: [] },
  {
    path: ["git", "diff"], option: "staged", value: true, see: files, expected: ["staged.txt"], without: ["a.txt"],
    setup: () => {
      write("staged.txt", "staged\n");
      run("add", "staged.txt");
      write("a.txt", "two\n");
    },
  },
  {
    path: ["git", "init"], option: "bare", value: true, see: (output) => existsSync(join((output as GitInitOutput).path, ".git")), expected: false, without: true,
    get input() {
      return { cwd: repos.base };
    },
  },
  { path: ["git", "commit"], option: "amend", value: true, input: { message: "other text" }, setup: () => (write("a.txt", "two\n"), run("add", "a.txt")), see: () => subjects(), expected: ["other text"], without: ["other text", "first"] },
  { path: ["git", "commit"], option: "all", value: true, input: { message: "second" }, setup: () => write("a.txt", "two\n"), see: () => subjects(), expected: ["second", "first"], without: ["first"] },
  { path: ["git", "push"], option: "remote", value: "backup", setup: () => backup(), see: () => has(join(repos.base, "backup.git"), "refs/heads/main"), expected: true, without: false },
  { path: ["git", "push"], option: "branch", value: "topic", setup: topic, see: () => has(repos.origin, "refs/heads/topic"), expected: true, without: false },
  { path: ["git", "push"], option: "force", value: true, setup: () => run("commit", "-q", "--amend", "-m", "other first"), see: () => git(repos.origin, "log", "--format=%s", "main").trim(), expected: "other first", without: "first" },
  { path: ["git", "push"], option: "setUpstream", value: true, setup: () => run("checkout", "-q", "-b", "topic"), see: () => run("for-each-ref", "--format=%(upstream:short)", "refs/heads/topic"), expected: "origin/topic", without: "" },
  { path: ["git", "pull"], option: "branch", value: "topic", setup: () => inOrigin("topic"), see: () => subjects(), expected: ["from other", "first"], without: ["first"] },
  { path: ["git", "pull"], option: "rebase", value: true, setup: () => (inOrigin("main"), run("config", "pull.rebase", "false"), commit("main.txt", "main\n", "on main")), see: (output) => [subjects("--merges").length, (output as GitPullOutput).fastForward], expected: [0, false], without: [1, true] },
  { path: ["git", "fetch"], option: "branch", value: "topic", setup: () => (inOrigin("topic"), git(join(repos.base, "other"), "push", "-q", "origin", "HEAD:refs/heads/second")), see: () => [has(repos.repo, "refs/remotes/origin/topic"), has(repos.repo, "refs/remotes/origin/second")], expected: [true, false], without: [true, true] },
  { path: ["git", "fetch"], option: "remote", value: "backup", setup: () => backup(true), see: () => has(repos.repo, "refs/remotes/backup/main"), expected: true, without: false },
  { path: ["git", "fetch"], option: "prune", value: true, setup: () => run("update-ref", "refs/remotes/origin/gone", "HEAD"), see: () => has(repos.repo, "refs/remotes/origin/gone"), expected: false, without: true },
  {
    path: ["git", "clone"], option: "branch", value: "topic", setup: () => inOrigin("topic"), see: () => existsSync(join(repos.base, "copy", "other.txt")), expected: true, without: false,
    get input() {
      return { cwd: repos.base, url: repos.origin, dest: "copy" };
    },
  },
  { path: ["git", "checkout"], option: "create", value: true, input: { ref: "new" }, see: () => run("symbolic-ref", "--short", "HEAD"), expected: "new", without: "main" },
  { path: ["git", "restore"], option: "worktree", value: true, input: { paths: ["a.txt"], staged: true }, setup: () => (write("a.txt", "two\n"), run("add", "a.txt")), see: () => text("a.txt"), expected: "one\n", without: "two\n" },
  { path: ["git", "worktree", "add"], option: "ref", value: "topic", input: { path: "../tree" }, setup: topic, see: () => existsSync(join(repos.base, "tree", "topic.txt")), expected: true, without: false },
  { path: ["git", "worktree", "add"], option: "branch", value: "other", input: { path: "../tree" }, see: (output) => (output as GitWorktreeAddOutput).branch, expected: "other", without: "tree" },
  { path: ["git", "worktree", "add"], option: "detach", value: true, input: { path: "../tree" }, see: (output) => (output as GitWorktreeAddOutput).branch, expected: undefined, without: "tree" },
  { path: ["git", "branch"], option: "remote", value: true, see: (output) => (output as GitBranchOutput).branches?.some((one) => one.remote), expected: true, without: false },
  { path: ["git", "branch"], option: "delete", value: true, input: { name: "topic" }, setup: () => run("branch", "topic"), see: () => has(repos.repo, "refs/heads/topic"), expected: false, without: true },
  { path: ["git", "branch", "list"], option: "remote", value: true, see: (output) => (output as GitBranchOutput).branches?.some((one) => one.remote), expected: true, without: false },
  { path: ["git", "branch", "add"], option: "startPoint", value: "topic", input: { name: "next" }, setup: topic, see: () => subjects("next"), expected: ["on topic", "first"], without: ["first"] },
  { path: ["git", "branch", "delete"], option: "force", value: true, input: { name: "topic" }, setup: topic, see: () => has(repos.repo, "refs/heads/topic"), expected: false, without: true },

  { path: ["git", "stash", "push"], option: "message", value: "half done", setup: () => write("a.txt", "two\n"), see: () => stashList()[0]?.endsWith(": half done"), expected: true, without: false },
  { path: ["git", "stash", "push"], option: "includeUntracked", value: true, setup: () => (write("a.txt", "two\n"), write("new.txt", "new\n")), see: () => text("new.txt"), expected: undefined, without: "new\n" },
  { path: ["git", "stash", "push"], option: "keepIndex", value: true, setup: () => (write("a.txt", "two\n"), run("add", "a.txt")), see: () => text("a.txt"), expected: "two\n", without: "one\n" },
  { path: ["git", "stash", "push"], option: "paths", value: ["a.txt"], setup: () => (commit("b.txt", "b\n", "b"), write("a.txt", "two\n"), write("b.txt", "changed\n")), see: () => [text("a.txt"), text("b.txt")], expected: ["one\n", "changed\n"], without: ["one\n", "b\n"] },
  { path: ["git", "stash", "pop"], option: "index", value: 1, setup: stashes, see: () => [text("a.txt"), stashList()], expected: ["old\n", ["On main: new"]], without: ["new\n", ["On main: old"]] },
  { path: ["git", "stash", "apply"], option: "index", value: 1, setup: stashes, see: () => text("a.txt"), expected: "old\n", without: "new\n" },
  { path: ["git", "stash", "drop"], option: "index", value: 1, setup: stashes, see: () => stashList(), expected: ["On main: new"], without: ["On main: old"] },
  { path: ["git", "stash", "export"], option: "index", value: 1, setup: stashes, see: (output) => [(output as GitStashExportOutput).patch.includes("+old"), (output as GitStashExportOutput).message], expected: [true, "On main: old"], without: [false, "On main: new"] },
  { path: ["git", "stash", "import"], option: "message", value: "from a file", see: () => stashList(), expected: ["On main: from a file"], without: ["On main: Imported stash"], ...PATCH },
  { path: ["git", "stash", "import"], option: "includeUntracked", value: true, see: () => text("new.txt"), expected: undefined, without: "new\n", ...PATCH, setup: () => (PATCH.setup(), write("new.txt", "new\n")) },

  { path: ["git", "merge"], option: "fastForward", value: "never", input: { ref: "topic" }, setup: topic, see: (output) => [(output as GitMergeOutput).fastForward, subjects("--merges").length], expected: [false, 1], without: [true, 0] },
  { path: ["git", "merge"], option: "message", value: "join the topic", input: { ref: "topic" }, setup: fork, see: () => subjects("-1"), expected: ["join the topic"], without: ["Merge branch 'topic'"] },
  {
    path: ["git", "rebase"], option: "onto", value: "base", input: { upstream: "topic" }, see: () => subjects(), expected: ["on next", "on base", "first"], without: ["on next", "on topic", "first"],
    setup: () => {
      run("checkout", "-q", "-b", "base");
      commit("base.txt", "base\n", "on base");
      run("checkout", "-q", "main");
      topic();
      run("checkout", "-q", "-b", "next", "topic");
      commit("next.txt", "next\n", "on next");
    },
  },
  { path: ["git", "rebase"], option: "branch", value: "topic", input: { upstream: "main" }, setup: fork, see: () => subjects("topic"), expected: ["on topic", "on main", "first"], without: ["on topic", "first"] },
  {
    path: ["git", "ref", "update"], option: "message", value: "move by a test", setup: () => commit("a.txt", "two\n", "second"), see: () => run("reflog", "-1", "--format=%gs", "main"), expected: "move by a test", without: "",
    get input() {
      return { ref: "refs/heads/main", hash: run("rev-parse", "HEAD~1"), old: run("rev-parse", "HEAD") };
    },
  },
];

describe("an option of a procedure has its effect", () => {
  it.each(CASES.map((one) => [`${one.path.join(".")} ${one.option}`, one] as const))("%s", async (_name, one) => {
    const see = async (extra: object): Promise<unknown> => {
      repos.useCopyOf(join(repos.shared, "template"));
      one.setup?.();
      const output = await call(one.path, { cwd: repos.repo, ...one.input, ...extra }).catch(() => undefined);
      return one.see(output);
    };
    expect(await see({ [one.option]: one.value })).toEqual(one.expected);
    expect(await see({})).toEqual(one.without);
    expect(one.expected).not.toEqual(one.without);
  });
});
