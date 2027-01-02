/**
 * A change of the set of workspaces: make a workspace, make a join over workspaces, set a member, or remove a workspace.
 *
 * - A person proposes a change, and the change waits for one decision. The caller decides who can decide.
 *   A new workspace or member can change what a guest reads. Thus a host gives the decision to few people.
 *   This module records the decision and applies it.
 * - The maker of a workspace is its owner. Its share starts at 0. A share above 0 goes through a split.
 * - A member change gives a person a role in a workspace, changes the role, or removes the person with the role `none`.
 *   An owner of the workspace proposes it, or the person proposes it for the person. The model check keeps one owner at least.
 *   Its effect is `applyChange` of `@procedures/access`: a removal also clears the priority of the workspace and the home that name the person.
 * - A join over N workspaces is one workspace with one grant to each of them. A join can be a side of another join. Grants do not chain.
 * - The first join of a pair is its canonical join: it has no parent, and it reads and writes both sides. A later join of the same
 *   sides gets the canonical join as its parent. A proposal writes the parent and the access into the change, so the owner signs them.
 * - A join can have a read set and a write set in place of one access for each side: a directional join. A child is not wider than its parent at any time.
 * - Each grant of a join is pending. It gives no right until the owners of its target approve it. The engine reads only
 *   `grants`, so a pending grant gives no read. The model check refuses a pair that is pending and also in `grants`.
 * - A removal removes the workspace, its members, its grants, its pending grants and its record grants. Each label rule of the workspace then names the
 *   fallback. Thus its records go to the fallback, as a record with an explicit label of the workspace does. A removed rule could give
 *   the records to a later rule, and that rule can have more readers.
 * - A removal keeps the id in `removed`. A make or a join cannot take a removed id again.
 *   Records can still name the id. A new workspace with that id gets those records, and its new owner reads them.
 * - The module is pure. It names no app, no person and no workspace. The data comes from the caller.
 */

import { isRecord, readText } from "@mark1russell7/optional/read";
import { ACCESS, applyChange, ID_PATTERN, MEMBER_ROLES, modelProblems, rolesOf, workspaceById, type MemberRole, type PeopleChange, type Person } from "@procedures/access/workspaces";
import { canonicalJoinOf, pendingJoinProblems } from "./joins.js";
import { CHANGE_ID, ISO } from "./ids.js";
import { ownersOf, spaceOf, textsOf, type Access, type PendingGrant, type PendingModel, type Workspace, type WorkspaceModel } from "./types.js";

/** This function gives the pending grants of a model, or an empty list. */
export function pendingOf(model: PendingModel): readonly PendingGrant[] {
  return model.pending ?? [];
}

/** This function gives the ids of the removed workspaces of a model, or an empty list. */
export function removedOf(model: PendingModel): readonly string[] {
  return model.removed ?? [];
}

/** This function gives each problem of the removed ids of a model, one line each. An empty list means good removed ids. */
export function removedProblems(model: PendingModel): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const id of removedOf(model)) {
    if (!ID_PATTERN.test(id)) problems.push(`removed "${id}": an id is small letters, digits and "-", 1 to 40 characters.`);
    if (seen.has(id)) problems.push(`removed "${id}": the id is there two times.`);
    seen.add(id);
    if (workspaceById(model, id) !== undefined) problems.push(`removed "${id}": a workspace has this removed id, so the records of the old workspace go to it. Give the workspace a new id.`);
  }
  return problems;
}

