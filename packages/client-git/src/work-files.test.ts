/** The base of a work file and its merge on `HEAD` (`work-files.ts`), and the procedure `git.mergeFile`. */

import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { call, git, useRepos } from "../test/repos.js";
import { mergeFileOutcome } from "./procedures/git/mergeFile.js";
import { GitError } from "./procedures/git/run.js";
import { headBlobs, mergeTextsSync, runGitSync, setAside, WORK_FILES_ATTRIBUTES, WORK_FILES_SCOPE, workOntoHead, type GitSyncRunner, type WorkBases, type WorkMergeRules } from "./work-files.js";

const repos = useRepos();
const LINES = "1\n2\n3\n4\n5\n6\n7\n";

const read = (path: string): string => readFileSync(join(repos.repo, path), "utf8");
const write = (path: string, text: string): void => writeFileSync(join(repos.repo, path), text);
const commit = (path: string, text: string | null): void => {
  if (text === null) rmSync(join(repos.repo, path));
  else write(path, text);
  git(repos.repo, "add", "-A", "--", path);
  git(repos.repo, "commit", "-q", "-m", `write ${path}`);
};

/** The state of the tests: the base in a commit, then the text of `HEAD` in a later commit, then the work file. Null is no file. */
function diverge(path: string, base: string | null, head: string | null, work: string | null): WorkBases {
  if (base !== null) commit(path, base);
  const bases = headBlobs(repos.repo, [path]);
  if (bases === null) throw new Error("no base");
  if (head !== base) commit(path, head);
  if (work === null) rmSync(join(repos.repo, path), { force: true });
  else write(path, work);
  return bases;
}

const onto = (bases: WorkBases, rules?: WorkMergeRules, run?: GitSyncRunner) => workOntoHead(repos.repo, join(repos.repo, ".git"), [...bases.keys()], bases, rules, run);
const blob = (path: string): string => git(repos.repo, "rev-parse", `HEAD:${path}`).trim();

/** A runner of git that fails for one command */
const failing =
  (command: string): GitSyncRunner =>
  (root, args, input) =>
    args[0] === command ? { exitCode: 255, stdout: Buffer.alloc(0), stderr: "git is broken" } : runGitSync(root, args, input);

describe("headBlobs", () => {
  it("gives the blob of each path, null for a path that HEAD does not have, and null when git cannot tell", () => {
    expect(headBlobs(repos.repo, ["a.txt", "none.txt"])).toEqual(new Map([["a.txt", blob("a.txt")], ["none.txt", null]]));
    expect(headBlobs(repos.base, ["a.txt"])).toBeNull();
  });
});

