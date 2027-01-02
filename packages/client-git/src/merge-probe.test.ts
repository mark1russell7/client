/**
 * The merge test of a pull request (`merge-probe.ts`) and the procedure `git.merge.probe`. A local repository plays GitHub,
 * with `refs/pull/<n>/head`, so no test uses the network.
 */

import { chmodSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, SpanStatusCode } from "@opentelemetry/api";
import { answerCode, runCommand } from "@procedures/shell/command";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { call, git, useRepos } from "../test/repos.js";
import { badTarget, cacheDir, conflictedPaths, conflictNext, fetchCache, MERGE_PROBE_ATTRIBUTES, MERGE_PROBE_SCOPE, NO_PROMPT_ENV, pathsText, probeMerge, pullRef, reasonOf, type ProbeRun } from "./merge-probe.js";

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
    const objects = join(repos.repo, ".git", "objects");
    const run: ProbeRun = async (_cmd, args, options) => {
      seen.push(options?.env?.["GIT_ALTERNATE_OBJECT_DIRECTORIES"]);
      expect(options?.env).toMatchObject(NO_PROMPT_ENV);
      return { code: 0, stdout: "", stderr: args.join(" ") };
    };
    await probeMerge(target(7), { ...cached(), objects }, run);
    expect(seen).toEqual([undefined, objects, objects]);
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
    expect(calls[1]?.slice(-4)).toEqual(["https://github.com/o/r.git", "+refs/heads/main:refs/remotes/origin/main", `+refs/pull/7/head:${pullRef(7)}`, `+refs/pull/8/head:${pullRef(8)}`]);
  });
});

/** This runner starts git. */
const runGit: ProbeRun = async (_cmd, args, options) => {
  const result = await runCommand("git", { args: [...args], cwd: options?.cwd, env: { ...options?.env, LC_ALL: "C" } });
  return { code: answerCode(result) ?? null, stdout: result.stdout, stderr: result.stderr };
};

describe("a cache that many callers use", () => {
  it("gives each of 12 merge tests at the same time its own answer, and runs their commands one after the other", async () => {
    let running = 0;
    let most = 0;
    const run: ProbeRun = async (...command) => {
      most = Math.max(most, ++running);
      try {
        return await runGit(...command);
      } finally {
        running--;
      }
    };
    // The cache does not exist: each caller sees that, and one of them makes it
    const answers = await Promise.all(Array.from({ length: 12 }, (_, at) => probeMerge(target(at % 2 === 0 ? 7 : 8), cached(), run)));
    expect(answers).toEqual(Array.from({ length: 12 }, (_, at) => (at % 2 === 0 ? { outcome: "conflict", paths: ["a.txt"] } : { outcome: "clean" })));
    expect(most).toBe(1);
  });

  it("does not wait for a test in the cache of another repository", async () => {
    let release = (): void => {};
    const held = new Promise<void>((done) => (release = done));
    const run: ProbeRun = async (_cmd, _args, options) => {
      if (options?.cwd?.includes("slow") === true) await held;
      return { code: 0, stdout: "", stderr: "" };
    };
    const options = { ...cached(), exists: () => true };
    const slow = probeMerge({ ...target(7), repo: "slow" }, options, run);
    expect(await probeMerge(target(8), options, run)).toEqual({ outcome: "clean" });
    release();
    expect(await slow).toEqual({ outcome: "clean" });
  });

  it("fetches one more time when a different process holds a ref, and not a third time", async () => {
    const locked = "error: cannot lock ref 'refs/remotes/origin/main': is at 1 but expected 2\n";
    let fetches = 0;
    const answer =
      (bad: number): ProbeRun =>
      async (_cmd, args) =>
        args.includes("fetch") && ++fetches <= bad ? { code: 1, stdout: "", stderr: locked } : { code: 0, stdout: "", stderr: "" };
    const options = { ...cached(), exists: () => true };
    expect(await fetchCache(target(7), [7], options, answer(1))).toHaveProperty("dir");
    expect(fetches).toBe(2);
    fetches = 0;
    expect(await fetchCache(target(7), [7], options, answer(9))).toEqual({ why: expect.stringMatching(/^git fetch: error: cannot lock ref/) });
    expect(fetches).toBe(2);
  });
});

