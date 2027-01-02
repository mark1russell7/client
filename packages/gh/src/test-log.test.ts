/**
 * The reader of the test files of a log (`test-log.ts`), and the procedures `gh.run.tests` and `gh.run.merged` with a fake shell.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fc from "fast-check";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { fakeShell, type FakeShellInput, type FakeShellResult } from "@procedures/shell/testing";
import { ghModule } from "./module.js";
import { testFileOfLine, testFilesOfLog } from "./test-log.js";
import type { GhRunMergedOutput, GhRunTestsOutput } from "./types.js";

const STAMP = "2026-12-01T10:00:00.0000000Z ";

describe("the test files of a log", () => {
  it.each([
    [`${STAMP}packages/app test:  \u001b[32m✓\u001b[39m \u001b[30m\u001b[43m unit \u001b[49m\u001b[39m src/a.test.ts \u001b[2m(\u001b[22m\u001b[2m12 tests\u001b[22m\u001b[2m)\u001b[22m\u001b[33m 1534\u001b[2mms\u001b[22m\u001b[39m`, { file: "packages/app/src/a.test.ts", seconds: 1.534, tests: 12, failed: false }],
    [`${STAMP} ✓ src/b.spec.tsx (1 test) 2.5s`, { file: "src/b.spec.tsx", seconds: 2.5, tests: 1, failed: false }],
    ["packages/app test:unit: ❯ src/c.test.mjs (3 tests | 1 failed) 30002ms", { file: "packages/app/src/c.test.mjs", seconds: 30.002, tests: 3, failed: true }],
    [" ✓ src/d.test.ts (4 tests | 2 skipped) 9ms", { file: "src/d.test.ts", seconds: 0.009, tests: 4, failed: false }],
    [" ✓ src/my file.test.ts (1 test) 9ms", { file: "src/my file.test.ts", seconds: 0.009, tests: 1, failed: false }],
    [" ✓ unit src/my other file.test.ts (1 test) 9ms", { file: "src/my other file.test.ts", seconds: 0.009, tests: 1, failed: false }],
    [" ✓ |a project| src/e.test.ts (1 test) 9ms", { file: "src/e.test.ts", seconds: 0.009, tests: 1, failed: false }],
    [" ✓  a project  src/e.test.ts (1 test) 9ms", { file: "src/e.test.ts", seconds: 0.009, tests: 1, failed: false }],
    [" ✓ @scope/unit src/e.test.ts (1 test) 9ms", { file: "src/e.test.ts", seconds: 0.009, tests: 1, failed: false }],
    [" ✓ src/f.test.ts (1 test) 2m 3.5s", { file: "src/f.test.ts", seconds: 123.5, tests: 1, failed: false }],
  ])("read the line %j", (line, file) => {
    expect(testFileOfLine(line)).toEqual(file);
  });

  it.each(["", "Duration 12.3s", " ✓ src/a.ts (3 tests) 5ms", " ↓ src/a.test.ts (3 tests | 3 skipped)", "   ✓ adds two numbers 5ms", " ✓ src/a.test.ts (3 tests)", " ✓ src/a.test.ts (3 tests) 1.2.3s", " ✓ src/a.test.ts (3 tests) .ms"])("leave the line %j", (line) => {
    expect(testFileOfLine(line)).toBeNull();
  });

  it("read a long line that is no file line in linear time", () => {
    for (const part of ["a", " a", "  a", "|", "a.test.ts ", "@a "]) expect(testFileOfLine(` ✓ ${part.repeat(100_000)}`)).toBeNull();
  }, 2_000);

  it("have the sum of the lines of one file, and a failure of one line stays", () => {
    const log = [" ✓ one src/a.test.ts (2 tests) 100ms", " ❯ two src/a.test.ts (3 tests | 1 failed) 200ms", " ✓ one src/A.test.ts (1 test) 1ms"];
    for (const lines of [log, [...log].reverse()]) {
      expect(testFilesOfLog(lines)).toEqual([
        { file: "src/A.test.ts", seconds: 0.001, tests: 1, failed: false },
        { file: "src/a.test.ts", seconds: 0.3, tests: 5, failed: true },
      ]);
    }
  });

  it("come from a pattern of the caller for a different runner, and a global pattern starts at 0 on each line", () => {
    const pattern = /(?<failed>not )?ok (?<file>\S+) in (?<seconds>[\d.]+) s/g;
    expect(testFilesOfLog([`${STAMP}ok scripts/a.js in 1.5 s`, `${STAMP}not ok scripts/b.js in 3 s`, "ok scripts/c.js in . s"], { patterns: [/nothing/, pattern] })).toEqual([
      { file: "scripts/a.js", seconds: 1.5, tests: null, failed: false },
      { file: "scripts/b.js", seconds: 3, tests: null, failed: true },
    ]);
  });

  it("have the times that vitest wrote, for each count of files and each order", () => {
    const file = fc.record({ name: fc.stringMatching(/^[a-z]{1,8}$/), ms: fc.nat(100_000), tests: fc.integer({ min: 1, max: 500 }) });
    fc.assert(
      fc.property(fc.uniqueArray(file, { maxLength: 8, selector: ({ name }) => name }), (files) => {
        const read = testFilesOfLog(files.map(({ name, ms, tests }) => ` ✓ src/${name}.test.ts (${tests} tests) ${ms}ms`));
        expect(new Map(read.map((one) => [one.file, [one.seconds, one.tests]]))).toEqual(new Map(files.map(({ name, ms, tests }) => [`src/${name}.test.ts`, [ms / 1000, tests]])));
      }),
      { seed: 1224, numRuns: 200 },
    );
  });
});

beforeEach(() => vi.stubEnv("TZ", "UTC"));
afterEach(() => vi.unstubAllEnvs());

/** A registry whose `gh` answers by its arguments. */
function fake(answer: (endpoint: string, fields: Record<string, string>) => FakeShellResult) {
  const asked: string[] = [];
  const shell = fakeShell(({ args }: FakeShellInput) => {
    const fields = Object.fromEntries(args.flatMap((arg, i) => (arg === "-f" || arg === "-F" ? [(args[i + 1] ?? "").split("=", 2) as [string, string]] : [])));
    const endpoint = (args[1] ?? "").replace("repos/{owner}/{repo}/", "");
    expect(args.slice(2, 4)).toEqual(["--method", "GET"]);
    asked.push(endpoint);
    return answer(endpoint, fields);
  });
  const registry = createRegistry(shell.module, ghModule);
  const call = async <T>(path: string[], input: unknown): Promise<T> => outputValue(await invokePath<T>(path, input, { registry }), path);
  return { asked, calls: shell.calls, call };
}
const json = (value: unknown): FakeShellResult => ({ stdout: JSON.stringify(value) });