/** This function gives each problem of the pending grants of a model, one line each. An empty list means good pending grants. */
export function pendingProblems(model: PendingModel): string[] {
  const problems: string[] = [];
  const pairs = new Set<string>();
  for (const grant of pendingOf(model)) {
    const name = `pending grant "${grant.from}" to "${grant.to}"`;
    if (workspaceById(model, grant.from) === undefined) problems.push(`${name}: "${grant.from}" is not a workspace.`);
    if (workspaceById(model, grant.to) === undefined) problems.push(`${name}: "${grant.to}" is not a workspace.`);
    if (grant.from === grant.to) problems.push(`${name}: a workspace always reads and writes itself. Remove the grant.`);
    if (grant.to === model.labels.fallback) problems.push(`${name}: no grant can reach the fallback of the label rules, so that a missed rule hides a record.`);
    const pair = `${grant.from}\u0000${grant.to}`;
    if (pairs.has(pair)) problems.push(`${name}: the pair is there two times. Keep one pending grant for each pair.`);
    pairs.add(pair);
    if (grant.access.length === 0) problems.push(`${name}: give at least one access (${ACCESS.join(", ")}), or remove the grant.`);
    for (const access of grant.access) if (!(ACCESS as readonly string[]).includes(access)) problems.push(`${name}: the access "${access}" is not ${ACCESS.join(" or ")}.`);
    if (new Set(grant.access).size !== grant.access.length) problems.push(`${name}: an access is there two times.`);
    if (model.grants.some((item) => item.from === grant.from && item.to === grant.to)) {
      problems.push(`${name}: the pair is also in "grants", so it reads before its approval. Remove it from "grants" until the owners of "${grant.to}" approve it.`);
    }
  }
  problems.push(...pendingJoinProblems(model));
  return problems;
}

/**
 * This function gives each gap in the approvals of the grants of a model, one line each. An empty list means that each owner of
 * each target approved its grants. An approval of a person who is not an owner of the target does not count, and gets a line.
 * The gaps are warnings, not problems. Thus an old model with a gap still opens.
 */
export function grantApprovalGaps(model: WorkspaceModel): string[] {
  const gaps: string[] = [];
  for (const grant of model.grants) {
    const name = `grant "${grant.from}" to "${grant.to}"`;
    const owners = ownersOf(model, grant.to);
    const approvals = grant.approvals ?? [];
    for (const owner of owners) if (!approvals.some((approval) => approval.person === owner)) gaps.push(`${name}: the owner "${owner}" of "${grant.to}" has no approval in it.`);
    for (const approval of approvals) if (!owners.includes(approval.person)) gaps.push(`${name}: "${approval.person}" is not an owner of "${grant.to}", so the approval does not count.`);
  }
  return gaps;
}

// =============================================================================
// Changes
// =============================================================================

/** The kind of a change: a new workspace, a new join over workspaces, a member of a workspace, or a removal. */
export type WorkspaceChangeKind = "make" | "join" | "member" | "remove";

/** The kinds of a change, in order. */
export const CHANGE_KINDS: readonly WorkspaceChangeKind[] = ["make", "join", "member", "remove"];

/** The role that a member change gives: a role of a member, or `none` to remove the person from the workspace. */
export type MemberChangeRole = MemberRole | "none";

/** The built-in roles of a member change, in order. A model with its own roles adds them (`memberChangeRoles`). */
export const MEMBER_CHANGE_ROLES: readonly MemberChangeRole[] = [...MEMBER_ROLES, "none"];

/** This function gives the roles that a member change of the model can name: each role of the model, then `none`. */
export function memberChangeRoles(model: WorkspaceModel): readonly MemberChangeRole[] {
  return [...rolesOf(model).keys(), "none"];
}

/** The decision on a change. */
export type WorkspaceVerdict = "approve" | "reject";

/** The agent that decided a change under a grant of a person, and its session. */
export interface ChangeDelegate {
  /** The id of the grant. */
  readonly grant: string;
  /** The agent that acted. */
  readonly agent: string;
  readonly session?: string | undefined;
}

/** One decision: the verdict, the person, the time and the reason. A reject needs a reason. */
export interface WorkspaceDecision {
  readonly verdict: WorkspaceVerdict;
  readonly by: string;
  readonly at: string;
  readonly why?: string | undefined;
  /** The grant and the agent of an act. Then `by` is the signer of the grant. */
  readonly under?: ChangeDelegate | undefined;
  /** The role of the person before an approved member change. A revert gives it back. */
  readonly before?: MemberChangeRole | undefined;
}

