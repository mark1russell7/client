/**
 * `git.nameStatus` and `gitTry` against the real `git`, in the temporary repositories of `test/repos.ts`. The telemetry
 * test holds the span of the call and the span of the git command under it.
 */

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { context, SpanKind } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import type { ReadableSpan } from "@opentelemetry/sdk-trace";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { Client, createRegistry, LocalTransport, pathToMethod } from "@procedures/client";
import { call, git, useRepos } from "../test/repos.js";
import { gitModule } from "./module.js";
import { git as gitRun, gitTry, GitError } from "./procedures/git/run.js";
import { parseNameStatus } from "./procedures/git/nameStatus.js";
import type { GitNameStatusOutput } from "./types.js";

const repos = useRepos();
let repo: string;

/** The paths of the second commit: a rename of a path with a space to a path with non-ASCII text, and more. */
const OLD = "a b.txt";
const MOVED = "café menu.txt";
const WIDE = "日本/ファイル 1.txt";

beforeEach(() => {
  repo = repos.repo;
  // The first commit of the template holds a.txt. The second commit changes the tree in four ways.
  writeFileSync(join(repo, OLD), "a long enough text for the similarity of a rename\nsecond line\nthird line\n");
  writeFileSync(join(repo, "gone.txt"), "to delete\n");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "second");
  renameSync(join(repo, OLD), join(repo, MOVED));
  mkdirSync(join(repo, "日本"), { recursive: true });
  writeFileSync(join(repo, WIDE), "new\n");
  rmSync(join(repo, "gone.txt"));
  writeFileSync(join(repo, "a.txt"), "one\ntwo\n");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "third");
});

describe("git.nameStatus", () => {
  it("gives a rename with its old path and its score, and exact paths with a space and non-ASCII text", async () => {
    const out = await call<GitNameStatusOutput>(["git", "nameStatus"], { cwd: repo, ref: "HEAD~1", to: "HEAD" });
    const byPath = new Map(out.entries.map((entry) => [entry.path, entry]));
    expect(byPath.get(MOVED)).toMatchObject({ status: "renamed", code: "R", from: OLD });
    expect(byPath.get(MOVED)?.score).toBeGreaterThan(50);
    expect(byPath.get(WIDE)).toMatchObject({ status: "added", code: "A" });
    expect(byPath.get("gone.txt")).toMatchObject({ status: "deleted", code: "D" });
    expect(byPath.get("a.txt")).toMatchObject({ status: "modified", code: "M" });
    expect(out.entries).toHaveLength(4);
  });

  it("gives a rename as a delete and an add with renames: false", async () => {
    const out = await call<GitNameStatusOutput>(["git", "nameStatus"], { cwd: repo, ref: "HEAD~1", to: "HEAD", renames: false });
    expect(out.entries.map((entry) => `${entry.code} ${entry.path}`).sort()).toEqual([`A ${MOVED}`, `A ${WIDE}`, `D ${OLD}`, "D gone.txt", "M a.txt"].sort());
    expect(out.entries.every((entry) => entry.from === undefined)).toBe(true);
  });

  it("limits the diff to the paths and to the index", async () => {
    writeFileSync(join(repo, "a.txt"), "staged\n");
    git(repo, "add", "a.txt");
    writeFileSync(join(repo, "a.txt"), "staged\nand more\n");
    expect((await call<GitNameStatusOutput>(["git", "nameStatus"], { cwd: repo, staged: true })).entries).toEqual([{ status: "modified", code: "M", path: "a.txt" }]);
    expect((await call<GitNameStatusOutput>(["git", "nameStatus"], { cwd: repo, ref: "HEAD~1", to: "HEAD", paths: [WIDE] })).entries).toEqual([{ status: "added", code: "A", path: WIDE }]);
  });

  it("is what the parser gives for the same git output", async () => {
    const text = await gitRun(["diff", "--name-status", "-z", "--find-renames", "HEAD~1", "HEAD"], { cwd: repo });
    const out = await call<GitNameStatusOutput>(["git", "nameStatus"], { cwd: repo, ref: "HEAD~1", to: "HEAD" });
    expect(out.entries).toEqual(parseNameStatus(text));
  });

  it("refuses a ref that git reads as an option", async () => {
    await expect(call(["git", "nameStatus"], { cwd: repo, ref: "--output=/tmp/x" })).rejects.toThrow(/Invalid ref/);
  });
});

