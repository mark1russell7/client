/**
 * gh.run.list procedure
 *
 * The workflow runs of a repository
 */

import type { ProcedureContext } from "@procedures/client";
import type { GhRunItem, GhRunListInput, GhRunListOutput } from "../../../types.js";
import { ghArg, ghList, repoArgs } from "../shared.js";

const FIELDS = "databaseId,workflowName,displayTitle,headBranch,headSha,event,status,conclusion,url,createdAt,updatedAt";

/**
 * The workflow runs of a repository
 */
export async function ghRunList(input: GhRunListInput, ctx: ProcedureContext): Promise<GhRunListOutput> {
  const args = ["run", "list", "--json", FIELDS, ...repoArgs(input)];
  if (input.workflow !== undefined) args.push("--workflow", ghArg("workflow", input.workflow));
  if (input.branch !== undefined) args.push("--branch", ghArg("branch", input.branch));
  if (input.status !== undefined) args.push("--status", ghArg("status", input.status));
  return ghList<GhRunItem>(args, input, ctx, 20);
}
