/**
 * No procedure loses work with no error: the export and the import of a stash keep each file, and a ref, a branch and a path
 * do not take the place of each other. The tests run the real git in the temporary repositories of `test/repos.ts`.
 */

import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { call, git, useRepos } from "../test/repos.js";
import { branchArg } from "./procedures/git/args.js";
import type { GitStashExportOutput, GitStashImportOutput } from "./types.js";

const repos = useRepos();
let repo: string;
beforeEach(() => {
  repo = repos.repo;
});

const at = (path: string): string => join(repo, path);
const text = (path: string): string => readFileSync(at(path), "utf8");
const commitAll = (message = "a state"): void => {
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", message);
};
const exportStash = (input: object = {}) => call<GitStashExportOutput>(["git", "stash", "export"], { cwd: repo, ...input });
const importStash = (input: object) => call<GitStashImportOutput>(["git", "stash", "import"], { cwd: repo, ...input });

describe("the export and the import of a stash", () => {
  it("keep the untracked files with their content, mode and folder", async () => {
    writeFileSync(at("a.txt"), "one\nchanged\n");
    mkdirSync(at("new folder"));
    writeFileSync(at("new folder/n é.txt"), "new\n");
    writeFileSync(at("empty.txt"), "");
    writeFileSync(at("run.sh"), "#!/bin/sh\n");
    if (process.platform !== "win32") {
      chmodSync(at("run.sh"), 0o755);
      symlinkSync("a.txt", at("link"));
    }
    const before = git(repo, "status", "--porcelain", "-uall");
    git(repo, "stash", "push", "-q", "--include-untracked", "-m", "all");
    const exported = await exportStash();
    expect(exported).toMatchObject({ hasUntracked: true, message: "On main: all" });
    expect(exported.untrackedPatch).toContain("+new");
    expect(exported).not.toHaveProperty("encoding");
    git(repo, "stash", "drop", "-q");

    // The answer of the export is the input of the import, also after a way through JSON
    expect(await importStash(JSON.parse(JSON.stringify(exported)) as object)).toEqual({ imported: true, ref: "stash@{0}" });
    expect(git(repo, "status", "--porcelain")).toBe("");
    expect(git(repo, "stash", "list", "--format=%gs").trim()).toBe("On main: all");
    git(repo, "stash", "pop", "-q");
    expect(git(repo, "status", "--porcelain", "-uall")).toBe(before);
    expect([text("a.txt"), text("new folder/n é.txt"), text("empty.txt")]).toEqual(["one\nchanged\n", "new\n", ""]);
    if (process.platform !== "win32") expect(statSync(at("run.sh")).mode & 0o100).toBe(0o100);
  });

  it("keep a binary file and a file that is not UTF-8", async () => {
    const latin1 = Buffer.from("caf\xe9\n", "latin1");
    const binary = Buffer.from([0, 255, 1, 254, 10, 0]);
    writeFileSync(at("image.bin"), Buffer.from([0, 1]));
    writeFileSync(at("latin.txt"), "cafe\n");
    commitAll();
    writeFileSync(at("image.bin"), binary);
    git(repo, "stash", "push", "-q", "-m", "binary");
    // A binary patch is a plain text
    const plain = await exportStash();
    expect(plain.patch).toContain("GIT binary patch");
    expect(plain).not.toHaveProperty("encoding");

    git(repo, "stash", "pop", "-q");
    writeFileSync(at("latin.txt"), latin1);
    writeFileSync(at("latin new.txt"), latin1);
    git(repo, "stash", "push", "-q", "--include-untracked", "-m", "bytes");
    const exported = await exportStash();
    expect(exported.encoding).toBe("base64");
    git(repo, "stash", "drop", "-q");
    expect(await importStash({ ...exported })).toMatchObject({ imported: true });
    git(repo, "stash", "pop", "-q");
    expect(readFileSync(at("image.bin"))).toEqual(binary);
    expect(readFileSync(at("latin.txt"))).toEqual(latin1);
    expect(readFileSync(at("latin new.txt"))).toEqual(latin1);
  });

  it("do not read the configuration of a diff", async () => {
    writeFileSync(at("a.txt"), "one\ntwo \n");
    git(repo, "stash", "push", "-q");
    const plain = await exportStash();
    for (const [key, value] of [["color.ui", "always"], ["diff.noprefix", "true"], ["diff.external", "false"], ["apply.whitespace", "fix"]] as const) git(repo, "config", key, value);
    const exported = await exportStash();
    expect(exported.patch).toBe(plain.patch);
    git(repo, "stash", "drop", "-q");
    expect(await importStash({ ...exported })).toMatchObject({ imported: true });
    expect(git(repo, "show", "stash@{0}:a.txt")).toBe("one\ntwo \n");
  });

  it("leave the changes of the user in the working tree and in the index", async () => {
    writeFileSync(at("b.txt"), "b\n");
    commitAll();
    writeFileSync(at("a.txt"), "one\nexported\n");
    git(repo, "stash", "push", "-q");
    const { patch } = await exportStash();
    git(repo, "stash", "drop", "-q");

    writeFileSync(at("b.txt"), "edit\n");
    writeFileSync(at("staged.txt"), "staged\n");
    git(repo, "add", "staged.txt");
    writeFileSync(at("untracked.txt"), "untracked\n");
    const before = git(repo, "status", "--porcelain");
    expect(await importStash({ patch, includeUntracked: true, message: "imported" })).toEqual({ imported: true, ref: "stash@{0}" });
    expect(git(repo, "status", "--porcelain")).toBe(before);
    expect(text("b.txt")).toBe("edit\n");
    expect(git(repo, "stash", "show", "--name-only", "stash@{0}").trim()).toBe("a.txt");
    expect(git(repo, "stash", "list", "--format=%gs").trim()).toBe("On main: imported");
  });

  it("change nothing for a patch with a conflict", async () => {
    writeFileSync(at("a.txt"), "stash\n");
    git(repo, "stash", "push", "-q");
    const { patch } = await exportStash();
    git(repo, "stash", "drop", "-q");
    writeFileSync(at("a.txt"), "head\n");
    commitAll();
    const result = await importStash({ patch });
    expect(result).toMatchObject({ imported: false, error: expect.stringMatching(/a\.txt/) });
    expect(git(repo, "status", "--porcelain")).toBe("");
    expect(text("a.txt")).toBe("head\n");
    expect(git(repo, "stash", "list")).toBe("");
  });

  it("take each file of the patch from a subfolder", async () => {
    mkdirSync(at("sub"));
    writeFileSync(at("sub/s.txt"), "s\n");
    commitAll();
    writeFileSync(at("a.txt"), "changed\n");
    git(repo, "stash", "push", "-q");
    const exported = await exportStash({ cwd: at("sub") });
    git(repo, "stash", "drop", "-q");
    expect(await importStash({ ...exported, cwd: at("sub") })).toMatchObject({ imported: true });
    expect(git(repo, "show", "stash@{0}:a.txt")).toBe("changed\n");
  });

  it("refuse an import that cannot give each file back", async () => {
    writeFileSync(at("a.txt"), "changed\n");
    git(repo, "stash", "push", "-q");
    const { patch } = await exportStash();
    git(repo, "stash", "drop", "-q");
    // An export of an old version: the names of the untracked files, with no content
    expect(await importStash({ patch, hasUntracked: true, untrackedPatch: "new.txt\n" })).toMatchObject({ imported: false, error: expect.stringMatching(/only the names/) });
    expect(await importStash({ patch, hasUntracked: true })).toMatchObject({ imported: false, error: expect.stringMatching(/untrackedPatch/) });
    expect(await importStash({ patch: "" })).toMatchObject({ imported: false, error: expect.stringMatching(/no change/) });
    expect(git(repo, "stash", "list")).toBe("");
  });
});

