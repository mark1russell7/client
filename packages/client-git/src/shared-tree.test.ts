/**
 * The guard of a shared checkout (`shared-tree.ts`) and the procedure `git.sharedTree.check`. No test here starts git. The
 * property tests take their seeds from `rigor-generators`, so each run reads the same cases.
 */

import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { call } from "../test/repos.js";
import { gitSubcommand, REFUSED_COMMANDS, sharedTreeRefusal } from "./shared-tree.js";

const holds = <T>(name: string, arb: fc.Arbitrary<T>, check: (value: T) => void): void => fc.assert(fc.property(arb, check), { seed: seedOf(`git shared tree: ${name}`), numRuns: 300 });

/** Arguments that are not a git command: paths, options and commit ids */
const word = fc.oneof(fc.constantFrom("-q", "--", "HEAD", "origin", "main", "a.txt", "--name-only", "-z", "--pathspec-file-nul"), fc.stringMatching(/^[a-z0-9./_]{1,12}$/));
const words = fc.array(word, { maxLength: 6 });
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
];

describe("sharedTreeRefusal", () => {
  it("lets a command run that changes no uncommitted file", () => {
    for (const args of SAFE) expect(sharedTreeRefusal(args), args.join(" ")).toBeNull();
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
    holds("reset", fc.tuple(lead, fc.constantFrom("--hard", "--merge", "--keep"), words, words), ([before, mode, a, b]) => {
      expect(sharedTreeRefusal([...before, "reset", ...a, mode, ...b, "--", "a.txt"])).toMatch(/changes the work files/);
    });
  });

  it("refuses a reset and a checkout with no paths, and lets them run with paths", () => {
    const noPaths = words.filter((list) => !list.includes("--") && !list.some((arg) => arg.startsWith("--pathspec-from-file")));
    holds("paths", fc.tuple(lead, fc.constantFrom("reset", "checkout"), noPaths, words), ([before, command, after, paths]) => {
      expect(sharedTreeRefusal([...before, command, ...after])).toMatch(/with no paths/);
      const safe = after.filter((arg) => !["--hard", "--merge", "--keep"].includes(arg));
      expect(sharedTreeRefusal([...before, command, ...safe, "--", ...paths])).toBeNull();
    });
  });

  it("refuses a merge without --ff-only, and never refuses merge-tree or merge-base", () => {
    holds("merge", fc.tuple(lead, words), ([before, after]) => {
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
  });
});
