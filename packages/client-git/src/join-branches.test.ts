/**
 * The join of many branches (`join-branches.ts`) and the procedure `git.join.make`, in temporary repositories. A second repository
 * joins two pull requests, and `git.join.check` proves that the join has each line of the two.
 */

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { describe, expect, it } from "vitest";
import { call, git, useRepos } from "../test/repos.js";
import { JOIN_BRANCHES_ATTRIBUTES, JOIN_BRANCHES_COUNTER, JOIN_BRANCHES_SCOPE, joinBranches, type BranchJoinResult } from "./join-branches.js";
import type { JoinCheckResult } from "./join-check.js";
import { GitError } from "./procedures/git/run.js";
import { GIT_STEP_ATTRIBUTES, GIT_STEP_DURATION } from "./step-duration.js";

const repos = useRepos();
const MAKE = ["git", "join", "make"];
const lines = (name: string): string => Array.from({ length: 6 }, (_, i) => `export const ${name}${i} = compute(${i});\n`).join("");

/** This function makes a branch from `main` with one file, and goes back to `main`. */
function branch(cwd: string, name: string, file: string, content: string): string {
  git(cwd, "checkout", "-q", "-b", name, "main");
  writeFileSync(join(cwd, file), content);
  git(cwd, "add", "-A");
  git(cwd, "commit", "-q", "-m", `the change of ${name}`);
  const head = git(cwd, "rev-parse", "HEAD").trim();
  git(cwd, "checkout", "-q", "main");
  return head;
}

/** The state that a join must not change: the branch, the index and the work tree. */
const state = (cwd: string): string => [git(cwd, "symbolic-ref", "HEAD"), git(cwd, "status", "--porcelain"), git(cwd, "ls-files", "-s")].join("\n");

