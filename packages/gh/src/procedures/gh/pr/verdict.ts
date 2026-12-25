/**
 * gh.pr.verdict procedure
 *
 * The verdict of the newest checks of the head of a pull request
 */

import type { ProcedureContext } from "@procedures/client";
import { z } from "zod";
import { checkVerdict } from "../../../checks.js";
import type { GhPrVerdictInput, GhPrVerdictOutput } from "../../../types.js";
import { ghArg, ghJson, repoArgs } from "../shared.js";

const PULL = z.object({ number: z.number(), headRefOid: z.string(), statusCheckRollup: z.unknown() });

/**
 * This function reads the checks of a pull request with one call of gh and gives their verdict. A cancelled run that a later run of
 * the same workflow replaced does not count.
 */
export async function ghPrVerdict(input: GhPrVerdictInput, ctx: ProcedureContext): Promise<GhPrVerdictOutput> {
  const args = ["pr", "view", ghArg("pr", input.pr), "--json", "number,headRefOid,statusCheckRollup", ...repoArgs(input)];
  const pull = PULL.parse(await ghJson<unknown>(args, input, ctx));
  const { failed, pending, ...verdict } = checkVerdict(pull.statusCheckRollup);
  return { pr: pull.number, head: pull.headRefOid, ...verdict, failed: [...failed], pending: [...pending] };
}
