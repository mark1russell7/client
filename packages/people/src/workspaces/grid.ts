/**
 * The grid of people by workspaces: the role of each person in each workspace, and the rights of each role.
 * The module also gives the graph of the grants, the preview of a role change, and the explain answers.
 *
 * - The grid has one row for each person and one cell for each workspace. A cell has the role of the person, or no role.
 * - The rights of a role come from the engine (`ROLE_RIGHTS` and `WORKSPACE_RIGHTS` of `@procedures/access/workspaces`). A model can add its own roles.
 * - The grant graph has one node for each workspace and one edge for each grant. A pending grant is an edge that gives no right.
 * - The preview of a role change gives the problems of the member change (`workspaceChangeProblems`), and what the person reads and writes before and after.
 *   It changes no model. The change itself goes through `proposeWorkspaceChange` and a decision.
 * - A personal workspace has the id of one person, who is its only owner. Only that person changes its members.
 *   Thus the personal records of a person stay private until that person opens them.
 * - The explain answers tell who reads a record with some labels, and what one person reads and writes, each with the reason.
 * - A reader who is not the owner sees a cut of the model (`readerCut`): only the workspaces that the reader reads, and their people.
 * - The module is pure. It names no app, no person and no workspace. The data comes from the caller.
 */

import { DEFAULT_ROLES, MEMBER_ROLES, recordGrantState, roleRights, rolesOf, WORKSPACE_RIGHTS, workspaceById, type BuiltInRole, type MemberRole } from "@procedures/access/workspaces";
import { applyWorkspaceChange, memberChangeRoles, pendingOf, workspaceChangeProblems, type MemberChangeRole } from "./change.js";
import { personalOf } from "./personal.js";
import { canRead, canWrite, memberships, readable, writable } from "./rights.js";
import { ownersOf, recordGrantsIn, type Access, type PendingModel, type RecordGrantModel, type WorkspaceModel } from "./types.js";

// =============================================================================
// The grid
// =============================================================================

/** One column of the grid: a workspace, its owners, its count of members, and the person of a personal workspace. */
export interface UserColumn {
  readonly id: string;
  readonly title: string;
  readonly owners: readonly string[];
  readonly members: number;
  /** The person of a personal workspace, or null. Only that person changes the members of a personal workspace. */
  readonly personal: string | null;
  /** True for the fallback of the label rules: the records that no rule matches. */
  readonly fallback: boolean;
}

/** One cell of the grid: the role of one person in one workspace, and what the role gives. */
export interface UserCell {
  readonly workspace: string;
  readonly role: MemberRole | null;
  readonly read: boolean;
  readonly write: boolean;
}

/** One row of the grid: one person, a cell for each column, and the counts of the row. */
export interface UserRow {
  readonly person: string;
  readonly title: string;
  readonly cells: readonly UserCell[];
  readonly reads: number;
  readonly writes: number;
  readonly owns: number;
}

/** The grid of people by workspaces. */
export interface UsersGrid {
  readonly columns: readonly UserColumn[];
  readonly rows: readonly UserRow[];
}

/**
 * This function tells if a workspace is shared. A shared workspace has two or more members, and it is not the personal workspace
 * of one person.
 * A personal workspace that opens to a second person stays personal, because its owner alone decides what the other person gets.
 * A workspace that the model does not have is not shared.
 */
export function isSharedWorkspace(model: WorkspaceModel, workspace: string): boolean {
  const space = workspaceById(model, workspace);
  return space !== undefined && personalOf(model, workspace) === null && new Set(space.members.map((member) => member.person)).size > 1;
}

/** This function gives the grid of people by workspaces, in the order of the model. */
export function usersGrid(model: WorkspaceModel): UsersGrid {
  const columns = model.workspaces.map(
    (space): UserColumn => ({
      id: space.id,
      title: space.title,
      owners: space.members.filter((member) => member.role === "owner").map((member) => member.person),
      members: space.members.length,
      personal: personalOf(model, space.id),
      fallback: space.id === model.labels.fallback,
    }),
  );
  const rows = model.people.map((person): UserRow => {
    const roles = memberships(model, person.id);
    const cells = model.workspaces.map((space): UserCell => ({ workspace: space.id, role: roles.get(space.id) ?? null, read: canRead(model, person.id, [space.id]), write: canWrite(model, person.id, space.id) }));
    return {
      person: person.id,
      title: person.title,
      cells,
      reads: cells.filter((cell) => cell.read).length,
      writes: cells.filter((cell) => cell.write).length,
      owns: cells.filter((cell) => cell.role === "owner").length,
    };
  });
  return { columns, rows };
}

// =============================================================================
// The rights of each role
// =============================================================================