describe("workOntoHead", () => {
  it("puts the change of the work file on the text of HEAD, and the blob of HEAD is the new base", () => {
    const bases = diverge("n.txt", LINES, LINES.replace("1\n", "one\n"), LINES.replace("7\n", "seven\n"));
    expect(onto(bases)).toEqual({ merged: ["n.txt"], conflicts: [] });
    expect(read("n.txt")).toBe("one\n2\n3\n4\n5\n6\nseven\n");
    expect(bases.get("n.txt")).toBe(blob("n.txt"));
    // The second call has nothing to do
    expect(onto(bases)).toEqual({ merged: [], conflicts: [] });
    expect(readdirSync(join(repos.repo, ".git")).filter((name) => name.startsWith("git-merge-"))).toEqual([]);
  });

  it("does not change a file with a conflict, and keeps its base", () => {
    const bases = diverge("n.txt", LINES, LINES.replace("4", "head"), LINES.replace("4", "work"));
    const old = bases.get("n.txt");
    expect(onto(bases)).toEqual({ merged: [], conflicts: ["n.txt"] });
    expect(read("n.txt")).toBe(LINES.replace("4", "work"));
    expect(bases.get("n.txt")).toBe(old);
  });

  it("keeps the lines of both sides for a union path only", () => {
    const text = [LINES, `${LINES}head\n`, `${LINES}work\n`] as const;
    const bases = diverge("n.txt", ...text);
    expect(onto(bases, { union: () => false }).conflicts).toEqual(["n.txt"]);
    expect(onto(bases, { union: (path) => path === "n.txt" })).toEqual({ merged: ["n.txt"], conflicts: [] });
    expect(read("n.txt")).toBe(`${LINES}work\nhead\n`);
  });

  it("takes the side that the rule chooses, and a merge of lines without a choice", () => {
    for (const side of ["work", "head"] as const) {
      const bases = diverge(`${side}.txt`, "base\n", "head\n", "work\n");
      const seen: string[][] = [];
      const choose = (...args: [string, string, string]): "work" | "head" => {
        seen.push(args);
        return side;
      };
      expect(onto(bases, { choose })).toEqual({ merged: [`${side}.txt`], conflicts: [] });
      expect(seen).toEqual([[`${side}.txt`, "work\n", "head\n"]]);
      expect(read(`${side}.txt`)).toBe(`${side}\n`);
    }
    expect(onto(diverge("n.txt", "base\n", "head\n", "work\n"), { choose: () => undefined }).conflicts).toEqual(["n.txt"]);
  });

  it("gives a conflict when the merge of a JSON file does not parse", () => {
    const base = '{\n"a": 1\n,\n"b": 2,\n"c": 3\n}\n';
    const head = base.replace(',\n"b"', '\n"b"');
    // The two texts merge as lines, and the merge has no comma after the first field
    const work = base.replace('"c": 3', '"c": 4');
    expect(onto(diverge("n.txt", base, head, work)).merged).toEqual(["n.txt"]);
    const bases = diverge("n.json", base, head, work);
    expect(onto(bases)).toEqual({ merged: [], conflicts: ["n.json"] });
    expect(read("n.json")).toContain('"c": 4');
  });

  it("follows HEAD for a work file with no change, also when HEAD deletes the file", () => {
    expect(onto(diverge("n.txt", "a\n", "b\n", "a\n")).merged).toEqual(["n.txt"]);
    expect(read("n.txt")).toBe("b\n");
    const bases = diverge("gone.txt", "a\n", null, "a\n");
    expect(onto(bases).merged).toEqual(["gone.txt"]);
    expect(existsSync(join(repos.repo, "gone.txt"))).toBe(false);
    expect(bases.get("gone.txt")).toBeNull();
  });

  it("gives a conflict for a delete against a change, and for a base that git does not have", () => {
    expect(onto(diverge("n.txt", "a\n", "b\n", null)).conflicts).toEqual(["n.txt"]);
    expect(onto(diverge("m.txt", "a\n", null, "c\n")).conflicts).toEqual(["m.txt"]);
    diverge("o.txt", "a\n", "b\n", "c\n");
    expect(onto(new Map([["o.txt", "1".repeat(40)]])).conflicts).toEqual(["o.txt"]);
  });

  it("gives a conflict for a new file on both sides, and only a new base for the same text", () => {
    expect(onto(diverge("n.txt", null, "head\n", "work\n")).conflicts).toEqual(["n.txt"]);
    const bases = diverge("m.txt", null, "same\n", "same\n");
    expect(onto(bases)).toEqual({ merged: [], conflicts: [] });
    expect(bases.get("m.txt")).toBe(blob("m.txt"));
  });

  it("does not look at a path with no base", () => {
    expect(workOntoHead(repos.repo, join(repos.repo, ".git"), ["a.txt"], new Map(), {}, failing("cat-file"))).toEqual({ merged: [], conflicts: [] });
  });

  it("throws a GitError when git fails, and changes no file", () => {
    const bases = diverge("n.txt", LINES, LINES.replace("1\n", "one\n"), LINES.replace("7\n", "seven\n"));
    for (const command of ["cat-file", "merge-file"]) expect(() => onto(bases, {}, failing(command)), command).toThrow(GitError);
    expect(read("n.txt")).toBe(LINES.replace("7\n", "seven\n"));
  });
});

describe("the span of workOntoHead", () => {
  const capture = captureTelemetry();
  const contexts = new AsyncLocalStorageContextManager();
  let unregister = (): void => {};
  beforeEach(() => {
    unregister = capture.register();
    context.setGlobalContextManager(contexts.enable());
  });
  afterEach(async () => {
    context.disable();
    unregister();
    await capture.reset();
  });
  afterAll(async () => {
    await capture.shutdown();
  });
  const spanOf = async () => (await capture.spans()).find((span) => span.instrumentationScope.name === WORK_FILES_SCOPE);

  it("has the counts, the commands of git as its children, and no path", async () => {
    const bases = new Map([...diverge("n.txt", LINES, LINES.replace("1\n", "one\n"), LINES.replace("7\n", "seven\n")), ...diverge("m.txt", "a\n", "b\n", "c\n")]);
    // The write of m.txt made a commit, and n.txt was a work file in it
    onto(bases);
    const span = await spanOf();
    expect(span?.name).toBe("git.work_files.onto_head");
    expect(span?.attributes).toEqual({ [WORK_FILES_ATTRIBUTES.merged]: 1, [WORK_FILES_ATTRIBUTES.conflicts]: 1, [WORK_FILES_ATTRIBUTES.errorType]: "conflict" });
    const children = (await capture.spans()).filter((child) => child.parentSpanContext?.spanId === span?.spanContext().spanId);
    // One read of the objects, and one merge for each of the two files
    expect(children).toHaveLength(3);
  });

  it("has an error with no text for a failure of git", async () => {
    const bases = diverge("n.txt", "a\n", "b\n", "c\n");
    expect(() => onto(bases, {}, failing("cat-file"))).toThrow();
    const span = await spanOf();
    expect(span?.attributes[WORK_FILES_ATTRIBUTES.errorType]).toBe("git");
    expect(span?.status).toEqual({ code: SpanStatusCode.ERROR });
  });

  it("does not come for a call with no path to check", async () => {
    onto(new Map());
    expect(await spanOf()).toBeUndefined();
  });
});

