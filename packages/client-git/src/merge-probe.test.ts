/**
 * The merge test of a pull request (`merge-probe.ts`) and the procedure `git.merge.probe`. A local repository plays GitHub,
 * with `refs/pull/<n>/head`, so no test uses the network.
 */

import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { call, git, useRepos } from "../test/repos.js";
import { badTarget, cacheDir, conflictedPaths, conflictNext, fetchCache, MERGE_PROBE_ATTRIBUTES, MERGE_PROBE_SCOPE, NO_PROMPT_ENV, pathsText, probeMerge, pullRef, reasonOf, type ProbeRun } from "./merge-probe.js";
import { GIT_STEP_ATTRIBUTES, GIT_STEP_DURATION } from "./step-duration.js";

const repos = useRepos();
const heads: Record<number, string> = {};

/** This function writes a file of the remote on a branch, commits it and gives the commit. */
function commit(branch: string, path: string, text: string): string {
  git(repos.repo, "checkout", "-q", branch);
  writeFileSync(join(repos.repo, path), text);
  git(repos.repo, "add", "-A");
  git(repos.repo, "commit", "-q", "-m", `change ${path}`);
  return git(repos.repo, "rev-parse", "HEAD").trim();
}

beforeEach(() => {
  // Two pull requests from the first commit: #7 changes the line that main changes later, #8 makes another file
  git(repos.repo, "branch", "pr7");
  git(repos.repo, "branch", "pr8");
  heads[7] = commit("pr7", "a.txt", "on the branch\n");
  heads[8] = commit("pr8", "é b.txt", "new\n");
  commit("main", "a.txt", "on main\n");
  git(repos.repo, "push", "-q", "origin", "main", "pr7:refs/pull/7/head", "pr8:refs/pull/8/head");
});

const target = (n: number) => ({ owner: "o", repo: "r", n, base: "main", head: heads[n] ?? "" });
const cached = () => ({ cache: join(repos.base, "cache"), url: repos.origin });

