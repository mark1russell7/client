/**
 * The proof that a join lost no line (`join-check.ts`) and the procedure `git.join.check`. The first part has the functions with no
 * I/O. The second part makes joins in a temporary repository. The target has the lines of one member, and a later commit took
 * the lines of another member out. A merge kept the other side of a third member, and a fourth member is not in the join.
 */

import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { delimiter, dirname, join } from "node:path";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { call, git, initRepo, useHostileConfig, useRepos } from "../test/repos.js";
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
      { seed: 1223, numRuns: 200 },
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
        { name: "#1", head: sha("one"), added: 30, missing: 0, share: 0, files: [], lost: [], removals: [], holds: [] },
        { name: "two", head: sha("two"), added: 31, missing: 0, share: 0, files: [], lost: [], removals: [], holds: [] },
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

  const BEFORE = "\0\u0001 picture one \0";
  const AFTER = "\0\u0001 picture two \0";

  /** This function puts files and modes on `main` before the members. */
  function start(files: Readonly<Record<string, string>>): void {
    git(repos.repo, "checkout", "-q", "main");
    commit("start", files);
  }

  /** This function commits a program mode. git writes it to the index, so a file system with no such mode has the same result. */
  function setMode(path: string): void {
    git(repos.repo, "update-index", "--chmod=+x", path);
    git(repos.repo, "commit", "-q", "-m", "mode");
    // The file on the disk gets the mode too, so the next checkout finds no change
    git(repos.repo, "checkout", "-q", "--", path);
  }

  /** This function joins a member, but each path keeps the state of the other side, as a wrong decision at a conflict does. */
  function joinButKeep(name: string, ...paths: readonly string[]): void {
    git(repos.repo, "checkout", "-q", "-b", "joined", "main");
    git(repos.repo, "merge", "-q", "--no-ff", "--no-commit", name);
    for (const path of paths) git(repos.repo, "rm", "-q", "-f", "--ignore-unmatch", path);
    for (const path of paths) if (git(repos.repo, "ls-tree", "main", "--", path) !== "") git(repos.repo, "checkout", "-q", "main", "--", path);
    git(repos.repo, "commit", "-q", "-m", `join ${name}`);
  }

  it("holds each change with no line to compare that a merge dropped: a binary file, a short line, a mode, a deletion", async () => {
    start({ "logo.png": BEFORE, ".version": "22\n", "run.sh": text("run"), "old.ts": text("old"), "data.txt": text("data"), ".gitattributes": "data.txt -diff\n" });
    member("quiet", { "logo.png": AFTER, "new.png": AFTER + "new", ".version": "24\n", "old.ts": null, "data.txt": text("other"), "kept.ts": text("kept") });
    setMode("run.sh");
    joinButKeep("quiet", "logo.png", "new.png", ".version", "run.sh", "old.ts", "data.txt");
    squash();
    const [found] = (await check({ members: [{ head: "quiet" }] })).members;
    // The lines tell nothing: each line that the check compares is on the target
    expect(found).toMatchObject({ added: 30, missing: 0 });
    expect(found?.lost).toEqual([
      { path: ".version", lost: "content" },
      { path: "data.txt", lost: "content" },
      { path: "logo.png", lost: "content" },
      { path: "new.png", lost: "file" },
      { path: "old.ts", lost: "deletion" },
      { path: "run.sh", lost: "mode" },
    ]);
    expect(found?.holds).toHaveLength(6);
    expect(found?.holds[3]).toBe("new.png: the target does not have this file");
  });

  it("holds a small file that a merge dropped, also when other files have some of its lines or its content", async () => {
    const small = `export default config;\n${lines(9, "small").join("\n")}\n`;
    start({ "other.ts": "export default config;\n", "old/__init__.py": "", "logo.png": BEFORE, "few.ts": text("few") });
    member("big", { "big.ts": lines(500, "big").join("\n"), "small.ts": small, "pkg/__init__.py": "", "copy.png": BEFORE, "few.ts": `${text("few")}export default config;\nconst extra = more(1);\n` });
    joinButKeep("big", "small.ts", "pkg/__init__.py", "copy.png", "few.ts");
    squash();
    const [found] = (await check({ members: [{ head: "big" }] })).members;
    expect(found?.share).toBeLessThan(0.1);
    expect(found?.lost).toEqual([
      { path: "copy.png", lost: "file" },
      { path: "few.ts", lost: "content" },
      { path: "pkg/__init__.py", lost: "file" },
      { path: "small.ts", lost: "file" },
    ]);
  });

  it("holds a dropped file that has a twin: in the same member, in another member, or in files that have all its lines", async () => {
    const config = '{ "extends": "../base.json" }\n{ "more": "options" }\n';
    start({ "few.ts": text("few"), "common.ts": "export default config;\nexport const all = more(1);\n" });
    member("first", { "a/tsconfig.json": config, "b/tsconfig.json": config, "a/x.png": AFTER, "few.ts": `${text("few")}export default config;\nexport const all = more(1);\n` });
    member("last", { "c/tsconfig.json": config, "c/x.png": AFTER, "few.ts": text("few").replace("compute(28)", "last(28)") });
    joinOf("last");
    git(repos.repo, "merge", "-q", "--no-ff", "--no-commit", "first");
    git(repos.repo, "rm", "-q", "-f", "b/tsconfig.json", "a/x.png");
    // The merge keeps the side of the last member
    git(repos.repo, "checkout", "-q", "last", "--", "few.ts");
    git(repos.repo, "commit", "-q", "-m", "join first");
    squash();
    const result = await check({ members: [{ head: "first" }, { head: "last" }] });
    expect(result.members.map(({ missing, lost }) => ({ missing, lost }))).toEqual([
      {
        missing: 0,
        lost: [
          { path: "a/x.png", lost: "file" },
          { path: "b/tsconfig.json", lost: "file" },
          { path: "few.ts", lost: "content" },
        ],
      },
      { missing: 0, lost: [] },
    ]);
  });

  it("holds no file that a merge moved into the folder that the other side renamed, and no file that moved after the join", async () => {
    start({ "old/one.ts": text("one"), "old/two.ts": text("two") });
    member("adds", { "old/new.png": AFTER, "old/empty": "", "late.png": AFTER + "late" });
    git(repos.repo, "checkout", "-q", "main");
    git(repos.repo, "checkout", "-q", "-b", "renames");
    git(repos.repo, "mv", "old", "next");
    git(repos.repo, "commit", "-q", "-m", "rename the folder");
    git(repos.repo, "config", "merge.directoryRenames", "true");
    joinOf("renames", "adds");
    expect(existsSync(join(repos.repo, "next", "new.png"))).toBe(true);
    squash();
    git(repos.repo, "mv", "late.png", "later.png");
    commit("move it", {});
    const result = await check({ members: [{ head: "adds" }, { head: "renames" }] });
    expect(result.members.map((one) => one.holds)).toEqual([[], []]);
  });

  it("holds no change that a merge put into a file with a new name, and holds the change when the merge dropped it there", async () => {
    start({ "old.ts": text("line"), "list.txt": "a\nb\nc\nd\ne\nf\ng\nh\n", "old/one.ts": text("one"), "old/two.ts": text("two") });
    const first = text("line").replace("compute(1)", "first(1)");
    member("first", { "old.ts": first, "list.txt": "a1\nb\nc\nd\ne\nf\ng\nh\n", "old/new.ts": text("new") });
    git(repos.repo, "checkout", "-q", "main");
    git(repos.repo, "checkout", "-q", "-b", "renames");
    for (const [from, to] of [["old.ts", "new.ts"], ["list.txt", "names.txt"], ["old", "next"]] as const) git(repos.repo, "mv", from, to);
    commit("rename and change", { "new.ts": text("line").replace("compute(28)", "last(28)"), "names.txt": "a\nb\nc\nd\ne\nf\ng\nh1\n" });
    git(repos.repo, "config", "merge.directoryRenames", "true");
    joinOf("renames", "first");
    commit("correct the new file", { "next/new.ts": text("new").replace("compute(5)", "other(5)") });
    squash();
    const input = { members: [{ head: "first" }, { head: "renames" }] };
    const plain = await check(input);
    // The check has a question for the short file with a new name: one of its lines is from the first member now
    expect(plain.members.map((one) => one.lost)).toEqual([[], [{ path: "names.txt", lost: "content" }]]);

    git(repos.repo, "checkout", "-q", "-b", "dropped", "main~1");
    git(repos.repo, "merge", "-q", "--no-ff", "-m", "join renames", "renames");
    git(repos.repo, "merge", "-q", "--no-ff", "--no-commit", "first");
    git(repos.repo, "checkout", "-q", "renames", "--", "new.ts", "names.txt");
    git(repos.repo, "commit", "-q", "-m", "join first");
    const dropped = await check({ target: "dropped", join: undefined, members: input.members.map((one) => ({ ...one, base: "main~1" })) });
    expect(dropped.members.map((one) => one.lost)).toEqual([
      [
        { path: "list.txt", lost: "file" },
        { path: "old.ts", lost: "file" },
      ],
      [],
    ]);
    // A limit of the user for renames does not stop the search for the new names
    useHostileConfig(repos.repo);
    expect(await check(input)).toEqual(plain);
  });

  it("holds a line that the merge took back in a file with a new name, a lost mode there, and a dropped file whose old twin is in the new folder", async () => {
    const own = `${text("line")}return result;\n`;
    start({ "old.ts": `${own}verifyToken(token);\n`, "run.sh": text("run"), "a/x.ts": text("x"), "b/index.ts": 'export * from "./x.js";\n' });
    member("first", { "old.ts": `${own}return result;\n`, "run.sh": text("run").replace("compute(1)", "first(1)"), "a/index.ts": 'export * from "./x.js";\n' });
    setMode("run.sh");
    git(repos.repo, "checkout", "-q", "main");
    git(repos.repo, "checkout", "-q", "-b", "renames");
    mkdirSync(join(repos.repo, "bin"));
    for (const [from, to] of [["old.ts", "new.ts"], ["run.sh", "bin/run.sh"], ["a/x.ts", "b/x.ts"]] as const) git(repos.repo, "mv", from, to);
    git(repos.repo, "commit", "-q", "-m", "rename");
    git(repos.repo, "config", "merge.directoryRenames", "false");
    joinOf("renames");
    git(repos.repo, "merge", "-q", "--no-ff", "--no-commit", "first");
    git(repos.repo, "checkout", "-q", "renames", "--", "new.ts");
    git(repos.repo, "update-index", "--chmod=-x", "bin/run.sh");
    git(repos.repo, "rm", "-q", "-f", "--ignore-unmatch", "a/index.ts");
    git(repos.repo, "commit", "-q", "-m", "join first");
    git(repos.repo, "checkout", "-q", "--", ".");
    squash();
    expect((await check({ members: [{ head: "first" }] })).members[0]?.lost).toEqual([
      { path: "a/index.ts", lost: "file" },
      { path: "old.ts", lost: "file" },
      { path: "run.sh", lost: "mode" },
    ]);
  });

  it("holds a short new file when the merge kept the file of the other member", async () => {
    member("first", { "flags.txt": "a\nb\nc\n" });
    member("last", { "flags.txt": "a\nb\nd\n" });
    joinOf("last");
    git(repos.repo, "merge", "-q", "--no-ff", "-s", "ours", "-m", "join first", "first");
    squash();
    const result = await check({ members: [{ head: "first" }, { head: "last" }] });
    expect(result.members.map((one) => one.lost)).toEqual([[{ path: "flags.txt", lost: "content" }], []]);
  });

  it("holds a short file whose added line was there before, and a short file whose spaces changed", async () => {
    start({ "flags.txt": "on\noff\n", "tree.yml": "a:\nb: 1\n", "good.yml": "a:\nb: 1\nc: 1\nd: 1\ne: 1\nf: 1\n" });
    member("first", { "flags.txt": "on\non\n", "tree.yml": "a:\n  b: 1\n", "good.yml": "a:\n  b: 1\nc: 1\nd: 1\ne: 1\nf: 1\n" });
    member("last", { "good.yml": "a:\nb: 1\nc: 1\nd: 1\ne: 1\nf: 2\n" });
    joinOf("last");
    git(repos.repo, "merge", "-q", "--no-ff", "--no-commit", "first");
    git(repos.repo, "checkout", "-q", "last", "--", "flags.txt", "tree.yml");
    git(repos.repo, "commit", "-q", "-m", "join first");
    squash();
    expect((await check({ members: [{ head: "first" }] })).members[0]?.lost).toEqual([
      { path: "flags.txt", lost: "content" },
      { path: "tree.yml", lost: "content" },
    ]);
  });

  it("holds a second equal line and a change of the spaces that a merge dropped next to another change, and holds no removal of a short line", async () => {
    const more = `${text("line")}return result;\n`;
    const list = "a\nb\nc\nd\ne\nf\ng\nh\n";
    start({ "equal.ts": more, "space.ts": more, "order.ts": more, "back.ts": more, "list.txt": list, "kept.txt": list });
    const changed = more.replace("compute(28)", "last(28)");
    const order = `return result;\n${text("line")}`;
    member("first", { "equal.ts": `return result;\n${more}`, "space.ts": more.replace("return", "  return"), "order.ts": order, "back.ts": order, "list.txt": list.replace("b\n", ""), "kept.txt": list.replace("b\n", "") });
    member("last", { "equal.ts": changed, "space.ts": changed, "order.ts": changed, "back.ts": changed, "list.txt": list.replace("h", "h1"), "kept.txt": list.replace("h", "h1") });
    joinOf("last");
    git(repos.repo, "merge", "-q", "--no-ff", "--no-commit", "first");
    git(repos.repo, "checkout", "-q", "last", "--", "back.ts", "equal.ts", "space.ts", "kept.txt");
    git(repos.repo, "commit", "-q", "-m", "join first");
    squash();
    const result = await check({ members: [{ head: "first" }, { head: "last" }] });
    expect(result.members.map((one) => one.lost)).toEqual([
      [
        { path: "back.ts", lost: "content" },
        { path: "equal.ts", lost: "content" },
        { path: "kept.txt", lost: "content" },
        { path: "space.ts", lost: "content" },
      ],
      [],
    ]);
  });

  it("holds no line that another member added again, and no deleted file that a later commit restored with a new name", async () => {
    start({ "code.ts": `${text("line")}return result;\n`, "old.ts": text("old") });
    member("first", { "code.ts": `${text("line")}return other;\n`, "old.ts": null });
    member("last", { "code.ts": `return result;\n${text("line")}return result;\n` });
    joinOf("last", "first");
    commit("restore", { "old.ts": text("old") });
    git(repos.repo, "mv", "old.ts", "new.ts");
    git(repos.repo, "commit", "-q", "-m", "rename");
    squash();
    const result = await check({ members: [{ head: "first" }, { head: "last" }] });
    expect(result.members.map((one) => one.lost)).toEqual([[], []]);
  });

  it("holds a replaced line that a person kept next to the new one, and a dropped deletion of a file that a later commit renamed", async () => {
    start({ "code.ts": `${text("line")}return result;\n`, "old.ts": text("old") });
    member("first", { "code.ts": `${text("line")}return other;\n`, "old.ts": null });
    member("last", { "code.ts": `${text("line")}audit(result);\nreturn result;\n`, "old.ts": text("old").replace("compute(1)", "last(1)") });
    joinOf("last");
    expect(() => git(repos.repo, "merge", "-q", "--no-ff", "--no-commit", "first")).toThrow();
    commit("join first", { "code.ts": `${text("line")}audit(result);\nreturn result;\nreturn other;\n` });
    git(repos.repo, "mv", "old.ts", "new.ts");
    git(repos.repo, "commit", "-q", "-m", "rename");
    squash();
    const result = await check({ members: [{ head: "first" }] });
    expect(result.members[0]?.lost).toEqual([
      { path: "code.ts", lost: "content" },
      { path: "old.ts", lost: "deletion" },
    ]);
  });

  it.skipIf(process.platform === "win32")("reads the objects one time when git fails, and names the cause", async () => {
    member("first", { "a.ts": text("first"), "b.ts": text("last") });
    joinOf("first");
    squash();
    // This git fails at each read of objects, and counts the reads
    const bin = join(repos.repo, "..", "bad-bin");
    mkdirSync(bin, { recursive: true });
    writeFileSync(join(bin, "git"), `#!/bin/sh\ncase "$*" in *"cat-file --batch"*) echo read >> "${join(bin, "reads")}"; echo "no disk" >&2; exit 128;; esac\nPATH='${process.env["PATH"] ?? ""}' exec git "$@"\n`);
    chmodSync(join(bin, "git"), 0o755);
    const input = { target: "main", join: "joined", members: [{ head: "first" }] };
    await expect(checkJoin(input, { cwd: repos.repo, env: { PATH: `${bin}${delimiter}${process.env["PATH"] ?? ""}` } })).rejects.toThrow("no disk");
    expect(readFileSync(join(bin, "reads"), "utf8")).toBe("read\n");
  });

  it.skipIf(process.platform === "win32")("gives the environment of the caller to the merge of a change, and a stopped merge is an error", async () => {
    start({ "code.ts": `${text("line")}return result;\n` });
    member("first", { "code.ts": `${text("line")}return other;\n` });
    member("last", { "code.ts": `return result;\n${text("line")}return result;\n` });
    joinOf("last", "first");
    squash();
    const bin = join(repos.repo, "..", "other-bin");
    mkdirSync(bin, { recursive: true });
    const input = { target: "main", join: "joined", members: [{ head: "first" }] };
    /** The check with a git that does `step` at the merge of a change. */
    const checkWith = (step: string): Promise<JoinCheckResult> => {
      writeFileSync(join(bin, "git"), `#!/bin/sh\ncase "$*" in "merge-file "*) ${step};; esac\nPATH='${process.env["PATH"] ?? ""}' exec git "$@"\n`);
      chmodSync(join(bin, "git"), 0o755);
      return checkJoin(input, { cwd: repos.repo, env: { PATH: `${bin}${delimiter}${process.env["PATH"] ?? ""}` } });
    };
    await expect(checkWith("kill -KILL $$")).rejects.toThrow("SIGKILL");
    await expect(checkWith("echo no file >&2; exit 255")).rejects.toThrow("no file");
    // An output over the limit of git is no proof
    expect((await checkWith("head -c 70000000 /dev/zero; exit 1")).members[0]?.lost).toEqual([{ path: "code.ts", lost: "content" }]);
    expect((await checkJoin(input, { cwd: repos.repo })).members[0]?.lost).toEqual([]);
    // The merge does not read a style of the user that git does not know
    git(repos.repo, "config", "merge.conflictStyle", "other");
    expect((await checkJoin(input, { cwd: repos.repo })).members[0]?.lost).toEqual([]);
  });

  it("reads more objects than one group has, and a group that passes the output limit of git", async () => {
    const many = Object.fromEntries(Array.from({ length: 205 }, (_, at) => [`many/${at}.ts`, `const many${at} = compute(${at});\n`]));
    const large = (one: string, two: string): string => `${one}\n${"-".repeat(23 * 1024 * 1024)}\n${two}\n`;
    start({ "large.txt": large("const one = 1;", "const two = 2;") });
    member("first", { ...many, "large.txt": large("const first = 1;", "const two = 2;") });
    member("last", { "large.txt": large("const one = 1;", "const last = 2;") });
    joinOf("first", "last");
    squash();
    const result = await check({ members: [{ head: "first" }, { head: "last" }] });
    expect(result.members.map(({ added, missing, holds }) => ({ added, missing, holds }))).toEqual([
      { added: 206, missing: 0, holds: [] },
      { added: 1, missing: 0, holds: [] },
    ]);
  });

  it("does not read a large binary file that the join dropped", async () => {
    const large = (byte: number): Buffer => Buffer.alloc(35 * 1024 * 1024, Buffer.from([0, byte]));
    start({ "list.txt": "a\nb\nc\nd\n" });
    writeFileSync(join(repos.repo, "large.bin"), large(1));
    commit("large", {});
    git(repos.repo, "checkout", "-q", "-b", "first");
    writeFileSync(join(repos.repo, "large.bin"), large(2));
    commit("first", { "list.txt": "a1\nb\nc\nd\n" });
    member("last", { "list.txt": "a\nb\nc\nd1\n" });
    joinOf("last");
    git(repos.repo, "merge", "-q", "--no-ff", "--no-commit", "first");
    git(repos.repo, "checkout", "-q", "last", "--", "large.bin");
    git(repos.repo, "commit", "-q", "-m", "join first");
    commit("write the list again", { "list.txt": "z\n" });
    squash();
    const result = await check({ members: [{ head: "first" }] });
    expect(result.members[0]?.lost).toEqual([{ path: "large.bin", lost: "content" }]);
  });

  it("holds a deletion, a mode and a twin that the merge lost after a new name, and no deletion next to a similar new file", async () => {
    start({ "old.ts": text("line"), "gone.ts": text("gone"), "run.sh": text("run"), "old/one.ts": text("one"), "pkg/two.ts": text("two") });
    member("first", { "old.ts": null, "gone.ts": null, "old/__init__.py": "", "pkg/__init__.py": "" });
    setMode("run.sh");
    git(repos.repo, "checkout", "-q", "main");
    git(repos.repo, "checkout", "-q", "-b", "renames");
    mkdirSync(join(repos.repo, "bin"));
    for (const [from, to] of [["old.ts", "new.ts"], ["run.sh", "bin/run.sh"], ["old", "next"]] as const) git(repos.repo, "mv", from, to);
    // This file is like the deleted one, and its side kept the old file
    commit("rename", { "like.ts": text("gone") });
    git(repos.repo, "checkout", "-q", "-b", "second", "first");
    commit("second", { "second.ts": text("second") });
    git(repos.repo, "config", "merge.directoryRenames", "true");
    joinOf("renames");
    // The conflict of the new name with the deletion
    expect(() => git(repos.repo, "merge", "-q", "--no-ff", "--no-commit", "first")).toThrow();
    git(repos.repo, "add", "new.ts");
    git(repos.repo, "update-index", "--chmod=-x", "bin/run.sh");
    git(repos.repo, "rm", "-q", "-f", "pkg/__init__.py");
    git(repos.repo, "commit", "-q", "-m", "join first");
    git(repos.repo, "checkout", "-q", "--", ".");
    expect(existsSync(join(repos.repo, "next", "__init__.py"))).toBe(true);
    // This member has the first one too, so no side of its merge has the deleted file
    git(repos.repo, "merge", "-q", "--no-ff", "-m", "join second", "second");
    squash();
    const result = await check({ members: [{ head: "first" }, { head: "renames" }] });
    expect(result.members.map((one) => one.lost)).toEqual([
      [
        { path: "old.ts", lost: "deletion" },
        { path: "pkg/__init__.py", lost: "file" },
        { path: "run.sh", lost: "mode" },
      ],
      [],
    ]);
  });

  it("holds no correct merge into a file with a new name: a second equal line, and a later change of the mode or of the lines", async () => {
    start({ "old.ts": `${text("line")}return result;\n`, "run.sh": text("run"), "only.sh": text("only"), "part.ts": text("part") });
    member("first", { "old.ts": `return result;\n${text("line")}return result;\n`, "run.sh": text("run").replace("compute(1)", "first(1)") });
    setMode("run.sh");
    setMode("only.sh");
    git(repos.repo, "checkout", "-q", "-b", "names", "main");
    git(repos.repo, "mv", "part.ts", "whole.ts");
    git(repos.repo, "commit", "-q", "-m", "rename one file");
    member("edits", { "part.ts": text("part").replace("compute(1)", "edit(1)") });
    git(repos.repo, "checkout", "-q", "-b", "renames", "main");
    mkdirSync(join(repos.repo, "bin"));
    for (const [from, to] of [["old.ts", "new.ts"], ["run.sh", "bin/run.sh"], ["only.sh", "bin/only.sh"]] as const) git(repos.repo, "mv", from, to);
    git(repos.repo, "commit", "-q", "-m", "rename");
    git(repos.repo, "config", "merge.directoryRenames", "false");
    joinOf("renames", "first", "edits", "names");
    git(repos.repo, "update-index", "--chmod=-x", "bin/run.sh", "bin/only.sh");
    git(repos.repo, "commit", "-q", "-m", "the scripts are no programs");
    git(repos.repo, "checkout", "-q", "--", ".");
    commit("write most of it again", { "whole.ts": text("other") });
    squash();
    const result = await check({ members: [{ head: "first" }, { head: "names" }] });
    expect(result.members.map((one) => one.lost)).toEqual([[], []]);
  });

  it("holds the mode of a file in which the merge combined the lines of two members", async () => {
    start({ "run.sh": text("run") });
    member("first", { "run.sh": text("run").replace("compute(1)", "first(1)") });
    setMode("run.sh");
    member("last", { "run.sh": text("run").replace("compute(28)", "last(28)") });
    git(repos.repo, "checkout", "-q", "-b", "joined", "main");
    git(repos.repo, "merge", "-q", "--no-ff", "-m", "join first", "first");
    git(repos.repo, "merge", "-q", "--no-ff", "--no-commit", "last");
    git(repos.repo, "update-index", "--chmod=-x", "run.sh");
    git(repos.repo, "commit", "-q", "-m", "join last");
    git(repos.repo, "checkout", "-q", "--", "run.sh");
    squash();
    const result = await check({ members: [{ head: "first" }, { head: "last" }] });
    expect(result.members.map(({ missing, lost }) => ({ missing, lost }))).toEqual([
      { missing: 0, lost: [{ path: "run.sh", lost: "mode" }] },
      { missing: 0, lost: [] },
    ]);
    expect(result.members[0]?.holds).toEqual(["run.sh: the target has another mode, and no later commit changed the mode of the member"]);
  });

  it("holds no later change: a commit that writes the file again, a move of a binary file, and a removal", async () => {
    start({ "logo.png": BEFORE, ".version": "22\n" });
    member("quiet", { "logo.png": AFTER, "icon.png": AFTER + "icon", ".version": "24\n", "gone.png": AFTER + "gone" });
    joinOf("quiet");
    git(repos.repo, "mv", "icon.png", "moved.png");
    commit("later", { "logo.png": BEFORE + "three", ".version": "26\n", "gone.png": null });
    squash();
    const result = await check({ members: [{ head: "quiet" }] });
    expect(result.members[0]).toMatchObject({ lost: [], holds: [] });
  });

  it("holds no short file in which the merge combined the lines of two members", async () => {
    start({ "list.txt": "a\nb\nc\nd\ne\nf\ng\nh\n" });
    member("first", { "list.txt": "a1\nb\nc\nd\ne\nf\ng\nh\n" });
    member("last", { "list.txt": "a\nb\nc\nd\ne\nf\ng\nh1\n" });
    joinOf("first", "last");
    squash();
    const result = await check({ members: [{ head: "first" }, { head: "last" }] });
    expect(result.members.map(({ lost, holds }) => ({ lost, holds }))).toEqual([
      { lost: [], holds: [] },
      { lost: [], holds: [] },
    ]);
  });

  it("holds no later change of a file that a merge combined, and holds a combined file without the lines of the member", async () => {
    const list = ["a", "b", "c", "d", "e", "f", "g", "h"];
    const withLine = (at: number, line: string): string => `${list.with(at, line).join("\n")}\n`;
    start({ "good.txt": withLine(0, "a"), "bad.txt": withLine(0, "a") });
    member("first", { "good.txt": withLine(0, "a1"), "bad.txt": withLine(0, "a1") });
    member("last", { "good.txt": withLine(7, "h1"), "bad.txt": withLine(7, "h1") });
    joinOf("first");
    git(repos.repo, "merge", "-q", "--no-ff", "--no-commit", "last");
    // A person writes the wrong result of the merge: it has no line of the first member, and it is no side of the merge
    writeFileSync(join(repos.repo, "bad.txt"), `${list.with(7, "h1").with(3, "d1").join("\n")}\n`);
    git(repos.repo, "commit", "-q", "-a", "-m", "join last");
    commit("write the lists again", { "good.txt": "x\ny\n", "bad.txt": "x\ny\n" });
    squash();
    const result = await check({ members: [{ head: "first" }, { head: "last" }] });
    expect(result.members.map((one) => one.lost)).toEqual([[{ path: "bad.txt", lost: "content" }], []]);
  });

  it("holds no later change when the member removed one of two equal lines", async () => {
    const source = ["return result;", "a", "b", "c", "d", "e", "f", "return result;", "g", "h", "i", "j"];
    const withLines = (changes: Readonly<Record<number, string>>): string => `${source.map((line, at) => changes[at] ?? line).join("\n")}\n`;
    start({ "two.txt": withLines({}) });
    member("first", { "two.txt": withLines({ 0: "return other;" }) });
    member("last", { "two.txt": withLines({ 11: "j1" }) });
    joinOf("first", "last");
    commit("write it again", { "two.txt": "x\ny\n" });
    squash();
    const result = await check({ members: [{ head: "first" }, { head: "last" }] });
    expect(result.members.map((one) => one.lost)).toEqual([[], []]);
  });

  it("reads no line of a submodule, with and without the configuration that reads submodules", async () => {
    const inner = join(repos.base, "inner");
    initRepo(inner);
    writeFileSync(join(inner, "same.ts"), text("lost"));
    git(inner, "add", "-A");
    git(inner, "commit", "-q", "-m", "inner");
    git(repos.repo, "checkout", "-q", "main");
    git(repos.repo, "-c", "protocol.file.allow=always", "submodule", "--quiet", "add", inner, "inner");
    git(repos.repo, "commit", "-q", "-m", "submodule");
    member("lost", { "lost.ts": text("lost"), "kept.ts": text("kept") });
    joinOf("lost");
    commit("take it out", { "lost.ts": null });
    squash();
    const input = { members: [{ head: "lost" }] };
    const plain = await check(input);
    expect(plain.members[0]?.missing).toBe(30);
    git(repos.repo, "config", "submodule.recurse", "true");
    expect(await check(input)).toEqual(plain);
  });

  it("holds a line of a text file that became a binary file, and a dropped deletion of a file that the target renamed after the join", async () => {
    start({ "notes.txt": text("note"), "old.ts": text("old"), "twin.ts": text("twin"), "pair.ts": text("pair") });
    member("first", { "notes.txt": text("note").replace("compute(1)", "first(1)"), "old.ts": null, "twin.ts": null, "pair.ts": null });
    member("last", { "notes.txt": `${text("note")}\0`, "old.ts": text("old").replace("compute(1)", "last(1)"), "twin.ts": `${text("twin")}last\n`, "like.ts": text("twin"), "pair.ts": `${text("pair")}last\n`, "same.ts": text("pair") });
    joinOf("last");
    expect(() => git(repos.repo, "merge", "-q", "--no-ff", "--no-commit", "first")).toThrow();
    git(repos.repo, "checkout", "-q", "last", "--", "notes.txt", "old.ts", "pair.ts", "twin.ts");
    git(repos.repo, "commit", "-q", "-m", "join first");
    squash();
    git(repos.repo, "mv", "old.ts", "new.ts");
    git(repos.repo, "mv", "pair.ts", "last.ts");
    git(repos.repo, "commit", "-q", "-m", "rename");
    // The target takes this deletion later, and the similar file is no new name of it
    commit("delete", { "twin.ts": null });
    const result = await check({ members: [{ head: "first" }] });
    expect(result.members[0]?.lost).toEqual([
      { path: "notes.txt", lost: "content" },
      { path: "old.ts", lost: "deletion" },
      { path: "pair.ts", lost: "deletion" },
    ]);
  });

  it.skipIf(process.platform === "win32")("stops the attributes file of the system in each patch", async () => {
    // git has the path of this file in its program, so the test reads the variable that the commands get
    const bin = join(repos.base, "bin");
    const seen = join(repos.base, "seen");
    mkdirSync(bin);
    writeFileSync(join(bin, "git"), `#!/bin/sh\nPATH="$REAL_PATH"\necho "$GIT_ATTR_NOSYSTEM $*" >> "$SEEN"\nexec git "$@"\n`);
    chmodSync(join(bin, "git"), 0o755);
    member("kept", { "kept.ts": text("kept") });
    joinOf("kept");
    squash();
    const path = process.env["PATH"] ?? "";
    await checkJoin({ target: "main", join: "joined", members: [{ head: "kept" }] }, { cwd: repos.repo, env: { PATH: `${bin}${delimiter}${path}`, REAL_PATH: path, SEEN: seen } });
    const patches = readFileSync(seen, "utf8").split("\n").filter((line) => / (?:diff|log|grep) /.test(line));
    expect(patches.length).toBeGreaterThan(1);
    expect(patches.filter((line) => !line.startsWith("1 "))).toEqual([]);
  });

  it("has the same answer with each configuration of the user that changes the output of git", async () => {
    start({ "logo.png": BEFORE, "code/x.ts": text("x"), "code/é.ts": text("old") });
    member("kept", { "code/x.ts": text("x").replace("compute(3)", "other(3)").replace("compute(7)", "other(7)"), "code/é.ts": null, "code/moved.ts": text("old") });
    member("lost", { "logo.png": AFTER, "code/lost.ts": text("lost"), "gap.ts": `${text("gap")}\n\n${text("gap2")}` });
    joinButKeep("lost", "logo.png");
    git(repos.repo, "merge", "-q", "--no-ff", "-m", "join kept", "kept");
    commit("take it out", { "code/lost.ts": null });
    squash();
    const input = { members: [{ head: "kept" }, { head: "lost" }] };
    const plain = await check(input);
    expect(plain.members.map((one) => [one.missing, one.lost.map((path) => path.path), one.removals.length])).toEqual([
      [0, [], 0],
      [30, ["logo.png"], 1],
    ]);
    useHostileConfig(repos.repo);
    expect(await check(input)).toEqual(plain);
    expect(await check({ ...input, cwd: join(repos.repo, "code") })).toEqual(plain);
  });

  it("gives an error for an unknown ref and for a ref that git reads as an option", async () => {
    await expect(check({ join: undefined, members: [{ head: "no-such-ref" }] })).rejects.toThrow(/rev-parse/);
    await expect(check({ join: undefined, target: "--output=x", members: [{ head: "main" }] })).rejects.toThrow(/must not start with "-"/);
  });

  it("gives a span for the check and for each member, with the git commands below them, and counts the members by outcome", async () => {
    member("kept", { "kept.ts": text("kept") });
    member("lost", { "lost.ts": text("lost") });
    joinOf("kept", "lost");
    squash();
    commit("take it out", { "lost.ts": null });
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    const capture = captureTelemetry();
    const unregister = capture.register();
    try {
      await checkJoin({ target: "main", join: "joined", members: [{ head: "kept" }, { head: "lost" }] }, { cwd: repos.repo });
      await expect(checkJoin({ target: "main", members: [{ head: "none" }] }, { cwd: repos.repo })).rejects.toThrow();
      const spans = await capture.spans();
      const own = spans.filter((span) => span.instrumentationScope.name === JOIN_CHECK_SCOPE);
      const checks = own.filter((span) => span.name === "git.join_check");
      const { outcome, members, held, added, missing, lost, errorType } = JOIN_CHECK_ATTRIBUTES;
      expect(checks.map((span) => span.attributes)).toEqual([
        { [outcome]: "held", [members]: 2, [held]: 1 },
        { [outcome]: "failed", [errorType]: "GitError" },
      ]);
      expect(checks[1]?.status).toEqual({ code: SpanStatusCode.ERROR });
      const children = own.filter((span) => span.parentSpanContext?.spanId === checks[0]?.spanContext().spanId);
      expect(children.map((span) => [span.name, span.attributes])).toEqual([
        ["git.join_check.member", { [outcome]: "passed", [added]: 30, [missing]: 0, [lost]: 0 }],
        ["git.join_check.member", { [outcome]: "held", [added]: 30, [missing]: 30, [lost]: 1 }],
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
