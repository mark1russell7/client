/**
 * `git.tree.write`, `git.tree.commit` and `git.ref.update` against the real `git`, in the temporary repositories of
 * `test/repos.ts`: a commit of given files while other work is staged, two writers of one branch, and the telemetry.
 */

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { context } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import * as fc from "fast-check";
import { seedOf } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { call, git, initRepo, useRepos } from "../test/repos.js";
import type { GitRefUpdateOutput, GitTreeCommitOutput, GitTreeWriteOutput } from "./types.js";

const repos = useRepos();
let repo: string;
const MAIN = "refs/heads/main";
/** Git for Windows refuses a path with a control character, because its file system has no such name. */
const WINDOWS = process.platform === "win32";
const DEEP = WINDOWS ? "a.txt/deep line" : "a.txt/deep\nline";

beforeEach(() => {
  repo = repos.repo;
});

const hashOf = (ref: string): string => git(repo, "rev-parse", ref).trim();
const write = (input: object): Promise<GitTreeWriteOutput> => call(["git", "tree", "write"], { cwd: repo, ...input });
const commit = (input: object): Promise<GitTreeCommitOutput> => call(["git", "tree", "commit"], { cwd: repo, ...input });
const update = (input: object): Promise<GitRefUpdateOutput> => call(["git", "ref", "update"], { cwd: repo, ...input });

/** The paths of a tree, with the mode of each one. */
function filesOf(tree: string): Record<string, string> {
  const lines = git(repo, "ls-tree", "-r", "-z", tree).split("\0").filter((line) => line !== "");
  return Object.fromEntries(lines.map((line) => [line.slice(line.indexOf("\t") + 1), line.slice(0, 6)]));
}

