/**
 * gh.pr.restack procedure
 *
 * The steps that move the children of a pull request to its base. The procedure plans the steps and does none of them.
 */

import type { ProcedureContext } from "@procedures/client";
import { parentViewArgs, parseParent, retargetPlan } from "../../../stack.js";
import type { GhPrRestackInput, GhPrRestackOutput } from "../../../types.js";
import { GhError, ghArg, runGh } from "../shared.js";
import { readOpenPrs } from "./stacks.js";

/**
 * This function plans the move of each child of a pull request: the arguments of gh that change its base, and the arguments of git for
 * its rebase and its push. Before the merge of the parent, the rebase and the push are null.
 */
export async function ghPrRestack(input: GhPrRestackInput, ctx: ProcedureContext): Promise<GhPrRestackOutput> {
  const read = parseParent(await runGh(parentViewArgs(input.repo, ghArg("pr", input.pr)), input, ctx));
  if ("problem" in read) throw new GhError(`gh pr restack: ${read.problem}`, 1, "");
  const { number, state, headRefName, baseRefName, headRefOid } = read.parent;
  const steps = retargetPlan(await readOpenPrs("gh pr restack", input, ctx), read.parent, input.repo);
  return {
    parent: { pr: number, state, branch: headRefName, base: baseRefName, head: headRefOid },
    steps: steps.map((step) => ({ pr: step.number, branch: step.branch, move: [...step.move], rebase: step.rebase && [...step.rebase], push: step.push && [...step.push] })),
  };
}
