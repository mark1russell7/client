/**
 * gh.commit.checks procedure
 *
 * The check runs of a commit, read again until GitHub lists one
 */

import type { ProcedureContext } from "@procedures/client";
import { readHeadChecks } from "../../../late-reads.js";
import type { GhCommitChecksInput, GhCommitChecksOutput } from "../../../types.js";
import { lateIoOf, lateOutputOf, latePolicyOf, REPO_PATH } from "../late.js";

/** This function reads the check runs of one commit. An empty list after the last read is not a green commit: it gives no state `found`. */
export async function ghCommitChecks(input: GhCommitChecksInput, ctx: ProcedureContext): Promise<GhCommitChecksOutput> {
  const got = await readHeadChecks(latePolicyOf(input), lateIoOf(input, ctx), { repoPath: REPO_PATH, sha: input.sha });
  return { sha: input.sha, state: got.state, checks: [...got.checks], ...lateOutputOf(got) };
}
