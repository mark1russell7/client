/**
 * gh.commit.run procedure
 *
 * The newest workflow run of a commit for an event, read again until GitHub lists one
 */

import type { ProcedureContext } from "@procedures/client";
import { readPushRun } from "../../../late-reads.js";
import type { GhCommitRunInput, GhCommitRunOutput } from "../../../types.js";
import { lateIoOf, lateOutputOf, latePolicyOf, REPO_PATH } from "../late.js";

/** This function reads the run of one commit. No run after the last read does not tell that the push starts no run. */
export async function ghCommitRun(input: GhCommitRunInput, ctx: ProcedureContext): Promise<GhCommitRunOutput> {
  const { sha, workflow, event } = input;
  const got = await readPushRun(latePolicyOf(input), lateIoOf(input, ctx), { repoPath: REPO_PATH, sha }, { workflow, event });
  return { sha, state: got.state, run: got.run, ...lateOutputOf(got) };
}
