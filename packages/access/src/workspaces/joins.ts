/**
 * The join tree of workspaces: joins, their sides, the canonical join of each set of sides, and sub-workspaces.
 *
 * - A join is an ordinary workspace whose grants reach two or more other workspaces: its sides.
 * - The scope of a workspace is its grants. The read set is each side that a grant lets it read.
 *   The write set is each side that a grant lets it write.
 * - A workspace can have a parent. A child is a sub-workspace that organizes the work of its parent, for example a directional join
 *   that reads one side and writes the other.
 * - The parent gives no right. A child reaches another workspace only through its own grants, and `joinProblems` keeps each of them
 *   inside the scope of the parent. The parent itself is in the scope of the parent, because a workspace reads and writes itself.
 * - The canonical join of a set of sides is the top-level join of that set: a join with no parent. Each set of sides has one.
 *   A second top-level join of the same sides is a problem: it becomes a child of the canonical join.
 * - A full join reads and writes each of its sides. A canonical join that is not full is a note, not a problem, so a model of today stays valid.
 *
 * The functions are pure. They name no app, no person and no workspace.
 */

import type { GrantAccess, WorkspaceModel } from "./model.js";

/** The scope of a workspace through its grants: the other workspaces that it reads and writes, in the order of the grants. */
export interface JoinScope {
  readonly read: readonly string[];
  readonly write: readonly string[];
}

/** One node of the join tree: a join, a workspace with a parent, or a workspace with children. */
export interface JoinNode {
  readonly id: string;
  /** The parent of the node, when the workspace names one. */
  readonly parent?: string | undefined;
  /** The children of the node, in the order of the model. */
  readonly children: readonly string[];
  /** The sides: each workspace that a grant of the node reaches, sorted. */
  readonly sides: readonly string[];
  readonly read: readonly string[];
  readonly write: readonly string[];
  /** True: the node is a join (two or more sides) with no parent, and the first such join of its sides. */
  readonly canonical: boolean;
  /** True: the node reads and writes each of its sides. */
  readonly full: boolean;
}

const grantIndex = new WeakMap<WorkspaceModel, ReadonlyMap<string, ReadonlyMap<string, readonly GrantAccess[]>>>();

/** This function gives the access of each grant of each workspace, once for each model. The first grant of a pair wins, as in the policy. */
function grantsOf(model: WorkspaceModel): ReadonlyMap<string, ReadonlyMap<string, readonly GrantAccess[]>> {
  let index = grantIndex.get(model);
  if (index !== undefined) return index;
  const from = new Map<string, Map<string, readonly GrantAccess[]>>();
  for (const grant of model.grants) {
    if (grant.from === grant.to) continue;
    const targets = from.get(grant.from) ?? new Map<string, readonly GrantAccess[]>();
    from.set(grant.from, targets);
    if (!targets.has(grant.to)) targets.set(grant.to, grant.access);
  }
  index = from;
  grantIndex.set(model, index);
  return index;
}

/** This function gives the read set and the write set of a workspace: the other workspaces that its grants let it read and write. */
export function joinScope(model: WorkspaceModel, id: string): JoinScope {
  const targets = [...(grantsOf(model).get(id) ?? new Map<string, readonly GrantAccess[]>())];
  return {
    read: targets.filter(([, access]) => access.includes("read")).map(([to]) => to),
    write: targets.filter(([, access]) => access.includes("write")).map(([to]) => to),
  };
}

/** This function gives the sides of a workspace: each workspace that one of its grants reaches, sorted. */
export function joinSides(model: WorkspaceModel, id: string): readonly string[] {
  return [...(grantsOf(model).get(id)?.keys() ?? [])].sort();
}

/** This function tells if a workspace is a join: its grants reach two or more other workspaces. */
export function isJoin(model: WorkspaceModel, id: string): boolean {
  return joinSides(model, id).length >= 2;
}

/** This function tells if a workspace reaches `target` with `access`: the target is the workspace itself, or a grant gives the access. */
function reaches(model: WorkspaceModel, id: string, access: GrantAccess, target: string): boolean {
  return target === id || (grantsOf(model).get(id)?.get(target)?.includes(access) ?? false);
}