describe("git.join.make", () => {
  it("joins two pull requests in a second repository, and the check proves that no line is lost", async () => {
    const other = repos.otherClone();
    const before = git(other, "rev-parse", "main").trim();
    const first = branch(other, "first", "first.ts", lines("first"));
    const second = branch(other, "second", "second.ts", lines("second"));
    writeFileSync(join(other, "open.txt"), "work that is not in a commit\n");
    const kept = state(other);

    const made = await call<BranchJoinResult>(MAKE, { cwd: other, base: "main", branch: "join-1", members: [{ name: "#1", head: "first" }, { name: "#2", head: "second" }] });

    expect(made).toMatchObject({ base: before, branch: "join-1", left: 0, members: [{ name: "#1", head: first, outcome: "joined" }, { name: "#2", head: second, outcome: "joined" }] });
    expect(git(other, "rev-parse", "refs/heads/join-1").trim()).toBe(made.head);
    expect(git(other, "log", "--first-parent", "--format=%s", "main..join-1").trim().split("\n")).toEqual(["Join #2", "Join #1"]);
    expect([git(other, "show", "join-1:first.ts"), git(other, "show", "join-1:second.ts")]).toEqual([lines("first"), lines("second")]);
    expect(state(other)).toBe(kept);
    expect([existsSync(join(other, "first.ts")), git(other, "rev-parse", "main").trim()]).toEqual([false, before]);

    const proof = await call<JoinCheckResult>(["git", "join", "check"], { cwd: other, target: "join-1", members: made.members.map(({ name, head }) => ({ name, head, base: made.base })) });
    expect(proof.members.map(({ name, added, missing, holds }) => [name, added, missing, holds])).toEqual([["#1", 6, 0, []], ["#2", 6, 0, []]]);
  });

  it("leaves a member with a conflict out with its files, and joins the next members", async () => {
    const { repo } = repos;
    branch(repo, "first", "same é.ts", lines("first"));
    branch(repo, "second", "same é.ts", lines("second"));
    branch(repo, "third", "third.ts", lines("third"));
    const made = await joinBranches({ base: "main", branch: "join-2", members: [{ head: "first" }, { head: "second" }, { head: "third" }] }, { cwd: repo });
    expect(made.members.map(({ name, outcome }) => [name, outcome])).toEqual([["first", "joined"], ["second", "conflict"], ["third", "joined"]]);
    expect(made.members[1]).toMatchObject({ conflicts: ["same é.ts"] });
    expect(made.left).toBe(1);
    expect(git(repo, "show", "join-2:same é.ts")).toBe(lines("first"));
    expect(git(repo, "show", "join-2:third.ts")).toBe(lines("third"));
  });

  it("makes no empty commit for a member that is in the join already, and no branch for an empty join", async () => {
    const { repo } = repos;
    const head = branch(repo, "first", "first.ts", lines("first"));
    const twice = await joinBranches({ base: "main", members: [{ head: "first" }, { head }] }, { cwd: repo });
    expect(twice.members.map(({ outcome }) => outcome)).toEqual(["joined", "present"]);
    expect(twice.branch).toBeNull();
    expect(git(repo, "rev-list", "--count", "--merges", `main..${twice.head}`).trim()).toBe("1");
    const empty = await joinBranches({ base: "first", branch: "join-3", members: [{ head: "main" }] }, { cwd: repo });
    expect(empty).toMatchObject({ head, base: head, branch: null, left: 0 });
    expect(git(repo, "for-each-ref", "refs/heads/join-3")).toBe("");
  });

  it("does not move a branch that exists, and refuses a wrong name before the merges", async () => {
    const { repo } = repos;
    branch(repo, "first", "first.ts", lines("first"));
    const kept = branch(repo, "taken", "taken.ts", lines("taken"));
    await expect(joinBranches({ base: "main", branch: "taken", members: [{ head: "first" }] }, { cwd: repo })).rejects.toThrow("the branch taken exists already");
    expect(git(repo, "rev-parse", "taken").trim()).toBe(kept);
    for (const name of ["--force", "a..b", "a b"]) await expect(joinBranches({ base: "main", branch: name, members: [{ head: "first" }] }, { cwd: repo })).rejects.toThrow();
    await expect(joinBranches({ base: "main", members: [{ head: "no-such-branch" }] }, { cwd: repo })).rejects.toThrow();
  });

  it("refuses a branch that exists before the merges, and names the join when a different process makes the branch first", async () => {
    const { repo } = repos;
    const first = branch(repo, "first", "first.ts", lines("first"));
    branch(repo, "taken", "taken.ts", lines("taken"));
    const before = git(repo, "count-objects");
    await expect(joinBranches({ base: "main", branch: "taken", members: [{ head: "first" }] }, { cwd: repo })).rejects.toThrow(/exists already, and a join makes a new branch only$/);
    expect(git(repo, "count-objects")).toBe(before);
    // The merge program runs after the first look at the branch and before its write
    writeFileSync(join(repo, ".git", "info", "attributes"), "first.ts merge=late\n");
    git(repo, "config", "merge.late.driver", "git update-ref refs/heads/late HEAD; exit 0");
    git(repo, "checkout", "-q", "-b", "second", "main");
    writeFileSync(join(repo, "first.ts"), lines("second"));
    git(repo, "add", "-A");
    git(repo, "commit", "-q", "-m", "second");
    const error = await joinBranches({ base: "main", branch: "late", members: [{ head: "first" }, { head: "second" }] }, { cwd: repo }).catch((fault: unknown) => String(fault));
    const made = /The join is the commit ([0-9a-f]{40})$/.exec(String(error))?.[1] ?? "";
    expect(git(repo, "merge-base", "--is-ancestor", first, made)).toBe("");
  });

  it("names the join when git cannot make the branch", async () => {
    const { repo } = repos;
    const first = branch(repo, "first", "first.ts", lines("first"));
    branch(repo, "release", "release.ts", lines("release"));
    const error = await joinBranches({ base: "main", branch: "release/next", members: [{ head: "first" }] }, { cwd: repo }).catch((fault: unknown) => fault);
    expect(error).toBeInstanceOf(GitError);
    const made = /The join is the commit ([0-9a-f]{40})$/.exec(String(error))?.[1] ?? "";
    expect(git(repo, "merge-base", "--is-ancestor", first, made)).toBe("");
  });

  it("refuses the merge programs of the configuration with the option, and starts none of them", async () => {
    const { repo } = repos;
    branch(repo, "first", "first.ts", lines("first"));
    const input = { base: "main", members: [{ head: "first" }], refuseMergeDrivers: true };
    expect((await joinBranches(input, { cwd: repo })).left).toBe(0);
    git(repo, "config", "merge.mine.driver", "touch secret");
    await expect(joinBranches(input, { cwd: repo })).rejects.toThrow(/^the join refuses the merge programs of the configuration: merge\.mine\.driver$/);
  });

  it("leaves a member with a wrong name out with the option, and joins the others", async () => {
    const { repo } = repos;
    branch(repo, "first", "first.ts", lines("first"));
    const members = [{ head: "gone", name: "#1" }, { head: "--all" }, { head: "first" }];
    const made = await joinBranches({ base: "main", members, leaveFaults: true }, { cwd: repo });
    expect(made).toMatchObject({ left: 2, members: [{ name: "first", outcome: "joined" }], faults: [{ name: "#1", reason: expect.stringContaining("gone") }, { name: "--all", reason: expect.stringContaining("must not start") }] });
    await expect(joinBranches({ base: "main", members }, { cwd: repo })).rejects.toThrow(/gone/);
    const stop = new AbortController();
    stop.abort();
    await expect(joinBranches({ base: "main", members, leaveFaults: true }, { cwd: repo, signal: stop.signal })).rejects.toThrow(/aborted/);
    // The procedure takes the two options too
    const input = { cwd: repo, base: "main", members, leaveFaults: true, refuseMergeDrivers: true };
    expect(await call<BranchJoinResult>(MAKE, input)).toMatchObject({ left: 2, faults: [{ name: "#1" }, { name: "--all" }] });
    git(repo, "config", "merge.mine.driver", "touch secret");
    await expect(call(MAKE, input)).rejects.toThrow(/the join refuses the merge programs/);
  });

  it("gives the variables of the caller to each git command, and names a conflict with the characters of its path", async () => {
    const { repo } = repos;
    const path = 'same "é"\t.ts';
    branch(repo, "first", path, lines("first"));
    branch(repo, "second", path, lines("second"));
    const env = { GIT_COMMITTER_DATE: "2001-02-03T04:05:06Z", GIT_COMMITTER_NAME: "Joiner", GIT_COMMITTER_EMAIL: "joiner@example.invalid" };
    const made = await joinBranches({ base: "main", branch: "join-5", members: [{ head: "first" }, { head: "second" }] }, { cwd: repo, env });
    expect(made.members[1]).toMatchObject({ outcome: "conflict", conflicts: [path] });
    expect(git(repo, "log", "-1", "--format=%cn %ct", "join-5").trim()).toBe("Joiner 981173106");
    expect(git(repo, "reflog", "show", "--format=%gn", "-1", "join-5").trim()).toBe("Joiner");
  });

  it("starts no hook", async () => {
    const { repo } = repos;
    branch(repo, "first", "first.ts", lines("first"));
    for (const hook of ["pre-merge-commit", "commit-msg", "post-merge", "pre-commit"]) writeFileSync(join(repo, ".git", "hooks", hook), `#!/bin/sh\necho ${hook} >> "${join(repo, "hooks.log")}"\nexit 1\n`, { mode: 0o755 });
    const made = await joinBranches({ base: "main", branch: "join-4", members: [{ head: "first" }] }, { cwd: repo });
    expect(made.members[0]?.outcome).toBe("joined");
    expect(existsSync(join(repo, "hooks.log")) ? readFileSync(join(repo, "hooks.log"), "utf8") : "").toBe("");
  });

  it("gives one span for the join, one child for each member, and a count by outcome, with no name in them", async () => {
    const { repo } = repos;
    branch(repo, "secret-first", "same.ts", lines("first"));
    branch(repo, "secret-second", "same.ts", lines("second"));
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    const capture = captureTelemetry();
    const unregister = capture.register();
    try {
      await joinBranches({ base: "main", members: [{ head: "secret-first" }, { head: "secret-second" }] }, { cwd: repo });
      await expect(joinBranches({ base: "main", members: [{ head: "secret-missing" }] }, { cwd: repo })).rejects.toThrow();
      const { outcome, members, left, conflicts, errorType } = JOIN_BRANCHES_ATTRIBUTES;
      const spans = (await capture.spans()).filter((span) => span.instrumentationScope.name === JOIN_BRANCHES_SCOPE);
      const joins = spans.filter((span) => span.name === "git.join_branches");
      const children = spans.filter((span) => span.name === "git.join_branches.member");
      expect(joins[0]?.attributes).toEqual({ [outcome]: "part", [members]: 2, [left]: 1 });
      expect(children.map((span) => span.attributes[outcome])).toEqual(["joined", "conflict", "failed"]);
      expect(children[1]?.attributes[conflicts]).toBe(1);
      expect(children.map((span) => span.parentSpanContext?.spanId)).toEqual([joins[0], joins[0], joins[1]].map((span) => span?.spanContext().spanId));
      expect(joins[1]?.status.code).toBe(SpanStatusCode.ERROR);
      expect(joins[1]?.attributes).toMatchObject({ [outcome]: "failed", [errorType]: "GitError" });
      expect(JSON.stringify(spans.map((span) => [span.attributes, span.status, span.events]))).not.toContain("secret");
      const all = await capture.metricPoints();
      const points = all.filter((point) => point.name === JOIN_BRANCHES_COUNTER);
      expect(points.map((point) => String(point.attributes[outcome])).sort()).toEqual(["conflict", "joined"]);
      const steps = all.filter((point) => point.name === GIT_STEP_DURATION).map(({ attributes }) => [GIT_STEP_ATTRIBUTES.step, GIT_STEP_ATTRIBUTES.outcome, GIT_STEP_ATTRIBUTES.errorType].map((key) => attributes[key]));
      expect(steps).toHaveLength(5);
      expect(steps).toEqual(expect.arrayContaining([["git.join_branches", "part", undefined], ["git.join_branches", "failed", "GitError"], ["git.join_branches.member", "joined", undefined], ["git.join_branches.member", "conflict", undefined], ["git.join_branches.member", "failed", "GitError"]]));
    } finally {
      context.disable();
      unregister();
      await capture.shutdown();
    }
  });
});
