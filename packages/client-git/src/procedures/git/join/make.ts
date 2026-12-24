/**
 * git.join.make procedure
 *
 * Join many branches on one new branch, with no work tree. A member with a conflict stays out, and the answer names its files.
 */

import { joinBranches } from "../../../join-branches.js";
import type { GitContext } from "../run.js";
import type { GitJoinMakeInput, GitJoinMakeOutput } from "../../../types.js";

/**
 * Join many branches on one new branch
 */
export async function gitJoinMake(input: GitJoinMakeInput, ctx: GitContext = {}): Promise<GitJoinMakeOutput> {
  const { cwd, ...join } = input;
  return joinBranches(join, { cwd, signal: ctx.signal });
}