describe("a ref that names a file", () => {
  beforeEach(() => {
    mkdirSync(at("docs"));
    writeFileSync(at("docs/d.txt"), "d\n");
    commitAll("docs");
  });

  it("does not make git.checkout discard the changes of the file", async () => {
    writeFileSync(at("docs/d.txt"), "edit\n");
    writeFileSync(at("a.txt"), "edit\n");
    for (const ref of ["docs", "a.txt", "."]) await expect(call(["git", "checkout"], { cwd: repo, ref }), ref).rejects.toThrow(/git checkout/);
    expect([text("docs/d.txt"), text("a.txt")]).toEqual(["edit\n", "edit\n"]);
  });

  it("is an error of log, nameStatus, diff and reset", async () => {
    writeFileSync(at("a.txt"), "edit\n");
    git(repo, "add", "a.txt");
    for (const name of ["log", "nameStatus", "diff", "reset"]) await expect(call(["git", name], { cwd: repo, ref: "a.txt" }), name).rejects.toThrow(/a\.txt/);
    await expect(call(["git", "nameStatus"], { cwd: repo, ref: "HEAD", to: "docs" })).rejects.toThrow(/docs/);
    expect(git(repo, "diff", "--cached", "--name-only").trim()).toBe("a.txt");
  });

  it("is a branch for each procedure when a branch has the name", async () => {
    git(repo, "branch", "docs");
    writeFileSync(at("a.txt"), "edit\n");
    expect(await call(["git", "log"], { cwd: repo, ref: "docs", count: 1 })).toMatchObject({ commits: [{ message: "docs" }] });
    expect(await call(["git", "nameStatus"], { cwd: repo, ref: "docs" })).toMatchObject({ entries: [{ path: "a.txt" }] });
    expect(await call(["git", "diff"], { cwd: repo, ref: "docs", stat: true })).toMatchObject({ files: [{ path: "a.txt" }] });
    expect(await call(["git", "reset"], { cwd: repo, ref: "docs" })).toMatchObject({ mode: "mixed" });
    await call(["git", "checkout"], { cwd: repo, ref: "docs" });
    expect(git(repo, "symbolic-ref", "--short", "HEAD").trim()).toBe("docs");
  });
});

