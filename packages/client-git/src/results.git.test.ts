/**
 * The results of the git procedures at the edges of a repository: a name with a word of git in it, a URL with an unusual
 * form, a tag of a file, a repository with no commit, a message with a control character, and a file that is no text.
 * Each test uses the temporary repositories of `test/repos.ts`.
 */

import { beforeEach, describe, expect, it } from "vitest";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import * as fc from "fast-check";
import { seedOf } from "@mark1russell7/rigor-generators";
import { call, git, initRepo, useRepos } from "../test/repos.js";
import { parseBlame } from "./procedures/git/blame.js";
import { cloneFolderOf } from "./procedures/git/clone.js";
import type {
  GitAddOutput,
  GitFetchOutput,
  GitLogOutput,
  GitMergeFileOutput,
  GitPredicateOutput,
  GitRebaseOutput,
  GitRemoteOutput,
  GitResetOutput,
  GitShowOutput,
  GitStashApplyOutput,
  GitStashPopOutput,
  GitTreeWriteOutput,
  GitWorktreeRemoveOutput,
} from "./types.js";

const repos = useRepos();
let repo: string;

beforeEach(() => {
  repo = repos.repo;
});

/** This function writes files and makes one commit of them. */
function commitFiles(files: Readonly<Record<string, string | Buffer>>, message = "files"): string {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(repo, path)), { recursive: true });
    writeFileSync(join(repo, path), content);
  }
  git(repo, "add", "--", ...Object.keys(files));
  git(repo, "commit", "-q", "-m", message);
  return git(repo, "rev-parse", "HEAD").trim();
}

describe("git.stash.pop and git.stash.apply", () => {
  it("tell no conflict for a file that only has the word in its name", async () => {
    commitFiles({ "conflict.txt": "one\n" });
    writeFileSync(join(repo, "conflict.txt"), "stashed\n");
    git(repo, "stash", "push", "-q");
    writeFileSync(join(repo, "conflict.txt"), "work\n");
    for (const name of ["pop", "apply"]) {
      const result = await call<GitStashPopOutput>(["git", "stash", name], { cwd: repo });
      expect(result, name).toMatchObject({ applied: false });
      expect(result.conflict, name).toBeUndefined();
    }
    expect(readFileSync(join(repo, "conflict.txt"), "utf8")).toBe("work\n");
  });

  it("give applied: false outside a repository", async () => {
    for (const name of ["pop", "apply"]) expect(await call(["git", "stash", name], { cwd: repos.base })).toMatchObject({ applied: false, ref: "stash@{0}" });
  });

  it("tell a conflict of the stash, and not a conflict that was there before", async () => {
    writeFileSync(join(repo, "a.txt"), "stashed\n");
    git(repo, "stash", "push", "-q");
    commitFiles({ "a.txt": "other\n" });
    expect(await call<GitStashApplyOutput>(["git", "stash", "apply"], { cwd: repo })).toMatchObject({ applied: false, conflict: true });
    const again = await call<GitStashApplyOutput>(["git", "stash", "apply"], { cwd: repo });
    expect(again.applied).toBe(false);
    expect(again.conflict).toBeUndefined();
  });
});

describe("the folder of a clone", () => {
  it("is the folder that git chooses for the URL", () => {
    const cases: Readonly<Record<string, string>> = {
      "https://example.com/team/app.git": "app",
      "https://example.com/team/app/": "app",
      "https://example.com/team/app/.git": "app",
      "/srv/app/.git/": "app",
      "git@example.com:app": "app",
      "git@example.com:app.git": "app",
      "git@example.com:team/app.git": "app",
      "ssh://git@example.com:2222/app": "app",
      "https://user:word@example.com:8443": "example.com",
      "../app": "app",
      "/srv/app.bundle": "app",
    };
    for (const [url, folder] of Object.entries(cases)) expect(cloneFolderOf(url), url).toBe(folder);
  });

  it("holds the clone of a URL that ends in /.git", async () => {
    const result = await call<{ path: string; branch: string }>(["git", "clone"], { cwd: join(repos.base, "origin.git"), url: join(repo, ".git") });
    expect(result).toEqual({ path: join(repos.base, "origin.git", "repo"), branch: "main" });
    expect(existsSync(join(result.path, "a.txt"))).toBe(true);
  });
});

