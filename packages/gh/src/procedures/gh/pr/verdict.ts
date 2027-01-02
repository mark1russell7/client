/**
 * gh.pr.verdict procedure
 *
 * The verdict of the newest checks of the head of a pull request
 */

import { logs, metrics, SeverityNumber } from "@opentelemetry/api";
import type { ProcedureContext } from "@procedures/client";
import { z } from "zod";
import { checkVerdict, type CheckVerdict } from "../../../checks.js";
import type { GhPrVerdictInput, GhPrVerdictOutput } from "../../../types.js";
import { ghArg, ghJson, repoArgs } from "../shared.js";

const PULL = z.object({ number: z.number(), headRefOid: z.string(), statusCheckRollup: z.unknown(), mergeStateStatus: z.string().optional() });

/** The name of the metric: the count of the verdicts by their word. */
export const VERDICT_METRIC = "gh.pr.verdicts";

/**
 * This function writes one record and counts one point for a verdict. The record has the counts behind the verdict and the merge state of GitHub, so
 * a person can later find why a gate took it. A verdict with an entry that the reader cannot read is a WARN.
 */
function record(pr: number, found: CheckVerdict, mergeState: string | undefined): void {
  metrics.getMeter("@procedures/gh").createCounter(VERDICT_METRIC, { unit: "{verdict}", description: "The verdicts of the checks of a pull request." }).add(1, { "gh.verdict": found.verdict });
  const weak = found.unread > 0;
  logs.getLogger("@procedures/gh").emit({
    severityNumber: weak ? SeverityNumber.WARN : SeverityNumber.INFO,
    severityText: weak ? "WARN" : "INFO",
    body: `the checks of a pull request are ${found.verdict}`,
    attributes: {
      "gh.pr": pr,
      "gh.verdict": found.verdict,
      "gh.checks.failed": found.failed.length,
      "gh.checks.pending": found.pending.length,
      "gh.checks.unread": found.unread,
      "gh.checks.superseded": found.superseded,
      ...(mergeState === undefined ? {} : { "gh.merge_state": mergeState }),
    },
  });
}

/**
 * This function reads the checks of a pull request with one call of gh and gives their verdict. A cancelled run that a later run of
 * the same workflow replaced does not count.
 */
export async function ghPrVerdict(input: GhPrVerdictInput, ctx: ProcedureContext): Promise<GhPrVerdictOutput> {
  const args = ["pr", "view", ghArg("pr", input.pr), "--json", "number,headRefOid,statusCheckRollup,mergeStateStatus", ...repoArgs(input)];
  const pull = PULL.parse(await ghJson<unknown>(args, input, ctx));
  const found = checkVerdict(pull.statusCheckRollup);
  record(pull.number, found, pull.mergeStateStatus);
  const { failed, pending, ...verdict } = found;
  return { pr: pull.number, head: pull.headRefOid, ...verdict, failed: [...failed], pending: [...pending] };
}