/** The rights of the engine for workspaces, in order: read, write, share and admin. */
export const WORKSPACE_RIGHT_NAMES: readonly string[] = [...WORKSPACE_RIGHTS.all];

/** One right of a role: on or off, and why. `own` is a right of the role. `implied` comes from another right of the role. */
export interface RoleRight {
  readonly right: string;
  readonly on: boolean;
  readonly via: "own" | "implied" | null;
  /** The right of the role that gives an implied right. */
  readonly from: string | null;
}

/** One role with each right of the engine. `builtIn` is true for the roles that each model has: a model cannot change them. */
export interface RoleRow {
  readonly role: MemberRole;
  readonly title: string;
  readonly rights: readonly RoleRight[];
  readonly builtIn: boolean;
  /** The workspaces where the role applies, or null for each workspace. */
  readonly workspaces: readonly string[] | null;
}

/** This function gives one row for each role of the model, with the implied rights of the engine. The built-in roles come first. */
export function roleRows(model?: WorkspaceModel): readonly RoleRow[] {
  const implies = (WORKSPACE_RIGHTS.implies ?? {}) as Readonly<Record<string, readonly string[]>>;
  const roles = model === undefined ? DEFAULT_ROLES : [...rolesOf(model).values()];
  return roles.map((role): RoleRow => {
    // The rights of a role are the same in each of its workspaces (`roleProblems`). So one of them gives the rights of the row.
    const own = model === undefined ? role.rights : roleRights(model, role.id, role.workspaces?.[0] ?? "");
    const rights = WORKSPACE_RIGHT_NAMES.map((right): RoleRight => {
      if (own.includes(right)) return { right, on: true, via: "own", from: null };
      const from = own.find((one) => (implies[one] ?? []).includes(right));
      return from === undefined ? { right, on: false, via: null, from: null } : { right, on: true, via: "implied", from };
    });
    return { role: role.id, title: role.title, rights, builtIn: (MEMBER_ROLES as readonly string[]).includes(role.id), workspaces: role.workspaces ?? null };
  });
}

// =============================================================================
// The grant graph
// =============================================================================

/** One edge of the grant graph. A pending edge waits for the owners of its target and gives no right. */
export interface GrantEdge {
  readonly from: string;
  readonly to: string;
  readonly access: readonly Access[];
  readonly state: "active" | "pending";
  readonly why: string | null;
  /** The owners of the target with no approval in the grant. A pending grant has each owner of the target here. */
  readonly waitsFor: readonly string[];
}

/** One node of the grant graph: a workspace and its counts of edges in and out. */
export interface GrantNode {
  readonly id: string;
  readonly title: string;
  readonly in: number;
  readonly out: number;
}

/** The grant graph, with the count of active record grants of each workspace as a home. */
export interface GrantGraph {
  readonly nodes: readonly GrantNode[];
  readonly edges: readonly GrantEdge[];
  readonly recordGrants: number;
}

/** This function gives the grant graph of a model: the grants, then the pending grants. */
export function grantGraph(model: PendingModel): GrantGraph {
  const edges: GrantEdge[] = [
    ...model.grants.map((grant): GrantEdge => {
      const approved = new Set((grant.approvals ?? []).map((approval) => approval.person));
      return { from: grant.from, to: grant.to, access: [...grant.access], state: "active", why: grant.why ?? null, waitsFor: ownersOf(model, grant.to).filter((owner) => !approved.has(owner)) };
    }),
    ...pendingOf(model).map((grant): GrantEdge => ({ from: grant.from, to: grant.to, access: [...grant.access], state: "pending", why: grant.why ?? null, waitsFor: ownersOf(model, grant.to) })),
  ];
  const nodes = model.workspaces.map((space): GrantNode => ({ id: space.id, title: space.title, in: edges.filter((edge) => edge.to === space.id).length, out: edges.filter((edge) => edge.from === space.id).length }));
  const recordGrants = recordGrantsIn(model).filter((grant) => recordGrantState(model, grant) === "active").length;
  return { nodes, edges, recordGrants };
}

// =============================================================================
// The preview of a role change
// =============================================================================

/** The input of a preview: the person, the workspace, the new role (`none` removes the person), and the person who proposes. */
export interface RolePreviewInput {
  readonly workspace: string;
  readonly person: string;
  readonly role: MemberChangeRole;
  readonly by: string;
  /** The ISO time of the check. The preview changes nothing, so the time only fills the request. */
  readonly at: string;
}

/** One change of a right of the person in one workspace. */
export interface RightChange {
  readonly workspace: string;
  readonly access: Access;
}

