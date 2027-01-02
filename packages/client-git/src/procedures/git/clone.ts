/**
 * git.clone procedure
 *
 * Clone repository
 */

import { basename, isAbsolute, join } from "node:path";
import { gitArg } from "./args.js";
import { git, type GitContext } from "./run.js";
import { currentBranch } from "./refs.js";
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
  // git reads the folder from `cwd`, and an absolute folder as it is
  const fullPath = cwd && !isAbsolute(destDir) ? join(cwd, destDir) : destDir;
  // Under a root, the folder of the clone is in the root, also when it comes from the URL ("..")
  await pathInGitRoot(fullPath);
  remoteUrlUnderGitLimits(remoteUrlInGitRoot(url));

  const args: string[] = ["clone"];
  if (branch) args.push("-b", branch);
  if (depth) args.push("--depth", String(depth));
  args.push("--", gitArg("url", url), gitArg("dest", destDir));

  await git(args, { cwd, signal: ctx.signal });

  // The branch that HEAD names. A clone of a repository with no commit has one too, and there `git rev-parse HEAD` fails.
  const clonedBranch = await currentBranch({ cwd: fullPath, signal: ctx.signal });

  return { path: fullPath, branch: clonedBranch };
}