describe("a commit from data", () => {
  it("holds only its own files, and the index and the working tree keep the other work", async () => {
    writeFileSync(join(repo, "a.txt"), "staged work\n");
    git(repo, "add", "a.txt");
    writeFileSync(join(repo, "a.txt"), "more work\n");
    const index = git(repo, "ls-files", "--stage");
    const old = hashOf(MAIN);

    const tree = await write({ base: old, entries: [{ path: "notes/-one é.json", content: "{}\r\n" }] });
    expect(tree).toMatchObject({ baseTree: hashOf(`${old}^{tree}`), changed: true });
    const made = await commit({ tree: tree.tree, parents: [old], message: "-F a message\n\nIts body" });
    expect(made).toMatchObject({ tree: tree.tree, parents: [old] });
    expect(hashOf(MAIN)).toBe(old);
    expect(await update({ ref: MAIN, hash: made.hash, old, message: "note" })).toEqual({ ref: MAIN, updated: true, hash: made.hash });

    expect(hashOf(MAIN)).toBe(made.hash);
    expect(git(repo, "show", `${made.hash}:notes/-one é.json`)).toBe("{}\r\n");
    expect(git(repo, "show", "main:a.txt")).toBe("one\n");
    expect(git(repo, "log", "-1", "--format=%B").trim()).toBe("-F a message\n\nIts body");
    expect(git(repo, "reflog", "show", "-1", "--format=%gs", "main").trim()).toBe("note");
    expect(git(repo, "ls-files", "--stage")).toBe(index);
    expect(readFileSync(join(repo, "a.txt"), "utf8")).toBe("more work\n");
    expect(existsSync(join(repo, "notes"))).toBe(false);
  });

  it("starts at the top of the repository also from a folder below it, and in a bare repository", async () => {
    mkdirSync(join(repo, "below"));
    const { tree } = await write({ cwd: join(repo, "below"), base: "HEAD", entries: [{ path: "a.txt", remove: true }, { path: "b.txt", content: "b\n" }] });
    expect(filesOf(tree)).toEqual({ "b.txt": "100644" });
    const bare = await write({ cwd: repos.origin, base: "main", entries: [{ path: "b.txt", content: "b\n" }] });
    expect(git(repos.origin, "ls-tree", "--name-only", bare.tree).trim().split("\n")).toEqual(["a.txt", "b.txt"]);
  });

  it("makes a first commit with no base and no parent, also in a SHA-256 repository", async () => {
    const other = join(repos.base, "sha256");
    initRepo(other, "--object-format=sha256");
    const { tree, baseTree } = await write({ cwd: other, entries: [{ path: "run.sh", content: "exit 0\n", mode: "100755" }, { path: "none", remove: true }] });
    expect(baseTree).toBeUndefined();
    const { hash, parents } = await commit({ cwd: other, tree, message: "first" });
    expect({ length: hash.length, parents }).toEqual({ length: 64, parents: [] });
    expect((await update({ cwd: other, ref: MAIN, hash, old: null })).updated).toBe(true);
    expect(git(other, "ls-tree", "main")).toMatch(/^100755 blob [0-9a-f]{64}\trun\.sh\n$/);
    const next = await write({ cwd: other, base: "main", entries: [{ path: "run.sh", remove: true }] });
    expect(git(other, "ls-tree", next.tree)).toBe("");
  });

  it("tells that nothing changed, and puts a file in the place of a folder and back", async () => {
    expect((await write({ base: "HEAD", entries: [{ path: "a.txt", content: "one\n" }] })).changed).toBe(false);
    expect((await write({ base: "HEAD", entries: [{ path: "not-there.txt", remove: true }] })).changed).toBe(false);
    const folder = await write({ base: "HEAD", entries: [{ path: DEEP, hash: hashOf("HEAD:a.txt") }] });
    expect(filesOf(folder.tree)).toEqual({ [DEEP]: "100644" });
    const back = await write({ base: folder.tree, entries: [{ path: "a.txt", content: "one\n" }, { path: DEEP, remove: true }] });
    expect(back.tree).toBe(hashOf("HEAD^{tree}"));
  });

  it.runIf(WINDOWS)("refuses a path with a control character, as Git for Windows does", async () => {
    await expect(write({ base: "HEAD", entries: [{ path: "deep\nline", content: "" }] })).rejects.toThrow(/one tree: deep/);
  });

  it("gives the tree that git gives for the same files", async () => {
    const name = fc.stringMatching(/^[a-z][a-z0-9 ]{0,5}[a-z]$/);
    const files = fc.dictionary(fc.tuple(name, name).map((parts) => parts.join("/")), fc.string({ unit: "binary", maxLength: 40 }), { minKeys: 1, maxKeys: 4 });
    await fc.assert(
      fc.asyncProperty(files, async (all) => {
        const entries = Object.entries(all).map(([path, content]) => ({ path, content }));
        const { tree } = await write({ entries });
        for (const { path, content } of entries) expect(git(repo, "cat-file", "blob", `${tree}:${path}`)).toBe(Buffer.from(content).toString("utf8"));
        expect(Object.keys(filesOf(tree)).sort()).toEqual(entries.map((entry) => entry.path).sort());
        expect((await write({ base: tree, entries: entries.map(({ path }) => ({ path, remove: true })) })).tree).toBe((await write({ entries: [] })).tree);
      }),
      { numRuns: 8, seed: seedOf("the tree that git gives for the same files") },
    );
  });

  it("refuses an entry with no answer or two answers, a path out of the repository and a hash of no file", async () => {
    await expect(write({ base: "HEAD", entries: [{ path: "x" }] })).rejects.toThrow(/exactly one of/);
    await expect(write({ base: "HEAD", entries: [{ path: "x", content: "", remove: true }] })).rejects.toThrow(/exactly one of/);
    await expect(write({ base: "HEAD", entries: [{ path: "x\0y", content: "" }] })).rejects.toThrow(/NUL/);
    for (const path of ["../x", "/x", "x/", "", "x/./y", ".git/config", "x/.GIT/config"]) await expect(write({ base: "HEAD", entries: [{ path, content: "" }] }), path).rejects.toThrow();
    for (const hash of [hashOf("HEAD^{tree}"), "1".repeat(40)]) await expect(write({ base: "HEAD", entries: [{ path: "x", hash }] })).rejects.toThrow(/no file content/);
    await expect(write({ base: "HEAD", entries: [{ path: "b", content: "" }, { path: "b/c", content: "" }] })).rejects.toThrow(/one tree: b$/);
    await expect(write({ base: "--all", entries: [] })).rejects.toThrow(/must not start with "-"/);
    await expect(commit({ tree: "HEAD", parents: ["no-such"], message: "x" })).rejects.toThrow(/no-such/);
  });
});