/** The key of a set of sides. */
function sidesKey(sides: readonly string[]): string {
  return sides.join("\u0000");
}

/**
 * This function gives the canonical join of each set of sides, in the order of the model.
 * It is the first full top-level join of the set, else the first top-level join. The key of the map is the sorted sides, joined by a NUL character.
 */
function canonicalJoins(model: WorkspaceModel): ReadonlyMap<string, string> {
  const groups = new Map<string, string[]>();
  for (const workspace of model.workspaces) {
    if (workspace.parent !== undefined || !isJoin(model, workspace.id)) continue;
    const key = sidesKey(joinSides(model, workspace.id));
    const group = groups.get(key) ?? [];
    groups.set(key, group);
    if (!group.includes(workspace.id)) group.push(workspace.id);
  }
  const canonical = new Map<string, string>();
  for (const [key, group] of groups) canonical.set(key, group.find((id) => isFull(model, id)) ?? (group[0] as string));
  return canonical;
}

/** This function tells if a workspace reads and writes each of its sides. */
function isFull(model: WorkspaceModel, id: string): boolean {
  const { read, write } = joinScope(model, id);
  const sides = joinSides(model, id);
  return sides.length > 0 && sides.every((side) => read.includes(side) && write.includes(side));
}

/** This function gives the nodes of the join tree, in the order of the model: each join, each workspace with a parent and each parent. */
export function joinTree(model: WorkspaceModel): readonly JoinNode[] {
  const children = new Map<string, string[]>();
  for (const workspace of model.workspaces) {
    if (workspace.parent === undefined) continue;
    const list = children.get(workspace.parent) ?? [];
    children.set(workspace.parent, list);
    if (!list.includes(workspace.id)) list.push(workspace.id);
  }
  const canonical = canonicalJoins(model);
  const seen = new Set<string>();
  const nodes: JoinNode[] = [];
  for (const workspace of model.workspaces) {
    const { id, parent } = workspace;
    if (seen.has(id)) continue;
    seen.add(id);
    const join = isJoin(model, id);
    if (!join && parent === undefined && !children.has(id)) continue;
    const sides = joinSides(model, id);
    nodes.push({
      id,
      ...(parent === undefined ? {} : { parent }),
      children: children.get(id) ?? [],
      sides,
      ...joinScope(model, id),
      canonical: join && parent === undefined && canonical.get(sidesKey(sides)) === id,
      full: isFull(model, id),
    });
  }
  return nodes;
}

/** The workspaces whose parents have no end: `ring` has each workspace in a loop, and `stuck` has each one whose parents go into a loop. */
interface ParentLoops {
  readonly ring: ReadonlySet<string>;
  readonly stuck: ReadonlySet<string>;
}

/** This function finds the loops of the parents. It walks over each workspace one time. */
function parentLoops(parentOf: ReadonlyMap<string, string>): ParentLoops {
  const ring = new Set<string>();
  const stuck = new Set<string>();
  const done = new Set<string>();
  for (const start of parentOf.keys()) {
    const path = new Set<string>();
    let next: string | undefined = start;
    while (next !== undefined && !done.has(next) && !path.has(next)) {
      path.add(next);
      next = parentOf.get(next);
    }
    for (let at = next; at !== undefined && path.has(at) && !ring.has(at); at = parentOf.get(at)) ring.add(at);
    const caught = next !== undefined && (ring.has(next) || stuck.has(next));
    for (const id of path) {
      done.add(id);
      if (caught && !ring.has(id)) stuck.add(id);
    }
  }
  return { ring, stuck };
}

/** This function gives each second top-level join of a set of sides, with the canonical join of the set, in the order of the model. */
export function secondJoins(model: WorkspaceModel): ReadonlyMap<string, string> {
  const canonical = canonicalJoins(model);
  const second = new Map<string, string>();
  for (const workspace of model.workspaces) {
    if (workspace.parent !== undefined || !isJoin(model, workspace.id)) continue;
    const first = canonical.get(sidesKey(joinSides(model, workspace.id)));
    if (first !== undefined && first !== workspace.id) second.set(workspace.id, first);
  }
  return second;
}

