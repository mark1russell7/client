/**
 * `@procedures/git/join-branches`: the join of many branches on one branch. Only the join then goes through the checks, so many
 * pull requests cost one run. `@procedures/git/join-check` proves after the merge that the join lost no line.
 *
 * - The members merge in their order, each one on the result of the members before it. Each merge is one merge commit.
 * - A member with a conflict stays out, and the answer names its files. The next members still merge.
 * - A member whose commits are in the join already stays as it is, with no empty commit.
 * - The join uses `git merge-tree` and `git commit-tree`: no work tree, no index, no hook and no checkout changes.
 * - Git starts the merge programs of the configuration (`merge.*.driver`) for the files that an attribute gives to them. With
 *   `refuseMergeDrivers`, the join refuses a repository with such a program.
 * - The function makes a new branch only. It does not move a branch that exists, and it fetches and pushes nothing.
 *
 * This entry point registers no procedures. The procedure of the join is `git.join.make`.
 */

import { metrics } from "@opentelemetry/api";
import { checkedNames, memberFault, type MemberFault } from "./member-fault.js";
import { conflictedPaths, mergedTree } from "./merge-probe.js";
import { gitArg } from "./procedures/git/args.js";
import { commitOf } from "./procedures/git/refs.js";
import { git, gitAnswerCode, gitFailure, gitTry, zFields, type GitRunOptions } from "./procedures/git/run.js";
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

export type { MemberFault } from "./member-fault.js";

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
  /** With `true`, a member with a wrong name stays out and is in `faults`. The default is an error for the whole join. */
  readonly leaveFaults?: boolean | undefined;
  /** With `true`, the join refuses a repository whose configuration has a merge program. The default is to start it, as `git merge` does. */
  readonly refuseMergeDrivers?: boolean | undefined;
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
  /** The members that git could not read, with the reasons. Only a join with `leaveFaults` and a fault has this field. */
  faults?: MemberFault[] | undefined;
}

/** This function makes the error of a branch that exists. With a join that is ready, the text has its hash, so the work is not lost. */
const branchExists = (branch: string, join?: string): Error =>
  new Error(`the branch ${branch} exists already, and a join makes a new branch only${join === undefined ? "" : `. The join is the commit ${join}`}`);

/** This function tells if the repository has a branch. */
async function hasBranch(branch: string, run: GitRunOptions): Promise<boolean> {
  const args = ["show-ref", "--verify", "--quiet", `refs/heads/${branch}`];
  const found = await gitTry(args, { ...run, isAnswer: ({ exitCode }) => exitCode === 1 });
  if (!found.success && gitAnswerCode(found) !== 1) throw gitFailure(args, found, run.timeout);
  return found.success;
}

/** This function throws for a configuration with a merge program. The text names the keys and no program. */
async function withNoMergeDriver(run: GitRunOptions): Promise<void> {
  const args = ["config", "--name-only", "-z", "--get-regexp", "^merge\\..*\\.driver$"];
  const found = await gitTry(args, { ...run, isAnswer: ({ exitCode }) => exitCode === 1 });
  if (found.success) throw new Error(`the join refuses the merge programs of the configuration: ${[...new Set(zFields(found.stdout))].join(", ")}`);
  if (gitAnswerCode(found) !== 1) throw gitFailure(args, found, run.timeout);
}

/** This function merges one member on the tip of the join, and gives its end. */
async function joinOne(tip: string, member: BranchToJoin, run: GitRunOptions): Promise<JoinedBranch> {
  const name = member.name ?? member.head;
  const known = { name, head: await commitOf(checkedNames(() => gitArg("ref", member.head)), run) };
  const question = ["merge-base", "--is-ancestor", known.head, tip];
  const inside = await gitTry(question, run);
  if (inside.success) return { ...known, outcome: "present" };
  if (gitAnswerCode(inside) !== 1) throw gitFailure(question, inside, run.timeout);
  const args = ["-c", "core.quotePath=false", "merge-tree", "--write-tree", "-z", "--name-only", "--no-messages", tip, known.head];
  const merge = await gitTry(args, run);
  // The id of the tree comes first, also after a conflict. With no such id, the merge did not start
  const tree = mergedTree(merge.stdout);
  if (tree === undefined || (!merge.success && gitAnswerCode(merge) !== 1)) throw gitFailure(args, merge, run.timeout);
  if (!merge.success) return { ...known, outcome: "conflict", conflicts: [...new Set(conflictedPaths(merge.stdout))] };
  // The message goes through the standard input, so git reads no part of a name as an option
  const commit = await git(["commit-tree", tree, "-p", tip, "-p", known.head, "-F", "-"], { ...run, input: `Join ${name}\n` });
  return { ...known, outcome: "joined", commit: commit.trim() };
}

