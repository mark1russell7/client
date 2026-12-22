/**
 * git.ref.update procedure
 *
 * Move a ref to a commit, only when the ref still has the expected old value (compare and set). Two writers of one branch
 * cannot lose a commit: the second one gets `updated: false` and the value that the ref has. It makes its commit again on
 * that value.
 */

import { commitOf } from "../refs.js";
import { git, GitError, gitTry, type GitContext, type GitRunOptions } from "../run.js";
import type { GitRefUpdateInput, GitRefUpdateOutput } from "../../../types.js";

/** This function gives the value of a full ref name, or null for a ref that does not exist. */
async function valueOf(ref: string, run: GitRunOptions): Promise<string | null> {
  // The pattern of for-each-ref also gives the refs below a folder, so the name is compared too
  const lines = (await git(["for-each-ref", "--format=%(objectname) %(refname)", ref], run)).split("\n");
  return lines.find((line) => line.endsWith(` ${ref}`))?.split(" ")[0] ?? null;
}

/**
 * Move a ref to a commit, only when the ref still has the expected old value
 */
export async function gitRefUpdate(input: GitRefUpdateInput, ctx: GitContext = {}): Promise<GitRefUpdateOutput> {
  const { ref, old, message, cwd } = input;
  const run = { cwd, signal: ctx.signal };
  // The commit must exist. A hash of zeros deletes a ref in git, and it names no commit, so this step refuses it
  const hash = await commitOf(input.hash, run);
  const args = ["update-ref", ...(message === undefined ? [] : ["-m", message]), ref, hash, old ?? ""];
  const moved = await gitTry(args, run);
  if (moved.success) return { ref, updated: true, hash };
  // After an abort, this read throws the AbortError
  const current = await valueOf(ref, run);
  // The ref has the expected value, so the fault is another one, for example a lock file or a wrong name
  if (current === old) throw new GitError(args, moved.exitCode, moved.stdout, moved.stderr);
  return { ref, updated: false, hash: current };
}
