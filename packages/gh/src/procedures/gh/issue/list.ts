/**
 * gh.issue.list procedure
 *
 * The issues of a repository
 */

import type { ProcedureContext } from "@procedures/client";
import type { GhIssueListInput, GhIssueListOutput } from "../../../types.js";
import { ghArg, ghList, repoArgs } from "../shared.js";

const FIELDS = "number,title,state,url,author,labels,assignees,createdAt,updatedAt";

/**
 * The issues of a repository
 */
export async function ghIssueList(input: GhIssueListInput, ctx: ProcedureContext): Promise<GhIssueListOutput> {
  const args = ["issue", "list", "--json", FIELDS, "--state", input.state ?? "open", ...repoArgs(input)];
  if (input.label !== undefined) args.push("--label", ghArg("label", input.label));
  if (input.author !== undefined) args.push("--author", ghArg("author", input.author));
  return ghList(args, input, ctx);
}
