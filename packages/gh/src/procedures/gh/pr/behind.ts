/**
 * gh.pr.behind procedure
 *
 * The decision of the merge rule for a pull request that is behind its base branch
 */

import type { ProcedureContext } from "@procedures/client";
import { numberOf, recordOf, textOf } from "@mark1russell7/optional/read";
import { BEHIND_MERGE_DEFAULTS, behindMergeTargetOf, comparePath, readBehindMerge, type BehindMergePolicy } from "../../../behind-merge.js";
import type { GhPrBehindInput, GhPrBehindOutput } from "../../../types.js";
import { lateIoOf, REPO_PATH } from "../late.js";

/** This function gives the default policy with the limits of the input. */
function policyOf(input: GhPrBehindInput): BehindMergePolicy {
  return {
    ...BEHIND_MERGE_DEFAULTS,
    maxBaseAgeHours: input.maxBaseAgeHours ?? BEHIND_MERGE_DEFAULTS.maxBaseAgeHours,
    mergeableReads: input.reads ?? BEHIND_MERGE_DEFAULTS.mergeableReads,
    mergeableBackoff: input.waitMs === undefined ? BEHIND_MERGE_DEFAULTS.mergeableBackoff : { base: input.waitMs, factor: 1 },
  };
}

/**
 * This function reads a pull request and the compare of its base branch with its head, and it gives the decision of the
 * merge rule. It merges nothing. It gives no decision for a branch that is not behind, because the rule is not for it.
 * The first two reads have no second answer, so it throws when one of them fails.
 */
export async function ghPrBehind(input: GhPrBehindInput, ctx: ProcedureContext): Promise<GhPrBehindOutput> {
  const io = lateIoOf(input, ctx);
  const pull = await io.get(`${REPO_PATH}/pulls/${input.pr}`);
  const head = textOf(recordOf(pull.data, "head"), "sha");
  const base = textOf(recordOf(pull.data, "base"), "ref");
  if (!pull.ok || head === undefined || base === undefined) throw new Error(`GitHub gave no head and no base branch for the pull request ${input.pr}`);
  const compare = await io.get(comparePath(REPO_PATH, base, head));
  const target = compare.ok ? behindMergeTargetOf(REPO_PATH, input.pr, compare.data, Date.now()) : undefined;
  if (target === undefined) throw new Error(`GitHub gave no compare of ${base} with the pull request ${input.pr}`);
  const ahead = numberOf(compare.data, "ahead_by") ?? null;
  const facts = { pr: input.pr, head, base, ahead, behind: target.behind, baseAgeHours: target.baseAgeHours };
  if (target.behind === 0) return facts;
  const { merge, code, reason, files } = await readBehindMerge(policyOf(input), io, target);
  return { ...facts, verdict: { merge, code, reason, files: [...(files ?? [])] } };
}
