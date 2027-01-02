/** The base of a work file and its merge on `HEAD` (`work-files.ts`), and the procedure `git.mergeFile`. */

import { chmodSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, readlinkSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { call, git, useRepos } from "../test/repos.js";
import { mergeFileOutcome } from "./procedures/git/mergeFile.js";
import { GitError } from "./procedures/git/run.js";
import { headBlobs, mergeTextsSync, runGitSync, setAside, WORK_FILES_ATTRIBUTES, WORK_FILES_SCOPE, WorkFilesError, workOntoHead, type GitSyncRunner, type WorkBases, type WorkMergeRules } from "./work-files.js";
import { writeAll } from "./work-tree/write-all.js";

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
    args.includes(command) ? { exitCode: 255, stdout: Buffer.alloc(0), stderr: "git is broken" } : runGitSync(root, args, input);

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
    for (const command of ["cat-file", "ls-tree", "hash-object", "merge-file"]) expect(() => onto(bases, {}, failing(command)), command).toThrow(GitError);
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
    // One read of the objects, one read of the modes, one question for the ids, and one merge for each of the two files
    expect(children.map((child) => child.name).sort()).toEqual(["git cat-file", "git hash-object", "git ls-tree", "git merge-file", "git merge-file"]);
  });

  it("has an error with no text for a failure of git", async () => {
    const bases = diverge("n.txt", "a\n", "b\n", "c\n");
    expect(() => onto(bases, {}, failing("cat-file"))).toThrow();
    const span = await spanOf();
    expect(span?.attributes[WORK_FILES_ATTRIBUTES.errorType]).toBe("git");
    expect(span?.status).toEqual({ code: SpanStatusCode.ERROR });
  });

  it("has the class files for a failure that is not of git", async () => {
    mkdirSync(join(repos.repo, "folder"));
    expect(() => setAside(repos.repo, ["folder"], join(repos.base, "archive"))).toThrow(/folder/);
    const span = await spanOf();
    expect(span?.name).toBe("git.work_files.set_aside");
    expect(span?.attributes).toEqual({ [WORK_FILES_ATTRIBUTES.errorType]: "files" });
    expect(span?.status).toEqual({ code: SpanStatusCode.ERROR });
  });

  it("has the count of the copies of setAside", async () => {
    write("a.txt", "work\n");
    setAside(repos.repo, ["a.txt"], join(repos.base, "archive"));
    expect((await spanOf())?.attributes).toEqual({ [WORK_FILES_ATTRIBUTES.copied]: 1 });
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

/** Windows makes a link only with a special right, and it has no execute bit */
const posix = describe.skipIf(process.platform === "win32");

posix("links and modes of work files", () => {
  const link = (path: string, target: string): void => symlinkSync(target, join(repos.repo, path));
  const commitAll = (): void => {
    git(repos.repo, "add", "-A");
    git(repos.repo, "commit", "-q", "-m", "a state");
  };
  const secret = (): string => {
    const outside = join(repos.base, "outside.txt");
    writeFileSync(outside, "outside\n");
    return outside;
  };

  it("replaces a link and does not write the file that it names", () => {
    const outside = secret();
    rmSync(join(repos.repo, "a.txt"));
    link("a.txt", outside);
    const [aside] = setAside(repos.repo, ["a.txt"], join(repos.base, "archive"));
    expect(readFileSync(outside, "utf8")).toBe("outside\n");
    expect(lstatSync(join(repos.repo, "a.txt")).isFile()).toBe(true);
    expect(read("a.txt")).toBe("one\n");
    expect(readlinkSync(aside?.copy ?? "")).toBe(outside);
  });

  it("puts a link of HEAD back as a link", () => {
    link("l", "a.txt");
    commitAll();
    rmSync(join(repos.repo, "l"));
    write("l", "text\n");
    setAside(repos.repo, ["l"], join(repos.base, "archive"));
    expect(readlinkSync(join(repos.repo, "l"))).toBe("a.txt");
  });

  it("follows a new target of a link, and gives a conflict for two new targets", () => {
    link("l", "a.txt");
    link("m", "a.txt");
    commitAll();
    const bases = headBlobs(repos.repo, ["l", "m"]) ?? new Map();
    for (const name of ["l", "m"]) {
      rmSync(join(repos.repo, name));
      link(name, "head.txt");
    }
    commitAll();
    for (const [name, target] of [["l", "a.txt"], ["m", "work.txt"]] as const) {
      rmSync(join(repos.repo, name));
      link(name, target);
    }
    expect(onto(bases)).toEqual({ merged: ["l"], conflicts: ["m"] });
    expect(readlinkSync(join(repos.repo, "l"))).toBe("head.txt");
    expect(readlinkSync(join(repos.repo, "m"))).toBe("work.txt");
    expect(read("a.txt")).toBe("one\n");
  });

  it("does not write behind a linked folder", () => {
    mkdirSync(join(repos.repo, "d"));
    const bases = diverge("d/n.txt", "a\n", "b\n", "a\n");
    const outside = join(repos.base, "outside");
    mkdirSync(outside);
    writeFileSync(join(outside, "n.txt"), "a\n");
    rmSync(join(repos.repo, "d"), { recursive: true });
    link("d", outside);
    expect(onto(bases)).toEqual({ merged: [], conflicts: ["d/n.txt"] });
    expect(() => setAside(repos.repo, ["d/n.txt"], join(repos.base, "archive"))).toThrow(/d\/n\.txt/);
    expect(readFileSync(join(outside, "n.txt"), "utf8")).toBe("a\n");
  });

  it("gives a deleted file its execute bit of HEAD", () => {
    write("run.sh", "#!/bin/sh\n");
    chmodSync(join(repos.repo, "run.sh"), 0o755);
    commitAll();
    rmSync(join(repos.repo, "run.sh"));
    setAside(repos.repo, ["run.sh"], join(repos.base, "archive"));
    expect(statSync(join(repos.repo, "run.sh")).mode & 0o100).toBe(0o100);
    expect(git(repos.repo, "status", "--porcelain")).toBe("");
  });

  it("puts each file back when one file cannot change", () => {
    mkdirSync(join(repos.repo, "locked"));
    const bases = new Map([...diverge("locked/n.txt", "a\n", "b\n", "a\n")]);
    bases.set("a.txt", blob("a.txt"));
    commit("a.txt", "two\n");
    write("a.txt", "one\n");
    write("locked/n.txt", "a\n");
    const before = [...bases];
    chmodSync(join(repos.repo, "locked"), 0o555);
    try {
      const paths = ["a.txt", "locked/n.txt"];
      expect(() => workOntoHead(repos.repo, join(repos.repo, ".git"), paths, bases)).toThrow(/EACCES|EPERM/);
      expect(() => setAside(repos.repo, paths, join(repos.base, "archive"))).toThrow(/EACCES|EPERM/);
    } finally {
      chmodSync(join(repos.repo, "locked"), 0o755);
    }
    expect([read("a.txt"), read("locked/n.txt")]).toEqual(["one\n", "a\n"]);
    expect([...bases]).toEqual(before);
  });
});

describe("the filters of a work file", () => {
  const crlf = (text: string): string => text.replaceAll("\n", "\r\n");

  it.each([
    ["core.autocrlf", () => git(repos.repo, "config", "core.autocrlf", "true")],
    [".gitattributes", () => commit(".gitattributes", "*.txt text eol=crlf\n")],
  ])("merges a file with CRLF line ends of %s", (_, set) => {
    set();
    const bases = diverge("n.txt", crlf(LINES), crlf(LINES.replace("1\n", "one\n")), crlf(LINES.replace("7\n", "seven\n")));
    expect(onto(bases)).toEqual({ merged: ["n.txt"], conflicts: [] });
    expect(read("n.txt")).toBe(crlf("one\n2\n3\n4\n5\n6\nseven\n"));
    expect(git(repos.repo, "cat-file", "-p", "HEAD:n.txt")).not.toContain("\r");
  });

  it("does not read CRLF line ends as a change, and keeps them", () => {
    git(repos.repo, "config", "core.autocrlf", "true");
    const bases = diverge("n.txt", crlf("a\n"), crlf("b\n"), crlf("a\n"));
    expect(onto(bases)).toEqual({ merged: ["n.txt"], conflicts: [] });
    expect(read("n.txt")).toBe(crlf("b\n"));
    // The text of HEAD with CRLF line ends gets no copy
    expect(setAside(repos.repo, ["n.txt"], join(repos.base, "archive"))).toEqual([]);
    write("n.txt", crlf("c\n"));
    expect(setAside(repos.repo, ["n.txt"], join(repos.base, "archive"))).toHaveLength(1);
    expect(read("n.txt")).toBe(crlf("b\n"));
  });

  it("keeps the LF line ends of a file that a tool wrote with them", () => {
    git(repos.repo, "config", "core.autocrlf", "true");
    const bases = diverge("n.txt", LINES, LINES.replace("1\n", "one\n"), LINES.replace("7\n", "seven\n"));
    expect(onto(bases).merged).toEqual(["n.txt"]);
    expect(read("n.txt")).toBe("one\n2\n3\n4\n5\n6\nseven\n");
  });
});

describe("a call that cannot finish", () => {
  it("gives a conflict for a binary file with changes on both sides, and the other files get their merge", () => {
    const bases = diverge("b.bin", "a\0", "b\0", "c\0");
    bases.set("a.txt", blob("a.txt"));
    commit("a.txt", "two\n");
    write("a.txt", "one\n");
    write("b.bin", "c\0");
    expect(onto(bases)).toEqual({ merged: ["a.txt"], conflicts: ["b.bin"] });
    expect(read("b.bin")).toBe("c\0");
  });

  it("changes no file when the merge of a later file fails", () => {
    const bases = new Map([...diverge("m.txt", "a\n", "b\n", "a\n"), ...diverge("n.txt", LINES, LINES.replace("1", "one"), LINES.replace("7", "seven"))]);
    write("m.txt", "a\n");
    const before = [...bases];
    expect(() => onto(bases, {}, failing("merge-file"))).toThrow(GitError);
    expect(read("m.txt")).toBe("a\n");
    expect([...bases]).toEqual(before);
  });

  it("keeps the text that another process writes during the call", () => {
    const bases = diverge("n.txt", LINES, LINES.replace("1", "one"), LINES.replace("7", "seven"));
    const old = bases.get("n.txt");
    const run: GitSyncRunner = (root, args, ...rest) => {
      if (args.includes("merge-file")) write("n.txt", "newer\n");
      return runGitSync(root, args, ...rest);
    };
    expect(onto(bases, {}, run)).toEqual({ merged: [], conflicts: ["n.txt"] });
    expect(read("n.txt")).toBe("newer\n");
    expect(bases.get("n.txt")).toBe(old);
  });

  it("puts the written files back, and names a file that it cannot put back", () => {
    const entry = (text: string) => ({ kind: "file", bytes: Buffer.from(text) }) as const;
    // Bytes that the file system refuses
    const broken = { kind: "file", bytes: { equals: () => false } as unknown as Buffer } as const;
    write("m.txt", "m\n");
    const first = { path: "a.txt", before: entry("one\n"), after: entry("two\n") };
    const last = { path: "m.txt", before: entry("m\n"), after: broken };
    expect(() => writeAll(repos.repo, [first, last], "throw")).toThrow(TypeError);
    expect(read("a.txt")).toBe("one\n");
    // The old text of the first file is good for the check, and the file system refuses it at the way back
    let reads = 0;
    const unsafe = {
      ...first,
      get before() {
        return reads++ === 0 ? entry("one\n") : broken;
      },
    };
    let error: unknown;
    try {
      writeAll(repos.repo, [unsafe, last], "throw");
    } catch (thrown) {
      error = thrown;
    }
    expect(error).toBeInstanceOf(WorkFilesError);
    expect((error as WorkFilesError).changed).toEqual(["a.txt"]);
    expect((error as WorkFilesError).cause).toBeInstanceOf(TypeError);
    expect(read("a.txt")).toBe("two\n");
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
