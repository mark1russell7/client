/**
 * git.join.check procedure
 *
 * Prove that a join lost no line: compare the added lines of each member with the target. The procedure reads only the repository.
 */

import { checkJoin } from "../../../join-check.js";
import type { GitContext } from "../run.js";
import type { GitJoinCheckInput, GitJoinCheckOutput } from "../../../types.js";

/**
 * Compare the added lines of each member of a join with the target
 */
export async function gitJoinCheck(input: GitJoinCheckInput, ctx: GitContext = {}): Promise<GitJoinCheckOutput> {
  const { cwd, ...check } = input;
  return checkJoin(check, { cwd, signal: ctx.signal });
}