describe("probeMerge", () => {
  it("finds the conflicting paths of a pull request, and a clean merge of another, with no checkout", async () => {
    const before = git(repos.repo, "status", "--porcelain=v2", "--branch");
    expect(await probeMerge(target(7), cached())).toEqual({ outcome: "conflict", paths: ["a.txt"] });
    expect(await probeMerge(target(8), cached())).toEqual({ outcome: "clean" });
    expect(git(cacheDir(cached().cache, target(7)), "rev-parse", "--is-bare-repository").trim()).toBe("true");
    expect(git(repos.repo, "status", "--porcelain=v2", "--branch")).toBe(before);
  });

  it("makes the cache one time, and reads the new base in the second test", async () => {
    expect(await probeMerge(target(8), cached())).toEqual({ outcome: "clean" });
    commit("main", "é b.txt", "on main\n");
    git(repos.repo, "push", "-q", "origin", "main");
    expect(await probeMerge(target(8), cached())).toEqual({ outcome: "conflict", paths: ["é b.txt"] });
    const steps: string[] = [];
    const run: ProbeRun = async (_cmd, args) => {
      steps.push(args.find((arg) => ["init", "fetch", "merge-tree"].includes(arg)) ?? "");
      return { code: 0, stdout: "", stderr: "" };
    };
    await probeMerge(target(8), cached(), run);
    await probeMerge(target(8), { ...cached(), exists: () => false }, run);
    expect(steps).toEqual(["fetch", "merge-tree", "init", "fetch", "merge-tree"]);
  });

  it("borrows the objects of a local clone", async () => {
    const seen: (string | undefined)[] = [];
    const own = join(cacheDir(cached().cache, target(7)), "objects");
    const objects = join(repos.repo, ".git", "objects");
    const run: ProbeRun = async (_cmd, args, options) => {
      seen.push(options?.env?.["GIT_ALTERNATE_OBJECT_DIRECTORIES"]);
      expect(options?.env).toMatchObject(NO_PROMPT_ENV);
      return { code: 0, stdout: "", stderr: args.join(" ") };
    };
    await probeMerge(target(7), { ...cached(), objects }, run);
    expect(seen).toEqual([undefined, objects, `${own}:${objects}`]);
    // The fetch brings no object into the cache, because the clone has them all
    expect(await fetchCache(target(7), [7], { ...cached(), objects })).toHaveProperty("dir");
    expect(git(cacheDir(cached().cache, target(7)), "count-objects").startsWith("0 objects")).toBe(true);
    expect(await probeMerge(target(7), { ...cached(), objects })).toEqual({ outcome: "conflict", paths: ["a.txt"] });
  });

  it("gives a failure with the reason of git: a head that the fetch did not bring, and a remote that does not exist", async () => {
    const missing = await probeMerge({ ...target(7), head: "0123456789abcdef0123456789abcdef01234567" }, cached());
    expect(missing).toMatchObject({ outcome: "failed", why: expect.stringMatching(/^git merge-tree: /) });
    expect(await probeMerge(target(7), { ...cached(), url: join(repos.base, "none") })).toMatchObject({ outcome: "failed", why: expect.stringMatching(/^git fetch: fatal: /) });
  });

  it("tests the branches with the names that GitHub permits, also a base below the name of a base that is gone", async () => {
    for (const base of ["rel", "fix-#1+2@x,y", "größe"]) git(repos.repo, "push", "-q", "origin", `main:refs/heads/${base}`);
    for (const base of ["rel", "fix-#1+2@x,y", "größe"]) expect([base, await probeMerge({ ...target(7), repo: ".github", base }, cached())]).toEqual([base, { outcome: "conflict", paths: ["a.txt"] }]);
    git(repos.repo, "push", "-q", "origin", ":refs/heads/rel", "main:refs/heads/rel/1");
    expect(await probeMerge({ ...target(7), repo: ".github", base: "rel/1" }, cached())).toEqual({ outcome: "conflict", paths: ["a.txt"] });
    const good = { owner: "o", repo: "r", n: 1, base: "main", head: "a".repeat(40) };
    for (const base of ["", "@", "a b", "a:b", "a*", "a?", "a[b", "a~1", "a^", "a\\b", "a@{1}", "a//b", "/a", ".a", "a/.b", "a.", "a.lock/b", "a\u0007"]) expect([base, badTarget({ ...good, base })]).toEqual([base, expect.stringContaining("is not plain")]);
  });

  it("names a conflicting path with its own characters, also a quote, a tab and a line end", async () => {
    const path = 'q "é"\t\n.txt';
    commit("pr7", path, "on the branch\n");
    heads[7] = commit("pr7", "z.txt", "new\n");
    commit("main", path, "on main\n");
    git(repos.repo, "push", "-q", "origin", "main", "pr7:refs/pull/7/head");
    expect(await probeMerge(target(7), cached())).toEqual({ outcome: "conflict", paths: ["a.txt", path] });
  });

  it("makes the cache in an empty folder, for example after an init that something stopped", async () => {
    mkdirSync(cacheDir(cached().cache, target(8)), { recursive: true });
    expect(await probeMerge(target(8), cached())).toEqual({ outcome: "clean" });
  });

  it("leaves no object of a merge in the cache, and no temporary folder", async () => {
    const count = (): string => git(cacheDir(cached().cache, target(7)), "count-objects", "-v");
    const folders = (): string[] => readdirSync(tmpdir()).filter((name) => name.startsWith("git-merge-probe-"));
    const before = folders();
    await fetchCache(target(7), [7, 8], cached());
    const fetched = count();
    await probeMerge(target(7), cached());
    await probeMerge(target(8), cached());
    expect(count()).toBe(fetched);
    expect(folders()).toEqual(before);
  });

  it("tells the new head of a pull request that moved", async () => {
    const old = target(7);
    const now = commit("pr7", "z.txt", "one more commit\n");
    git(repos.repo, "push", "-q", "origin", "pr7:refs/pull/7/head");
    expect(await probeMerge(old, cached())).toEqual({ outcome: "conflict", paths: ["a.txt"], movedTo: now });
    expect(await probeMerge({ ...old, head: now.toUpperCase() }, cached())).toEqual({ outcome: "conflict", paths: ["a.txt"] });
  });

  it("starts no maintenance in the cache, and uses the time limits and the signal of the caller", async () => {
    const calls: (readonly [string, number | undefined, boolean])[] = [];
    const stop = new AbortController();
    const run: ProbeRun = async (_cmd, args, options) => {
      calls.push([args.join(" "), options?.timeoutMs, options?.signal === stop.signal]);
      return { code: 0, stdout: "", stderr: "" };
    };
    await probeMerge(target(7), { ...cached(), exists: () => false, fetchMs: 7, gitMs: 5, signal: stop.signal }, run);
    await probeMerge(target(7), cached(), run);
    expect(calls.map(([, limit, signal]) => [limit, signal])).toEqual([[5, true], [7, true], [5, true], [30_000, false], [120_000, false], [30_000, false]]);
    expect(calls[1]?.[0]).toMatch(/^-c maintenance\.auto=false -c gc\.auto=0 -c fetch\.writeCommitGraph=false /);
    stop.abort();
    expect(await probeMerge(target(7), { ...cached(), signal: stop.signal })).toMatchObject({ outcome: "failed" });
  });

  it("refuses a target that is not plain for argv, with no git", async () => {
    const good = { owner: "o", repo: "r", n: 1, base: "main", head: "a".repeat(40) };
    expect(badTarget(good)).toBeUndefined();
    expect(badTarget({ ...good, base: "release/1.x", head: "A".repeat(64) })).toBeUndefined();
    const never: ProbeRun = () => Promise.reject(new Error("git started"));
    for (const bad of [{ owner: "--upload-pack=x" }, { owner: "." }, { repo: ".." }, { n: "1 2" }, { base: "-x" }, { base: "a..b" }, { base: "a/" }, { base: "x.lock" }, { head: "abc" }]) {
      expect(await probeMerge({ ...good, ...bad }, cached(), never), JSON.stringify(bad)).toMatchObject({ outcome: "failed", why: expect.not.stringContaining("git started") });
    }
    expect(await probeMerge(good, cached(), never)).toEqual({ outcome: "failed", why: "git: git started" });
  });

  it("reads exit 1 with no tree id as a failure, not as a conflict with no paths", async () => {
    const answer =
      (stdout: string, stderr: string): ProbeRun =>
      async (_cmd, args) => (args.includes("merge-tree") ? { code: 1, stdout, stderr } : { code: 0, stdout: "", stderr: "" });
    const head = "b".repeat(40);
    expect(await probeMerge({ ...target(7), head }, cached(), answer("", `merge-tree: ${head} - not something we can merge\n`))).toEqual({ outcome: "failed", why: `git merge-tree: merge-tree: ${head} - not something we can merge` });
    expect(await probeMerge(target(7), cached(), answer(`${"c".repeat(40)}\r\nsrc/a.ts\r\n\r\n`, ""))).toEqual({ outcome: "conflict", paths: ["src/a.ts"] });
  });

  it("gives the reason of a failed init, and the refs of a fetch of many pull requests", async () => {
    const calls: string[][] = [];
    const run: ProbeRun = async (_cmd, args) => {
      calls.push([...args]);
      return { code: null, stdout: "", stderr: "" };
    };
    expect(await fetchCache(target(7), [7, 8], { ...cached(), exists: () => false }, run)).toEqual({ why: "git init: did not end" });
    expect(await fetchCache(target(7), [7, 8], { cache: "c", exists: () => true }, run)).toEqual({ why: "git fetch: did not end" });
    expect(calls[1]?.slice(-4)).toEqual(["https://github.com/o/r.git", expect.stringMatching(/^\+refs\/heads\/main:refs\/remotes\/base\/[0-9a-f]{64}$/), `+refs/pull/7/head:${pullRef(7)}`, `+refs/pull/8/head:${pullRef(8)}`]);
  });
});