/** A request for a change: what changes, who proposes, when and why. */
export interface WorkspaceChangeRequest {
  readonly id: string;
  readonly kind: WorkspaceChangeKind;
  /** The id of the new workspace, of the workspace of a member change, or of the workspace to remove. */
  readonly workspace: string;
  /** The person of a member change. */
  readonly person?: string | undefined;
  /** The role of a member change. `none` removes the person from the workspace. */
  readonly role?: MemberChangeRole | undefined;
  /** The title of a new workspace. */
  readonly title?: string | undefined;
  /** The workspaces of a join: the join gets one pending grant to each of them. */
  readonly sides?: readonly string[] | undefined;
  /** The access of each grant of a join. The default is read. A proposal of the first join of a pair with no access gets read and write. */
  readonly access?: readonly Access[] | undefined;
  /** The parent of a new workspace. A proposal of a second join of the same sides gets the canonical join as its parent. */
  readonly parent?: string | undefined;
  /** The sides that a join reads, when the sides do not all have the same access. A proposal with no `sides` gets them from the two sets. */
  readonly read?: readonly string[] | undefined;
  /** The sides that a join writes, when the sides do not all have the same access. */
  readonly write?: readonly string[] | undefined;
  /** The narrow join that gets the new join as its parent. Only an approved nest has it. */
  readonly child?: string | undefined;
  /** The id of the change that this change reverts. */
  readonly reverts?: string | undefined;
  readonly by: string;
  readonly at: string;
  readonly why: string;
}

/** A change: the request and, after the decision, the decision. */
export interface WorkspaceChange extends WorkspaceChangeRequest {
  readonly decision?: WorkspaceDecision | undefined;
}

/** The state of a change: open until its decision, then approved or rejected. */
export type WorkspaceChangeState = "open" | "approved" | "rejected";

/** The result of a proposal or of a decision: the change and, for an approval, the model after the change. Or the problem. */
export type WorkspaceChangeResult =
  | { readonly ok: true; readonly change: WorkspaceChange; readonly state: WorkspaceChangeState; readonly model?: PendingModel | undefined }
  | { readonly ok: false; readonly problem: string };

/** This test tells if a person reads a workspace. The caller of the core knows the person. */
export type ReadsWorkspace = (workspace: string) => boolean;

/** The most workspaces of one join. */
export const JOIN_SIDES_MAX = 12;

/** The longest title of a new workspace. */
export const TITLE_MAX = 80;

/** This function gives the state of a change. */
export function workspaceChangeState(change: WorkspaceChange): WorkspaceChangeState {
  if (change.decision === undefined) return "open";
  return change.decision.verdict === "approve" ? "approved" : "rejected";
}

/**
 * This function gives a change as a person sees it: with no parent and no child that the person does not read.
 * It also takes the document of a change. A change whose parent and child the person reads stays the same object.
 */
export function withoutHiddenParent<T extends { readonly parent?: unknown; readonly child?: unknown }>(change: T, reads: ReadsWorkspace): T {
  const hidden = (["parent", "child"] as const).filter((key) => change[key] !== undefined && !(typeof change[key] === "string" && reads(change[key])));
  return hidden.length === 0 ? change : (Object.fromEntries(Object.entries(change).filter(([key]) => !(hidden as readonly string[]).includes(key))) as T);
}

/** This function tells if a join gives a read set or a write set, in place of one access for each side. */
function isDirectional(change: WorkspaceChangeRequest): boolean {
  return change.read !== undefined || change.write !== undefined;
}

/** This function gives the access of a join to one of its sides. It comes from the read set and the write set, or from `access`. */
function accessTo(change: WorkspaceChangeRequest, side: string): readonly Access[] {
  if (!isDirectional(change)) return change.access ?? ["read"];
  return ACCESS.filter((access) => change[access]?.includes(side) ?? false);
}

function withoutHome(person: Person): Person {
  const { home: _home, ...rest } = person;
  return rest;
}

