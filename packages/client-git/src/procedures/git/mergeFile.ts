/**
 * git.mergeFile procedure
 *
 * Merge three texts with `git merge-file`: a base, and two texts that come from it. No file of the repository changes, and
 * git needs no repository. A conflict is a result, not an error.
 */

import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gitAnswerCode, gitFailure, gitTry, type GitContext, type GitRunOptions, type GitTryResult } from "./run.js";
import type { GitMergeFileInput, GitMergeFileOutput } from "../../types.js";

/** The highest exit code of `git merge-file` that is a count of conflicts. A higher code is a failure of git. */
const MOST_CONFLICTS = 127;

/** This function gives the arguments of `git merge-file` for the files of our text, the base and their text. The merge goes to stdout. */
export const mergeFileArgs = (files: readonly [ours: string, base: string, theirs: string], union: boolean): string[] => ["merge-file", "-p", "-q", ...(union ? ["--union"] : []), ...files];

/** This function reads the exit code of `git merge-file`: 0 is a merge, a count is conflicts, and another code is a failure. */
export function mergeFileOutcome(exitCode: number | null): "merged" | "conflict" | "failed" {
  if (exitCode === 0) return "merged";
  return exitCode !== null && exitCode > 0 && exitCode <= MOST_CONFLICTS ? "conflict" : "failed";
}

/** This function tells if an exit code of `git merge-file` is a count of conflicts. That is an answer, so the span of git has no error. */
export const isConflict = (exitCode: number): boolean => mergeFileOutcome(exitCode) === "conflict";

/** The exit code of `git merge-file` for an input that it cannot merge, for example a binary file. A fatal error has a different code. */
export const CANNOT_MERGE = 255;

/** This function runs `git merge-file` on three texts and gives its end, with no throw. The texts go to a temporary folder. */
export async function tryMergeFile({ ours, base, theirs, union = false }: Omit<GitMergeFileInput, "cwd">, options: GitRunOptions): Promise<GitTryResult> {
  const folder = await mkdtemp(join(tmpdir(), "procedures-git-merge-"));
  try {
    const files = { ours: join(folder, "ours"), base: join(folder, "base"), theirs: join(folder, "theirs") };
    await Promise.all([writeFile(files.ours, ours), writeFile(files.base, base), writeFile(files.theirs, theirs)]);
    return await gitTry(mergeFileArgs([files.ours, files.base, files.theirs], union), { ...options, isAnswer: ({ exitCode }) => isConflict(exitCode) });
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

/**
 * Merge three texts
 */
export async function gitMergeFile(input: GitMergeFileInput, ctx: GitContext = {}): Promise<GitMergeFileOutput> {
  const result = await tryMergeFile(input, { cwd: input.cwd, signal: ctx.signal });
  // A start error, an abort and a cut output have an exit code too, so the code alone does not tell a conflict
  const outcome = mergeFileOutcome(gitAnswerCode(result) ?? null);
  if (outcome === "failed") throw gitFailure(["merge-file"], { ...result, stdout: "" });
  return outcome === "merged" ? { conflict: false, text: result.stdout } : { conflict: true, conflicts: result.exitCode, text: result.stdout };
}
