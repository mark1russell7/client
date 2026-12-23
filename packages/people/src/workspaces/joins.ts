/**
 * The join tree of the workspaces: the canonical join of each set of sides, sub-workspaces, and directional joins.
 *
 * - A join is an ordinary workspace whose grants reach two or more sides. Its read set and its write set come from its grants (`joinScope`).
 *   Thus the sets cannot differ from the rights.
 * - The canonical join of a pair is its one join with no parent. It reads and writes both sides.
 * - A child has a `parent`, and its scope is not wider than the scope of the parent at any time. The parent gives the child no right.
 * - A directional join is a child that reads one side and writes the other one.
 *
 * The rules live in the one engine of access: the add-on that this file imports. This file adds only the pending grants.
 * The engine reads `grants` alone. Thus a check with the pending grants refuses a wide child before an owner approves its grant.
 */

import { joinProblems, joinTree } from "@procedures/access/workspaces";
import type { PendingModel, WorkspaceModel } from "./types.js";

export { joinScope, joinTree } from "@procedures/access/workspaces";
export type { JoinNode, JoinScope } from "@procedures/access/workspaces";

/** This function gives the model as it is after the approval of each pending grant. Use it only for a check of the tree, not for a decision of access. */
export function withPending(model: PendingModel): WorkspaceModel {
  const pending = model.pending ?? [];
  return pending.length === 0 ? model : { ...model, grants: [...model.grants, ...pending.map(({ from, to, access }) => ({ from, to, access }))] };
}

/** This function gives the id of the canonical join of a set of sides, in each order of the sides, or undefined. A join whose grants wait counts. */
export function canonicalJoinOf(model: PendingModel, sides: readonly string[]): string | undefined {
  const wanted = new Set(sides);
  return joinTree(withPending(model)).find((node) => node.canonical && node.sides.length === wanted.size && node.sides.every((side) => wanted.has(side)))?.id;
}

/**
 * This function gives each problem of the join tree that comes from a pending grant, one line each. A problem is a child that is wider
 * than its parent, or a second join of the same sides with no parent. `modelProblems` gives the problems of the grants that are approved.
 */
export function pendingJoinProblems(model: PendingModel): string[] {
  const now = new Set(joinProblems(model));
  return joinProblems(withPending(model)).filter((problem) => !now.has(problem));
}