/**
 * This function gives a member change as the change of `@procedures/access`, or undefined for each other kind. The role `none` is a removal.
 * The engine of that package has the one effect of a change of members, and the one form of its event.
 */
export function rightsChangeOf(change: Pick<WorkspaceChangeRequest, "kind" | "workspace" | "person" | "role">): PeopleChange | undefined {
  const { kind, workspace, person, role } = change;
  if (kind !== "member" || person === undefined) return undefined;
  return role === undefined || role === "none" ? { kind: "member.remove", workspace, person } : { kind: "member.set", workspace, person, role };
}

/** This function gives the model after a change. It does not check the change: `workspaceChangeProblems` does. */
export function applyWorkspaceChange(model: PendingModel, change: WorkspaceChangeRequest): PendingModel {
  const pending = pendingOf(model);
  if (change.kind === "remove") {
    const id = change.workspace;
    const fallback = model.labels.fallback;
    return {
      ...model,
      people: model.people.map((person): Person => (person.home === id ? withoutHome(person) : person)),
      workspaces: model.workspaces.filter((workspace) => workspace.id !== id),
      grants: model.grants.filter((grant) => grant.from !== id && grant.to !== id),
      pending: pending.filter((grant) => grant.from !== id && grant.to !== id),
      // A record grant of the removed workspace, as the home or as the grantee, goes with it.
      ...(model.recordGrants === undefined ? {} : { recordGrants: model.recordGrants.filter((grant) => grant.home !== id && grant.grantee !== id) }),
      removed: [...removedOf(model), id],
      labels: {
        ...model.labels,
        rules: model.labels.rules.map((rule) => (rule.workspace === id ? { ...rule, workspace: fallback, why: `${rule.why} (The workspace "${id}" is removed. Its records go to the fallback.)` } : rule)),
      },
    };
  }
  if (change.kind === "member") {
    const rights = rightsChangeOf(change);
    return rights === undefined ? model : applyChange(model, rights);
  }
  const workspace: Workspace = { id: change.workspace, title: change.title ?? change.workspace, ...(change.parent === undefined ? {} : { parent: change.parent }), members: [{ person: change.by, role: "owner" }], budget: { share: 0 } };
  const grants: PendingGrant[] = change.kind === "join" ? (change.sides ?? []).map((to) => ({ from: change.workspace, to, access: accessTo(change, to), why: change.why, change: change.id })) : [];
  return { ...model, workspaces: [...model.workspaces, workspace], pending: [...pending, ...grants] };
}