describe("the texts of a merge test", () => {
  it("read the reason and the paths from the output of git", () => {
    expect(reasonOf("fetch", { code: 128, stdout: "", stderr: "warning: x\nfatal: no\n" })).toBe("git fetch: fatal: no");
    expect(reasonOf("fetch", { code: 3, stdout: "", stderr: "" })).toBe("git fetch: exit 3");
    const tree = "d".repeat(40);
    expect(conflictedPaths(`${tree}\nb.json\nc.json\n\nAuto-merging b.json\n`)).toEqual(["b.json", "c.json"]);
    expect(conflictedPaths("fatal: refusing to merge\n")).toEqual([]);
  });

  it("give the next step of a conflict, with and without files that take the base version", () => {
    const takeBase = { test: (path: string) => path.startsWith("gen/"), label: "gen/*" };
    const merge = "git fetch origin main, then git merge origin/main into the branch (no rebase)";
    const take = "take the version of origin/main for each gen/* file (git checkout origin/main -- <path>)";
    expect(conflictNext({ base: "main" }, ["gen/a.json", "src/b.ts"], takeBase)).toBe(`${merge}; ${take}; fix src/b.ts; commit the merge and push`);
    expect(conflictNext({ base: "main" }, ["gen/a.json"], takeBase)).toBe(`${merge}; ${take}; commit the merge and push`);
    expect(conflictNext({ base: "main" }, ["src/b.ts"], takeBase)).toBe(`${merge}; fix src/b.ts; commit the merge and push`);
    expect(conflictNext({ base: "main" }, ["gen/a.json"])).toBe(`${merge}; fix gen/a.json; commit the merge and push`);
    expect(conflictNext({ base: "main" }, undefined, takeBase)).toBe(`${merge}; git merge-tree --write-tree origin/main HEAD lists the conflicting paths; ${take}; fix the other paths; commit the merge and push`);
    expect(pathsText(["a", "b", "c", "d", "e", "f"])).toBe("a, b, c, d and 2 more");
    expect(pathsText([])).toBe("paths that git did not name");
  });
});

