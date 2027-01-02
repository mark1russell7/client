/**
 * The guard of a shared checkout (`shared-tree.ts`) and the procedure `git.sharedTree.check`. No test here starts git. The
 * property tests take their seeds from `rigor-generators`, so each run reads the same cases.
 */

import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { call } from "../test/repos.js";
import { gitSubcommand, PERMITTED_COMMANDS, REFUSED_COMMANDS, sharedTreeRefusal } from "./shared-tree.js";

const holds = <T>(name: string, arb: fc.Arbitrary<T>, check: (value: T) => void): void => fc.assert(fc.property(arb, check), { seed: seedOf(`git shared tree: ${name}`), numRuns: 300 });

/** Arguments that are not a git command: paths, options and commit ids */
const word = fc.oneof(fc.constantFrom("-q", "--", "HEAD", "origin", "main", "a.txt", "--name-only", "-z", "--pathspec-file-nul"), fc.stringMatching(/^[a-z0-9./_]{1,12}$/));
const words = fc.array(word, { maxLength: 6 });
/** The same with no `--`, so each word can be an option */
const plainWords = words.map((list) => list.filter((arg) => arg !== "--"));
/** A path that names one file */
const path = fc.stringMatching(/^[a-z0-9_][a-z0-9_/]{0,8}[a-z0-9_]$/);
/** The options of git before the command */
const lead = fc.array(fc.constantFrom(["--literal-pathspecs"], ["-c", "core.quotepath=off"], ["--no-pager"], ["-C", "stash"]), { maxLength: 2 }).map((parts) => parts.flat());

/** The commands that the guard refuses at all times. The list is here, so a command that leaves the guard fails this test. */
const MUST_REFUSE = ["stash", "rebase", "pull", "clean", "switch", "restore", "am"] as const;

/** Commands that change no uncommitted file of another process */
const SAFE: readonly (readonly string[])[] = [
  [],
  ["--version"],
  ["status", "--porcelain=v1"],
  ["fetch", "-q", "origin", "main"],
  ["push", "-q", "origin", "abc:refs/heads/main"],
  ["--literal-pathspecs", "reset", "-q", "abc", "--pathspec-from-file=-", "--pathspec-file-nul"],
  ["--literal-pathspecs", "checkout", "abc", "--", "a.txt"],
  ["merge", "--ff-only", "-q", "origin/main"],
  ["merge", "--ff-only", "--no-autostash", "origin/main"],
  ["-c", "merge.autoStash=false", "merge", "--ff-only", "origin/main"],
  ["read-tree", "abc"],
  ["rm", "-r", "-q", "--cached", "--", "a.txt"],
  ["update-index", "--add", "--cacheinfo", "100644,abc,a.txt"],
  ["update-index", "--force-remove", "a.txt"],
  ["commit", "-q", "-m", "--all", "--", "a.txt"],
  ["commit", "-qmall", "--allow-empty"],
  ["diff", "--name-only", "-z"],
  ["apply", "--cached", "a.patch"],
  ["worktree", "add", "-q", "--detach", "folder"],
  ["worktree", "remove", "folder"],
  ["merge-file", "-p", "-q", "a", "b", "c"],
];

