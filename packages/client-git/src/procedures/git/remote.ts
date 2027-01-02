/**
 * git.remote and git.remote.set
 *
 * git.remote reads the URL of a remote. git.remote.set replaces it, or adds the remote. Two
 * procedures, so that a reader of the URL declares that it changes nothing (CAPABILITIES-2026-10).
 */

import { hasUrlCredentials, withoutUrlCredentials } from "../../url-credentials.js";
import { gitArg } from "./args.js";
import { git, GitError, type GitContext } from "./run.js";
import { remoteUrlUnderGitLimits } from "./limits.js";
import { remoteUrlInGitRoot } from "./root.js";
import type { GitRemoteInput, GitRemoteOutput, GitRemoteSetInput } from "../../types.js";

/** The field `hasCredentials` of an answer: it is there only for a URL with a credential. */
const credentialsOf = (url: string): { hasCredentials?: true } => (hasUrlCredentials(url) ? { hasCredentials: true } : {});

/** This function gives the URL of a remote. The URL can hold a credential: `hasCredentials` tells it, and `credentials: false` removes it. */
export async function gitRemote(input: GitRemoteInput, ctx: GitContext = {}): Promise<GitRemoteOutput> {
  const { name, cwd } = input;
  const url = (await git(["remote", "get-url", gitArg("name", name)], { cwd, signal: ctx.signal })).trim();
  return { name, url: input.credentials === false ? withoutUrlCredentials(url) : url, ...credentialsOf(url) };
}

/** This function sets the URL of a remote, and adds the remote when it is missing. */
export async function gitRemoteSet(input: GitRemoteSetInput, ctx: GitContext = {}): Promise<GitRemoteOutput> {
  const { name, url, cwd } = input;
  const run = { cwd, signal: ctx.signal };
  // Under a root, a URL that starts a remote helper is refused
  remoteUrlUnderGitLimits(remoteUrlInGitRoot(url));
  try {
    await git(["remote", "set-url", gitArg("name", name), gitArg("url", url)], run);
  } catch (error) {
    // The remote is missing: add it
    if (!(error instanceof GitError)) throw error;
    await git(["remote", "add", gitArg("name", name), gitArg("url", url)], run);
  }
  return { name, url, ...credentialsOf(url) };
}
