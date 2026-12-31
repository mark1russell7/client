/**
 * gh.pr.mergeable procedure
 *
 * The mergeable state of a pull request, read again until GitHub has it
 */

import type { ProcedureContext } from "@procedures/client";
import { readMergeable } from "../../../late-reads.js";
import type { GhPrMergeableInput, GhPrMergeableOutput } from "../../../types.js";
import { lateIoOf, lateOutputOf, latePolicyOf, REPO_PATH } from "../late.js";

/** This function reads the mergeable state of one pull request. No answer after the last read gives `unknown`. */
export async function ghPrMergeable(input: GhPrMergeableInput, ctx: ProcedureContext): Promise<GhPrMergeableOutput> {
  const got = await readMergeable(latePolicyOf(input), lateIoOf(input, ctx), { repoPath: REPO_PATH, number: input.pr });
  return { pr: input.pr, state: got.state, head: got.head, testMerge: got.testMerge, ...lateOutputOf(got) };
}