describe("git.mergeFile", () => {
  const texts = { ours: "a\nours\nc\n", base: "a\nb\nc\n", theirs: "a\ntheirs\nc\n" };

  it("names the sides of a conflict, and no temporary file", async () => {
    const result = await call<GitMergeFileOutput>(["git", "mergeFile"], { cwd: repo, ...texts });
    expect(result).toEqual({ conflict: true, conflicts: 1, text: "a\n<<<<<<< ours\nours\n=======\ntheirs\n>>>>>>> theirs\nc\n" });
  });

  it("takes the labels of the caller", async () => {
    const result = await call<GitMergeFileOutput>(["git", "mergeFile"], { cwd: repo, ...texts, labels: { ours: "HEAD", theirs: "-topic" } });
    expect(result.text).toBe("a\n<<<<<<< HEAD\nours\n=======\ntheirs\n>>>>>>> -topic\nc\n");
    await expect(call(["git", "mergeFile"], { cwd: repo, ...texts, labels: { ours: "two\nlines" } })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });
});

describe("git.blame", () => {
  it("gives an empty date for a time that is no date", () => {
    const row = (time: string): string => `${"a".repeat(40)} 1 1 1\nauthor A\nauthor-mail <a@example.com>\nauthor-time ${time}\nsummary s\n\ttext\n`;
    expect(parseBlame(row("99999999999999999")).map((line) => [line.date, line.content])).toEqual([["", "text"]]);
    expect(parseBlame(row("0"))[0]?.date).toBe("1970-01-01T00:00:00.000Z");
  });
});

describe("git.tag.add", () => {
  it("makes no tag for a target that is no commit", async () => {
    for (const ref of ["HEAD:a.txt", "HEAD^{tree}"]) await expect(call(["git", "tag", "add"], { cwd: repo, name: "t", ref }), ref).rejects.toThrow();
    expect(git(repo, "tag", "--list")).toBe("");
  });
});

describe("git.remote.set", () => {
  it("gives the error of a set-url that git refuses", async () => {
    git(repo, "config", "--add", "remote.origin.url", "https://example.com/two.git");
    git(repo, "config", "--add", "remote.origin.url", "https://example.com/three.git");
    await expect(call(["git", "remote", "set"], { cwd: repo, url: "https://example.com/new.git" })).rejects.toThrow(/set-url/);
  });

  it("tells the push URLs that stay, and changes or removes them", async () => {
    git(repo, "remote", "set-url", "--push", "origin", "https://example.com/old.git");
    const set = (input: object) => call<GitRemoteOutput>(["git", "remote", "set"], { cwd: repo, url: "https://example.com/new.git", ...input });
    const pushes = (): string => git(repo, "remote", "get-url", "--push", "--all", "origin").trim();
    expect(await set({})).toEqual({ name: "origin", url: "https://example.com/new.git", pushUrls: ["https://example.com/old.git"] });
    expect(await set({ pushUrl: "https://example.com/push.git" })).toMatchObject({ pushUrls: ["https://example.com/push.git"] });
    expect(pushes()).toBe("https://example.com/push.git");
    expect(await set({ pushUrl: null })).toEqual({ name: "origin", url: "https://example.com/new.git" });
    expect(pushes()).toBe("https://example.com/new.git");
    expect(await set({ name: "fresh", pushUrl: null })).toEqual({ name: "fresh", url: "https://example.com/new.git" });
  });
});

describe("git.hasLocalCommits", () => {
  const local = async (): Promise<boolean> => (await call<GitPredicateOutput>(["git", "hasLocalCommits"], { cwd: repo })).value;

  it("counts the commits that no remote has, for a branch with no upstream", async () => {
    git(repo, "checkout", "-q", "-b", "alone");
    expect(await local()).toBe(false);
    commitFiles({ "b.txt": "b\n" });
    expect(await local()).toBe(true);
    git(repo, "push", "-q", "origin", "alone:other-name");
    expect(await local()).toBe(false);
  });

  it("is true for a repository with no remote", async () => {
    git(repo, "remote", "remove", "origin");
    expect(await local()).toBe(true);
  });
});

describe("git.rebase.continue", () => {
  it("fails with no open rebase, also when a merge has conflicts", async () => {
    git(repo, "checkout", "-q", "-b", "topic");
    commitFiles({ "a.txt": "topic\n" });
    git(repo, "checkout", "-q", "main");
    commitFiles({ "a.txt": "main\n" });
    expect(await call(["git", "merge"], { cwd: repo, ref: "topic" })).toMatchObject({ conflict: true });
    await expect(call(["git", "rebase", "continue"], { cwd: repo })).rejects.toThrow(/rebase/);
    git(repo, "merge", "--abort");
    expect(await call<GitRebaseOutput>(["git", "rebase"], { cwd: repo, upstream: "topic" })).toMatchObject({ conflict: true });
    expect(await call<GitRebaseOutput>(["git", "rebase", "continue"], { cwd: repo })).toMatchObject({ conflict: true, conflicts: ["a.txt"] });
  });
});

describe("git.reset", () => {
  it("gives an empty hash in a repository with no commit", async () => {
    const empty = join(repos.base, "empty");
    initRepo(empty);
    writeFileSync(join(empty, "x.txt"), "x\n");
    git(empty, "add", "x.txt");
    expect(await call<GitResetOutput>(["git", "reset"], { cwd: empty })).toEqual({ ref: "HEAD", mode: "mixed", hash: "" });
    expect(git(empty, "ls-files")).toBe("");
  });
});

describe("git.log and git.show", () => {
  it("keep a message with control characters in one commit", async () => {
    const hash = commitFiles({ "b.txt": "b\n" }, "one\x1etwo\x1fthree\n\nbody\x1fof it\n");
    const { commits } = await call<GitLogOutput>(["git", "log"], { cwd: repo });
    expect(commits.map((commit) => commit.message)).toEqual(["one\x1etwo\x1fthree", "first"]);
    expect(await call<GitShowOutput>(["git", "show"], { cwd: repo, stat: true })).toMatchObject({ hash, message: "one\x1etwo\x1fthree", body: "body\x1fof it" });
  });

  it("give the text of a message after its subject only with body", async () => {
    commitFiles({ "b.txt": "b\n" }, "subject\n\nline 1\n\nline 2\n");
    expect((await call<GitLogOutput>(["git", "log"], { cwd: repo, body: true })).commits.map((commit) => commit.body)).toEqual(["line 1\n\nline 2", ""]);
    expect((await call<GitLogOutput>(["git", "log"], { cwd: repo, count: 1 })).commits[0]).not.toHaveProperty("body");
  });

  it("give a file that is no UTF-8 as base64, and a text as it is", async () => {
    const bytes = Buffer.from([0x89, 0x50, 0xff, 0x00, 0x0a]);
    commitFiles({ "image.bin": bytes, "text.txt": "é €\n" });
    expect(await call<GitShowOutput>(["git", "show"], { cwd: repo, path: "image.bin" })).toMatchObject({ content: bytes.toString("base64"), encoding: "base64", binary: true });
    const text = await call<GitShowOutput>(["git", "show"], { cwd: repo, path: "text.txt" });
    expect(text.content).toBe("é €\n");
    expect(text).not.toHaveProperty("binary");
  });

  it("give each content of a file back", async () => {
    await fc.assert(
      fc.asyncProperty(fc.uint8Array({ minLength: 1, maxLength: 30 }), async (bytes) => {
        commitFiles({ "any.bin": Buffer.from(bytes) }, "any");
        const { content = "", encoding } = await call<GitShowOutput>(["git", "show"], { cwd: repo, path: "any.bin" });
        expect(Buffer.from(content, encoding ?? "utf8")).toEqual(Buffer.from(bytes));
        git(repo, "reset", "-q", "--hard", "HEAD~1");
      }),
      { seed: seedOf("git.show gives each content of a file back"), numRuns: 15 },
    );
  });
});

describe("git.worktree.remove", () => {
  it("gives the absolute path for a relative path, and for the last part of a path", async () => {
    for (const input of ["../linked", "linked"]) {
      git(repo, "worktree", "add", "-q", "--detach", "../linked");
      expect(await call<GitWorktreeRemoveOutput>(["git", "worktree", "remove"], { cwd: repo, path: input }), input).toEqual({ path: join(repos.base, "linked") });
      expect(existsSync(join(repos.base, "linked"))).toBe(false);
    }
  });
});

describe("git.tree.write", () => {
  const write = (input: object): Promise<GitTreeWriteOutput> => call(["git", "tree", "write"], { cwd: repo, ...input });

  it("refuses to remove a folder, and names the paths that the base does not have", async () => {
    commitFiles({ "folder/one.txt": "1\n", "x[1].txt": "x\n" });
    await expect(write({ base: "HEAD", entries: [{ path: "folder", remove: true }] })).rejects.toThrow(/folder/);
    await expect(write({ base: "HEAD", entries: [{ path: "folder", remove: true }, { path: "folder/one.txt", remove: true }] })).rejects.toThrow(/folder/);
    const result = await write({ base: "HEAD", entries: [{ path: "no\nfile", remove: true }, { path: "x[1].txt", remove: true }, { path: "x1.txt", remove: true }] });
    expect(result).toMatchObject({ changed: true, missing: ["no\nfile", "x1.txt"] });
    expect(await write({ base: "HEAD", entries: [{ path: "a.txt", remove: true }] })).not.toHaveProperty("missing");
  });
});

describe("git.revParse", () => {
  it("fails for the short name of a hash, because a hash has none", async () => {
    const ref = git(repo, "rev-parse", "HEAD").trim();
    await expect(call(["git", "revParse"], { cwd: repo, ref, abbrevRef: true })).rejects.toThrow(/no short name/);
    expect(await call(["git", "revParse"], { cwd: repo, ref: "origin/main", abbrevRef: true })).toEqual({ ref: "origin/main", value: "origin/main" });
  });
});

describe("git.restore", () => {
  it("restores the file with the name of the input, and no file that the name matches as a pattern", async () => {
    commitFiles({ "page-i.txt": "one\n" });
    for (const name of ["page-i.txt", "page-[id].txt"]) writeFileSync(join(repo, name), "work\n");
    await expect(call(["git", "restore"], { cwd: repo, paths: ["page-[id].txt"] })).rejects.toThrow(/did not match/);
    expect(readFileSync(join(repo, "page-i.txt"), "utf8")).toBe("work\n");
    git(repo, "add", "page-[id].txt");
    writeFileSync(join(repo, "page-[id].txt"), "more\n");
    await call(["git", "restore"], { cwd: repo, paths: ["page-[id].txt"] });
    expect(["page-i.txt", "page-[id].txt"].map((name) => readFileSync(join(repo, name), "utf8"))).toEqual(["work\n", "work\n"]);
  });
});

describe("git.fetch of all remotes", () => {
  it("names the remotes of the repository", async () => {
    git(repo, "remote", "rename", "origin", "up");
    git(repo, "remote", "add", "down", repos.origin);
    expect(await call<GitFetchOutput>(["git", "fetch"], { cwd: repo, all: true })).toEqual({ remote: "down", remotes: ["down", "up"], fetched: true });
    expect(await call<GitFetchOutput>(["git", "fetch"], { cwd: repo, all: true, remote: "up" }).catch((error: unknown) => String(error))).toMatch(/all/);
    await expect(call(["git", "fetch"], { cwd: repo, all: true, branch: "main" })).rejects.toThrow(/all/);
  });
});

describe("git.add", () => {
  it("gives all the staged files, also the files that were staged before", async () => {
    writeFileSync(join(repo, "one.txt"), "1\n");
    writeFileSync(join(repo, "two.txt"), "2\n");
    git(repo, "add", "one.txt");
    expect(await call<GitAddOutput>(["git", "add"], { cwd: repo, paths: ["two.txt"] })).toEqual({ staged: ["one.txt", "two.txt"] });
  });
});

describe("a count, a depth and an index", () => {
  it("are whole numbers that are not negative", async () => {
    const refused: readonly (readonly [readonly string[], object])[] = [
      [["git", "log"], { count: -1 }],
      [["git", "log"], { count: 1.5 }],
      [["git", "clone"], { url: "x", depth: 0 }],
      [["git", "clone"], { url: "x", depth: -1 }],
      ...["pop", "apply", "drop", "export"].map((name) => [["git", "stash", name], { index: -1 }] as const),
    ];
    for (const [path, input] of refused) await expect(call([...path], { cwd: repo, ...input }), path.join(".")).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });
});