describe("gitTry", () => {
  it("gives the exit code 1 of a question that git answers with no, and does not throw", async () => {
    const yes = await gitTry(["merge-base", "--is-ancestor", "HEAD~1", "HEAD"], { cwd: repo });
    expect(yes).toMatchObject({ exitCode: 0, success: true, aborted: false, truncated: false });
    const no = await gitTry(["merge-base", "--is-ancestor", "HEAD", "HEAD~1"], { cwd: repo });
    expect(no).toMatchObject({ exitCode: 1, success: false, aborted: false, stdout: "" });
    expect(no.error).toBeUndefined();
    // git() on the same command still throws the error with the exit code
    await expect(gitRun(["merge-base", "--is-ancestor", "HEAD", "HEAD~1"], { cwd: repo })).rejects.toBeInstanceOf(GitError);
  });

  it("gives the exit code and the text of stderr of a fault of git", async () => {
    const out = await gitTry(["rev-parse", "--verify", "no-such-ref"], { cwd: repo });
    expect(out.success).toBe(false);
    expect(out.exitCode).toBe(128);
    expect(out.stderr).toMatch(/fatal|Needed a single revision/);
  });

  it("gives an error text, not a throw, when git does not start", async () => {
    const out = await gitTry(["status"], { cwd: join(repos.base, "no", "such", "folder") });
    expect(out.success).toBe(false);
    expect(out.error).toBeTypeOf("string");
  });

  it("gives aborted: true for a signal that is aborted, and does not throw", async () => {
    const controller = new AbortController();
    controller.abort();
    const out = await gitTry(["status"], { cwd: repo, signal: controller.signal });
    expect(out).toMatchObject({ aborted: true, success: false });
  });

  it("gives the exit code of a folder that is no repository", async () => {
    const folder = mkdtempSync(join(tmpdir(), "client-git-norepo-"));
    try {
      const out = await gitTry(["rev-parse", "HEAD"], { cwd: folder });
      expect(out.exitCode).toBe(128);
      expect(out.stderr).toMatch(/not a git repository/);
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
});

describe("the telemetry of git.nameStatus", () => {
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

  it("gives one client span for the call and one command span for git, in the same trace, with no path in any span", async () => {
    const client = new Client({ transport: new LocalTransport({ registry: createRegistry(gitModule) }) });
    const out = await client.call<unknown, GitNameStatusOutput>(pathToMethod(["git", "nameStatus"]), { cwd: repo, ref: "HEAD~1", to: "HEAD" });
    expect(out.entries).toHaveLength(4);

    const spans: readonly ReadableSpan[] = await capture.spans();
    const calls = spans.filter((span) => span.instrumentationScope.name === "@procedures/client" && span.name === "git.nameStatus" && span.kind === SpanKind.CLIENT);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.attributes["rpc.method"]).toBe("git.nameStatus");
    const commands = spans.filter((span) => span.instrumentationScope.name === "@procedures/shell" && /^git( |$)/.test(span.name));
    expect(commands.length).toBeGreaterThanOrEqual(1);
    for (const command of commands) {
      expect(command.attributes["process.exit.code"]).toBe(0);
      expect(command.spanContext().traceId).toBe(calls[0]?.spanContext().traceId);
    }
    for (const span of spans) {
      const text = JSON.stringify({ name: span.name, attributes: span.attributes, events: span.events, status: span.status });
      expect(text).not.toContain(MOVED);
      expect(text).not.toContain("ファイル");
    }
  });

  it("gives the exit code 1 on the command span of a gitTry that ends with 1", async () => {
    const before = (await capture.spans()).length;
    const out = await gitTry(["merge-base", "--is-ancestor", "HEAD", "HEAD~1"], { cwd: repo });
    expect(out.exitCode).toBe(1);
    const fresh = (await capture.spans()).slice(before).filter((span) => span.instrumentationScope.name === "@procedures/shell" && /^git( |$)/.test(span.name));
    expect(fresh).toHaveLength(1);
    expect(fresh[0]?.attributes["process.exit.code"]).toBe(1);
  });
});
