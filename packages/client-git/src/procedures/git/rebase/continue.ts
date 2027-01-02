/**
 * git.rebase.continue procedure
 *
 * Continue a rebase after the conflicts are resolved and staged (roadmap R40). Git keeps the
 * message of each commit: it does not start an editor. A next commit can stop on conflicts again.
 */

import { access } from "node:fs/promises";
import { git, type GitContext, type GitRunOptions } from "../run.js";
import { conflictedFiles, headHash } from "../refs.js";
import { rebaseStep } from "../rebase.js";
import type { GitRebaseContinueInput, GitRebaseContinueOutput } from "../../../types.js";

/**
 * True when a rebase is open: git keeps its state in one of two folders. `git am` uses the second one too, with the file
 * `applying`.
 */
async function rebaseIsOpen(run: GitRunOptions): Promise<boolean> {
  const names = ["rebase-merge", "rebase-apply", "rebase-apply/applying"];
  const paths = await git(["rev-parse", "--path-format=absolute", ...names.flatMap((name) => ["--git-path", name])], run);
  const [merge, apply, mail] = await Promise.all(paths.trimEnd().split(/\r?\n/).map((path) => access(path).then(() => true, () => false)));
  return merge === true || (apply === true && mail !== true);
}

/**
 * Continue a rebase after the conflicts are resolved
 */
export async function gitRebaseContinue(input: GitRebaseContinueInput, ctx: GitContext = {}): Promise<GitRebaseContinueOutput> {
  const run = { cwd: input.cwd, signal: ctx.signal };
  // Files that still have conflicts: git refuses to continue, so the call gives them
  const unresolved = await conflictedFiles(run);
  // With no open rebase, the conflicts come from a merge or a stash: then git gives its error
  if (unresolved.length > 0 && (await rebaseIsOpen(run))) {
    return { hash: await headHash(run), completed: false, upToDate: false, conflict: true, conflicts: unresolved };
  }
  // A continued rebase changed the branch: upToDate is false
  return rebaseStep(["rebase", "--continue"], "", run);
}
