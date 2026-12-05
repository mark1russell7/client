/**
 * The workspace model as a policy of the engine: each workspace is a scope with an access list.
 *
 * - The scope of the workspace `w` is `workspace:w`.
 * - A member is the principal `user:<person>`. An owner gets `admin`, a member gets `read` and `write`, and a reader gets `read`.
 * - A grant is the principal `workspace:<from>` with the access of the grant. A workspace reads and writes itself.
 * - Only an automation that runs as a workspace matches a principal `workspace:<id>`. Thus a grant gives a person no right.
 * - No subject has each right: the policy has no superuser. An agent with no user gets only what a list gives it.
 * - Default deny. A scope with no list gives no right, and the lists name only the people and the workspaces of the model.
 * - In this rights model, `write` does not give `read`. Thus a grant can give `write` only, as the model permits.
 */

import { Access, type AccessEntry, type AccessList, type AccessLists, type AccessPolicy, type AccessSubject, type Right, type RightsModel } from "../access.js";
import { ACCESS, workspaceById, type MemberRole, type WorkspaceModel } from "./model.js";

/** The prefix of the scope of a workspace, and of the principal of an automation that runs as a workspace. */
export const WORKSPACE_PREFIX = "workspace:";

/** This function gives the scope of the workspace `id`. */
export function workspaceScope(id: string): string {
  return `${WORKSPACE_PREFIX}${id}`;
}

/**
 * The rights of workspaces: `admin` gives `share`, `write` and `read`.
 * - Unlike the default model, `write` gives no `read`, because a grant can give `write` only.
 * - `share` gives no other right. Thus a later meaning of `share` cannot widen a read or a write.
 */
export const WORKSPACE_RIGHTS: RightsModel = Object.freeze({
  all: Object.freeze(["read", "write", "share", "admin"]),
  implies: Object.freeze({ admin: Object.freeze(["share", "write", "read"]) }),
});

/** The rights of each role of a member. */
export const ROLE_RIGHTS: Readonly<Record<MemberRole, readonly Right[]>> = Object.freeze({
  owner: Object.freeze(["admin"]),
  member: Object.freeze(["read", "write"]),
  reader: Object.freeze(["read"]),
});

/** A subject of the engine that can act as a workspace. Only `workspaceSubject` sets `workspace`. `subjectOf` does not set it. */
export interface WorkspaceSubject extends AccessSubject {
  readonly workspace?: string | undefined;
}

/** This function gives the subject of a person of the model. No person gives the anonymous subject, which reads nothing. */
export function personSubject(person: string | undefined): AccessSubject {
  return person === undefined ? {} : { user: person };
}

/** This function gives the subject of an automation that runs as the workspace `id`: an agent with no user. */
export function workspaceSubject(id: string): WorkspaceSubject {
  return { agent: true, workspace: id };
}

/**
 * The policy of workspaces. A principal `workspace:<id>` names only an agent with no user that runs as `id`.
 * The superuser is none, so an agent with no user gets no right that a list does not give.
 */
export const WORKSPACE_POLICY: AccessPolicy = Object.freeze({
  rights: WORKSPACE_RIGHTS,
  names: (principal: string, subject: AccessSubject): boolean | undefined => {
    if (!principal.startsWith(WORKSPACE_PREFIX)) return undefined;
    const runsAs = (subject as WorkspaceSubject).workspace;
    return subject.agent === true && !subject.user && typeof runsAs === "string" && principal === workspaceScope(runsAs);
  },
  superuser: (): boolean => false,
  fallback: (): Right[] => [],
});

/** The engine of the workspace policy. */
export const workspaceAccess: Access = new Access(WORKSPACE_POLICY);

const listIndex = new WeakMap<WorkspaceModel, AccessLists>();

/**
 * This function gives the access list of each workspace of a model, once for each model.
 * - The first membership of a person in a workspace wins, and the first grant of a pair wins.
 * - A grant from or to a workspace that is not in the model gives no entry.
 * - A grant keeps only the access kinds of the model (`read` and `write`).
 */
export function workspaceLists(model: WorkspaceModel): AccessLists {
  const known = listIndex.get(model);
  if (known !== undefined) return known;
  const roles = new Map<string, Map<string, MemberRole>>();
  for (const workspace of model.workspaces) {
    const members = roles.get(workspace.id) ?? new Map<string, MemberRole>();
    roles.set(workspace.id, members);
    for (const member of workspace.members) if (!members.has(member.person)) members.set(member.person, member.role);
  }
  const grants = new Map<string, Map<string, readonly Right[]>>();
  for (const grant of model.grants) {
    if (grant.from === grant.to || workspaceById(model, grant.from) === undefined || workspaceById(model, grant.to) === undefined) continue;
    const into = grants.get(grant.to) ?? new Map<string, readonly Right[]>();
    grants.set(grant.to, into);
    if (!into.has(grant.from)) into.set(grant.from, grant.access.filter((access) => (ACCESS as readonly string[]).includes(access)));
  }
  const lists = new Map<string, AccessList>();
  for (const [id, members] of roles) {
    const access: AccessEntry[] = [{ principal: workspaceScope(id), rights: ["read", "write"] }];
    for (const [person, role] of members) {
      const rights = Object.hasOwn(ROLE_RIGHTS, role) ? ROLE_RIGHTS[role] : [];
      access.push({ principal: `user:${person}`, rights });
    }
    for (const [from, rights] of grants.get(id) ?? []) access.push({ principal: workspaceScope(from), rights });
    lists.set(workspaceScope(id), { access });
  }
  listIndex.set(model, lists);
  return lists;
}

/** This function tells if the subject has the right in the workspace `id` under the model. */
export function canIn(model: WorkspaceModel, right: Right, id: string, subject: AccessSubject): boolean {
  return workspaceAccess.can(right, workspaceScope(id), subject, workspaceLists(model));
}
