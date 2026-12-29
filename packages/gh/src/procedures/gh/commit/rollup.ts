/**
 * gh.commit.rollup procedure
 *
 * The state of all the checks of a commit
 */

import type { ProcedureContext } from "@procedures/client";
import { effectiveRollupState, rollupState } from "../../../checks.js";
import { readRollup } from "../../../rollup.js";
import type { GhCommitRollupInput, GhCommitRollupOutput } from "../../../types.js";
import { ghGraphqlSend } from "../transport.js";

/**
 * This function reads all the pages of the checks of a commit and gives its state from the newest run of each check. It throws when
 * GitHub does not find the commit, when it cannot read all the pages, or when a check came between two pages.
 */
export async function ghCommitRollup(input: GhCommitRollupInput, ctx: ProcedureContext): Promise<GhCommitRollupOutput> {
  const { repo, sha } = input;
  const roll = await readRollup(ghGraphqlSend(input, ctx), { repo, sha });
  // The state UNREAD tells that the count of GitHub is not the count of the checks. The red state of GitHub is then no answer.
  if (roll === undefined || rollupState(roll).state === "UNREAD") throw new Error(`GitHub gave no whole list of the checks of ${sha}`);
  return { sha, state: effectiveRollupState(roll) ?? "NONE", github: roll?.state ?? null, failed: rollupState(roll).failed, total: roll?.contexts.nodes.length ?? 0 };
}
