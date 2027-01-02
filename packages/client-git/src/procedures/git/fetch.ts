/**
 * git.fetch procedure
 *
 * Fetch from remote without merging
 */

import { gitArg } from "./args.js";
import { git, type GitContext } from "./run.js";
import type { GitFetchInput, GitFetchOutput } from "../../types.js";

/**
 * Fetch from remote
 */
export async function gitFetch(input: GitFetchInput, ctx: GitContext = {}): Promise<GitFetchOutput> {
  const { branch, all, prune, cwd } = input;
  const remoteName = input.remote ?? "origin";

  // The default of the remote is origin, so only another name tells that the caller wants one remote
  if (all && (branch || remoteName !== "origin")) throw new Error("git.fetch: all fetches each remote, so it takes no remote and no branch");

  const args: string[] = ["fetch"];
  if (all) {
    args.push("--all");
  } else {
    args.push(gitArg("remote", remoteName));
    if (branch) {
      args.push(gitArg("branch", branch));
    }
  }
  if (prune) args.push("--prune");

  await git(args, { cwd, signal: ctx.signal });

  if (all) {
    const remotes = (await git(["remote"], { cwd, signal: ctx.signal })).split("\n").filter(Boolean);
    return { remote: remotes.includes(remoteName) ? remoteName : (remotes[0] ?? ""), remotes, fetched: true };
  }
  return { remote: remoteName, fetched: true };
}
