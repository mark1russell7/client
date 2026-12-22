/**
 * git.tree.commit procedure
 *
 * Make a commit object of a tree. No ref moves: `git.ref.update` puts the commit on a branch. No hook of the repository runs.
 */

import { gitArg } from "../args.js";
import { commitOf } from "../refs.js";
import { git, type GitContext } from "../run.js";
import type { GitTreeCommitInput, GitTreeCommitOutput } from "../../../types.js";

/**
 * Make a commit object of a tree
 */
export async function gitTreeCommit(input: GitTreeCommitInput, ctx: GitContext = {}): Promise<GitTreeCommitOutput> {
  const run = { cwd: input.cwd, signal: ctx.signal };
  const tree = (await git(["rev-parse", "--verify", `${gitArg("tree", input.tree)}^{tree}`], run)).trim();
  const parents: string[] = [];
  for (const parent of input.parents ?? []) parents.push(await commitOf(parent, run));
  // The message goes through the standard input, so its length has no limit and git reads no part of it as an option
  const hash = (await git(["commit-tree", tree, ...parents.flatMap((parent) => ["-p", parent]), "-F", "-"], { ...run, input: input.message })).trim();
  return { hash, tree, parents };
}