describe("a branch input", () => {
  const remoteBranches = (): string[] => git(repos.origin, "for-each-ref", "--format=%(refname:short) %(objectname)").trim().split("\n");

  it("of git.push is no refspec, so force: false does not rewrite or delete a branch", async () => {
    git(repo, "push", "-q", "origin", "main:release");
    writeFileSync(at("a.txt"), "two\n");
    commitAll();
    git(repo, "push", "-q", "origin", "main");
    git(repo, "reset", "-q", "--hard", "HEAD~1");
    writeFileSync(at("a.txt"), "other\n");
    commitAll();
    const before = remoteBranches();
    for (const branch of ["+main", ":release", "main:release", "+main:release", "refs/heads/*", "^main", "a b"]) {
      await expect(call(["git", "push"], { cwd: repo, branch }), branch).rejects.toThrow(/Invalid branch/);
    }
    await expect(call(["git", "push"], { cwd: repo, branch: "main" })).rejects.toThrow(/git push/);
    expect(remoteBranches()).toEqual(before);
    await call(["git", "push"], { cwd: repo, branch: "main", force: true });
    expect(remoteBranches()).not.toEqual(before);
  });

  it("of git.push takes the branch, also when a tag has its name, and it can be a tag", async () => {
    git(repo, "branch", "same");
    git(repo, "tag", "same");
    git(repo, "tag", "v1");
    await call(["git", "push"], { cwd: repo, branch: "same" });
    await call(["git", "push"], { cwd: repo, branch: "v1" });
    expect(git(repos.origin, "for-each-ref", "--format=%(refname)").trim().split("\n")).toEqual(["refs/heads/main", "refs/heads/same", "refs/tags/v1"]);
  });

  it("of git.fetch and git.pull is no refspec, so a local branch stays", async () => {
    git(repo, "checkout", "-q", "-b", "keep");
    writeFileSync(at("keep.txt"), "keep\n");
    commitAll("keep");
    const own = git(repo, "rev-parse", "keep");
    git(repo, "checkout", "-q", "main");
    for (const name of ["fetch", "pull"]) await expect(call(["git", name], { cwd: repo, branch: "+main:keep" }), name).rejects.toThrow(/Invalid branch/);
    expect(git(repo, "rev-parse", "keep")).toBe(own);
    await call(["git", "fetch"], { cwd: repo, branch: "main" });
    await call(["git", "pull"], { cwd: repo, branch: "main" });
  });

  it("can have each sign that a name can have", () => {
    for (const name of ["main", "feature/a+b", "v1.0", "refs/pull/7/head", "a@b", "HEAD", "é"]) expect(branchArg("branch", name)).toBe(name);
    expect(() => branchArg("branch", "--force")).toThrow(/must not start with/);
  });
});

describe("git.add with an empty list", () => {
  it("is an error and stages no file", async () => {
    writeFileSync(at("secret.env"), "secret\n");
    await expect(call(["git", "add"], { cwd: repo, paths: [] })).rejects.toThrow(/list of paths is empty/);
    expect(git(repo, "diff", "--cached", "--name-only")).toBe("");
  });

  it("is not the same as no list, which is the working folder", async () => {
    mkdirSync(at("sub"));
    writeFileSync(at("sub/s.txt"), "s\n");
    writeFileSync(at("top.txt"), "top\n");
    expect(await call(["git", "add"], { cwd: at("sub") })).toEqual({ staged: ["sub/s.txt"] });
    expect(existsSync(at("top.txt"))).toBe(true);
    rmSync(at("top.txt"));
    expect(await call(["git", "add"], { cwd: repo, paths: [], all: true })).toEqual({ staged: ["sub/s.txt"] });
  });
});