describe("gh.run.tests", () => {
  const job = (id: number, name: string, conclusion: string | null = "success", status = "completed") => ({ id, name, conclusion, status });

  it("reads each completed job of the run, on each page of the jobs", async () => {
    const pages = [{ jobs: [job(1, "test (1/2)"), job(2, "test (2/2)", "failure"), job(3, "lint")] }, { jobs: [job(4, "test (skipped)", "skipped"), job(5, "test (open)", null, "in_progress"), job(6, "test (lost)", "cancelled")] }];
    const { asked, calls, call } = fake((endpoint) => {
      if (endpoint === "actions/runs/9/jobs") return { stdout: pages.map((page) => JSON.stringify(page)).join("") };
      if (endpoint === "actions/jobs/1/logs") return { stdout: `${STAMP} ✓ src/a.test.ts (2 tests) 1500ms\n${STAMP} ✓ src/b.test.ts (1 test) 500ms\n` };
      if (endpoint === "actions/jobs/2/logs") return { stdout: `${STAMP} ❯ src/c.test.ts (1 test | 1 failed) 5s\n` };
      return { exitCode: 1, stderr: "gh: Not Found (HTTP 404)" };
    });
    expect(await call<GhRunTestsOutput>(["gh", "run", "tests"], { run: 9, repo: "o/n", name: "test" })).toEqual({
      run: 9,
      jobs: [
        { job: 1, name: "test (1/2)", conclusion: "success", read: true, files: 2, seconds: 2 },
        { job: 2, name: "test (2/2)", conclusion: "failure", read: true, files: 1, seconds: 5 },
        { job: 6, name: "test (lost)", conclusion: "cancelled", read: false, files: 0, seconds: 0 },
      ],
      files: [
        { file: "src/a.test.ts", seconds: 1.5, tests: 2, failed: false, job: 1 },
        { file: "src/b.test.ts", seconds: 0.5, tests: 1, failed: false, job: 1 },
        { file: "src/c.test.ts", seconds: 5, tests: 1, failed: true, job: 2 },
      ],
    });
    expect(asked).toEqual(["actions/runs/9/jobs", "actions/jobs/1/logs", "actions/jobs/2/logs", "actions/jobs/6/logs"]);
    expect(calls.every(({ env }) => env?.["GH_REPO"] === "o/n")).toBe(true);
  });

  it("gives an error for a log that did not read, and for more jobs than one call reads", async () => {
    const limited = fake((endpoint) => (endpoint.endsWith("/jobs") ? json({ jobs: [job(1, "test")] }) : { exitCode: 1, stderr: "gh: API rate limit exceeded (HTTP 403)" }));
    await expect(limited.call(["gh", "run", "tests"], { run: 9 })).rejects.toThrow("HTTP 403");
    const many = fake(() => json({ jobs: Array.from({ length: 31 }, (_, i) => job(i + 1, `test ${i}`)) }));
    await expect(many.call(["gh", "run", "tests"], { run: 9 })).rejects.toThrow("31 jobs of the run 9 match");
    expect(many.asked).toHaveLength(1);
  });
});