/** The preview of a role change: the problems, the role before and after, and what the person gains and loses. */
export interface RolePreview {
  readonly ok: boolean;
  readonly problems: readonly string[];
  /** The notes that do not stop the change, for example a personal workspace that opens to another person. */
  readonly notes: readonly string[];
  readonly before: MemberChangeRole;
  readonly after: MemberChangeRole;
  readonly gains: readonly RightChange[];
  readonly losses: readonly RightChange[];
  /** The owners of the workspace after the change. */
  readonly owners: readonly string[];
  /** The people who read the workspace before and after the change. */
  readonly readersBefore: readonly string[];
  readonly readersAfter: readonly string[];
}

function rightsOf(model: WorkspaceModel, person: string): { readonly read: ReadonlySet<string>; readonly write: ReadonlySet<string> } {
  return { read: readable(model, person), write: writable(model, person) };
}

function readersIn(model: WorkspaceModel, workspace: string): string[] {
  return model.people.map((person) => person.id).filter((person) => canRead(model, person, [workspace]));
}

/** This function gives the problems of a personal workspace for a change, and its notes. */
function personalRule(model: WorkspaceModel, input: RolePreviewInput): { readonly problems: string[]; readonly notes: string[] } {
  const owner = personalOf(model, input.workspace);
  if (owner === null) return { problems: [], notes: [] };
  if (input.by !== owner) return { problems: [`"${input.workspace}" is the personal workspace of "${owner}". Only "${owner}" changes its members.`], notes: [] };
  if (input.person !== owner && input.role !== "none") return { problems: [], notes: [`"${input.person}" then reads the personal records of "${owner}".`] };
  return { problems: [], notes: [] };
}

/**
 * This function gives the preview of one role change. It changes no model. A change with a problem has no gains and no losses.
 * The problems are the problems of the member change, and the rule of a personal workspace.
 */
export function previewRoleChange(model: PendingModel, input: RolePreviewInput): RolePreview {
  const space = workspaceById(model, input.workspace);
  const before: MemberChangeRole = space?.members.find((member) => member.person === input.person)?.role ?? "none";
  const request = { id: "preview", kind: "member" as const, workspace: input.workspace, person: input.person, role: input.role, by: input.by, at: input.at, why: "preview" };
  const personal = personalRule(model, input);
  const roles = memberChangeRoles(model);
  const roleProblem = roles.includes(input.role) ? [] : [`give the role of the change: ${roles.join(", ")}.`];
  const problems = [...roleProblem, ...(roleProblem.length > 0 ? [] : workspaceChangeProblems(model, request)), ...personal.problems];
  const readersBefore = readersIn(model, input.workspace);
  if (problems.length > 0) return { ok: false, problems, notes: personal.notes, before, after: input.role, gains: [], losses: [], owners: ownersOf(model, input.workspace), readersBefore, readersAfter: readersBefore };
  const after = applyWorkspaceChange(model, request);
  const old = rightsOf(model, input.person);
  const next = rightsOf(after, input.person);
  const diff = (from: { readonly read: ReadonlySet<string>; readonly write: ReadonlySet<string> }, to: { readonly read: ReadonlySet<string>; readonly write: ReadonlySet<string> }): RightChange[] =>
    model.workspaces.flatMap((one) => (["read", "write"] as const).filter((access) => to[access].has(one.id) && !from[access].has(one.id)).map((access) => ({ workspace: one.id, access })));
  return {
    ok: true,
    problems: [],
    notes: personal.notes,
    before,
    after: input.role,
    gains: diff(old, next),
    losses: diff(next, old),
    owners: ownersOf(after, input.workspace),
    readersBefore,
    readersAfter: readersIn(after, input.workspace),
  };
}

// =============================================================================
// The cut of a reader
// =============================================================================

/**
 * This function gives the model that a reader who is not the owner sees.
 * The cut has the workspaces that the reader reads, their members, and the grants and record grants between them.
 * Thus the personal workspace of another person, and its members, stay out. The cut model is for the reads only: a check of a change uses the whole model.
 */
export function readerCut<M extends PendingModel & RecordGrantModel>(model: M, reader: string): M {
  const shown = readable(model, reader);
  const workspaces = model.workspaces.filter((space) => shown.has(space.id));
  const people = new Set([reader, ...workspaces.flatMap((space) => space.members.map((member) => member.person))]);
  const inside = (from: string, to: string): boolean => shown.has(from) && shown.has(to);
  return {
    ...model,
    people: model.people.filter((person) => people.has(person.id)),
    workspaces,
    grants: model.grants.filter((grant) => inside(grant.from, grant.to)),
    ...(model.pending === undefined ? {} : { pending: model.pending.filter((grant) => inside(grant.from, grant.to)) }),
    ...(model.recordGrants === undefined ? {} : { recordGrants: model.recordGrants.filter((grant) => inside(grant.home, grant.grantee)) }),
  };
}

// =============================================================================
// The explain answers
// =============================================================================

