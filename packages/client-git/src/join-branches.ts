/**
 * `@procedures/git/join-branches`: the join of many branches on one branch. Only the join then goes through the checks, so many
 * pull requests cost one run. `@procedures/git/join-check` proves after the merge that the join lost no line.
 *
 * - The members merge in their order, each one on the result of the members before it. Each merge is one merge commit.
 * - A member with a conflict stays out, and the answer names its files. The next members still merge.
 * - A member whose commits are in the join already stays as it is, with no empty commit.
 * - The join uses `git merge-tree` and `git commit-tree`: no work tree, no index, no hook and no checkout changes.
 * - The function makes a new branch only. It does not move a branch that exists, and it fetches and pushes nothing.
 *
 * This entry point registers no procedures. The procedure of the join is `git.join.make`.
 */

import { metrics } from "@opentelemetry/api";
import { conflictedPaths } from "./merge-probe.js";
import { gitArg } from "./procedures/git/args.js";
import { commitOf } from "./procedures/git/refs.js";
import { gitRefUpdate } from "./procedures/git/ref/update.js";
import { git, GitError, gitTry, type GitRunOptions } from "./procedures/git/run.js";
import { gitTreeCommit } from "./procedures/git/tree/commit.js";
import { tracedStep } from "./traced-step.js";

/** The name of the tracer and of the meter of the join */
export const JOIN_BRANCHES_SCOPE = "@procedures/git/join-branches";

/** The names of the attributes of the spans and of the metric. None of them has a name of a branch, a commit or a path. */
export const JOIN_BRANCHES_ATTRIBUTES = {
  /** The end of the join: `whole`, `part`, `none` or `failed`. The end of one member: `joined`, `present`, `conflict` or `failed` */
  outcome: "procedure.git.join_branches.outcome",
  /** The count of the members of the join */
  members: "procedure.git.join_branches.members",
  /** The count of the members that stay out */
  left: "procedure.git.join_branches.left",
  /** The count of the files with a conflict of one member */
  conflicts: "procedure.git.join_branches.conflicts",
  /** The class of the failure */
  errorType: "error.type",
} as const;

/** The name of the counter of the members, by outcome */
export const JOIN_BRANCHES_COUNTER = "procedure.git.join_branches.merged";

/** One branch to join. */
export interface BranchToJoin {
  /** The commit or the ref of the head of the branch. */
  readonly head: string;
  /** The name of the branch in the answer and in the merge commit, for example the number of its pull request. The default is `head`. */
  readonly name?: string | undefined;
}

/** The input of a join. */
export interface BranchJoin {
  /** The commit or the ref that the join starts from, for example `origin/main`. */
  readonly base: string;
  readonly members: readonly BranchToJoin[];
  /** The short name of the new branch. With no name, the join is a commit that no branch has. */
  readonly branch?: string | undefined;
}

/** The end of one member of a join. */
export type JoinedBranch = {
  /** The name of the member. */
  name: string;
  /** The hash of the head. */
  head: string;
} & (
  | {
      outcome: "joined";
      /** The hash of the merge commit. */
      commit: string;
    }
  | { outcome: "present" }
  | {
      outcome: "conflict";
      /** The files with a conflict. */
      conflicts: string[];
    }
);

/** The answer of a join. */
export interface BranchJoinResult {
  /** The hash of the base. */
  base: string;
  /** The hash of the join. It is the base when no member merged. */
  head: string;
  /** The new branch. It is null with no name in the input, and when no member merged. */
  branch: string | null;
  members: JoinedBranch[];
  /** The count of the members that stay out. */
  left: number;
}

