/**
 * git.reset procedure
 *
 * Move HEAD to a commit, and reset the index or the working tree (roadmap R40). The mode hard
 * deletes the changes of the working tree that are not committed.
 */

import { gitArg } from "./args.js";
import { git, gitAnswerCode, gitFailure, gitTry, type GitContext, type GitRunOptions } from "./run.js";
import type { GitResetInput, GitResetOutput } from "../../types.js";

/** This function gives the hash of HEAD, or an empty text in a repository with no commit. The reset of such an index is done then. */
async function headOrEmpty(run: GitRunOptions): Promise<string> {
  const args = ["rev-parse", "--verify", "--quiet", "HEAD"];
  const result = await gitTry(args, { ...run, isAnswer: ({ exitCode }) => exitCode === 1 });
  if (!result.success && gitAnswerCode(result) !== 1) throw gitFailure(args, result);
  return result.stdout.trim();
}

/**
 * Move HEAD to a commit, and reset the index or the working tree
 */
export async function gitReset(input: GitResetInput, ctx: GitContext = {}): Promise<GitResetOutput> {
  const ref = input.ref ?? "HEAD";
  const mode = input.mode ?? "mixed";
  const run = { cwd: input.cwd, signal: ctx.signal };

  // With no ref, git also resets the index of a repository with no commit: there, HEAD names nothing
  const target = input.ref === undefined ? [] : [gitArg("ref", ref)];
  const args = ["reset", "--quiet"];
  if (input.paths && input.paths.length > 0) {
    // Git resets paths only in the index: HEAD and the working tree stay
    if (mode !== "mixed") {
      throw new Error(`git.reset: paths need the mode mixed, not ${mode}`);
    }
    args.push(...target, "--", ...input.paths);
  } else {
    args.push(`--${mode}`, ...target);
  }
  await git(args, run);

  return { ref, mode, hash: await headOrEmpty(run) };
}