/** This function gives each problem of a change in a model, one line each. An empty list means a good change. */
export function workspaceChangeProblems(model: PendingModel, change: WorkspaceChangeRequest, reads: ReadsWorkspace = () => true): string[] {
  const problems: string[] = [];
  if (!CHANGE_ID.test(change.id) && !ID_PATTERN.test(change.id)) problems.push(`the id "${change.id}" of the change must be small letters, digits and "-".`);
  if (!(CHANGE_KINDS as readonly string[]).includes(change.kind)) problems.push(`the kind "${String(change.kind)}" is not ${CHANGE_KINDS.join(", ")}.`);
  if (!model.people.some((person) => person.id === change.by)) problems.push(`"${change.by}" is not a person of the model.`);
  if (change.kind !== "member" && (change.person !== undefined || change.role !== undefined)) problems.push("only a member change has a person or a role.");
  if ((change.kind === "member" || change.kind === "remove") && (change.parent !== undefined || isDirectional(change))) problems.push("only a new workspace has a parent, a read set or a write set.");
  if (change.why.trim() === "") problems.push("tell why in one line.");
  if (!ISO.test(change.at)) problems.push(`give "at" as an ISO time in UTC.`);
  const id = change.workspace;
  const existing = spaceOf(model, id);
  if (change.kind === "remove") {
    if (existing === undefined) problems.push(`"${id}" is not a workspace.`);
    else {
      if (id === model.labels.fallback) problems.push(`"${id}" is the fallback of the label rules. A model always has its fallback.`);
      if (existing.budget.share + (existing.budget.flex ?? 0) > 0) problems.push(`"${id}" has a share or a flex. Move its share to the other workspaces with a split first.`);
      const owner = existing.members.some((member) => member.person === change.by && member.role === "owner");
      if (!owner) problems.push(`"${change.by}" is not an owner of "${id}". An owner proposes its removal.`);
      const under = model.workspaces.filter((workspace) => workspace.parent === id);
      const children = under.filter((workspace) => reads(workspace.id)).map((workspace) => `"${workspace.id}"`);
      // An owner needs the cause of the refusal, so the text tells of a child that the owner does not read, with no name. Another person gets no sign of it.
      if (owner && children.length < under.length) children.push("a workspace that you do not read");
      if (children.length > 0) problems.push(`"${id}" is the parent of ${children.join(", ")}. Remove each child first.`);
      const placed = Object.entries(model.placed ?? {}).filter(([, workspace]) => workspace === id).map(([name]) => name).sort();
      if (placed.length > 0) problems.push(`${placed.map((name) => `"${name}"`).join(", ")} still runs in "${id}". Move each of them to another workspace first.`);
    }
    if (change.title !== undefined || change.sides !== undefined || change.access !== undefined) problems.push("a removal has no title, sides or access.");
  } else if (change.kind === "member") {
    problems.push(...memberChangeProblems(model, change, existing));
  } else {
    if (!ID_PATTERN.test(id)) problems.push(`the id "${id}" of the workspace must be small letters, digits and "-", 1 to 40 characters.`);
    if (existing !== undefined) problems.push(`"${id}" is a workspace already. Give a new id.`);
    if (removedOf(model).includes(id)) problems.push(`"${id}" is the id of a removed workspace. Records can still name it, so give a new id.`);
    const title = change.title ?? "";
    if (title.trim() === "" || title.length > TITLE_MAX) problems.push(`give the workspace a title of 1 to ${TITLE_MAX} characters.`);
    if (change.kind === "make" && (change.sides !== undefined || change.access !== undefined || isDirectional(change))) problems.push("a new workspace has no sides or access. Make a join for that.");
    if (change.parent !== undefined && workspaceById(model, change.parent) === undefined) problems.push(`the parent "${change.parent}" is not a workspace.`);
    if (change.kind === "join") problems.push(...joinChangeProblems(model, change));
  }
  if (problems.length > 0) return problems;
  const after = applyWorkspaceChange(model, change);
  problems.push(...[...modelProblems(after), ...pendingProblems(after), ...removedProblems(after)].map((problem) => `after the change: ${problem}`));
  return problems;
}

/** This function gives the problems of the sides and of the access of a join, before the model check of the result. */
function joinChangeProblems(model: PendingModel, change: WorkspaceChangeRequest): string[] {
  const problems: string[] = [];
  const sides = change.sides ?? [];
  if (sides.length < 2 || sides.length > JOIN_SIDES_MAX) problems.push(`a join reads 2 to ${JOIN_SIDES_MAX} workspaces.`);
  if (new Set(sides).size !== sides.length) problems.push("a side of the join is there two times.");
  for (const side of sides) {
    if (workspaceById(model, side) === undefined) problems.push(`the side "${side}" is not a workspace.`);
    else if (side === model.labels.fallback) problems.push(`the side "${side}" is the fallback of the label rules. No join can read it.`);
  }
  if (change.access !== undefined && change.access.length === 0) problems.push(`give at least one access (${ACCESS.join(", ")}), or no access for read.`);
  if (isDirectional(change)) {
    const sets = ACCESS.map((access) => change[access] ?? []);
    const reached = new Set(sets.flat());
    if (change.access !== undefined) problems.push("give the access of the sides, or a read set and a write set, not both.");
    if (sets.some((set) => new Set(set).size !== set.length)) problems.push("a side is in the read set or the write set two times.");
    for (const side of sides) if (!reached.has(side)) problems.push(`the side "${side}" is not in the read set or the write set.`);
    for (const side of reached) if (!sides.includes(side)) problems.push(`"${side}" is in the read set or the write set, but it is not a side.`);
  }
  if (problems.length > 0 || change.parent !== undefined || sides.length !== 2 || canonicalJoinOf(model, sides) !== undefined) return problems;
  // The first join of a pair is the canonical join. A stored change that is narrower is refused here, so a decision never widens what the owner signs.
  const full = sides.every((side) => ACCESS.every((access) => accessTo(change, side).includes(access)));
  if (!full) problems.push(`the first join of ${sides.map((side) => `"${side}"`).join(" and ")} is their canonical join, so it reads and writes both. Propose the join that reads and writes both first, then the narrow join.`);
  return problems;
}

