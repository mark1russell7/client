import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { gitHubRepoOf, pushRepo } from "./push-remote.js";

const base = mkdtempSync(join(tmpdir(), "push-remote-"));
const repo = join(base, "repo");
const tree = join(base, "tree");
const git = (...args: string[]): void => void execFileSync("git", ["-C", repo, ...args], { stdio: "ignore" });

beforeAll(() => {
  // An insteadOf of this computer must not change the URLs of the test.
  writeFileSync(join(base, "gitconfig"), "");
  vi.stubEnv("GIT_CONFIG_GLOBAL", join(base, "gitconfig"));
  mkdirSync(repo);
  git("init", "-q", "-b", "main");
  git("-c", "user.name=t", "-c", "user.email=t@example.invalid", "commit", "-q", "--allow-empty", "-m", "one");
  git("remote", "add", "origin", "https://user:not-a-secret@github.com/octo/one.git");
  git("remote", "add", "fork", "git@github.com:octo/two.git");
  git("remote", "add", "disk", join(base, "bare.git"));
  git("remote", "add", "split", "https://github.com/octo/one");
  git("remote", "set-url", "--push", "split", "https://github.com/octo/two");
  git("remote", "add", "both", "https://github.com/octo/one");
  git("remote", "set-url", "--add", "--push", "both", "https://github.com/octo/one");
  git("remote", "set-url", "--add", "--push", "both", "https://github.com/octo/two");
  git("remote", "add", "short", "gh:octo/two");
  git("config", "url.https://github.com/.insteadOf", "gh:");
  git("worktree", "add", "-q", "-b", "side", tree);
  git("config", "branch.side.pushRemote", "fork");
}, 20_000);

afterAll(() => {
  vi.unstubAllEnvs();
  rmSync(base, { recursive: true, force: true });
});

describe("the repository of a URL", () => {
  it("reads the HTTPS, SSH and scp forms of GitHub", () => {
    for (const url of [
      "https://github.com/octo/r.js.git",
      "https://user:word@github.com/octo/r.js/",
      "ssh://git@github.com/octo/r.js",
      "ssh://git@github.com:22/octo/r.js.git",
      "git@github.com:octo/r.js.git",
      "git@github.com-work:octo/r.js",
    ])
      expect(gitHubRepoOf(url), url).toBe("octo/r.js");
  });

  it("gives nothing for a different host or a path", () => {
    for (const url of ["https://example.com/octo/r", "https://github.com.example.com/octo/r", "https://example.com/github.com/octo/r", "/srv/git/octo/r.git", "https://github.com/octo", ""])
      expect(gitHubRepoOf(url), url).toBeUndefined();
  });
});

describe("the repository of a push", () => {
  it("gives the repository with no credential, in a checkout and in a linked worktree", async () => {
    expect(await pushRepo(repo, { remote: "origin" })).toBe("octo/one");
    expect(await pushRepo(tree, { remote: "origin" })).toBe("octo/one");
    expect(await pushRepo(repo, { remote: "fork" })).toBe("octo/two");
  });

  it("takes the push URL and the insteadOf of the config, and gives nothing for push URLs of two repositories", async () => {
    expect(await pushRepo(repo, { remote: "split" })).toBe("octo/two");
    expect(await pushRepo(repo, { remote: "short" })).toBe("octo/two");
    expect(await pushRepo(repo, { remote: "both" })).toBeUndefined();
  });

  it("finds the push remote of the branch when the push names no remote", async () => {
    expect(await pushRepo(repo)).toBe("octo/one");
    expect(await pushRepo(tree)).toBe("octo/two");
  });

  it("gives nothing for an absent folder, an unknown remote, a remote on the disk and a zero byte", async () => {
    expect(await pushRepo(join(base, "absent"))).toBeUndefined();
    expect(await pushRepo(repo, { remote: "nobody" })).toBeUndefined();
    expect(await pushRepo(repo, { remote: "disk" })).toBeUndefined();
    expect(await pushRepo(repo, { remote: "\0" })).toBeUndefined();
    expect(await pushRepo(`${repo}\0`)).toBeUndefined();
  });
});
