/**
 * gh.pr.behind procedure
 *
 * The decision of the merge rule for a pull request that is behind its base branch
 */

import { logs, metrics, SeverityNumber } from "@opentelemetry/api";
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

/** The name of the metric: the count of the decisions by their code. */
export const BEHIND_METRIC = "gh.pr.behind.decisions";

/**
 * This function writes one record and counts one point for a decision.
 * A person can then find why a branch did or did not merge.
 * A branch that is not behind has the code `not-behind`. The record has the count of the blocked files, not their names.
 */
function record({ pr, behind, baseAgeHours, verdict }: GhPrBehindOutput): void {
  const code = verdict?.code ?? "not-behind";
  metrics.getMeter("@procedures/gh").createCounter(BEHIND_METRIC, { unit: "{decision}", description: "The decisions of the merge rule for a branch that is behind." }).add(1, { "gh.behind.code": code });
  logs.getLogger("@procedures/gh").emit({
    severityNumber: SeverityNumber.INFO,
    severityText: "INFO",
    body: `the decision for a pull request behind its base branch is ${code}`,
    attributes: {
      "gh.pr": pr,
      "gh.behind.code": code,
      "gh.behind.commits": behind,
      ...(baseAgeHours == null ? {} : { "gh.behind.base_age_hours": baseAgeHours }),
      ...(verdict === undefined ? {} : { "gh.behind.merge": verdict.merge, "gh.behind.files": verdict.files.length }),
    },
  });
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
  if (target.behind === 0) {
    record(facts);
    return facts;
  }
  const { merge, code, reason, files } = await readBehindMerge(policyOf(input), io, target);
  const output = { ...facts, verdict: { merge, code, reason, files: [...(files ?? [])] } };
  record(output);
  return output;
}
