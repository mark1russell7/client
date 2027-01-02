/**
 * git.branch.list procedure
 *
 * List the branches (roadmap R40). It works in a repository without commits too: there are no
 * branches yet, and `current` is the branch that HEAD names.
 */

import { git, type GitContext } from "../run.js";
import { branchOf, currentBranch } from "../refs.js";
import type { GitBranchInfo, GitBranchListInput, GitBranchListOutput } from "../../../types.js";

/**
 * List the branches
 */
export async function gitBranchList(input: GitBranchListInput, ctx: GitContext = {}): Promise<GitBranchListOutput> {
  const run = { cwd: input.cwd, signal: ctx.signal };
  const current = await currentBranch(run);

  // `git for-each-ref` gives only refs that exist: `git branch` also gives an entry for a detached HEAD. The fields have
  // full names, because a short name changes when a tag has the same name. A name can have "|", and no name has a NUL.
  const args = ["for-each-ref", "--format=%(refname)%00%(symref)%00%(HEAD)%00%(upstream)", "refs/heads"];
  if (input.remote) args.push("refs/remotes");

  const output = await git(args, run);
  const branches: GitBranchInfo[] = output
    .split("\n")
    .filter(Boolean)
    .map((line) => line.split("\0") as [string, string, string, string])
    // `refs/remotes/origin/HEAD` is a pointer to the default branch of the remote, and no branch
    .filter(([ref, target]) => target === "" || !ref.startsWith("refs/remotes/"))
    .map(([ref, , head, upstream]) => {
      const result: GitBranchInfo = { name: branchOf(ref), current: head === "*", remote: ref.startsWith("refs/remotes/") };
      if (upstream) result.tracking = branchOf(upstream);
      return result;
    });

  return { branches, current };
}