/** This function merges one member on the tip of the join, and gives its end. */
async function joinOne(tip: string, member: BranchToJoin, run: GitRunOptions): Promise<JoinedBranch> {
  const name = member.name ?? member.head;
  const known = { name, head: await commitOf(member.head, run) };
  const inside = await gitTry(["merge-base", "--is-ancestor", known.head, tip], run);
  if (inside.success) return { ...known, outcome: "present" };
  const args = ["-c", "core.quotePath=false", "merge-tree", "--write-tree", "--name-only", "--no-messages", tip, known.head];
  const merge = await gitTry(args, run);
  // The first line is the id of the tree, also after a conflict. With no such line, the merge did not start
  const tree = /^[0-9a-f]{40,64}$/.exec(merge.stdout.split(/\r?\n/, 1)[0] ?? "")?.[0];
  if (tree === undefined || (!merge.success && merge.exitCode !== 1)) {
    // `git` gives the right error for an abort, a time limit and a git that did not start
    if (merge.aborted || merge.timedOut || merge.error !== undefined || merge.truncated) await git(args, run);
    throw new GitError(args, merge.exitCode, merge.stdout, merge.stderr);
  }
  if (!merge.success) return { ...known, outcome: "conflict", conflicts: [...new Set(conflictedPaths(merge.stdout))] };
  const { hash } = await gitTreeCommit({ cwd: run.cwd, tree, parents: [tip, known.head], message: `Join ${name}\n` }, run);
  return { ...known, outcome: "joined", commit: hash };
}

/**
 * This function joins many branches on one new branch. A conflict is a result and no error. The join is one span, and each member
 * is a child span with its outcome. The counter `JOIN_BRANCHES_COUNTER` counts the members by outcome.
 *
 * @example
 * ```ts
 * const join = await joinBranches({ base: "origin/main", branch: "join-1", members: [{ head: "feature-a" }, { head: "feature-b" }] }, { cwd });
 * for (const member of join.members) if (member.outcome === "conflict") report(member.name, member.conflicts);
 * ```
 */
export async function joinBranches(input: BranchJoin, run: GitRunOptions = {}): Promise<BranchJoinResult> {
  const names = { scope: JOIN_BRANCHES_SCOPE, outcome: JOIN_BRANCHES_ATTRIBUTES.outcome };
  return tracedStep(names, "git.join_branches", async (span) => {
    const ref = input.branch === undefined ? undefined : (await git(["check-ref-format", "--branch", gitArg("branch", input.branch)], run)).trim();
    const base = await commitOf(input.base, run);
    const merged = metrics.getMeter(JOIN_BRANCHES_SCOPE).createCounter(JOIN_BRANCHES_COUNTER, { unit: "{member}", description: "The members of joins, by outcome" });
    const members: JoinedBranch[] = [];
    let head = base;
    for (const member of input.members) {
      const tip = head;
      const end = await tracedStep(names, "git.join_branches.member", async (child) => {
        const answer = await joinOne(tip, member, run);
        child.setAttribute(JOIN_BRANCHES_ATTRIBUTES.outcome, answer.outcome);
        if (answer.outcome === "conflict") child.setAttribute(JOIN_BRANCHES_ATTRIBUTES.conflicts, answer.conflicts.length);
        return answer;
      });
      merged.add(1, { [JOIN_BRANCHES_ATTRIBUTES.outcome]: end.outcome });
      if (end.outcome === "joined") head = end.commit;
      members.push(end);
    }
    let branch: string | null = null;
    if (ref !== undefined && head !== base) {
      // With no old value, git makes the ref only when none exists
      const made = await gitRefUpdate({ cwd: run.cwd, ref: `refs/heads/${ref}`, hash: head, old: null, message: `join of ${members.length} branches` }, run);
      if (!made.updated) throw new Error(`the branch ${ref} exists already, and a join makes a new branch only`);
      branch = ref;
    }
    const left = members.filter((member) => member.outcome === "conflict").length;
    span.setAttributes({ [JOIN_BRANCHES_ATTRIBUTES.outcome]: left === 0 ? "whole" : left < members.length ? "part" : "none", [JOIN_BRANCHES_ATTRIBUTES.members]: members.length, [JOIN_BRANCHES_ATTRIBUTES.left]: left });
    return { base, head, branch, members, left };
  });
}
