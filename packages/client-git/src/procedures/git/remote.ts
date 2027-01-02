/**
 * git.remote and git.remote.set
 *
 * git.remote reads the URL of a remote. git.remote.set replaces it, or adds the remote. Two
 * procedures, so that a reader of the URL declares that it changes nothing (CAPABILITIES-2026-10).
 */

import { gitArg } from "./args.js";
import { git, gitAnswerCode, gitFailure, gitTry, zFields, type GitContext, type GitRunOptions } from "./run.js";
import { remoteUrlUnderGitLimits } from "./limits.js";
import { remoteUrlInGitRoot } from "./root.js";
import type { GitRemoteInput, GitRemoteOutput, GitRemoteSetInput } from "../../types.js";

/** This function gives the URL of a remote. */
export async function gitRemote(input: GitRemoteInput, ctx: GitContext = {}): Promise<GitRemoteOutput> {
  const { name, cwd } = input;
  const url = (await git(["remote", "get-url", gitArg("name", name)], { cwd, signal: ctx.signal })).trim();
  return { name, url };
}

/** This function gives the push URLs that the configuration holds for a remote. With none, a push goes to the URL of the remote. */
async function pushUrlsOf(key: string, run: GitRunOptions): Promise<string[]> {
  const args = ["config", "--null", "--get-all", key];
  const result = await gitTry(args, { ...run, isAnswer: ({ exitCode }) => exitCode === 1 });
  if (!result.success && gitAnswerCode(result) !== 1) throw gitFailure(args, result);
  return zFields(result.stdout);
}

/**
 * This function sets the URL of a remote, and adds the remote when it is missing. A push URL of the remote stays, and the
 * result names it, because a push goes to it and not to the new URL. `pushUrl` replaces the push URLs, and null removes them.
 */
export async function gitRemoteSet(input: GitRemoteSetInput, ctx: GitContext = {}): Promise<GitRemoteOutput> {
  const { url, pushUrl, cwd } = input;
  const name = gitArg("name", input.name);
  const run = { cwd, signal: ctx.signal };
  // Under a root, a URL that starts a remote helper is refused
  for (const address of [url, pushUrl]) if (address != null) remoteUrlUnderGitLimits(remoteUrlInGitRoot(gitArg("url", address)));
  // The list of the remotes decides: a failure of set-url has other causes too, for example a remote with two URLs
  const known = (await git(["remote"], run)).split("\n").includes(name);
  await git(["remote", known ? "set-url" : "add", name, url], run);

  const key = `remote.${name}.pushurl`;
  if (pushUrl != null) await git(["config", "--replace-all", key, pushUrl], run);
  let pushUrls = known ? await pushUrlsOf(key, run) : pushUrl == null ? [] : [pushUrl];
  if (pushUrl === null && pushUrls.length > 0) {
    await git(["config", "--unset-all", key], run);
    pushUrls = [];
  }
  return { name, url, ...(pushUrls.length > 0 && { pushUrls }) };
}