describe("setAside", () => {
  const now = new Date("2026-01-02T03:04:05.678Z");

  it("copies the work file to the archive, and gives the file the text of HEAD", () => {
    write("a.txt", "work\n");
    write("new.txt", "new\n");
    const archive = join(repos.base, "archive");
    const copies = setAside(repos.repo, ["a.txt", "new.txt"], archive, now);
    const folder = join(archive, "2026-01-02T03-04-05.678Z");
    expect(copies).toEqual([
      { path: "a.txt", copy: join(folder, "a.txt") },
      { path: "new.txt", copy: join(folder, "new.txt") },
    ]);
    expect(copies.map(({ copy }) => readFileSync(copy, "utf8"))).toEqual(["work\n", "new\n"]);
    expect(read("a.txt")).toBe("one\n");
    expect(existsSync(join(repos.repo, "new.txt"))).toBe(false);
  });

  it("makes no copy of a file with the text of HEAD, and puts a deleted file back", () => {
    const archive = join(repos.base, "archive");
    expect(setAside(repos.repo, ["a.txt"], archive, now)).toEqual([]);
    rmSync(join(repos.repo, "a.txt"));
    expect(setAside(repos.repo, ["a.txt"], archive, now)).toEqual([]);
    expect(read("a.txt")).toBe("one\n");
    expect(existsSync(archive)).toBe(false);
  });

  it("changes no file when git fails", () => {
    write("a.txt", "work\n");
    expect(() => setAside(repos.repo, ["a.txt"], join(repos.base, "archive"), now, failing("cat-file"))).toThrow(GitError);
    expect(read("a.txt")).toBe("work\n");
  });
});

describe("git.mergeFile", () => {
  const merge = (input: Record<string, unknown>) => call(["git", "mergeFile"], { cwd: repos.repo, base: LINES, ...input });

  it("merges two changes, and gives the conflicts as a result", async () => {
    expect(await merge({ ours: LINES.replace("1", "one"), theirs: LINES.replace("7", "seven") })).toEqual({ conflict: false, text: "one\n2\n3\n4\n5\n6\nseven\n" });
    const clash = await merge({ ours: LINES.replace("4", "ours"), theirs: LINES.replace("4", "theirs") });
    expect(clash).toMatchObject({ conflict: true, conflicts: 1 });
    expect((clash as { text: string }).text).toMatch(/<<<<<<<[^]*ours\n=======\ntheirs\n>>>>>>>/);
  });

  it("keeps both sides with union, and gives the same text as the sync form", async () => {
    const [ours, theirs] = [`${LINES}ours\n`, `${LINES}theirs\n`];
    const text = `${LINES}ours\ntheirs\n`;
    expect(await merge({ ours, theirs, union: true })).toEqual({ conflict: false, text });
    expect(mergeTextsSync(repos.base, Buffer.from(ours), Buffer.from(LINES), Buffer.from(theirs), true)?.toString()).toBe(text);
  });

  it("works outside a repository, and changes no file", async () => {
    expect(await merge({ cwd: repos.base, ours: "a\n", base: "b\n", theirs: "b\n" })).toEqual({ conflict: false, text: "a\n" });
    expect(git(repos.repo, "status", "--porcelain")).toBe("");
  });

  it("gives the span of git its subcommand, no error for a conflict, and the words of a failure, in the async and the sync form", async () => {
    const [ours, theirs] = [LINES.replace("4", "ours"), LINES.replace("4", "theirs")];
    const capture = captureTelemetry();
    const unregister = capture.register();
    try {
      await merge({ ours, theirs });
      expect(mergeTextsSync(repos.base, Buffer.from(ours), Buffer.from(LINES), Buffer.from(theirs))).toBeUndefined();
      expect(runGitSync(repos.base, ["merge-file", "none-1", "none-2", "none-3"]).exitCode).toBeGreaterThan(127);
      const spans = (await capture.spans()).filter((span) => span.name === "git merge-file");
      expect(spans.map((span) => [span.attributes["process.exit.code"], span.status])).toEqual([
        [1, { code: SpanStatusCode.UNSET }],
        [1, { code: SpanStatusCode.UNSET }],
        [expect.any(Number), { code: SpanStatusCode.ERROR, message: expect.stringContaining("none-1") }],
      ]);
    } finally {
      unregister();
      await capture.shutdown();
    }
  });

  it("does not read a failure of git as a conflict", () => {
    expect([0, 1, 127, 128, 255, -1, null].map(mergeFileOutcome)).toEqual(["merged", "conflict", "conflict", "failed", "failed", "failed", "failed"]);
  });
});