describe("the span of a merge test", () => {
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

  it("has the outcome, the three git commands as its children, and no name", async () => {
    await probeMerge(target(7), cached());
    const spans = await capture.spans();
    const span = spans.find((each) => each.instrumentationScope.name === MERGE_PROBE_SCOPE);
    expect(span?.attributes).toEqual({ [MERGE_PROBE_ATTRIBUTES.outcome]: "conflict", [MERGE_PROBE_ATTRIBUTES.conflicts]: 1 });
    expect(spans.filter((each) => each.parentSpanContext?.spanId === span?.spanContext().spanId)).toHaveLength(3);
  });

  it("has the step of git as the error of a failed test", async () => {
    await probeMerge(target(7), cached(), () => Promise.reject(new Error("no git")));
    await probeMerge(target(7), { ...cached(), url: join(repos.base, "none") });
    await probeMerge({ ...target(7), head: "x" }, cached());
    const spans = (await capture.spans()).filter((each) => each.instrumentationScope.name === MERGE_PROBE_SCOPE);
    expect(spans.map((span) => [span.attributes[MERGE_PROBE_ATTRIBUTES.errorType], span.status])).toEqual([
      ["init", { code: SpanStatusCode.ERROR }],
      ["fetch", { code: SpanStatusCode.ERROR }],
      ["target", { code: SpanStatusCode.ERROR }],
    ]);
    const points = (await capture.metricPoints()).filter((point) => point.name === GIT_STEP_DURATION);
    expect(points.map((point) => point.attributes)).toEqual(
      ["init", "fetch", "target"].map((step) => ({ [GIT_STEP_ATTRIBUTES.step]: "git.merge_probe", [GIT_STEP_ATTRIBUTES.outcome]: "failed", [GIT_STEP_ATTRIBUTES.errorType]: step })),
    );
  });
});

describe("git.merge.probe", () => {
  const input = (n: number) => ({ cwd: repos.base, owner: "o", repo: "r", number: n, base: "main", head: heads[n], cache: "cache", url: repos.origin });

  it("gives a conflict as a result, and a failure of git as an error", async () => {
    expect(await call(["git", "merge", "probe"], input(7))).toEqual({ conflict: true, conflicts: ["a.txt"] });
    expect(await call(["git", "merge", "probe"], input(8))).toEqual({ conflict: false });
    expect(existsSync(join(repos.base, "cache", "o", "r.git"))).toBe(true);
    await expect(call(["git", "merge", "probe"], { ...input(7), base: "none" })).rejects.toThrow(/^git\.merge\.probe: git fetch: /);
    await expect(call(["git", "merge", "probe"], { ...input(7), url: "--upload-pack=x" })).rejects.toThrow(/"-"/);
  });

  it("tells the new head of a pull request that moved", async () => {
    const old = input(8);
    const now = commit("pr8", "y.txt", "one more commit\n");
    git(repos.repo, "push", "-q", "origin", "pr8:refs/pull/8/head");
    expect(await call(["git", "merge", "probe"], old)).toEqual({ conflict: false, movedTo: now });
  });
});
