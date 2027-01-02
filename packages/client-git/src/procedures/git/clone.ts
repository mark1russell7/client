/**
 * git.clone procedure
 *
 * Clone repository
 */

import { GIT_CLONE_MS } from "../../command.js";
import { join, basename } from "node:path";
import { gitArg } from "./args.js";
import { git, type GitContext } from "./run.js";
import { remoteUrlUnderGitLimits } from "./limits.js";
import { pathInGitRoot, remoteUrlInGitRoot } from "./root.js";
import type { GitCloneInput, GitCloneOutput } from "../../types.js";

/**
 * Clone repository
 */
export async function gitClone(input: GitCloneInput, ctx: GitContext = {}): Promise<GitCloneOutput> {
  const { url, dest, branch, depth, cwd } = input;

  // Determine destination directory
  const destDir = dest || basename(url, ".git").replace(/\.git$/, "");
  const fullPath = cwd ? join(cwd, destDir) : destDir;
  // Under a root, the folder of the clone is in the root, also when it comes from the URL ("..")
  await pathInGitRoot(fullPath);
  remoteUrlUnderGitLimits(remoteUrlInGitRoot(url));

  const args: string[] = ["clone"];
  if (branch) args.push("-b", branch);
  if (depth) args.push("--depth", String(depth));
  args.push("--", gitArg("url", url), gitArg("dest", destDir));

  await git(args, { cwd, signal: ctx.signal, timeout: input.timeout ?? GIT_CLONE_MS });

  // Get the branch that was checked out
  const clonedBranch = (await git(["rev-parse", "--abbrev-ref", "HEAD"], { cwd: fullPath, signal: ctx.signal })).trim();

  return { path: fullPath, branch: clonedBranch };
}