/**
 * This function gives the fields of a join that the proposal fills. The sides come from the two sets. A second join of the same
 * sides gets its parent, and the canonical join of a pair gets its access. The change holds each field, so a person signs the whole scope.
 */
function filledJoin(model: PendingModel, request: WorkspaceChangeRequest): Pick<WorkspaceChangeRequest, "sides" | "access" | "parent"> {
  const sides = request.sides ?? (isDirectional(request) ? [...new Set([...(request.read ?? []), ...(request.write ?? [])])] : undefined);
  const parent = request.parent ?? (sides === undefined ? undefined : canonicalJoinOf(model, sides));
  const canonicalPair = parent === undefined && new Set(sides).size === 2 && !isDirectional(request);
  return { sides, parent, access: request.access ?? (canonicalPair ? ACCESS : undefined) };
}

/** This function gives the problems of a member change before the model check of the result. */
function memberChangeProblems(model: PendingModel, change: WorkspaceChangeRequest, existing: Workspace | undefined): string[] {
  const problems: string[] = [];
  const { person, role } = change;
  if (change.title !== undefined || change.sides !== undefined || change.access !== undefined) problems.push("a member change has no title, sides or access.");
  if (person === undefined || !model.people.some((one) => one.id === person)) problems.push(`give the person of the change: a person of the model.`);
  const roles = memberChangeRoles(model);
  if (role === undefined || !roles.includes(role)) problems.push(`give the role of the change: ${roles.join(", ")}.`);
  if (existing === undefined) {
    problems.push(`"${change.workspace}" is not a workspace.`);
    return problems;
  }
  if (problems.length > 0) return problems;
  const owner = existing.members.some((member) => member.person === change.by && member.role === "owner");
  if (!owner && change.by !== person) problems.push(`"${change.by}" is not an owner of "${existing.id}". An owner proposes a member change, or the person proposes it for the person.`);
  const current = existing.members.find((member) => member.person === person)?.role ?? "none";
  if (current === role) problems.push(role === "none" ? `"${person}" is not a member of "${existing.id}".` : `"${person}" has the role ${role} in "${existing.id}" already.`);
  return problems;
}

/** This function gives the text of the problems of a proposal for its proposer. A line that names a hidden parent becomes one line with no name. */
function proposerText(problems: readonly string[], change: WorkspaceChange, reads: ReadsWorkspace): string {
  const { parent } = change;
  // A proposer who gives the new workspace the id of the hidden parent typed that id, so the text can say that the id is in use.
  if (parent === undefined || parent === change.workspace || reads(parent)) return problems.join(" ");
  return [...new Set(problems.map((problem) => (problem.includes(`"${parent}"`) ? WIDER_THAN_HIDDEN : problem)))].join(" ");
}

/** The text of a refused join that is wider than a parent that its proposer does not read. It names no parent, because the proposal filled it. */
const WIDER_THAN_HIDDEN = "the sides do not take a join with this access. Give a smaller access, or ask an owner of the sides.";

