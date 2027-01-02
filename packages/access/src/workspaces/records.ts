/**
 * The scopes of single records, an add-on of the workspace policy.
 * - A record has the scope `record:<home>:<kind>:<id>`, and its parent is the scope of its home.
 *
 * - A record grant names one record (its kind and its id), the home of the record and the workspace that gets the share (`grantee`).
 * - A grant gives a right only when each owner of the home approved it. Until then it waits, and gives no right.
 * - The policy (`RECORD_POLICY`) is the workspace policy with the parent rule of a record scope. A record with no list takes the list of its home.
 * - The lists (`recordLists`) hold the list of each workspace and one list for each record with an active grant.
 * - A grant with a `view` shares only a part of its record. The lists have no right on a part, so such a grant gives no right here.
 * - A record of a home in the archive takes no write, also not through a grant.
 * - A grant gives the principal `workspace:<grantee>` its access. Each member of the grantee gets the rights of the role, cut to that access.
 * - The functions are pure. They name no app, no person and no workspace. The data comes from the caller.
 */

import { Access, type AccessEntry, type AccessList, type AccessLists, type AccessPolicy } from "../access.js";
import { ACCESS, ID_PATTERN, workspaceById, type WorkspaceModel } from "./model.js";
import { WORKSPACE_POLICY, workspaceAccess, workspaceLists, workspaceScope } from "./policy.js";
import { roleRights } from "./roles.js";

/** The kinds of a record that a grant can share. */
export const RECORD_KINDS = ["table", "workflow", "unit", "file"] as const;

/** The kind of a shared record. */
export type RecordKind = (typeof RECORD_KINDS)[number];

/** The prefix of the scope of a record. */
export const RECORD_PREFIX = "record:";

/** One record: its kind and its id in its home. */
export interface RecordRef {
  readonly kind: RecordKind;
  readonly id: string;
}

/** The approval of a record grant by one owner of its home: the id of the person and the ISO time. */
export interface RecordGrantApproval {
  readonly person: string;
  readonly at: string;
}

/** One record grant: the workspace `grantee` gets each access of `access` on one record of the workspace `home`. */
export interface RecordGrant {
  readonly record: RecordRef;
  readonly home: string;
  readonly grantee: string;
  readonly access: readonly string[];
  /** Why the share exists, in one line. */
  readonly why?: string | undefined;
  /** The person who made the grant, and the ISO time. */
  readonly by: string;
  readonly at: string;
  /** The approval of each owner of the home. The grant gives a right only when each owner approved it. */
  readonly approvals?: readonly RecordGrantApproval[] | undefined;
  /**
   * The part of the record that the grant shares, for example some columns of a table. The host reads it: this package does not.
   * A grant with a view does not open the whole record, so `recordLists` gives it no entry.
   */
  readonly view?: unknown;
}

/** A workspace model with its record grants. The functions of this file read `recordGrants`. The other checks do not read it. */
export interface RecordGrantModel extends WorkspaceModel {
  readonly recordGrants?: readonly RecordGrant[] | undefined;
}

/** The state of a record grant: `active` gives its rights, and `waiting` waits for the approval of an owner of the home. */
export type RecordGrantState = "active" | "waiting";

/** This function gives the record grants of a model, or an empty list. */
export function recordGrantsOf(model: RecordGrantModel): readonly RecordGrant[] {
  return model.recordGrants ?? [];
}

/** This function gives the scope of one record in the engine: `record:<home>:<kind>:<id>`. */
export function recordScope(home: string, record: RecordRef): string {
  return `${RECORD_PREFIX}${home}:${record.kind}:${record.id}`;
}

/** This function gives the home of a record scope, or undefined for a scope that is not a record scope. */
export function homeOfScope(scope: string): string | undefined {
  if (!scope.startsWith(RECORD_PREFIX)) return undefined;
  const rest = scope.slice(RECORD_PREFIX.length);
  const end = rest.indexOf(":");
  const home = end < 0 ? "" : rest.slice(0, end);
  return ID_PATTERN.test(home) ? home : undefined;
}

