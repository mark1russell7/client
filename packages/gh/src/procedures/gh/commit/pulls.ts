/**
 * gh.commit.pulls procedure
 *
 * The pull requests of a commit, read again until GitHub lists one
 */

import type { ProcedureContext } from "@procedures/client";
import { readCommitPulls } from "../../../late-reads.js";
import type { GhCommitPullsInput, GhCommitPullsOutput } from "../../../types.js";
import { lateIoOf, lateOutputOf, latePolicyOf, REPO_PATH } from "../late.js";

/** This function reads the pull requests of one commit. An empty list after the last read gives `unknown`. */
export async function ghCommitPulls(input: GhCommitPullsInput, ctx: ProcedureContext): Promise<GhCommitPullsOutput> {
  const got = await readCommitPulls(latePolicyOf(input), lateIoOf(input, ctx), { repoPath: REPO_PATH, sha: input.sha });
  return { sha: input.sha, state: got.state, pulls: [...got.pulls], ...lateOutputOf(got) };
}
