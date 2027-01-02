/**
 * gh.pr.checks procedure
 *
 * The checks of a pull request. gh ends with 8 while a check is pending and with 1 when a check is red. It prints the checks in the two cases.
 */

import type { ProcedureContext } from "@procedures/client";
import type { GhPrChecksInput, GhPrChecksOutput } from "../../../types.js";
import { parseJsonDocument } from "@procedures/shell/cli";
import { CHECKS_PENDING, GhError, ghArg, repoArgs, runGhAnswer } from "../shared.js";

/** This function gives the checks of an output, or `undefined` for an output that is no list. */
function checksOf(stdout: string): Array<Record<string, unknown>> | undefined {
  const items = parseJsonDocument(stdout);
  return Array.isArray(items) ? items : undefined;
}

/**
 * This function gives the checks of a pull request, also when one of them is pending or red. The field `bucket` of a check tells its state.
 * A gh that fails and prints no list is an error.
 */
export async function ghPrChecks(input: GhPrChecksInput, ctx: ProcedureContext): Promise<GhPrChecksOutput> {
  const args = ["pr", "checks", ghArg("pr", input.pr), "--json", "name,state,bucket,link,workflow", ...repoArgs(input)];
  const items = checksOf(await runGhAnswer(args, input, ctx, (stdout, code) => (code === CHECKS_PENDING || code === 1) && (checksOf(stdout) ?? []).length > 0));
  if (items === undefined) throw new GhError("gh pr checks gave no JSON list", 1, "");
  return { items };
}