/** This function gives the people who own the workspace `id`, in the order of the model. */
function ownersOf(model: WorkspaceModel, id: string): string[] {
  return (workspaceById(model, id)?.members ?? []).filter((member) => member.role === "owner").map((member) => member.person);
}

/** This function gives the state of a record grant: `active` when each owner of the home approved it. A home with no owner gives `waiting`. */
export function recordGrantState(model: WorkspaceModel, grant: RecordGrant): RecordGrantState {
  const owners = ownersOf(model, grant.home);
  const approvals = grant.approvals ?? [];
  return owners.length > 0 && owners.every((owner) => approvals.some((approval) => approval.person === owner)) ? "active" : "waiting";
}

/** This function gives the owners of the home who did not approve the grant yet, in the order of the model. */
export function recordGrantWaitsFor(model: WorkspaceModel, grant: RecordGrant): string[] {
  const approvals = grant.approvals ?? [];
  return ownersOf(model, grant.home).filter((owner) => !approvals.some((approval) => approval.person === owner));
}

/**
 * The policy of the record scopes: the workspace policy, and the parent rule of a record scope (its home).
 * A record with an access list gets only that list. Thus the list of a shared record holds each entry of its home first.
 */
export const RECORD_POLICY: AccessPolicy = Object.freeze({
  ...WORKSPACE_POLICY,
  parent: (scope: string): string | undefined => {
    const home = homeOfScope(scope);
    return home === undefined ? undefined : workspaceScope(home);
  },
});

/** The engine with the policy of the record scopes. */
export const recordAccess: Access = new Access(RECORD_POLICY);

const listIndex = new WeakMap<RecordGrantModel, AccessLists>();

/**
 * This function gives the access lists of a model with its record grants, once for each model.
 * The lists are the list of each workspace and one list for each shared record with an active grant.
 * - The list of a shared record holds each entry of the list of its home, then the entries of each active grant.
 * - A grant gives the principal `workspace:<grantee>` its access, and each member of the grantee the rights of the role, cut to the access.
 * - A grant with a `view` shares only a part of the record, so it gives no entry. The host decides the right on that part.
 * - The list of a shared record keeps the rights that its home gives to nobody, for example `write` in the archive.
 * - A grant with a home or a grantee that is not in the model, or with the grantee as the home, gives no entry.
 */
export function recordLists(model: RecordGrantModel): AccessLists {
  const known = listIndex.get(model);
  if (known !== undefined) return known;
  const base = workspaceLists(model);
  const lists = new Map<string, AccessList>(base);
  const shared = new Map<string, AccessEntry[]>();
  for (const grant of recordGrantsOf(model)) {
    if (grant.home === grant.grantee || workspaceById(model, grant.home) === undefined || workspaceById(model, grant.grantee) === undefined) continue;
    if (grant.view !== undefined || recordGrantState(model, grant) !== "active") continue;
    const scope = recordScope(grant.home, grant.record);
    const home = base.get(workspaceScope(grant.home));
    const access = grant.access.filter((one) => (ACCESS as readonly string[]).includes(one));
    let entries = shared.get(scope);
    if (entries === undefined) {
      entries = [...(home?.access ?? [])];
      shared.set(scope, entries);
      lists.set(scope, { ...home, access: entries });
    }
    entries.push({ principal: workspaceScope(grant.grantee), rights: access });
    for (const member of workspaceById(model, grant.grantee)?.members ?? []) {
      const rights = [...workspaceAccess.implied(roleRights(model, member.role, grant.grantee))].filter((right) => access.includes(right));
      if (rights.length > 0) entries.push({ principal: `user:${member.person}`, rights });
    }
  }
  listIndex.set(model, lists);
  return lists;
}
