/**
 * git.worktree.unlink procedure
 *
 * Remove the links of a linked worktree that go out of it, before a recursive delete of the worktree. The walk of the tree
 * is synchronous, so a host does no other work during it.
 */

import { resolve } from "node:path";
import { unlinkOutside } from "../../../worktree-links.js";
import type { GitWorktreeUnlinkInput, GitWorktreeUnlinkOutput } from "../../../types.js";

/**
 * Remove the links that go out of a worktree
 */
export function gitWorktreeUnlink(input: GitWorktreeUnlinkInput): GitWorktreeUnlinkOutput {
  const path = resolve(input.cwd ?? process.cwd(), input.path);
  const result = unlinkOutside(path, { dryRun: input.dryRun });
  return result.ok ? { path, removed: result.removed.map((link) => ({ ...link })) } : { path, removed: [], refusal: result.refusal };
}