/** Commands that discard, hide or replace the uncommitted files of another process */
const UNSAFE: readonly (readonly string[])[] = [
  ["checkout", "--"],
  ["checkout", "HEAD", "--"],
  ["checkout", "--", "."],
  ["checkout", "--", "src/"],
  ["checkout", "--", ":/"],
  ["checkout", "--", "*.ts"],
  ["checkout", "--", ""],
  ["--literal-pathspecs", "checkout", "--", "."],
  ["reset", "--"],
  ["reset", "--har", "--", "a.txt"],
  ["reset", "--me"],
  ["checkout-index", "-f", "-a"],
  ["read-tree", "-u", "--reset", "HEAD"],
  ["read-tree", "-mu", "HEAD"],
  ["rm", "a.txt"],
  ["rm", "-f", "--", "--cached"],
  ["mv", "-f", "a.txt", "b.txt"],
  ["apply", "a.patch"],
  ["apply", "--index", "a.patch"],
  ["cherry-pick", "abc"],
  ["revert", "abc"],
  ["bisect", "reset"],
  ["sparse-checkout", "set", "src"],
  ["submodule", "update", "--force"],
  ["update-index", "--skip-worktree", "a.txt"],
  ["update-index", "--assume-unch", "a.txt"],
  ["commit", "-a"],
  ["commit", "-qam", "text"],
  ["commit", "--all"],
  ["diff", "--output=a.txt"],
  ["log", "--out", "a.txt"],
  ["merge-file", "a", "b", "c"],
  ["worktree", "remove", "--force", "folder"],
  ["worktree", "move", "a", "b"],
  ["an-alias"],
  ["merge", "--ff-only", "--no-ff", "origin/main"],
  ["merge", "--ff-only", "--ff", "origin/main"],
  ["merge", "-m", "--ff-only", "origin/main"],
  ["merge", "--ff-only", "--autostash", "origin/main"],
  ["merge", "--ff-only", "--autos", "origin/main"],
  ["-c", "merge.autoStash=true", "merge", "--ff-only", "origin/main"],
  ["-c", "merge.autostash", "merge", "--ff-only", "origin/main"],
  ["--config-env", "merge.autoStash=STASH", "merge", "--ff-only", "origin/main"],
  ["--config-env=merge.autoStash=STASH", "merge", "--ff-only", "origin/main"],
];