/** One workspace in the explain answer of a person: the role, the access, and the reason in one line. */
export interface PersonExplainRow {
  readonly workspace: string;
  readonly title: string;
  readonly role: MemberRole | null;
  readonly read: boolean;
  readonly write: boolean;
  readonly why: string;
}

/** The explain answer of a person: what the person can do in each workspace, and the records that other workspaces share with the person. */
export interface PersonExplain {
  readonly person: string;
  readonly title: string;
  readonly rows: readonly PersonExplainRow[];
  /** The active record grants into a workspace that the person reads: one record of another workspace each. */
  readonly shared: readonly { readonly home: string; readonly kind: string; readonly id: string; readonly access: readonly Access[]; readonly view?: true; readonly via: string }[];
  /** The rule of the grants between workspaces, in one line: a grant gives a person no right. */
  readonly grantRule: string;
}

/** The words of the rule of the grants between workspaces. */
export const GRANT_RULE = "A grant between workspaces gives a person no right. Only an automation that runs as a workspace uses it.";

const ROLE_WHY: Readonly<Record<BuiltInRole, string>> = {
  owner: "is an owner: reads, writes, shares and changes the members",
  member: "is a member: reads and writes",
  reader: "is a reader: only reads",
};

/** This function gives the words of a role in the explain answer. A role of the model has its title. */
function roleWhy(model: WorkspaceModel, role: MemberRole, read: boolean, write: boolean): string {
  if (Object.hasOwn(ROLE_WHY, role)) return ROLE_WHY[role as BuiltInRole];
  const can = write ? (read ? "reads and writes" : "only writes") : read ? "only reads" : "does not read";
  return `has the role "${rolesOf(model).get(role)?.title ?? role}": ${can}`;
}

/** This function gives the explain answer of a person, or undefined for a person who is not in the model. */
export function explainPerson(model: RecordGrantModel, person: string): PersonExplain | undefined {
  const one = model.people.find((item) => item.id === person);
  if (one === undefined) return undefined;
  const roles = memberships(model, person);
  const rows = model.workspaces.map((space): PersonExplainRow => {
    const role = roles.get(space.id) ?? null;
    const read = canRead(model, person, [space.id]);
    const write = canWrite(model, person, space.id);
    const why = role === null ? `"${person}" has no membership in "${space.id}", so no access.` : `"${person}" ${roleWhy(model, role, read, write)} in "${space.id}".`;
    return { workspace: space.id, title: space.title, role, read, write, why };
  });
  const reads = readable(model, person);
  const shared = recordGrantsIn(model)
    .filter((grant) => reads.has(grant.grantee) && !reads.has(grant.home) && recordGrantState(model, grant) === "active")
    .map((grant) => ({ home: grant.home, kind: grant.record.kind, id: grant.record.id, access: [...grant.access], ...(grant.view === undefined ? {} : { view: true as const }), via: grant.grantee }));
  return { person, title: one.title, rows, shared, grantRule: GRANT_RULE };
}

/** One person in the explain answer of a record: reads or not, writes or not, and the reason. */
export interface RecordReader {
  readonly person: string;
  readonly title: string;
  readonly read: boolean;
  readonly write: boolean;
  readonly why: string;
}

/** The explain answer of a record with some labels: each person, who reads it first. */
export interface RecordExplain {
  readonly labels: readonly string[];
  readonly readers: readonly RecordReader[];
  /** The labels that are not workspaces of the model. A record with such a label has no reader. */
  readonly unknown: readonly string[];
}

/**
 * This function gives the explain answer of a record with the labels `labels`.
 * A person reads the record only when the person reads each label (the intersection rule). A write needs one label, and the person must write it.
 */
export function explainRecord(model: WorkspaceModel, labels: readonly string[]): RecordExplain {
  const unique = [...new Set(labels)];
  const unknown = unique.filter((label) => workspaceById(model, label) === undefined);
  const readers = model.people.map((person): RecordReader => {
    const roles = memberships(model, person.id);
    const read = unique.length > 0 && canRead(model, person.id, unique);
    const write = unique.length === 1 && canWrite(model, person.id, unique[0] ?? "");
    const missing = unique.filter((label) => !canRead(model, person.id, [label]));
    let why: string;
    if (unique.length === 0) why = "A record with no label has no reader.";
    else if (read) why = `"${person.id}" reads each label: ${unique.map((label) => `${roles.get(label) ?? "no role"} in "${label}"`).join(", ")}.`;
    else why = `"${person.id}" does not read ${missing.map((label) => `"${label}"`).join(", ")}. A record with several labels needs each of them.`;
    return { person: person.id, title: person.title, read, write, why };
  });
  readers.sort((a, b) => Number(b.read) - Number(a.read) || Number(b.write) - Number(a.write));
  return { labels: unique, readers, unknown };
}
