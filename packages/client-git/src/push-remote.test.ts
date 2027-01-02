import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry } from "@procedures/client";
import { gitModule } from "./module.js";
import { gitHubRepoOf, ownerRepoOf, pushRepo } from "./push-remote.js";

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

describe("the repository of a value that a person typed", () => {
  it("reads a short name, a path with a host and the forms of a URL", () => {
    for (const value of ["octo/r.js", "github.com/octo/r.js", "https://github.com/octo/r.js.git", "https://github.com/octo/r.js/", "git@github.com:octo/r.js.git", "ssh://git@github.com:22/octo/r.js", "git@github.com-work:octo/r.js", " octo/r.js "])
      expect(ownerRepoOf(value), value).toBe("octo/r.js");
  });

  it("removes each slash at the end", () => {
    expect(ownerRepoOf("https://github.com/octo/r.js.git///")).toBe("octo/r.js");
  });

  it("takes the first two parts after a host of GitHub, so a page of the repository works", () => {
    for (const value of [
      "https://github.com/octo/r.js/tree/main/src",
      "https://github.com/octo/r.js/pull/1?w=1#top",
      "https://www.github.com/octo/r.js",
      "github.com/octo/r.js/issues",
      "ssh://git@ssh.github.com:443/octo/r.js.git",
    ])
      expect(ownerRepoOf(value), value).toBe("octo/r.js");
  });

  it("gives no user, no password and no port of a host", () => {
    for (const value of ["https://user:a-word@git.example.com:8443/octo/r.js.git", "https://a-word@git.example.com/octo/r.js", "git@git.example.com:octo/r.js.git", "git@git.example.com:22/octo/r.js", "git.example.com/octo/r.js"])
      expect(ownerRepoOf(value), value).toBe("octo/r.js");
    for (const value of ["https://user:a-word@git.example.com/octo", "https://git.example.com/octo", "git@git.example.com:octo", "octo/a@b", "octo/a:b"]) expect(ownerRepoOf(value), value).toBeUndefined();
  });

  it("gives nothing for a path with a step up", () => {
    for (const value of ["../r.js", "octo/..", "./r.js", "octo/.", "octo/.git"]) expect(ownerRepoOf(value), value).toBeUndefined();
  });

  it("keeps the letter case of the owner and the name", () => {
    expect(ownerRepoOf("https://github.com/Octo/R.js")).toBe("Octo/R.js");
    expect(gitHubRepoOf("https://GitHub.com/Octo/R.js.git")).toBe("Octo/R.js");
  });

  it("gives nothing when a part is missing", () => {
    for (const value of ["", "octo", "octo/", "/", "https://octo", "https://github.com/octo"]) expect(ownerRepoOf(value), value).toBeUndefined();
  });
});

describe("the repository of a push", () => {
  it("reads each answer with no error span, also the answer that there is no such remote and no checkout", async () => {
    const capture = captureTelemetry();
    const stop = capture.register();
    try {
      expect(await pushRepo(repo, { remote: "nobody" })).toBeUndefined();
      expect(await pushRepo(base)).toBeUndefined();
      const spans = (await capture.spans()).filter(({ name }) => /^git( |$)/.test(name));
      expect(spans.length).toBeGreaterThanOrEqual(3);
      expect(spans.map(({ status }) => status.code)).toEqual(spans.map(() => 0));
      expect(await capture.logRecords()).toEqual([]);
    } finally {
      stop();
      await capture.shutdown();
    }
  });

  it("is the answer of git.push.repo, which leaves the repository out when there is no sure answer", async () => {
    const registry = createRegistry(gitModule);
    const procedure = registry.getAll().find(({ path }) => path.join(".") === "git.push.repo");
    const run = procedure?.handler as (input: unknown, ctx: object) => Promise<unknown>;
    expect(await run({ cwd: tree }, {})).toEqual({ repo: "octo/two" });
    expect(await run({ cwd: tree, remote: "origin" }, {})).toEqual({ repo: "octo/one" });
    expect(await run({ cwd: repo, remote: "both" }, {})).toEqual({});
  });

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
