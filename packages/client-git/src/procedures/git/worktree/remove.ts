/**
 * git.worktree.remove procedure
 *
 * Remove a working tree and its folder (roadmap R40). Git refuses a working tree with changes
 * that are not committed, unless `force` is true. Then the changes are lost.
 */

import { existsSync } from "node:fs";
import { resolve, sep } from "node:path";
import { git, type GitContext, type GitRunOptions } from "../run.js";
import { parseWorktrees } from "./list.js";
import type { GitWorktreeRemoveInput, GitWorktreeRemoveOutput } from "../../../types.js";

/**
 * This function gives the absolute path of a working tree whose folder is not at the path of the input: the folder is gone, or
 * the input is the last part of a path. Git accepts such a last part when only one working tree has it.
 */
async function listedPath(path: string, full: string, run: GitRunOptions): Promise<string> {
  const paths = parseWorktrees(await git(["worktree", "list", "--porcelain", "-z"], run)).map((tree) => tree.path);
  const [found, ...others] = paths.filter((one) => one.endsWith(`${sep}${path}`));
  return paths.includes(full) || found === undefined || others.length > 0 ? full : found;
}

/**
 * Remove a working tree
 */
export async function gitWorktreeRemove(input: GitWorktreeRemoveInput, ctx: GitContext = {}): Promise<GitWorktreeRemoveOutput> {
  const run = { cwd: input.cwd, signal: ctx.signal };
  const full = resolve(input.cwd ?? "", input.path);
  const path = existsSync(full) ? full : await listedPath(input.path, full, run);
  const args = ["worktree", "remove"];
  if (input.force) args.push("--force");
  // After "--", a path that starts with "-" stays a path
  args.push("--", path);
  await git(args, run);
  return { path };
}