describe("gh.run.merged", () => {
  const pull = (merged: boolean, commits = 2) => json({ merged, commits, head: { sha: "head" }, base: { ref: "main", sha: "base" } });
  const run = (id: number, sha: string, status: string, branch: string | null = "topic") => ({ id, name: "CI", head_branch: branch, head_sha: sha, event: "pull_request", status, html_url: `https://x/${id}` });
  const listed = (id: number, status: string) => ({ run: id, workflow: "CI", branch: "topic", event: "pull_request", status, url: `https://x/${id}` });

  it("lists the open runs of the commits of the pull request one time, without the runs of the base branch and of other work", async () => {
    const byState: Record<string, unknown[]> = { queued: [run(1, "head", "queued"), run(2, "other", "queued"), run(3, "head", "queued", "main")], in_progress: [run(1, "head", "in_progress"), run(4, "member", "in_progress")] };
    const { asked, call } = fake((endpoint, { status = "" }) => {
      if (endpoint === "pulls/7") return pull(true);
      if (endpoint === "pulls/7/commits") return json([{ sha: "member" }, { sha: "head" }]);
      return json({ workflow_runs: byState[status] ?? [] });
    });
    expect(await call<GhRunMergedOutput>(["gh", "run", "merged"], { pr: 7 })).toEqual({ pr: 7, runs: [listed(1, "in_progress"), listed(4, "in_progress")], unread: 0 });
    expect(asked.filter((endpoint) => endpoint.startsWith("compare/"))).toEqual([]);
  });

  it("refuses a pull request that did not merge, before it reads a run", async () => {
    const { asked, call } = fake(() => pull(false));
    await expect(call(["gh", "run", "merged"], { pr: 7 })).rejects.toThrow("did not merge");
    expect(asked).toEqual(["pulls/7"]);
  });

  it("compares the commits that GitHub cut from a large pull request, and counts the ones that it did not compare", async () => {
    const { asked, call } = fake((endpoint, { status }) => {
      if (endpoint === "pulls/7") return pull(true, 400);
      if (endpoint === "pulls/7/commits") return json([{ sha: "head" }]);
      if (endpoint === "compare/head...inside" || endpoint === "compare/head...old") return json({ ahead_by: 0 });
      if (endpoint === "compare/base...old") return json({ ahead_by: 0 });
      if (endpoint.startsWith("compare/")) return json({ ahead_by: 3 });
      return json({ workflow_runs: status === "queued" ? [run(1, "inside", "queued"), run(2, "old", "queued"), ...Array.from({ length: 20 }, (_, i) => run(10 + i, `far${i}`, "queued"))] : [] });
    });
    expect(await call<GhRunMergedOutput>(["gh", "run", "merged"], { pr: 7 })).toEqual({ pr: 7, runs: [listed(1, "queued")], unread: 2 });
    expect(asked.filter((endpoint) => endpoint === "pulls/7/commits")).toHaveLength(3);
  });

  it("lists a run of a fork whose branch has the name of the base branch", async () => {
    const own = json({ merged: true, commits: 1, head: { sha: "head" }, base: { ref: "main", sha: "base", repo: { full_name: "o/r" } } });
    const from = (id: number, repository: string | null) => ({ ...run(id, "head", "queued", "main"), head_repository: repository === null ? null : { full_name: repository } });
    const { call } = fake((endpoint, { status }) => {
      if (endpoint === "pulls/7") return own;
      if (endpoint === "pulls/7/commits") return json([{ sha: "head" }]);
      return json({ workflow_runs: status === "queued" ? [from(1, "o/r"), from(2, "fork/r"), from(3, null)] : [] });
    });
    expect((await call<GhRunMergedOutput>(["gh", "run", "merged"], { pr: 7 })).runs.map((each) => each.run)).toEqual([2, 3]);
  });

  it("reads exactly 500 runs of one state, because GitHub gives the count of the list", async () => {
    const { asked, call } = fake((endpoint, { status, page = "1" }) => {
      if (endpoint === "pulls/7") return pull(true, 1);
      if (endpoint === "pulls/7/commits") return json([{ sha: "head" }]);
      if (status !== "queued") return json({ total_count: 0, workflow_runs: [] });
      return json({ total_count: 500, workflow_runs: Array.from({ length: 100 }, (_, i) => run(Number(page) * 1000 + i, i === 0 ? "head" : "x", "queued")) });
    });
    expect((await call<GhRunMergedOutput>(["gh", "run", "merged"], { pr: 7 })).runs.map((each) => each.run)).toEqual([1000, 2000, 3000, 4000, 5000]);
    expect(asked.filter((endpoint) => endpoint === "actions/runs")).toHaveLength(9);
  });

  it("reads each page of the commits of the pull request", async () => {
    const { call } = fake((endpoint, { status, page = "1" }) => {
      if (endpoint === "pulls/7") return pull(true, 150);
      if (endpoint === "pulls/7/commits") return json(page === "1" ? [{ sha: "first" }] : page === "2" ? [{ sha: "second" }] : []);
      return json({ workflow_runs: status === "queued" ? [run(1, "first", "queued"), run(2, "second", "queued")] : [] });
    });
    expect((await call<GhRunMergedOutput>(["gh", "run", "merged"], { pr: 7 })).runs.map((each) => each.run)).toEqual([1, 2]);
  });

  it("gives an error, and not a part of the list, for more runs than it reads", async () => {
    const full = Array.from({ length: 100 }, (_, i) => run(i, "x", "queued"));
    const { call } = fake((endpoint) => (endpoint === "pulls/7" ? pull(true) : json({ workflow_runs: full })));
    await expect(call(["gh", "run", "merged"], { pr: 7 })).rejects.toThrow("more than 500 runs are queued");
  });
});
