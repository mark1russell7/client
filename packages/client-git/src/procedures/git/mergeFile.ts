/**
 * git.mergeFile procedure
 *
 * Merge three texts with `git merge-file`: a base, and two texts that come from it. No file of the repository changes, and
 * git needs no repository. A conflict is a result, not an error.
 */

import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gitAnswerCode, gitFailure, gitTry, type GitContext } from "./run.js";
import type { GitMergeFileInput, GitMergeFileOutput } from "../../types.js";

/** The highest exit code of `git merge-file` that is a count of conflicts. Git gives it for more conflicts too. A higher code is a failure of git. */
const MOST_CONFLICTS = 127;

/** The names of the three texts in the conflict marks. With no name, git writes the paths of its files there. */
const LABELS = { ours: "ours", base: "base", theirs: "theirs" } as const;

/**
 * This function gives the arguments of `git merge-file` for the files of our text, the base and their text. The merge goes to
 * stdout. The labels are the names of the three texts in the conflict marks.
 */
export const mergeFileArgs = (files: readonly [ours: string, base: string, theirs: string], union: boolean, labels: GitMergeFileInput["labels"] = {}): string[] => [
  "merge-file",
  "-p",
  "-q",
  ...(union ? ["--union"] : []),
  ...(["ours", "base", "theirs"] as const).flatMap((side) => ["-L", labels[side] ?? LABELS[side]]),
  ...files,
];

/** This function reads the exit code of `git merge-file`: 0 is a merge, a count is conflicts, and another code is a failure. */
export function mergeFileOutcome(exitCode: number | null): "merged" | "conflict" | "failed" {
  if (exitCode === 0) return "merged";
  return exitCode !== null && exitCode > 0 && exitCode <= MOST_CONFLICTS ? "conflict" : "failed";
}

/** This function tells if an exit code of `git merge-file` is a count of conflicts. That is an answer, so the span of git has no error. */
export const isConflict = (exitCode: number): boolean => mergeFileOutcome(exitCode) === "conflict";

/**
 * Merge three texts
 */
export async function gitMergeFile(input: GitMergeFileInput, ctx: GitContext = {}): Promise<GitMergeFileOutput> {
  const folder = await mkdtemp(join(tmpdir(), "procedures-git-merge-"));
  try {
    const files = { ours: join(folder, "ours"), base: join(folder, "base"), theirs: join(folder, "theirs") };
    await Promise.all([writeFile(files.ours, input.ours), writeFile(files.base, input.base), writeFile(files.theirs, input.theirs)]);
    const args = mergeFileArgs([files.ours, files.base, files.theirs], input.union ?? false, input.labels);
    const result = await gitTry(args, { cwd: input.cwd, signal: ctx.signal, isAnswer: ({ exitCode }) => isConflict(exitCode) });
    // A start error, an abort and a cut output have an exit code too, so the code alone does not tell a conflict
    const outcome = mergeFileOutcome(gitAnswerCode(result) ?? null);
    if (outcome === "failed") throw gitFailure(["merge-file"], { ...result, stdout: "" });
    return outcome === "merged" ? { conflict: false, text: result.stdout } : { conflict: true, conflicts: result.exitCode, text: result.stdout };
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}
