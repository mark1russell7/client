/**
 * The roles of a member as data: a role is a name for a set of rights, in one workspace or in each workspace.
 *
 * - The built-in roles are `owner`, `member` and `reader` (`DEFAULT_ROLES`). Each model has them, and a model cannot change them.
 * - A model adds its own roles in `memberRoles`. A role gives its `rights`, and the rights of each role of `includes`.
 * - A role with `workspaces` applies only in those workspaces. In each other workspace it gives no right.
 *   The same applies to a role that another role includes. Thus an inclusion gives a right only where the included role applies.
 * - Default deny. An unknown role, a role that does not apply and an unknown right give no right. A loop of inclusions adds no right.
 * - Only the role `owner` makes an owner. A custom role with the right `admin` gives each right, but each workspace still needs an owner.
 *
 * The functions are pure. They name no app, no person and no workspace.
 */

import { stronglyConnectedComponents } from "@mark1russell7/collections/graph";
import { Access, type Right, type RightsModel } from "../access.js";
import { ID_PATTERN } from "./ids.js";
import type { WorkspaceModel } from "./model.js";

/** The names of the built-in roles. An owner and a member read and write. A reader only reads. */
export const MEMBER_ROLES: readonly ["owner", "member", "reader"] = ["owner", "member", "reader"];
/** One built-in role. */
export type BuiltInRole = (typeof MEMBER_ROLES)[number];
/** The role of a member: a built-in role, or the id of a role of the model. */
export type MemberRole = BuiltInRole | (string & {});

/**
 * The rights of workspaces: `admin` gives `share`, `write` and `read`.
 * - Unlike the default model, `write` gives no `read`, because a grant can give `write` only.
 * - `share` gives no other right. Thus a later meaning of `share` cannot widen a read or a write.
 */
export const WORKSPACE_RIGHTS: RightsModel = Object.freeze({
  all: Object.freeze(["read", "write", "share", "admin"]),
  implies: Object.freeze({ admin: Object.freeze(["share", "write", "read"]) }),
});

/** The rights of each built-in role. */
export const ROLE_RIGHTS: Readonly<Record<BuiltInRole, readonly Right[]>> = Object.freeze({
  owner: Object.freeze(["admin"]),
  member: Object.freeze(["read", "write"]),
  reader: Object.freeze(["read"]),
});

/** One role: a name for a set of rights. */
export interface Role {
  readonly id: string;
  readonly title: string;
  readonly rights: readonly Right[];
  /** The ids of other roles whose rights this role also gives. */
  readonly includes?: readonly string[] | undefined;
  /** The workspaces where the role applies. Absent: each workspace. */
  readonly workspaces?: readonly string[] | undefined;
}

/** The built-in roles as data. Each model has them, before its own roles. */
export const DEFAULT_ROLES: readonly Role[] = Object.freeze([
  Object.freeze({ id: "owner", title: "Owner", rights: ROLE_RIGHTS.owner }),
  Object.freeze({ id: "member", title: "Member", rights: ROLE_RIGHTS.member }),
  Object.freeze({ id: "reader", title: "Reader", rights: ROLE_RIGHTS.reader }),
]);

const roleIndex = new WeakMap<WorkspaceModel, ReadonlyMap<string, Role>>();

/** This function gives the roles of a model by id, once for each model: the built-in roles, then its own roles. The first role of an id wins. */
export function rolesOf(model: WorkspaceModel): ReadonlyMap<string, Role> {
  const known = roleIndex.get(model);
  if (known !== undefined) return known;
  const index = new Map<string, Role>();
  for (const role of [...DEFAULT_ROLES, ...(model.memberRoles ?? [])]) if (!index.has(role.id)) index.set(role.id, role);
  roleIndex.set(model, index);
  return index;
}

/** This function tells if a role applies in the workspace `workspace`. */
export function roleApplies(role: Role, workspace: string): boolean {
  return role.workspaces === undefined || role.workspaces.includes(workspace);
}

/**
 * This function gives the rights that the role `id` names in the workspace `workspace`, sorted as in `WORKSPACE_RIGHTS`.
 * It does not add the rights that another right implies: the engine does that.
 */