describe("git.ref.update", () => {
  it("moves the branch for one of two writers, and the other one makes its commit again", async () => {
    const old = hashOf(MAIN);
    const one = async (path: string, parent: string): Promise<string> => {
      const { tree } = await write({ base: parent, entries: [{ path, content: path }] });
      return (await commit({ tree, parents: [parent], message: path })).hash;
    };
    const [first, second] = [await one("first", old), await one("second", old)];
    const ends = await Promise.all([first, second].map((hash) => update({ ref: MAIN, hash, old }).catch((error: unknown) => error as Error)));
    const winner = hashOf(MAIN);
    expect([first, second]).toContain(winner);
    expect(ends.filter((end) => !(end instanceof Error) && end.updated)).toHaveLength(1);

    const late = winner === first ? "second" : "first";
    expect(await update({ ref: MAIN, hash: late === "first" ? first : second, old })).toEqual({ ref: MAIN, updated: false, hash: winner });
    expect((await update({ ref: MAIN, hash: await one(late, winner), old: winner })).updated).toBe(true);
    expect(Object.keys(filesOf("main")).sort()).toEqual(["a.txt", "first", "second"]);
  });

  it("makes a ref only when it does not exist, and gives null for a ref that is gone", async () => {
    const hash = hashOf(MAIN);
    expect(await update({ ref: "refs/lanes/one", hash, old: null })).toMatchObject({ updated: true });
    expect(await update({ ref: "refs/lanes/one", hash, old: null })).toEqual({ ref: "refs/lanes/one", updated: false, hash });
    expect(await update({ ref: "refs/lanes/two", hash, old: hash })).toEqual({ ref: "refs/lanes/two", updated: false, hash: null });
  });

  it("throws for a locked ref, a short name and a hash of zeros, and deletes no ref", async () => {
    const old = hashOf(MAIN);
    await expect(update({ ref: "main", hash: old, old })).rejects.toThrow();
    await expect(update({ ref: MAIN, hash: "0".repeat(40), old })).rejects.toThrow();
    await expect(update({ ref: MAIN, hash: old, old: "main" })).rejects.toThrow();
    writeFileSync(join(repo, ".git", "refs", "heads", "main.lock"), "");
    await expect(update({ ref: MAIN, hash: old, old })).rejects.toThrow(/main\.lock/);
    expect(hashOf(MAIN)).toBe(old);
  });
});

describe("the telemetry of a commit from data", () => {
  const capture = captureTelemetry();
  let unregister: () => void = () => undefined;

  beforeAll(() => {
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    unregister = capture.register();
  });

  afterAll(async () => {
    unregister();
    await capture.shutdown();
    context.disable();
  });

  it("has one span for each git command, with no path and no content in a span", async () => {
    const { tree } = await write({ base: "HEAD", entries: [{ path: "private-name.txt", content: "private content" }] });
    const commands = async () => (await capture.spans()).filter((span) => span.instrumentationScope.name === "@procedures/shell" && /^git( |$)/.test(span.name));
    // rev-parse, read-tree, hash-object, update-index, cat-file, write-tree
    expect(await commands()).toHaveLength(6);
    const old = hashOf(MAIN);
    const { hash } = await commit({ tree, parents: [old], message: "private message" });
    // rev-parse for the tree and for the parent, commit-tree
    expect(await commands()).toHaveLength(9);
    await update({ ref: MAIN, hash, old, message: "private message" });
    // rev-parse, update-ref
    const all = await commands();
    expect(all.map((span) => span.attributes["process.exit.code"])).toEqual(Array.from({ length: 11 }, () => 0));
    for (const span of await capture.spans()) expect(JSON.stringify([span.name, span.attributes, span.events, span.status])).not.toContain("private");
  });
});