/** This function tells if each access of the grants of `child` is in the scope of `parent`. */
function inScope(model: WorkspaceModel, child: string, parent: string): boolean {
  return [...(grantsOf(model).get(child) ?? [])].every(([to, access]) => access.every((item) => reaches(model, parent, item, to)));
}

/**
 * This function nests one join when another top-level join has the same sides, for example after the removal of a grant.
 * The join goes under the other one when the other one reaches as much, else the other one goes under it.
 * When no one of the two reaches as much as the other one, the model stays as it is.
 */
export function nestJoin(model: WorkspaceModel, id: string): WorkspaceModel {
  const pair = [...secondJoins(model)].find((item) => item.includes(id));
  if (pair === undefined) return model;
  const other = pair[0] === id ? pair[1] : pair[0];
  const [child, parent] = inScope(model, id, other) ? [id, other] : [other, id];
  if (!inScope(model, child, parent)) return model;
  return { ...model, workspaces: model.workspaces.map((workspace) => (workspace.id === child ? { ...workspace, parent } : workspace)) };
}

/**
 * This function gives each problem of the join tree, one line each, with the fix in the line. `modelProblems` adds them.
 * - A parent must be another workspace of the model, and the parents must not make a loop.
 * - Each grant of a child stays inside the scope of its parent.
 * - Each set of sides has one top-level join: a second one gets the canonical join as its parent.
 */
export function joinProblems(model: WorkspaceModel): string[] {
  const problems: string[] = [];
  const ids = new Set(model.workspaces.map((workspace) => workspace.id));
  const parentOf = new Map<string, string>();
  for (const workspace of model.workspaces) if (workspace.parent !== undefined && !parentOf.has(workspace.id)) parentOf.set(workspace.id, workspace.parent);
  const { ring, stuck } = parentLoops(parentOf);
  const told = new Set<string>();
  for (const [id, parent] of parentOf) {
    const name = `workspace "${id}"`;
    if (parent === id) {
      problems.push(`${name}: a workspace cannot be its own parent. Remove the parent.`);
      continue;
    }
    if (!ids.has(parent)) {
      problems.push(`${name}: the parent "${parent}" is not a workspace. Add the workspace or remove the parent.`);
      continue;
    }
    if (stuck.has(id) || told.has(id)) continue;
    if (ring.has(id)) {
      const path = [id];
      for (let next = parent; next !== id; next = parentOf.get(next) as string) path.push(next);
      for (const one of path) told.add(one);
      problems.push(`${name}: the parents make a loop (${[...path, id].join(" > ")}). Remove one parent.`);
      continue;
    }
    for (const [to, access] of grantsOf(model).get(id) ?? []) {
      const wider = access.filter((item) => !reaches(model, parent, item, to));
      if (wider.length > 0) {
        problems.push(`${name}: its grant in "${to}" gives ${wider.join(" and ")}, but its parent "${parent}" does not. A child reaches only what its parent reaches: remove the access, or give it to the parent first.`);
      }
    }
  }
  for (const [id, first] of secondJoins(model)) {
    problems.push(`workspace "${id}": it is a second join of ${joinSides(model, id).join(", ")}. Each set of sides has one canonical join, "${first}": give "${id}" the parent "${first}".`);
  }
  return problems;
}

/**
 * This function gives the notes of the join tree: each canonical join that does not read and write each of its sides.
 * A note is not a problem. It tells how to make the canonical join full and nest a narrow join under it.
 */
export function joinNotes(model: WorkspaceModel): string[] {
  return joinTree(model)
    .filter((node) => node.canonical && !node.full)
    .map((node) => {
      const narrow = node.sides.filter((side) => !node.read.includes(side) || !node.write.includes(side));
      return `workspace "${node.id}": the canonical join of ${node.sides.join(", ")} does not read and write ${narrow.join(", ")}. A canonical join reads and writes each side: give it the full grants, or make a full join and make it the parent of "${node.id}".`;
    });
}