export function roleRights(model: WorkspaceModel, id: string, workspace: string): readonly Right[] {
  const roles = rolesOf(model);
  const rights = new Set<Right>();
  const seen = new Set<string>();
  const open = [id];
  for (let next = open.pop(); next !== undefined; next = open.pop()) {
    if (seen.has(next)) continue;
    seen.add(next);
    const role = roles.get(next);
    if (role === undefined || !roleApplies(role, workspace)) continue;
    for (const right of role.rights) rights.add(right);
    open.push(...(role.includes ?? []));
  }
  return WORKSPACE_RIGHTS.all.filter((right) => rights.has(right));
}

const implications = new Access({ rights: WORKSPACE_RIGHTS });

/** This function tells if the role `id` gives the right `right` in the workspace `workspace`, with the rights that another right implies. */
export function roleGives(model: WorkspaceModel, id: string, workspace: string, right: Right): boolean {
  return implications.implied(roleRights(model, id, workspace)).has(right);
}

/** This function gives each value that is there more than one time, once, in the order of the second place. */
function twice(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const value of values) {
    if (seen.has(value)) repeated.add(value);
    seen.add(value);
  }
  return [...repeated];
}

/**
 * This function gives each problem of the roles of a model, one line each, with the fix in the line. `modelProblems` adds them.
 * - The id of a role is new: it is not a built-in role and not the id of another role.
 * - Each right is a right of `WORKSPACE_RIGHTS`, each included role is a role, and each workspace is a workspace of the model.
 * - A role gives at least one right or includes a role. The inclusions make no loop.
 * - A role applies only where each included role applies. Thus the rights of a role are the same in each of its workspaces.
 */
export function roleProblems(model: WorkspaceModel): string[] {
  const problems: string[] = [];
  const custom = model.memberRoles ?? [];
  const roles = rolesOf(model);
  const workspaces = new Set(model.workspaces.map((workspace) => workspace.id));
  const placesOf = (role: Role): ReadonlySet<string> => (role.workspaces === undefined ? workspaces : new Set(role.workspaces));
  const seen = new Set<string>();
  for (const role of custom) {
    const name = `role "${role.id}"`;
    if (!ID_PATTERN.test(role.id)) problems.push(`${name}: the id must be small letters, digits and "-", 1 to 40 characters.`);
    if ((MEMBER_ROLES as readonly string[]).includes(role.id)) problems.push(`${name}: the role is built in, and a model cannot change it. Give your role another id.`);
    else if (seen.has(role.id)) problems.push(`${name}: the id is used two times. Give each role one record.`);
    seen.add(role.id);
    if (role.title.trim() === "") problems.push(`${name}: give the role a title.`);
    const includes = role.includes ?? [];
    if (role.rights.length === 0 && includes.length === 0) problems.push(`${name}: give at least one right (${WORKSPACE_RIGHTS.all.join(", ")}), or include a role.`);
    for (const right of role.rights) if (!WORKSPACE_RIGHTS.all.includes(right)) problems.push(`${name}: the right "${right}" is not ${WORKSPACE_RIGHTS.all.join(", ")}.`);
    for (const right of twice(role.rights)) problems.push(`${name}: the right "${right}" is there two times.`);
    for (const id of twice(includes)) problems.push(`${name}: it includes "${id}" two times.`);
    if (role.workspaces?.length === 0) problems.push(`${name}: it applies in no workspace. Name a workspace, or remove "workspaces" to apply it in each one.`);
    for (const id of role.workspaces ?? []) if (!workspaces.has(id)) problems.push(`${name}: "${id}" is not a workspace.`);
    for (const id of twice(role.workspaces ?? [])) problems.push(`${name}: the workspace "${id}" is there two times.`);
    const own = placesOf(role);
    const places = [...workspaces].filter((id) => own.has(id));
    for (const id of new Set(includes)) {
      const part = roles.get(id);
      if (part === undefined) {
        problems.push(`${name}: the included role "${id}" is not a role. Add the role, or remove the inclusion.`);
        continue;
      }
      const reached = placesOf(part);
      const missing = places.filter((place) => !reached.has(place));
      if (missing.length > 0) problems.push(`${name}: the included role "${id}" does not apply in ${missing.join(", ")}. Apply "${id}" there, or name fewer workspaces in "${role.id}".`);
    }
  }
  const includesOf = (id: string): string[] => (roles.get(id)?.includes ?? []).filter((part) => roles.has(part));
  for (const component of stronglyConnectedComponents([...roles.keys()], includesOf)) {
    const first = component[0];
    if (first === undefined || (component.length === 1 && !includesOf(first).includes(first))) continue;
    problems.push(`The roles ${[...component].sort().join(", ")} include each other in a loop. Remove one inclusion.`);
  }
  return problems;
}