/**
 * This function makes a change. It stays open until its decision. A join gets the fields of `filledJoin`.
 * `reads` tells which workspaces the proposer reads. The text of a refusal names no parent that the proposer does not read:
 * - A given parent that the proposer does not read gets the text of a parent that does not exist.
 * - A join that is wider than a filled parent gets a text with no parent.
 * - The removal of a parent names only the children that the proposer reads.
 * The change of a good result holds its parent. Give it to the proposer through `withoutHiddenParent`.
 */
export function proposeWorkspaceChange(model: PendingModel, request: WorkspaceChangeRequest, reads: ReadsWorkspace = () => true): WorkspaceChangeResult {
  if (request.parent !== undefined && !reads(request.parent)) return { ok: false, problem: `the parent "${request.parent}" is not a workspace.` };
  const { sides, access, parent } = request.kind === "join" ? filledJoin(model, request) : request;
  const change: WorkspaceChange = {
    id: request.id,
    kind: request.kind,
    workspace: request.workspace,
    ...(request.person === undefined ? {} : { person: request.person }),
    ...(request.role === undefined ? {} : { role: request.role }),
    ...(request.title === undefined ? {} : { title: request.title }),
    ...(parent === undefined ? {} : { parent }),
    ...(sides === undefined ? {} : { sides: [...sides] }),
    ...(access === undefined ? {} : { access: [...access] }),
    ...(request.read === undefined ? {} : { read: [...request.read] }),
    ...(request.write === undefined ? {} : { write: [...request.write] }),
    ...(request.reverts === undefined ? {} : { reverts: request.reverts }),
    by: request.by,
    at: request.at,
    why: request.why,
  };
  const problems = workspaceChangeProblems(model, change, reads);
  if (problems.length > 0) return { ok: false, problem: proposerText(problems, change, reads) };
  return { ok: true, change, state: "open" };
}

/**
 * This function adds the decision to an open change. An approval gives the model after the change. The model can change after the
 * proposal, so an approval checks the change against the model at the time of the decision. A reject needs a reason. A change has one decision.
 */
export function decideWorkspaceChange(model: PendingModel, change: WorkspaceChange, decision: WorkspaceDecision): WorkspaceChangeResult {
  const state = workspaceChangeState(change);
  if (state !== "open") return { ok: false, problem: `the change "${change.id}" is ${state} already. Make a new change.` };
  if (!ISO.test(decision.at)) return { ok: false, problem: `give "at" as an ISO time in UTC.` };
  if (decision.verdict === "reject" && (decision.why ?? "").trim() === "") return { ok: false, problem: "tell why you reject, in one line." };
  const decided: WorkspaceChange = { ...change, decision };
  if (decision.verdict === "reject") return { ok: true, change: decided, state: "rejected" };
  const problems = workspaceChangeProblems(model, change);
  if (problems.length > 0) return { ok: false, problem: `the change no longer fits the model: ${problems.join(" ")}` };
  return { ok: true, change: decided, state: "approved", model: applyWorkspaceChange(model, change) };
}

/** This test tells if a role is one of the built-in roles of a member change. */
function isBuiltInRole(role: string): boolean {
  return (MEMBER_CHANGE_ROLES as readonly string[]).includes(role);
}

/** This test tells if a role has the form of a role id. A stored change can name a role that the model removed later. */
export function isRoleId(role: string): boolean {
  return ID_PATTERN.test(role);
}

/** This function reads the grant and the agent of a decision, or gives undefined for a bad value. A session that is not a text is absent. */
function delegateOf(value: unknown): ChangeDelegate | undefined {
  if (!isRecord(value)) return undefined;
  const grant = readText(value["grant"]);
  const agent = readText(value["agent"]);
  const session = readText(value["session"]);
  return grant === undefined || agent === undefined ? undefined : { grant, agent, ...(session === undefined ? {} : { session }) };
}

/**
 * This function reads a change from a value of unknown type, for example a parsed JSON document. It gives undefined for a bad value.
 * `isRole` tests the role of a member change. The default takes only the built-in roles. A model with its own roles uses `isRoleId`.
 */
