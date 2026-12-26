/**
 * gh.run.head-minutes procedure
 *
 * The job minutes of the pull request runs of a workflow, by the fate of their head
 */

import type { ProcedureContext } from "@procedures/client";
import { headMinutes, readHeads } from "../../../head-minutes.js";
import type { GhRunHeadMinutesInput, GhRunHeadMinutesOutput } from "../../../types.js";
import { ghGraphqlData } from "../graphql.js";

/** This function reads the runs of the window with GraphQL and counts their minutes. A window with no length is an error before the first request. */
export async function ghRunHeadMinutes(input: GhRunHeadMinutesInput, ctx: ProcedureContext): Promise<GhRunHeadMinutesOutput> {
  const from = Date.parse(input.from);
  const to = Date.parse(input.to);
  if (!(to > from)) throw new Error("gh.run.head-minutes: `to` must be a time after `from`");
  // The search of GitHub and the run times are texts, so one form of the two times goes to both.
  const window = [new Date(from).toISOString(), new Date(to).toISOString()] as const;
  const { pulls, runs } = await readHeads((query) => ghGraphqlData(query, input, ctx), input.repo, input.workflow, ...window);
  const { fates, ...rest } = headMinutes(pulls, runs, from, to);
  return { ...rest, fates: { ...fates } };
}