/**
 * This function joins many branches on one new branch. A conflict is a result and no error. The join is one span, and each member
 * is a child span with its outcome. The time limit and the variables of `run` are for each git command. The counter `JOIN_BRANCHES_COUNTER` counts the members by outcome.
 *
 * @example
 * ```ts
 * const join = await joinBranches({ base: "origin/main", branch: "join-1", members: [{ head: "feature-a" }, { head: "feature-b" }] }, { cwd });
 * for (const member of join.members) if (member.outcome === "conflict") report(member.name, member.conflicts);
 * ```
 */
export async function joinBranches(input: BranchJoin, run: GitRunOptions = {}): Promise<BranchJoinResult> {
  const names = { scope: JOIN_BRANCHES_SCOPE, outcome: JOIN_BRANCHES_ATTRIBUTES.outcome };
  return tracedStep(names, "git.join_branches", async (span, finish) => {
    const ref = input.branch === undefined ? undefined : (await git(["check-ref-format", "--branch", gitArg("branch", input.branch)], run)).trim();
    if (ref !== undefined && (await hasBranch(ref, run))) throw branchExists(ref);
    if (input.refuseMergeDrivers === true) await withNoMergeDriver(run);
    const base = await commitOf(input.base, run);
    const merged = metrics.getMeter(JOIN_BRANCHES_SCOPE).createCounter(JOIN_BRANCHES_COUNTER, { unit: "{member}", description: "The members of joins, by outcome" });
    const members: JoinedBranch[] = [];
    const faults: MemberFault[] = [];
    let head = base;
    for (const member of input.members) {
      const tip = head;
      let end: JoinedBranch;
      try {
        end = await tracedStep(names, "git.join_branches.member", async (child, tell) => {
          const answer = await joinOne(tip, member, run);
          tell(answer.outcome);
          if (answer.outcome === "conflict") child.setAttribute(JOIN_BRANCHES_ATTRIBUTES.conflicts, answer.conflicts.length);
          return answer;
        });
      } catch (error) {
        if (input.leaveFaults !== true) throw error;
        faults.push(memberFault(member.name ?? member.head, error));
        merged.add(1, { [JOIN_BRANCHES_ATTRIBUTES.outcome]: "failed" });
        continue;
      }
      merged.add(1, { [JOIN_BRANCHES_ATTRIBUTES.outcome]: end.outcome });
      if (end.outcome === "joined") head = end.commit;
      members.push(end);
    }
    let branch: string | null = null;
    if (ref !== undefined && head !== base) {
      // With no old value, git makes the ref only when none exists
      const args = ["update-ref", "-m", `join of ${members.length} branches`, `refs/heads/${ref}`, head, ""];
      const made = await gitTry(args, run);
      if (!made.success) {
        if (await hasBranch(ref, run).catch(() => false)) throw branchExists(ref, head);
        const failure = gitFailure(args, made, run.timeout);
        // The merges are done: the hash keeps the work for the caller
        failure.message += `. The join is the commit ${head}`;
        throw failure;
      }
      branch = ref;
    }
    const left = members.filter((member) => member.outcome === "conflict").length + faults.length;
    const all = members.length + faults.length;
    finish(left === 0 ? "whole" : left < all ? "part" : "none");
    span.setAttributes({ [JOIN_BRANCHES_ATTRIBUTES.members]: all, [JOIN_BRANCHES_ATTRIBUTES.left]: left });
    return { base, head, branch, members, left, ...(faults.length === 0 ? {} : { faults }) };
  });
}
