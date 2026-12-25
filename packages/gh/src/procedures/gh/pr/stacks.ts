/**
 * gh.pr.stacks procedure
 *
 * The open pull requests of a repository as stacks: each one with its depth and its parent
 */

import type { ProcedureContext } from "@procedures/client";
import { openPrListArgs, parseOpenPrs, stackTrees, type StackNode, type StackRow } from "../../../stack.js";
import type { GhPrStackItem, GhPrStacksInput, GhPrStacksOutput } from "../../../types.js";
import { GhError, ghArg, runGh } from "../shared.js";
import type { GhCommonInput } from "../../../types.js";

/** This function reads the open pull requests with one call of gh. A list that gh can have cut is an error, not a shorter list. */
export async function readOpenPrs(name: string, input: GhCommonInput, ctx: ProcedureContext): Promise<readonly StackRow[]> {
  const read = parseOpenPrs(await runGh(openPrListArgs(input.repo === undefined ? undefined : ghArg("repo", input.repo)), input, ctx));
  if ("problem" in read) throw new GhError(`${name}: ${read.problem}`, 1, "");
  return read.rows;
}

/** This function gives each open pull request with its place in its stack, a parent before its children. */
export async function ghPrStacks(input: GhPrStacksInput, ctx: ProcedureContext): Promise<GhPrStacksOutput> {
  const items: GhPrStackItem[] = [];
  const walk = ({ row, children }: StackNode, depth: number, parent?: number): void => {
    items.push({ pr: row.number, branch: row.headRefName, base: row.baseRefName, title: row.title, draft: row.isDraft, depth, ...(parent === undefined ? {} : { parent }) });
    for (const child of children) walk(child, depth + 1, row.number);
  };
  for (const tree of stackTrees(await readOpenPrs("gh pr stacks", input, ctx))) walk(tree, 1);
  return { items, deepest: items.reduce((most, item) => Math.max(most, item.depth), 0) };
}
