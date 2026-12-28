/**
 * git.push.repo procedure
 *
 * Give the GitHub repository that a push from a folder goes to. No push starts, and the answer holds no URL.
 */

import { pushRepo } from "../../../push-remote.js";
import type { GitContext } from "../run.js";
import type { GitPushRepoInput, GitPushRepoOutput } from "../../../types.js";

/**
 * Give the GitHub repository of a push
 */
export async function gitPushRepo(input: GitPushRepoInput, ctx: GitContext = {}): Promise<GitPushRepoOutput> {
  const repo = await pushRepo(input.cwd ?? process.cwd(), { remote: input.remote, signal: ctx.signal });
  return repo === undefined ? {} : { repo };
}
