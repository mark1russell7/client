/**
 * git.pull procedure
 *
 * Pull from remote. git does the pull, so its configuration (`pull.rebase`, `pull.ff`) counts.
 *
 * A pull that stops on conflicts is a result, not an error, as in git.merge and git.rebase: `conflict` is true, and
 * `conflicts` names the files. Then resolve them and call git.commit, or git.rebase.continue after a rebase.
 */

import { ASK_ENV } from "../../ask.js";
import { gitArg } from "./args.js";
import { git, GitError, gitAnswerCode, gitFailure, gitTry, type GitContext, type GitRunOptions } from "./run.js";
import { branchOf, conflictedFiles, currentRef, NO_EDITOR, stoppedOnConflict } from "./refs.js";
import type { GitPullInput, GitPullOutput } from "../../types.js";

/** This function gives one value of the configuration, or `undefined` when it has none. */
async function configValue(key: string, run: GitRunOptions): Promise<string | undefined> {
  const args = ["config", "--get", key];
  const result = await gitTry(args, { ...run, isAnswer: ({ exitCode }) => exitCode === 1 });
  if (result.success) return result.stdout.trim();
  if (gitAnswerCode(result) === 1) return undefined;
  throw gitFailure(args, result);
}

/** This function gives the remote and the ref that a pull with no branch reads: the upstream of the current branch. */
async function pullSource(remote: string | undefined, run: GitRunOptions): Promise<{ remote: string; ref: string }> {
  const head = await currentRef(run);
  if (head === undefined) throw new Error("git.pull needs a branch: HEAD is detached, so there is no upstream");
  const branch = branchOf(head);
  const upstreamRemote = await configValue(`branch.${branch}.remote`, run);
  const upstream = await configValue(`branch.${branch}.merge`, run);
  if (upstreamRemote !== undefined && upstream !== undefined && (remote === undefined || remote === upstreamRemote)) return { remote: upstreamRemote, ref: upstream };
  // No upstream on that remote: the branch of the remote with the same name
  return { remote: remote ?? "origin", ref: branch };
}

/** This function gives the commit of a ref, or `undefined` when there is none, for example HEAD in a new repository. */
async function commitOrNone(ref: string, run: GitRunOptions): Promise<string | undefined> {
  const args = ["rev-parse", "--verify", "--quiet", `${ref}^{commit}`];
  const result = await gitTry(args, { ...run, isAnswer: ({ exitCode }) => exitCode === 1 });
  if (result.success) return result.stdout.trim();
  if (gitAnswerCode(result) === 1) return undefined;
  throw gitFailure(args, result);
}

/** This function gives the remote of a pull with a branch and no remote: the one of the current branch, or `origin`. */
async function remoteOfHead(run: GitRunOptions): Promise<string> {
  const head = await currentRef(run);
  const remote = head === undefined ? undefined : await configValue(`branch.${branchOf(head)}.remote`, run);
  // The remote "." is this repository: the upstream of the branch is a local branch
  return remote === undefined || remote === "." ? "origin" : remote;
}

/**
 * Pull from remote
 */
export async function gitPull(input: GitPullInput, ctx: GitContext = {}): Promise<GitPullOutput> {
  const { branch, rebase, cwd } = input;
  const run = { cwd, signal: ctx.signal };
  if (input.remote !== undefined) gitArg("remote", input.remote);

  const source = branch ? { remote: input.remote ?? (await remoteOfHead(run)), ref: branch } : await pullSource(input.remote, run);
  const before = await commitOrNone("HEAD", run);

  const args: string[] = ["pull"];
  if (rebase) args.push("--rebase");
  args.push(gitArg("remote", source.remote), gitArg("branch", source.ref));

  let conflicts: string[] | undefined;
  try {
    // In the locale C, git writes the word of a conflict in English
    await git(args, { ...run, env: { ...NO_EDITOR, ...ASK_ENV } });
  } catch (error) {
    if (!(error instanceof GitError) || !stoppedOnConflict(error)) throw error;
    conflicts = await conflictedFiles(run);
  }

  // The commit that the pull brought. HEAD can have more: a merge commit, or own commits that a rebase made again.
  const fetched = (await git(["rev-parse", "--verify", "FETCH_HEAD^{commit}"], run)).trim();
  const range = before === undefined ? [fetched] : [`${before}..${fetched}`];
  const commits = Number((await git(["rev-list", "--count", ...range], run)).trim());
  const result = { remote: source.remote, branch: branchOf(source.ref), commits };
  if (conflicts !== undefined) return { ...result, fastForward: false, conflict: true, conflicts };

  // HEAD moved to the fetched commit: with a merge or with own commits after a rebase, HEAD is a different commit
  const after = await commitOrNone("HEAD", run);
  return { ...result, fastForward: after !== before && after === fetched };
}
