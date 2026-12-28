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

import { ACCESS, ID_PATTERN, joinProblems, joinTree, modelProblems, workspaceById } from "@procedures/access/workspaces";
import { ISO } from "./ids.js";
import { ownersOf, type Grant, type GrantApproval, type PendingModel, type Workspace, type WorkspaceModel } from "./types.js";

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

/** The request of a nest: the narrow join, the new full join above it, the reason and the approvals of the owners. */
export interface JoinNestRequest {
  /** The join of today with no parent, that does not read and write each side. */
  readonly child: string;
  /** The id of the new full join. */
  readonly parent: string;
  readonly title: string;
  readonly why: string;
  /** The approvals of the owners of the sides. Each approval goes into each grant of the two joins in a side of its person. */
  readonly approvals: readonly GrantApproval[];
}

/** The plan of a nest: the model after it, and each approval that it waits for. Or the problems. */
export type JoinNestPlan =
  | { readonly ok: true; readonly model: PendingModel; readonly missing: readonly { readonly from: string; readonly to: string; readonly owner: string }[] }
  | { readonly ok: false; readonly problems: readonly string[] };

/**
 * This function plans the full canonical join above a narrow join that is there already. A proposal cannot do it.
 * The narrow join is the canonical join of its sides, so the full join becomes its child. A child is not wider than its parent.
 *
 * - The narrow join keeps its grants, its members and its id. It gets only the field `parent`.
 * - The full join gets the members of the narrow join and a share of 0. It reads and writes each side.
 * - The plan writes nothing. `missing` names each owner with no approval. Do not write the model before `missing` is empty.
 */
export function planJoinNest(model: PendingModel, request: JoinNestRequest): JoinNestPlan {
  const problems: string[] = [];
  const child = workspaceById(model, request.child);
  const node = joinTree(model).find((one) => one.id === request.child);
  if (child === undefined) problems.push(`"${request.child}" is not a workspace.`);
  else if (node === undefined || node.sides.length < 2) problems.push(`"${request.child}" is not a join.`);
  else if (node.parent !== undefined) problems.push(`"${request.child}" has the parent "${node.parent}" already.`);
  else if (node.full) problems.push(`"${request.child}" reads and writes each side already, so it is the canonical join.`);
  if (!ID_PATTERN.test(request.parent)) problems.push(`the id "${request.parent}" of the workspace must be small letters, digits and "-", 1 to 40 characters.`);
  if (workspaceById(model, request.parent) !== undefined) problems.push(`"${request.parent}" is a workspace already. Give a new id.`);
  if (model.removed?.includes(request.parent)) problems.push(`"${request.parent}" is the id of a removed workspace. Give a new id.`);
  if (request.title.trim() === "") problems.push("give the workspace a title.");
  if (request.why.trim() === "") problems.push("tell why in one line.");
  if (problems.length > 0 || child === undefined || node === undefined) return { ok: false, problems };

  const owners = new Set(node.sides.flatMap((side) => ownersOf(model, side)));
  for (const { person, at } of request.approvals) {
    if (!owners.has(person)) problems.push(`"${person}" is not an owner of a side, so the approval does not count.`);
    if (!ISO.test(at)) problems.push(`the approval of "${person}" needs "at" as an ISO time in UTC.`);
  }
  const approved = <T extends Pick<Grant, "to" | "approvals">>(grant: T): T => {
    const old = grant.approvals ?? [];
    const added = ownersOf(model, grant.to).flatMap((owner) => (old.some((one) => one.person === owner) ? [] : request.approvals.filter((one) => one.person === owner).slice(0, 1)));
    return added.length === 0 ? grant : { ...grant, approvals: [...old, ...added] };
  };
  const full: Workspace = { id: request.parent, title: request.title, members: child.members, budget: { share: 0 } };
  const after: PendingModel = {
    ...model,
    workspaces: model.workspaces.flatMap((one) => (one.id === child.id ? [full, { ...one, parent: full.id }] : [one])),
    grants: [
      ...model.grants.map((grant) => (grant.from === child.id ? approved(grant) : grant)),
      ...node.sides.map((to) => approved<Grant>({ from: full.id, to, access: ACCESS, why: request.why })),
    ],
  };
  problems.push(...[...modelProblems(after), ...pendingJoinProblems(after)].map((problem) => `after the change: ${problem}`));
  if (problems.length > 0) return { ok: false, problems };
  const missing = after.grants
    .filter((grant) => grant.from === full.id || grant.from === child.id)
    .flatMap(({ from, to, approvals }) => ownersOf(model, to).filter((owner) => !(approvals ?? []).some((one) => one.person === owner)).map((owner) => ({ from, to, owner })));
  return { ok: true, model: after, missing };
}