describe("sharedTreeRefusal", () => {
  it("lets a command run that changes no uncommitted file", () => {
    for (const args of SAFE) expect(sharedTreeRefusal(args), args.join(" ")).toBeNull();
  });

  it("refuses each command that can discard, hide or replace an uncommitted file", () => {
    for (const args of UNSAFE) expect(sharedTreeRefusal(args), args.join(" ")).not.toBeNull();
  });

  it("refuses each command that is not in its list, and names the list", () => {
    const unknown = fc.stringMatching(/^[a-z][a-z-]{0,14}$/).filter((name) => !PERMITTED_COMMANDS.includes(name) && !REFUSED_COMMANDS.includes(name));
    holds("unknown", fc.tuple(lead, unknown, words), ([before, command, after]) => {
      expect(sharedTreeRefusal([...before, command, ...after])).toMatch(new RegExp(`^git ${command} .*PERMITTED_COMMANDS`));
    });
    expect(PERMITTED_COMMANDS.filter((name) => REFUSED_COMMANDS.includes(name))).toEqual([]);
  });

  it("permits a checkout of the paths of the caller only, when it knows them", () => {
    const options = { ownPaths: ["a.txt", "src/b.ts"] };
    expect(sharedTreeRefusal(["checkout", "abc", "--", "a.txt", "src/b.ts"], options)).toBeNull();
    expect(sharedTreeRefusal(["checkout", "abc", "--", "a.txt", "src"], options)).toMatch(/"src".*ownPaths/);
    expect(sharedTreeRefusal(["checkout", "--", "a.txt"], { ownPaths: [] })).toMatch(/"a\.txt".*ownPaths/);
    expect(sharedTreeRefusal(["checkout", "--pathspec-from-file=-", "--pathspec-file-nul"], options)).toBeNull();
  });

  it("refuses with strict a checkout of paths with no list, and a merge that the configuration can give a stash", () => {
    expect(sharedTreeRefusal(["checkout", "--", "a.txt"], { strict: true })).toMatch(/ownPaths/);
    expect(sharedTreeRefusal(["checkout", "--", "a.txt"], { strict: true, ownPaths: ["a.txt"] })).toBeNull();
    expect(sharedTreeRefusal(["merge", "--ff-only", "origin/main"], { strict: true })).toMatch(/--no-autostash/);
    expect(sharedTreeRefusal(["merge", "--ff-only", "--no-autostash", "origin/main"], { strict: true })).toBeNull();
  });

  it("refuses a stash, a rebase and a pull, with any options before and any arguments after", () => {
    holds("refused", fc.tuple(lead, fc.constantFrom(...MUST_REFUSE), words), ([before, command, after]) => {
      const args = [...before, command, ...after];
      expect(gitSubcommand(args)).toBe(command);
      expect(sharedTreeRefusal(args)).toMatch(new RegExp(`^git ${command} `));
    });
    expect(sharedTreeRefusal(["rebase", "--autostash", "origin/main"])).not.toBeNull();
    expect(sharedTreeRefusal(["stash", "list"])).not.toBeNull();
    expect([...REFUSED_COMMANDS].sort()).toEqual([...MUST_REFUSE].sort());
  });

  it("refuses a reset that changes work files, also with paths", () => {
    holds("reset", fc.tuple(lead, fc.constantFrom("--hard", "--merge", "--keep"), plainWords, words), ([before, mode, a, b]) => {
      expect(sharedTreeRefusal([...before, "reset", ...a, mode, ...b, "--", "a.txt"])).toMatch(/changes the work files/);
    });
  });

  it("refuses a reset and a checkout with no paths, and lets them run with paths", () => {
    const noPaths = words.filter((list) => !list.includes("--") && !list.some((arg) => arg.startsWith("--pathspec-from-file")));
    holds("paths", fc.tuple(lead, fc.constantFrom("reset", "checkout"), noPaths, fc.array(path, { minLength: 1, maxLength: 4 })), ([before, command, after, paths]) => {
      expect(sharedTreeRefusal([...before, command, ...after])).toMatch(/with no paths/);
      expect(sharedTreeRefusal([...before, command, ...after, "--"])).toMatch(/with no paths/);
      const safe = after.filter((arg) => !["--hard", "--merge", "--keep"].includes(arg));
      expect(sharedTreeRefusal([...before, command, ...safe, "--", ...paths])).toBeNull();
    });
  });

  it("refuses a merge without --ff-only, and never refuses merge-tree or merge-base", () => {
    holds("merge", fc.tuple(lead, plainWords), ([before, after]) => {
      const plain = after.filter((arg) => arg !== "--ff-only");
      expect(sharedTreeRefusal([...before, "merge", ...plain])).toMatch(/--ff-only/);
      expect(sharedTreeRefusal([...before, "merge", "--ff-only", ...plain])).toBeNull();
      expect(sharedTreeRefusal([...before, "merge-tree", ...after])).toBeNull();
      expect(sharedTreeRefusal([...before, "merge-base", ...after])).toBeNull();
    });
  });

  it("reads the command after the options of git that take a value", () => {
    expect(gitSubcommand(["-C", "stash", "status"])).toBe("status");
    expect(sharedTreeRefusal(["-c", "rebase.autoStash=true", "status"])).toBeNull();
    expect(sharedTreeRefusal(["--config-env", "user.name=NAME", "stash"])).toMatch(/^git stash/);
    expect(gitSubcommand(["--literal-pathspecs"])).toBe("");
    expect(gitSubcommand(["-C"])).toBe("");
  });
});

describe("git.sharedTree.check", () => {
  it("gives the command, and the reason of a refusal", async () => {
    expect(await call(["git", "sharedTree", "check"], { args: ["-c", "a.b=c", "status"] })).toEqual({ command: "status", safe: true });
    expect(await call(["git", "sharedTree", "check"], { args: ["reset", "--hard"] })).toEqual({ command: "reset", safe: false, reason: "git reset --hard changes the work files of other sessions" });
    expect(await call(["git", "sharedTree", "check"], { args: [] })).toEqual({ command: "", safe: true });
    const checkout = ["checkout", "--", "a.txt"];
    expect(await call(["git", "sharedTree", "check"], { args: checkout, ownPaths: ["a.txt"], strict: true })).toEqual({ command: "checkout", safe: true });
    expect(await call(["git", "sharedTree", "check"], { args: checkout, ownPaths: [] })).toMatchObject({ safe: false });
    expect(await call(["git", "sharedTree", "check"], { args: checkout, strict: true })).toMatchObject({ safe: false });
  });
});
