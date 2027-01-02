/**
 * git.sharedTree.check procedure
 *
 * Tell if a git command is safe in a checkout that many processes share. No git starts.
 */

import { gitSubcommand, sharedTreeRefusal } from "../../../shared-tree.js";
import type { GitSharedTreeCheckInput, GitSharedTreeCheckOutput } from "../../../types.js";

/**
 * Tell if a git command is safe in a shared checkout
 */
export function gitSharedTreeCheck(input: GitSharedTreeCheckInput): GitSharedTreeCheckOutput {
  const reason = sharedTreeRefusal(input.args, { ownPaths: input.ownPaths, strict: input.strict });
  const command = gitSubcommand(input.args);
  return reason === null ? { command, safe: true } : { command, safe: false, reason };
}