describe("a cache that two processes use", () => {
  const dirOf = (): string => cacheDir(cached().cache, target(8));
  const stepOf = (args: readonly string[]): string => args.find((arg) => ["init", "fetch", "merge-tree"].includes(arg)) ?? "";
  /** This function does what a different process does when it makes a cache new. */
  const replace = (): void => {
    const old = `${dirOf()}.other`;
    renameSync(dirOf(), old);
    git(repos.base, "init", "-q", "--bare", dirOf());
    rmSync(old, { recursive: true, force: true });
  };

  it.each(["fetch", "merge-tree"])("tries one more time when the other process replaced the cache before the %s", async (moment) => {
    await probeMerge(target(7), cached());
    const steps: string[] = [];
    const run: ProbeRun = async (cmd, args, options) => {
      steps.push(stepOf(args));
      if (steps.filter((one) => one === moment).length === 1 && steps.at(-1) === moment) {
        if (moment === "fetch") rmSync(dirOf(), { recursive: true, force: true });
        else replace();
      }
      return runGit(cmd, args, options);
    };
    expect(await probeMerge(target(7), cached(), run)).toEqual({ outcome: "conflict", paths: ["a.txt"] });
    expect(steps).toEqual(moment === "fetch" ? ["fetch", "init", "fetch", "merge-tree"] : ["fetch", "merge-tree", "init", "fetch", "merge-tree"]);
  });

  it("completes a cache of which the other process has made only a part", async () => {
    mkdirSync(join(dirOf(), "refs"), { recursive: true });
    expect(await probeMerge(target(8), cached())).toEqual({ outcome: "clean" });
    rmSync(dirOf(), { recursive: true, force: true });
    mkdirSync(join(dirOf(), "refs"), { recursive: true });
    expect(await fetchCache(target(8), [8], cached())).toHaveProperty("dir");
  });

  it("does not try again after a failure of its own, and tries two times at most", async () => {
    const steps: string[] = [];
    const failing =
      (stderr: string): ProbeRun =>
      async (cmd, args, options) => {
        steps.push(stepOf(args));
        return stepOf(args) === "fetch" ? { code: 128, stdout: "", stderr } : runGit(cmd, args, options);
      };
    expect(await probeMerge(target(8), cached(), failing("fatal: no network"))).toEqual({ outcome: "failed", why: "git fetch: fatal: no network" });
    expect(steps).toEqual(["init", "fetch"]);
    steps.length = 0;
    expect(await probeMerge(target(8), cached(), failing("fatal: not a git repository"))).toEqual({ outcome: "failed", why: "git fetch: fatal: not a git repository" });
    expect(steps).toEqual(["fetch", "init", "fetch"]);
  });

  it("tries the init one more time when the other process makes the same file, and copies no template", async () => {
    const inits: string[][] = [];
    const run: ProbeRun = async (cmd, args, options) => {
      if (args.includes("init")) inits.push([...args]);
      return inits.length === 1 && args.includes("init") ? { code: 128, stdout: "", stderr: "fatal: cannot copy 'a' to 'b': File exists" } : runGit(cmd, args, options);
    };
    expect(await probeMerge(target(8), cached(), run)).toEqual({ outcome: "clean" });
    expect(inits).toHaveLength(2);
    expect(existsSync(join(dirOf(), "description"))).toBe(false);
  });

  it("keeps the new cache of the other process, and deletes a lost ref only with the lost commit in it", async () => {
    await probeMerge(target(8), cached());
    const deleted: string[][] = [];
    let fetches = 0;
    const run: ProbeRun = async (cmd, args, options) => {
      if (args.includes("fetch") && ++fetches === 1) {
        replace();
        writeFileSync(join(dirOf(), "of-the-other"), "");
        return { code: 128, stdout: "", stderr: "fatal: bad object refs/remotes/pull/8\n" };
      }
      if (args.includes("for-each-ref")) return { code: 0, stdout: `refs/remotes/pull/8 ${"a".repeat(40)}\n`, stderr: "" };
      if (!args.includes("update-ref")) return runGit(cmd, args, options);
      deleted.push(args.slice(args.indexOf("update-ref")));
      return { code: 1, stdout: "", stderr: "error: cannot lock ref" };
    };
    expect(await probeMerge(target(8), cached(), run)).toEqual({ outcome: "clean" });
    expect(deleted).toEqual([["update-ref", "-d", "refs/remotes/pull/8", "a".repeat(40)]]);
    expect(existsSync(join(dirOf(), "of-the-other"))).toBe(true);
  });

  it("fetches again when the other process dropped the lost refs first, and keeps the cache", async () => {
    const steps: string[] = [];
    const run: ProbeRun = async (_cmd, args) => {
      const step = args.find((arg) => ["init", "fetch", "for-each-ref", "merge-tree"].includes(arg)) ?? "";
      steps.push(step);
      return step === "fetch" && steps.length === 1 ? { code: 128, stdout: "", stderr: "fatal: bad object refs/remotes/pull/3\n" } : { code: 0, stdout: "", stderr: "" };
    };
    expect(await probeMerge(target(8), { ...cached(), exists: () => true }, run)).toEqual({ outcome: "clean" });
    expect(steps).toEqual(["fetch", "for-each-ref", "fetch", "merge-tree"]);
  });

  it("deletes the old folder also when the new cache fails, and a folder that an earlier repair left", async () => {
    await probeMerge(target(8), cached());
    mkdirSync(`${dirOf()}.old-left`);
    const run: ProbeRun = async (_cmd, args) => {
      if (args.includes("init")) return { code: 128, stdout: "", stderr: "fatal: no space left on device" };
      if (args.includes("merge-tree")) return { code: 128, stdout: "", stderr: `fatal: unable to read tree (${"a".repeat(40)})` };
      return { code: 0, stdout: "", stderr: "" };
    };
    expect(await probeMerge(target(8), cached(), run)).toEqual({ outcome: "failed", why: "git init: fatal: no space left on device" });
    expect(readdirSync(join(cached().cache, "o"))).toEqual([]);
  });

  it.skipIf(process.platform === "win32" || process.getuid?.() === 0)("gives the reason when the broken cache cannot move away", async () => {
    await probeMerge(target(8), cached());
    const steps: string[] = [];
    const run: ProbeRun = async (_cmd, args) => {
      steps.push(stepOf(args));
      return { code: args.includes("merge-tree") ? 128 : 0, stdout: "", stderr: args.includes("merge-tree") ? `fatal: unable to read tree (${"a".repeat(40)})` : "" };
    };
    const parent = join(cached().cache, "o");
    chmodSync(parent, 0o555);
    try {
      expect(await probeMerge(target(8), cached(), run)).toEqual({ outcome: "failed", why: "git init: the old cache stays in its place: EACCES" });
    } finally {
      chmodSync(parent, 0o755);
    }
    expect(steps).toEqual(["fetch", "merge-tree"]);
  });

  it("gets the English texts of git from each runner", async () => {
    const languages: (string | undefined)[] = [];
    const run: ProbeRun = async (_cmd, _args, options) => {
      languages.push(options?.env?.["LC_ALL"]);
      return { code: 0, stdout: "", stderr: "" };
    };
    await probeMerge(target(8), cached(), run);
    expect(languages).toEqual(["C", "C", "C"]);
  });

  it("gives each of two callers with no common turn the right answer, on the first use and after a lost object", async () => {
    // A turn is for one path. A second path of the same folder has its own turn, as a second process has
    const other = join(repos.base, "same-cache");
    mkdirSync(cached().cache, { recursive: true });
    symlinkSync(cached().cache, other, "junction");
    const both = () => Promise.all([probeMerge(target(7), cached()), probeMerge(target(8), { ...cached(), cache: other })]);
    const right = [{ outcome: "conflict", paths: ["a.txt"] }, { outcome: "clean" }];
    expect(await both()).toEqual(right);
    rmSync(join(dirOf(), "objects"), { recursive: true, force: true });
    mkdirSync(join(dirOf(), "objects"));
    expect(await both()).toEqual(right);
    expect(readdirSync(join(cached().cache, "o"))).toEqual(["r.git"]);
  });
});

