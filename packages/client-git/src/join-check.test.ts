/**
 * The proof that a join lost no line (`join-check.ts`) and the procedure `git.join.check`. The first part has the functions with no
 * I/O. The second part makes joins in a temporary repository. The target has the lines of one member, and a later commit took
 * the lines of another member out. A merge kept the other side of a third member, and a fourth member is not in the join.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { seedOf } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { call, git, useRepos } from "../test/repos.js";
import {
  addedLines,
  checkJoin,
  COMMIT_MARK,
  compareLines,
  contentHolds,
  JOIN_CHECK_ATTRIBUTES,
  JOIN_CHECK_COUNTER,
  JOIN_CHECK_LIMITS,
  JOIN_CHECK_SCOPE,
  lineCounts,
  lineKey,
  lineKeys,
  lineRemovals,
  patchLines,
  type JoinCheckResult,
} from "./join-check.js";
import { memberFault } from "./member-fault.js";

const patch = (path: string, removed: readonly string[], added: readonly string[], create = false): string =>
  [`diff --git a/${path} b/${path}`, create ? "--- /dev/null" : `--- a/${path}`, `+++ b/${path}`, `@@ -1,${removed.length} +1,${added.length} @@`, ...removed.map((line) => `-${line}`), ...added.map((line) => `+${line}`), ""].join("\n");
const logged = (sha: string, subject: string, ...patches: readonly string[]): string => `${COMMIT_MARK}${sha} ${subject}\n\n${patches.join("")}`;
const lines = (count: number, name = "value"): string[] => Array.from({ length: count }, (_, i) => `const ${name}${i} = compute(${i});`);

describe("the lines of a patch", () => {
  it("come by file, and a content line that looks like a header stays content", () => {
    const text = patch("a.ts", ["-- old text here"], ["++ new text here", "second line"]) + patch("b.ts", [], ["only line"], true);
    expect([...patchLines(text)]).toEqual([
      ["a.ts", { removed: ["-- old text here"], added: ["++ new text here", "second line"] }],
      ["b.ts", { removed: [], added: ["only line"] }],
    ]);
  });

  it("of a deleted file have the old path, and a quoted path has its characters", () => {
    expect([...patchLines("diff --git a/x.ts b/x.ts\n--- a/x.ts\n+++ /dev/null\n@@ -1 +0,0 @@\n-the old line\n").keys()]).toEqual(["x.ts"]);
    expect([...patchLines('diff --git "a/x" "b/x"\n--- /dev/null\n+++ "b/a\\tb \\"c\\".ts"\n@@ -0,0 +1 @@\n+line\n').keys()]).toEqual(['a\tb "c".ts']);
  });

  it("count with 6 letters and digits or more, and the spaces do not count", () => {
    expect(lineKey("\t a   b  ")).toBe("a b");
    expect([lineCounts("});"), lineCounts("abcde"), lineCounts("abcdef")]).toEqual([false, false, true]);
    expect([...addedLines(patch("a.ts", [], ["  });", "  return  answer;"]))]).toEqual([["a.ts", ["return  answer;"]]]);
    expect(addedLines(patch("a.ts", [], ["});"])).size).toBe(0);
  });

  it("are the lines that the patch was made from, for each content", () => {
    // The start of a content line can be each mark of a patch
    const line = fc.tuple(fc.constantFrom("", "+", "-", "++ ", "-- ", "@@ -1 +1 @@", "diff --git ", "--- a/x", "+++ b/x"), fc.string({ maxLength: 12 })).map((parts) => parts.join("").replaceAll(/[\r\n]/g, ""));
    const file = fc.record({ removed: fc.array(line, { maxLength: 5 }), added: fc.array(line, { maxLength: 5 }) });
    fc.assert(
      fc.property(fc.array(file, { maxLength: 4 }), (files) => {
        const text = files.map(({ removed, added }, i) => patch(`f${i}.ts`, removed, added)).join("");
        expect([...patchLines(text)]).toEqual(files.map((content, i) => [`f${i}.ts`, content]));
      }),
      { seed: seedOf("git join check: the lines of a patch"), numRuns: 200 },
    );
  });
});

describe("the comparison with the target", () => {
  const member = new Map([
    ["a.ts", lines(4)],
    ["b.ts", ["moved line of the member"]],
  ]);

  it("finds a line in the same file and in another file, and counts the rest as missing", () => {
    const compared = compareLines(member, (path) => (path === "a.ts" ? lineKeys(lines(3).join("\n")) : null), new Set(["moved line of the member"]));
    expect([compared.added, compared.missing, compared.share]).toEqual([5, 1, 0.2]);
    expect(compared.files).toEqual([{ path: "a.ts", added: 4, missing: 1, onTarget: true }]);
    expect([...(compared.missingLines.get("a.ts") ?? [])]).toEqual(["const value3 = compute(3);"]);
  });

  it("of a member with no line to compare has a hold: the check proves nothing", () => {
    expect(contentHolds(compareLines(new Map(), () => null))).toEqual([expect.stringContaining("adds no line that this check compares")]);
  });
});

describe("the holds", () => {
  const content = (added: number, missing: number, files: Parameters<typeof contentHolds>[0]["files"] = []) => ({ added, missing, share: missing / added, files });

  it("start at the share of the limit, and a caller can give a smaller one", () => {
    expect(contentHolds(content(100, 9))).toEqual([]);
    expect(contentHolds(content(100, 10))).toEqual(["the target does not have 10 of the 100 added lines (10 %)"]);
    expect(contentHolds(content(100, 1), [], { ...JOIN_CHECK_LIMITS, share: 0 })).toHaveLength(1);
    expect(contentHolds(content(100, 0), [], { ...JOIN_CHECK_LIMITS, share: 0 })).toEqual([]);
  });

  it("name one lost file of a large member, below the share of the member", () => {
    const file = { path: "lost.ts", added: 20, missing: 10, onTarget: false };
    expect(contentHolds(content(1000, 10, [file]))).toEqual(["lost.ts: 10 of 20 added lines are missing, and the target has no such file"]);
    expect(contentHolds(content(1000, 9, [{ ...file, missing: 9 }]))).toEqual([]);
    expect(contentHolds(content(1000, 19, [{ ...file, added: 19, missing: 19 }]))).toEqual([]);
  });

  it("name the commits only when the member has another hold", () => {
    const removal = { commit: "c".repeat(40), subject: "Revert it", lines: 9 };
    expect(contentHolds(content(100, 9), [removal])).toEqual([]);
    expect(contentHolds(content(100, 50), [removal])[1]).toBe("cccccccccc took 9 of them out: Revert it");
  });
});

describe("the commits that took lines out", () => {
  const missing = new Map([["a.ts", new Set(lines(4))]]);

  it("have the most lines first, and the older commit first with the same count", () => {
    const log = logged("1".repeat(40), "small", patch("a.ts", lines(1), [])) + logged("2".repeat(40), "Revert the member", patch("a.ts", lines(4), [])) + logged("3".repeat(40), "an old branch", patch("a.ts", lines(4), []));
    expect(lineRemovals(log, missing)).toEqual([
      { commit: "2".repeat(40), subject: "Revert the member", lines: 4 },
      { commit: "3".repeat(40), subject: "an old branch", lines: 4 },
      { commit: "1".repeat(40), subject: "small", lines: 1 },
    ]);
    expect(lineRemovals(log, missing, 1)).toHaveLength(1);
  });

  it("do not include a move in the file, another file and a commit that adds the lines", () => {
    const log = logged("1".repeat(40), "move", patch("a.ts", lines(4), lines(4))) + logged("2".repeat(40), "other", patch("b.ts", lines(4), [])) + logged("3".repeat(40), "add", patch("a.ts", [], lines(4)));
    expect(lineRemovals(log, missing)).toEqual([]);
  });

  it("follow a move to a different file, and name the commit that takes the lines out there", () => {
    const moved = logged("1".repeat(40), "move", patch("a.ts", lines(4), []) + patch("new.ts", [], lines(4), true));
    const gone = logged("2".repeat(40), "take out", patch("new.ts", lines(3), []));
    expect(lineRemovals(moved + gone, missing)).toEqual([
      { commit: "2".repeat(40), subject: "take out", lines: 3 },
      // The log has no removal of the fourth line, so the move took it out of the files of the check
      { commit: "1".repeat(40), subject: "move", lines: 1 },
    ]);
  });

  it("count a merge one time, with the parent that lost the most", () => {
    const sha = "4".repeat(40);
    expect(lineRemovals(logged(sha, "Merge", patch("a.ts", lines(1), [])) + logged(sha, "Merge", patch("a.ts", lines(3), [])), missing)).toEqual([{ commit: sha, subject: "Merge", lines: 3 }]);
  });
});

describe("git.join.check", () => {
  const repos = useRepos();
  const text = (name: string): string => `${lines(30, name).join("\n")}\n`;
  const sha = (ref: string): string => git(repos.repo, "rev-parse", ref).trim();

  /** This function commits files on the current branch. A null removes the file. */
  function commit(message: string, files: Readonly<Record<string, string | null>>): void {
    for (const [path, content] of Object.entries(files)) {
      if (content === null) {
        git(repos.repo, "rm", "-q", path);
        continue;
      }
      mkdirSync(dirname(join(repos.repo, path)), { recursive: true });
      writeFileSync(join(repos.repo, path), content);
    }
    git(repos.repo, "add", "-A");
    git(repos.repo, "commit", "-q", "-m", message);
  }

  /** This function makes a member: a branch from `main` with one commit. */
  function member(name: string, files: Readonly<Record<string, string | null>>): void {
    git(repos.repo, "checkout", "-q", "-b", name, "main");
    commit(name, files);
  }

  /** This function makes the branch `joined` from `main` with a merge of each member. */
  function joinOf(...names: readonly string[]): void {
    git(repos.repo, "checkout", "-q", "-b", "joined", "main");
    for (const name of names) git(repos.repo, "merge", "-q", "--no-ff", "-m", `join ${name}`, name);
  }

  /** This function puts the join on `main` as one commit, as a squash merge does. */
  function squash(): void {
    git(repos.repo, "checkout", "-q", "main");
    git(repos.repo, "merge", "-q", "--squash", "joined");
    git(repos.repo, "commit", "-q", "-m", "the join");
  }

  const check = (input: object): Promise<JoinCheckResult> => call<JoinCheckResult>(["git", "join", "check"], { cwd: repos.repo, target: "main", join: "joined", ...input });

  it("proves that a join of two members lost no line, also after a move, and changes nothing", async () => {
    member("one", { "src/one.ts": text("one") });
    member("two", { "src/two.ts": `\tconst  wide   = space(two);\n${text("two")}` });
    joinOf("one", "two");
    git(repos.repo, "mv", "src/two.ts", "src/moved.ts");
    commit("move", {});
    squash();
    const before = git(repos.repo, "status", "--porcelain=v2", "--branch");
    const result = await check({ members: [{ head: "one", name: "#1" }, { head: "two" }] });
    expect(result).toEqual({
      target: sha("main"),
      join: sha("joined"),
      held: 0,
      members: [
        { name: "#1", head: sha("one"), added: 30, missing: 0, share: 0, files: [], removals: [], holds: [] },
        { name: "two", head: sha("two"), added: 31, missing: 0, share: 0, files: [], removals: [], holds: [] },
      ],
    });
    expect(git(repos.repo, "status", "--porcelain=v2", "--branch")).toBe(before);
  });

  it("holds a member that a later commit took out, although the join has its commits, and names that commit", async () => {
    member("kept", { "kept.ts": text("kept") });
    member("lost", { "lost.ts": text("lost") });
    joinOf("kept", "lost");
    commit("take it out", { "lost.ts": null });
    squash();
    // The ancestry is no proof: git tells that the join has the commits of the member
    git(repos.repo, "merge-base", "--is-ancestor", "lost", "joined");
    const result = await check({ members: [{ head: "kept" }, { head: "lost" }] });
    expect(result.held).toBe(1);
    expect(result.members[0]?.holds).toEqual([]);
    expect(result.members[1]).toMatchObject({ added: 30, missing: 30, share: 1, files: [{ path: "lost.ts", added: 30, missing: 30, onTarget: false }], removals: [{ commit: sha("joined"), subject: "take it out", lines: 30 }] });
    expect(result.members[1]?.holds).toEqual(["the target does not have 30 of the 30 added lines (100 %)", "lost.ts: 30 of 30 added lines are missing, and the target has no such file", `${sha("joined").slice(0, 10)} took 30 of them out: take it out`]);
  });

  it("holds a member whose merge kept the other side, and names the merge", async () => {
    member("side", { "a.txt": text("side") });
    git(repos.repo, "checkout", "-q", "-b", "joined", "main");
    commit("other", { "b.txt": "other\n" });
    git(repos.repo, "merge", "-q", "-s", "ours", "-m", "keep our side", "side");
    squash();
    const result = await check({ members: [{ head: "side" }] });
    expect(result.members[0]?.removals).toEqual([{ commit: sha("joined"), subject: "keep our side", lines: 30 }]);
  });

  it("holds a member that is not in the join, and a member that the base has already", async () => {
    member("outside", { "outside.ts": text("in") });
    member("in", { "in.ts": text("in") });
    joinOf("in");
    git(repos.repo, "checkout", "-q", "main");
    const before = sha("main");
    git(repos.repo, "merge", "-q", "--ff-only", "joined");
    const result = await check({ join: undefined, members: [{ head: "outside" }, { head: "in" }, { head: "in", base: before }] });
    expect(result.join).toBe(result.target);
    expect(result.members.map((one) => one.holds)).toEqual([[expect.stringMatching(/^the head [0-9a-f]{10} is no ancestor of the join [0-9a-f]{10}$/)], [expect.stringContaining("give the base from before the merge")], []]);
  });

  it("names the commit that took the lines out after a squash merge, and after a move of the file", async () => {
    member("lost", { "lost.ts": text("lost") });
    joinOf("lost");
    squash();
    git(repos.repo, "mv", "lost.ts", "moved.ts");
    commit("move", {});
    commit("take it out", { "moved.ts": null });
    const result = await check({ members: [{ head: "lost" }] });
    expect(result.members[0]?.removals).toEqual([{ commit: sha("main"), subject: "take it out", lines: 30 }]);
  });

  it("refuses a limit that turns the holds off", async () => {
    for (const limits of [{ share: Number.NaN }, { share: 1.1 }, { fileShare: -0.1 }, { fileLines: 1.5 }, { historyFiles: -1 }, { removals: Number.NaN }]) {
      await expect(checkJoin({ target: "main", members: [], limits }, { cwd: repos.repo })).rejects.toThrow(RangeError);
    }
  });

  it("gives a member with a wrong name as a fault with the option, and checks the others", async () => {
    member("one", { "one.ts": text("one") });
    joinOf("one");
    squash();
    const input = { target: "main", join: "joined", members: [{ head: "gone", name: "#1" }, { head: "one" }, { head: "one", base: "--x" }] };
    const result = await checkJoin({ ...input, leaveFaults: true }, { cwd: repos.repo });
    expect(result).toMatchObject({ held: 2, members: [{ name: "one", holds: [] }], faults: [{ name: "#1", reason: expect.stringContaining("gone") }, { name: "one", reason: expect.stringContaining("must not start") }] });
    const called = await call<JoinCheckResult>(["git", "join", "check"], { ...input, cwd: repos.repo, leaveFaults: true });
    expect(called).toMatchObject({ held: 2, faults: [{ name: "#1" }, { name: "one" }] });
    // Only the names of a member are its fault
    const stopped = Object.assign(new Error("git log was aborted"), { name: "AbortError" });
    expect(() => memberFault("#1", stopped)).toThrow(stopped);
  });

  it("finds many moved lines in the files, with the same answer as a search of few lines and with one read of each file", async () => {
    const many = lines(900, "many");
    member("many", { "many.ts": `${many.join("\n")}\n`, "few.ts": `${many.slice(0, 90).join("\n")}\n` });
    joinOf("many");
    // A binary file is no place for a line, in the two forms of the search
    const [line = ""] = many;
    commit("move", { "many.ts": null, "few.ts": null, "x/a.ts": many.slice(1, 400).map((one) => `\t${one}`).join("\n"), "x/b c.ts": many.slice(401).join("\n"), "x/binary": `${line}\n\u0000` });
    squash();
    const capture = captureTelemetry();
    const unregister = capture.register();
    try {
      const result = await check({ members: [{ head: "many" }], limits: { share: 0 } });
      expect(result.members[0]).toMatchObject({ added: 990, missing: 3, files: [{ path: "many.ts", missing: 2 }, { path: "few.ts", missing: 1 }] });
      // One grep gives the names of the text files. The reads are of the files of the member and of all text files
      const names = (await capture.spans()).map(({ name }) => name);
      expect(["git grep", "git cat-file"].map((name) => names.filter((each) => each === name).length)).toEqual([1, 2]);
    } finally {
      unregister();
      await capture.shutdown();
    }
  });

  it("takes the limits of the caller, and a limit with no value keeps its default", async () => {
    member("part", { "part.ts": text("part") });
    joinOf("part");
    commit("take 2 lines out", { "part.ts": `${lines(28, "part").join("\n")}\n` });
    squash();
    const members = [{ head: "part" }];
    expect((await check({ members })).members[0]).toMatchObject({ added: 30, missing: 2, holds: [] });
    const strict = await check({ members, limits: { share: 0.05, removals: 0 } });
    expect(strict.members[0]?.holds).toEqual(["the target does not have 2 of the 30 added lines (7 %)"]);
    expect((await checkJoin({ target: "main", join: "joined", members, limits: { share: undefined } }, { cwd: repos.repo })).held).toBe(0);
  });

  it("reads no excluded file, and has the same answer from a folder below the top", async () => {
    member("data", { "code/x.ts": text("x"), "made/lock.yaml": text("lock") });
    joinOf("data");
    commit("write the lock file again", { "made/lock.yaml": "other: 1\n" });
    squash();
    expect((await check({ members: [{ head: "data" }] })).held).toBe(1);
    const input = { members: [{ head: "data" }], exclude: ["made/**"] };
    const result = await check(input);
    expect(result.members[0]).toMatchObject({ added: 30, missing: 0, holds: [] });
    expect(await check({ ...input, cwd: join(repos.repo, "code") })).toEqual(result);
  });

  it("compares a join with a target that has no text file and no common history", async () => {
    // More than 200 different lines: the check then reads the files of the target
    const files = Object.fromEntries(Array.from({ length: 8 }, (_, at) => [`one-${at}.ts`, text(`one ${at}`)]));
    member("one", files);
    joinOf("one");
    git(repos.repo, "checkout", "-q", "--orphan", "apart");
    git(repos.repo, "rm", "-rfq", ".");
    commit("apart", { "empty.ts": "" });
    const result = await check({ target: "apart", members: [{ head: "one", base: "main" }] });
    expect(result.members[0]).toMatchObject({ added: 240, missing: 240, removals: [] });
    expect(result.held).toBe(1);
  });

  it("reads the file names and the configuration of each repository", async () => {
    // A configuration with other prefixes, and names that git quotes or reads as a pathspec
    git(repos.repo, "config", "diff.noprefix", "true");
    git(repos.repo, "config", "diff.renames", "copies");
    member("names", { "é b.ts": text("accent"), "[x]*.ts": text("glob"), 'q "r".ts': text("quote") });
    joinOf("names");
    squash();
    expect((await check({ members: [{ head: "names" }] })).members[0]).toMatchObject({ added: 90, missing: 0, holds: [] });
    commit("drop two", { "[x]*.ts": null, 'q "r".ts': null });
    const result = await check({ join: undefined, target: "main", members: [{ head: "names" }] });
    expect(result.members[0]?.files.map((file) => file.path)).toEqual(["[x]*.ts", 'q "r".ts']);
  });

  it("gives an error for an unknown ref and for a ref that git reads as an option", async () => {
    await expect(check({ join: undefined, members: [{ head: "no-such-ref" }] })).rejects.toThrow(/rev-parse/);
    await expect(check({ join: undefined, target: "--output=x", members: [{ head: "main" }] })).rejects.toThrow(/must not start with "-"/);
  });

  it("gives a span for the check and for each member, with the git commands below them, and counts the members by outcome", async () => {
    member("kept", { "kept.ts": text("kept") });
    member("lost", { "lost.ts": text("lost") });
    joinOf("kept", "lost");
    commit("take it out", { "lost.ts": null });
    squash();
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    const capture = captureTelemetry();
    const unregister = capture.register();
    try {
      await checkJoin({ target: "main", join: "joined", members: [{ head: "kept" }, { head: "lost" }] }, { cwd: repos.repo });
      await expect(checkJoin({ target: "main", members: [{ head: "none" }] }, { cwd: repos.repo })).rejects.toThrow();
      const spans = await capture.spans();
      const own = spans.filter((span) => span.instrumentationScope.name === JOIN_CHECK_SCOPE);
      const checks = own.filter((span) => span.name === "git.join_check");
      const { outcome, members, held, added, missing, errorType } = JOIN_CHECK_ATTRIBUTES;
      expect(checks.map((span) => span.attributes)).toEqual([
        { [outcome]: "held", [members]: 2, [held]: 1 },
        { [outcome]: "failed", [errorType]: "GitError" },
      ]);
      expect(checks[1]?.status).toEqual({ code: SpanStatusCode.ERROR });
      const children = own.filter((span) => span.parentSpanContext?.spanId === checks[0]?.spanContext().spanId);
      expect(children.map((span) => [span.name, span.attributes])).toEqual([
        ["git.join_check.member", { [outcome]: "passed", [added]: 30, [missing]: 0 }],
        ["git.join_check.member", { [outcome]: "held", [added]: 30, [missing]: 30 }],
      ]);
      expect(spans.some((span) => /^git( |$)/.test(span.name) && span.parentSpanContext?.spanId === children[1]?.spanContext().spanId)).toBe(true);
      const points = (await capture.metricPoints()).filter((point) => point.name === JOIN_CHECK_COUNTER);
      expect(points.map((point) => point.attributes).sort((a, b) => String(a[outcome]).localeCompare(String(b[outcome])))).toEqual([{ [outcome]: "held" }, { [outcome]: "passed" }]);
    } finally {
      context.disable();
      unregister();
      await capture.shutdown();
    }
  });
});