export function parseWorkspaceChange(value: unknown, isRole: (role: string) => boolean = isBuiltInRole): WorkspaceChange | undefined {
  if (!isRecord(value)) return undefined;
  const id = readText(value["id"]);
  const kind = value["kind"];
  const workspace = readText(value["workspace"]);
  const by = readText(value["by"]);
  const at = readText(value["at"]);
  const why = readText(value["why"]);
  if (id === undefined || workspace === undefined || by === undefined || at === undefined || why === undefined) return undefined;
  if (!(CHANGE_KINDS as readonly unknown[]).includes(kind)) return undefined;
  const person = value["person"] === undefined ? undefined : readText(value["person"]);
  if (value["person"] !== undefined && person === undefined) return undefined;
  const role = value["role"];
  if (role !== undefined && (typeof role !== "string" || !isRole(role))) return undefined;
  const title = value["title"] === undefined ? undefined : readText(value["title"]);
  if (value["title"] !== undefined && title === undefined) return undefined;
  const sides = value["sides"] === undefined ? undefined : textsOf(value["sides"]);
  if (value["sides"] !== undefined && sides === undefined) return undefined;
  const access = value["access"] === undefined ? undefined : textsOf(value["access"]);
  if (value["access"] !== undefined && (access === undefined || !access.every((item) => (ACCESS as readonly string[]).includes(item)))) return undefined;
  const parent = value["parent"] === undefined ? undefined : readText(value["parent"]);
  if (value["parent"] !== undefined && parent === undefined) return undefined;
  const read = value["read"] === undefined ? undefined : textsOf(value["read"]);
  const write = value["write"] === undefined ? undefined : textsOf(value["write"]);
  if ((value["read"] !== undefined && read === undefined) || (value["write"] !== undefined && write === undefined)) return undefined;
  const reverts = value["reverts"] === undefined ? undefined : readText(value["reverts"]);
  if (value["reverts"] !== undefined && reverts === undefined) return undefined;
  const child = value["child"] === undefined ? undefined : readText(value["child"]);
  if (value["child"] !== undefined && (child === undefined || kind !== "join")) return undefined;
  let decision: WorkspaceDecision | undefined;
  if (value["decision"] !== undefined) {
    const raw = value["decision"];
    if (!isRecord(raw)) return undefined;
    const verdict = raw["verdict"];
    const decider = readText(raw["by"]);
    const when = readText(raw["at"]);
    if ((verdict !== "approve" && verdict !== "reject") || decider === undefined || when === undefined) return undefined;
    const reason = readText(raw["why"]);
    // An act with a bad grant or a bad role is no decision. As a decision of the person, it hides the agent
    const under = delegateOf(raw["under"]);
    if (raw["under"] !== undefined && under === undefined) return undefined;
    const before = raw["before"];
    if (before !== undefined && (typeof before !== "string" || !isRole(before))) return undefined;
    decision = {
      verdict,
      by: decider,
      at: when,
      ...(reason === undefined ? {} : { why: reason }),
      ...(under === undefined ? {} : { under }),
      ...(before === undefined ? {} : { before: before as MemberChangeRole }),
    };
  }
  // No decision can apply a nest: the approval of a proposal does not give the parent. So an open or a rejected nest is not a change
  if (child !== undefined && decision?.verdict !== "approve") return undefined;
  return {
    id,
    kind: kind as WorkspaceChangeKind,
    workspace,
    ...(person === undefined ? {} : { person }),
    ...(role === undefined ? {} : { role: role as MemberChangeRole }),
    ...(title === undefined ? {} : { title }),
    ...(parent === undefined ? {} : { parent }),
    ...(sides === undefined ? {} : { sides }),
    ...(access === undefined ? {} : { access: access as Access[] }),
    ...(read === undefined ? {} : { read }),
    ...(write === undefined ? {} : { write }),
    ...(child === undefined ? {} : { child }),
    ...(reverts === undefined ? {} : { reverts }),
    by,
    at,
    why,
    ...(decision === undefined ? {} : { decision }),
  };
}