describe("a cache that lost an object", () => {
  /** This function makes a clone that lends its objects. */
  const lender = (): string => {
    const dir = join(repos.base, "lender");
    git(repos.base, "clone", "-q", "--bare", repos.origin, dir);
    git(dir, "fetch", "-q", "origin", "+refs/pull/*:refs/pull/*");
    return dir;
  };

  it("gets the object again: the lender dropped the commits of a pull request", async () => {
    const dir = lender();
    const options = { ...cached(), objects: join(dir, "objects") };
    expect(await probeMerge(target(7), options)).toEqual({ outcome: "conflict", paths: ["a.txt"] });
    expect(await probeMerge(target(8), options)).toEqual({ outcome: "clean" });
    git(dir, "update-ref", "-d", "refs/pull/8/head");
    git(dir, "gc", "-q", "--prune=now");
    // The ref of #8 in the cache names a commit that no store has
    const cache = cacheDir(options.cache, target(8));
    expect(() => git(cache, "cat-file", "-e", pullRef(8))).toThrow();
    const fetched = await fetchCache(target(7), [7], options);
    expect(fetched).toMatchObject({ repair: "refs" });
    expect(await probeMerge(target(7), options)).toEqual({ outcome: "conflict", paths: ["a.txt"] });
    expect(await probeMerge(target(8), options)).toEqual({ outcome: "clean" });
  });

  it("starts again when the lender is gone", async () => {
    const dir = lender();
    const options = { ...cached(), objects: join(dir, "objects") };
    await probeMerge(target(7), options);
    rmSync(dir, { recursive: true, force: true });
    expect(await probeMerge(target(7), cached())).toEqual({ outcome: "conflict", paths: ["a.txt"] });
    expect(await probeMerge(target(8), cached())).toEqual({ outcome: "clean" });
  });

  it("starts again one time only, and a cache with very many refs is not read ref by ref", async () => {
    const steps: string[] = [];
    const refs = Array.from({ length: 201 }, (_, at) => `refs/remotes/pull/${at} ${"a".repeat(40)}`).join("\n");
    const run: ProbeRun = async (_cmd, args) => {
      const step = args.find((arg) => ["init", "fetch", "for-each-ref", "cat-file", "update-ref", "merge-tree"].includes(arg)) ?? "";
      steps.push(step);
      if (step === "fetch") return { code: 128, stdout: "", stderr: "fatal: bad object refs/remotes/pull/3/head\n" };
      return { code: 0, stdout: step === "for-each-ref" ? refs : "", stderr: "" };
    };
    expect(await probeMerge(target(7), { ...cached(), exists: () => true }, run)).toEqual({ outcome: "failed", why: "git fetch: fatal: bad object refs/remotes/pull/3/head" });
    expect(steps).toEqual(["fetch", "for-each-ref", "init", "fetch"]);
  });

  it("starts again when the merge is the first command that needs the object", async () => {
    const steps: string[] = [];
    const run: ProbeRun = async (_cmd, args) => {
      const step = args.find((arg) => ["init", "fetch", "merge-tree"].includes(arg)) ?? "";
      steps.push(step);
      return step === "merge-tree" && steps.filter((one) => one === step).length === 1 ? { code: 128, stdout: "", stderr: `fatal: unable to read tree (${"a".repeat(40)})\n` } : { code: 0, stdout: "", stderr: "" };
    };
    expect(await probeMerge(target(7), { ...cached(), exists: () => true }, run)).toEqual({ outcome: "clean" });
    expect(steps).toEqual(["fetch", "merge-tree", "init", "fetch", "merge-tree"]);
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

  it("has the repair of a cache that lost an object", async () => {
    let merges = 0;
    const run: ProbeRun = async (_cmd, args) => (args.includes("merge-tree") && ++merges === 1 ? { code: 128, stdout: "", stderr: "fatal: bad object HEAD\n" } : { code: 0, stdout: "", stderr: "" });
    await probeMerge(target(8), { ...cached(), exists: () => true }, run);
    const span = (await capture.spans()).find((each) => each.instrumentationScope.name === MERGE_PROBE_SCOPE);
    expect(span?.attributes).toEqual({ [MERGE_PROBE_ATTRIBUTES.outcome]: "clean", [MERGE_PROBE_ATTRIBUTES.repair]: "cache" });
  });

  it("has the step of git as the error of a failed test", async () => {
    await probeMerge(target(7), { ...cached(), url: join(repos.base, "none") });
    await probeMerge({ ...target(7), head: "x" }, cached());
    const spans = (await capture.spans()).filter((each) => each.instrumentationScope.name === MERGE_PROBE_SCOPE);
    expect(spans.map((span) => [span.attributes[MERGE_PROBE_ATTRIBUTES.errorType], span.status])).toEqual([
      ["fetch", { code: SpanStatusCode.ERROR }],
      ["target", { code: SpanStatusCode.ERROR }],
    ]);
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
});
