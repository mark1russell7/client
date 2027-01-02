/**
 * The questions to git (`ask.ts`) with the real git: each "no" is an answer with no error in its span, and each fault has its cause.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { SeverityNumber, SpanStatusCode } from "@opentelemetry/api";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { call, git, useRepos } from "../test/repos.js";
import { ASK_SCOPE, askGit, type GitAnswer, isGitAnswer } from "./ask.js";
import type { GitPredicateOutput } from "./types.js";

const repos = useRepos();
const capture = captureTelemetry();
let stop: () => void;
beforeEach(() => {
  stop = capture.register();
});
afterEach(async () => {
  stop();
  await capture.reset();
});
afterAll(async () => {
  await capture.shutdown();
});

const NO = { kind: "no" };
/** This function gives the status of the span of each git, in order. */
const statuses = async () => (await capture.spans()).filter((span) => /^git( |$)/.test(span.name)).map((span) => span.status.code);

describe("askGit", () => {
  it("gives the output of git for a yes", async () => {
    expect(await askGit(["rev-parse", "--is-inside-work-tree"], { cwd: repos.repo, timeout: 10_000 })).toEqual({ kind: "yes", text: "true\n" });
  });

  it("reads each no of git as an answer, with no error in the span and no record", async () => {
    const { base, repo } = repos;
    expect(await askGit(["rev-parse", "--show-toplevel"], { cwd: join(base, "gone") })).toEqual(NO);
    expect(await askGit(["remote", "get-url", "origin"], { cwd: base })).toEqual(NO);
    expect(await askGit(["remote", "get-url", "no-such"], { cwd: repo })).toEqual(NO);
    expect(await askGit(["rev-parse", "no-such-ref"], { cwd: repo })).toEqual(NO);
    expect(await askGit(["rev-parse", "--verify", "--quiet", "no-such-ref"], { cwd: repo })).toEqual(NO);
    git(repo, "checkout", "-q", "-b", "alone");
    expect(await askGit(["rev-parse", "--abbrev-ref", "@{upstream}"], { cwd: repo })).toEqual(NO);
    git(repo, "checkout", "-q", "--detach");
    expect(await askGit(["rev-parse", "--abbrev-ref", "@{upstream}"], { cwd: repo })).toEqual(NO);
    expect(await askGit(["symbolic-ref", "HEAD"], { cwd: repo })).toEqual(NO);
    expect(await statuses()).toEqual(Array.from({ length: 7 }, () => SpanStatusCode.UNSET));
    expect(await capture.logRecords()).toEqual([]);
  });

  it("gives a fault its cause, a failed span and one record with no argument and no words of git", async () => {
    const answer = await askGit(["version", "--no-such-option-x", "a-private-argument"], { cwd: repos.repo });
    expect(answer).toMatchObject({ kind: "fault", fault: { command: "git version", end: "exit code 129" } });
    expect(answer.kind === "fault" && answer.fault.words).toMatch(/^error: unknown option/);
    expect(await statuses()).toEqual([SpanStatusCode.ERROR]);
    const [record, ...rest] = await capture.logRecords();
    expect(rest).toEqual([]);
    expect([record?.severityNumber, record?.body, record?.instrumentationScope.name]).toEqual([SeverityNumber.WARN, "git version gave no answer (exit code 129)", ASK_SCOPE]);
    expect(JSON.stringify([record?.body, record?.attributes, (await capture.spans()).map((span) => span.attributes)])).not.toMatch(/a-private-argument|no-such-option/);
  });

  it("gives a git that passes its time limit, and an abort, as a fault", async () => {
    const slow = ["-c", "alias.wait=!sleep 5", "wait"];
    expect(await askGit(slow, { cwd: repos.repo, timeout: 100 })).toMatchObject({ kind: "fault", fault: { end: "timeout" } });
    expect(await askGit(["status"], { cwd: repos.repo, signal: AbortSignal.abort() })).toMatchObject({ kind: "fault", fault: { end: "aborted" } });
  });
});

describe("askGit in a damaged repository", () => {
  const damaged = (answer: GitAnswer): string => (answer.kind === "fault" ? answer.fault.words : answer.kind);

  it("gives a fault for a repository that is there and that git cannot read", async () => {
    const { base, repo } = repos;
    mkdirSync(join(repo, "sub"));
    writeFileSync(join(repo, ".git", "HEAD"), "");
    for (const cwd of [repo, join(repo, "sub")]) expect(damaged(await askGit(["remote", "get-url", "origin"], { cwd }))).toMatch(/not a git repository/);
    expect(damaged(await askGit(["-C", repo, "remote"], { cwd: base }))).toMatch(/not a git repository/);
    // A linked worktree whose admin folder is gone
    mkdirSync(join(base, "tree"));
    writeFileSync(join(base, "tree", ".git"), `gitdir: ${join(base, "gone", "worktrees", "tree")}\n`);
    // A newer git has other words for it
    expect(damaged(await askGit(["remote"], { cwd: join(base, "tree") }))).toMatch(/not a git repository|gitfile does not point to a valid repository/);
    expect((await capture.logRecords()).length).toBe(4);
  });

  it("gives a fault for a ref file that holds no hash", async () => {
    writeFileSync(join(repos.repo, ".git", "refs", "heads", "broken"), "no hash\n");
    expect(await askGit(["rev-parse", "--verify", "broken"], { cwd: repos.repo })).toMatchObject({ kind: "fault" });
  });

  it("reads the plain no of more questions as an answer, with no record", async () => {
    const { repo } = repos;
    const none = "0123456789012345678901234567890123456789";
    for (const args of [["show", "HEAD:nofile"], ["cat-file", "-t", none], ["cat-file", "-p", "HEAD:nofile"], ["describe"], ["describe", "--exact-match"], ["log", "nothing", "--"]])
      expect(await askGit(args, { cwd: repo }), args.join(" ")).toEqual(NO);
    git(repo, "checkout", "-q", "--orphan", "new");
    expect(await askGit(["log"], { cwd: repo })).toEqual(NO);
    expect(await capture.logRecords()).toEqual([]);
  });
});

describe("isGitAnswer", () => {
  it("is true for the words of a no and for a quiet exit code 1, and false for other ends", () => {
    expect(isGitAnswer({ exitCode: 128, stderr: "fatal: not a git repository (or any of the parent directories): .git" })).toBe(true);
    expect(isGitAnswer({ exitCode: 1, stderr: "" })).toBe(true);
    expect(isGitAnswer({ exitCode: 128, stderr: "" })).toBe(false);
    expect(isGitAnswer({ exitCode: 128, stderr: "fatal: unable to read tree" })).toBe(false);
  });
});

describe("the predicates", () => {
  it("give no failed span for a branch with no upstream and for a folder that is no checkout", async () => {
    git(repos.repo, "checkout", "-q", "-b", "alone");
    expect(await call<GitPredicateOutput>(["git", "hasLocalCommits"], { cwd: repos.repo })).toEqual({ value: true });
    expect(await call<GitPredicateOutput>(["git", "hasLocalCommits"], { cwd: repos.base })).toEqual({ value: false });
    expect(await call<GitPredicateOutput>(["git", "hasChanges"], { cwd: repos.base })).toEqual({ value: false });
    expect(await statuses()).toEqual(Array.from({ length: 5 }, () => SpanStatusCode.UNSET));
  });
});
