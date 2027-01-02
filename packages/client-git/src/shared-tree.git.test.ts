/**
 * The guard of a shared checkout against the real git. Each command that the guard permits runs in a checkout with uncommitted
 * files, and the files stay. The texts of the refusals and the options of git before the command have tests here too.
 */

import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { beforeEach, describe, expect, it } from "vitest";
import { git, useRepos } from "../test/repos.js";
import { gitTry } from "./procedures/git/run.js";
import { gitSubcommand, REFUSED_COMMANDS, sharedTreeRefusal } from "./shared-tree.js";

const repos = useRepos();

describe("a permitted command in a checkout with uncommitted files", () => {
  /** The uncommitted files of another session: a changed file, a staged change with a second change, and a new file. */
  const OTHERS = ["a.txt", "staged.txt", "new.txt"] as const;

  beforeEach(() => {
    const commit = (name: string, text: string, message: string): void => {
      writeFileSync(join(repos.repo, name), text);
      git(repos.repo, "add", name);
      git(repos.repo, "commit", "-q", "-m", message);
    };
    commit("staged.txt", "one\n", "staged");
    commit("mine.txt", "one\n", "mine");
    git(repos.repo, "checkout", "-q", "-b", "next");
    commit("next.txt", "one\n", "next");
    git(repos.repo, "checkout", "-q", "main");
    writeFileSync(join(repos.repo, "staged.txt"), "two\n");
    git(repos.repo, "add", "staged.txt");
    for (const name of OTHERS) writeFileSync(join(repos.repo, name), `the work in ${name}\n`);
    writeFileSync(join(repos.repo, "mine.txt"), "two\n");
  });

  const PERMITTED: readonly (readonly string[])[] = [
    ["status", "--porcelain=v1"],
    ["clean", "-n", "-d"],
    ["clean", "-nfdx"],
    ["fetch", "-q", "origin", "main"],
    ["push", "-q", "origin", "main:refs/heads/other"],
    ["add", "--", "mine.txt"],
    ["commit", "-q", "-m", "mine", "--", "mine.txt"],
    ["reset", "-q", "HEAD~1", "--", "mine.txt"],
    ["--literal-pathspecs", "checkout", "HEAD", "--", "mine.txt"],
    ["merge", "--ff-only", "-q", "next"],
    ["merge-tree", "--write-tree", "main", "next"],
    ["merge-base", "main", "next"],
    ["worktree", "add", "-q", "--detach", "../own", "next"],
  ];

  for (const args of PERMITTED) {
    it(`keeps them: git ${args.join(" ")}`, () => {
      expect(sharedTreeRefusal(args)).toBeNull();
      git(repos.repo, ...args);
      expect(OTHERS.map((name) => readFileSync(join(repos.repo, name), "utf8"))).toEqual(OTHERS.map((name) => `the work in ${name}\n`));
      expect(git(repos.repo, "show", ":staged.txt")).toBe("two\n");
      expect(readdirSync(join(repos.repo, ".git")).filter((name) => /^MERGE_|^rebase-/.test(name))).toEqual([]);
      expect(git(repos.repo, "stash", "list")).toBe("");
    });
  }
});

describe("the text of a refusal", () => {
  it("is true for the command, and tells what to do", () => {
    expect(new Set(REFUSED_COMMANDS.map((command) => sharedTreeRefusal([command])?.replace(`git ${command} `, ""))).size).toBe(REFUSED_COMMANDS.length);
    for (const command of ["reset", "checkout"]) {
      for (const rest of [["a.txt"], [], ["HEAD", "a.txt"]]) expect(sharedTreeRefusal([command, ...rest])).toContain(`Put -- before the paths: git ${command} -- a.txt`);
    }
    for (const option of ["--abort", "--continue", "--quit"]) {
      const text = sharedTreeRefusal(["merge", option]);
      expect(text).toContain(`git merge ${option} ends or goes on with a merge`);
      expect(text).not.toContain("--ff-only");
    }
  });

  it("comes for a merge with --ff and with --no-ff, because only --ff-only makes no merge commit", () => {
    for (const option of ["--ff", "--no-ff"]) expect(sharedTreeRefusal(["merge", option, "origin/main"])).toContain("without --ff-only");
  });

  it("comes for each clean that removes files", () => {
    for (const args of [["-f"], ["-fd"], ["-f", "--", "-n"], ["-n", "--no-dry-run", "-f"], ["-n", "-i"], ["-f", "-e", "-n"], ["-f", "n"]]) expect(sharedTreeRefusal(["clean", ...args]), args.join(" ")).not.toBeNull();
    for (const args of [["-n"], ["--dry-run"], ["-dn", "--", "src"]]) expect(sharedTreeRefusal(["clean", ...args]), args.join(" ")).toBeNull();
  });
});

describe("the options of git before the command", () => {
  // `@procedures/shell` has its own list for the names of the spans. This test fails when one of the two lists changes alone
  it("take a value here as in the spans of git", async () => {
    const options = [
      "-C", "-c", "--attr-source", "--config-env", "--exec-path", "--git-dir", "--namespace", "--super-prefix", "--work-tree",
      "-p", "-P", "--bare", "--glob-pathspecs", "--icase-pathspecs", "--literal-pathspecs", "--list-cmds", "--no-advice", "--no-lazy-fetch", "--no-optional-locks", "--no-pager", "--no-replace-objects", "--noglob-pathspecs",
    ];
    const capture = captureTelemetry();
    const stop = capture.register();
    try {
      for (const option of options) await gitTry([option, "log", "status"], { cwd: repos.base });
      const names = (await capture.spans()).map(({ name }) => name);
      expect(names).toEqual(options.map((option) => `git ${gitSubcommand([option, "log", "status"])}`));
    } finally {
      stop();
      await capture.shutdown();
    }
  });
});
