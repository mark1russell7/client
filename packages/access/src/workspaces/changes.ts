/**
 * The changes of members, roles and grants as data: the typed changes of a workspace model, their guard and their event.
 *
 * - A change is one record: set or remove a member, set or remove a role, set or revoke a grant, or hand over an owner. `checkChange` decides it and gives the next model.
 * - The guard reads the model before the change. The engine of the workspace policy gives each right: no second rule set.
 *   A change of a member needs `admin` on the workspace. A change of a grant needs `share` on the workspace that the grant reaches.
 *   A change of a role needs `admin` on each workspace where the role applies, before and after the change.
 * - A person cannot raise their own role, also not through the definition of a role. The check comes before the right, so it also holds for a custom role with `admin`.
 * - Each change of rights needs a step-up: a passkey of an owner of the workspace, recent and of the actor. The host verifies the passkey.
 *   Only the role `owner` counts. A custom role with `admin` or `share` confirms no change.
 * - The next model must have no problem of `modelProblems`. Thus no change leaves a workspace without an owner.
 * - The module is pure. It reads no clock and no store: the caller gives the time and the model.
 */

import type { Right } from "../access.js";
import { memberships, readable } from "./checks.js";
import { nestJoin } from "./joins.js";
import { modelProblems, workspaceById, type Grant, type GrantAccess, type Member, type WorkspaceModel } from "./model.js";
import { canIn, personSubject, workspaceAccess } from "./policy.js";
import { recordGrantsOf, recordGrantState, type RecordGrantState, type RecordRef } from "./records.js";
import { DEFAULT_ROLES, MEMBER_ROLES, ROLE_RIGHTS, roleApplies, roleGives, roleRights, WORKSPACE_RIGHTS, type MemberRole, type Role } from "./roles.js";

/** The kinds of a change. */
export const CHANGE_KINDS: readonly ["member.set", "member.remove", "grant.set", "grant.revoke", "role.set", "role.remove", "owner.handover"] = [
  "member.set",
  "member.remove",
  "grant.set",
  "grant.revoke",
  "role.set",
  "role.remove",
  "owner.handover",
];
export type ChangeKind = (typeof CHANGE_KINDS)[number];

/** One typed change of the members, the roles or the grants of a model. */
export type PeopleChange =
  /** The person becomes a member of the workspace with the role, or the member gets the new role. */
  | { readonly kind: "member.set"; readonly workspace: string; readonly person: string; readonly role: MemberRole }
  /** The membership of the person in the workspace stops. */
  | { readonly kind: "member.remove"; readonly workspace: string; readonly person: string }
  /** The workspace `from` gets the access in the workspace `to`. The grant replaces the grant of the same pair. With no `why`, the reason of the old grant stays. */
  | { readonly kind: "grant.set"; readonly from: string; readonly to: string; readonly access: readonly GrantAccess[]; readonly why?: string | undefined }
  /** The grant of the pair stops. When `from` is then a second join of its sides, it gets the other join as its parent (`nestJoin`). */
  | { readonly kind: "grant.revoke"; readonly from: string; readonly to: string }
  /** The model gets the role, or the role replaces the role of the same id. `workspace` is one workspace where the role applies: the event of the change goes there. */
  | { readonly kind: "role.set"; readonly workspace: string; readonly role: Role }
  /** The role with the id `role` stops. No member can have it. `workspace` is one workspace where the role applies. */
  | { readonly kind: "role.remove"; readonly workspace: string; readonly role: string }
  /**
   * The person takes the place of the owner `from` in the workspace, in one step. The membership of `from` stops, and `from`
   * is no longer the priority. A home of `from` in the workspace goes away. Thus a workspace with one member, for example the fallback, can get another owner.
   */
  | { readonly kind: "owner.handover"; readonly workspace: string; readonly from: string; readonly person: string };

/**
 * The proof of a step-up that the host verified: a passkey assertion of `person` at the time `at`, in milliseconds since the epoch.
 * The host makes this record only after the check of the assertion. The guard does not read a passkey.
 */
export interface StepUp {
  readonly person: string;
  readonly method: "passkey";
  readonly at: number;
}

/** The longest age of a step-up: 5 minutes. */
export const STEP_UP_MAX_AGE_MS: number = 300_000;

/** The most milliseconds that the time of a step-up can be after the time of the check: 30 seconds of clock skew. */
export const STEP_UP_MAX_SKEW_MS: number = 30_000;

/** One request of a change. */
export interface ChangeRequest {
  /** The person that asks for the change. The host proves the person. Absent: anonymous, which changes nothing. */
  readonly actor: string | undefined;
  readonly change: PeopleChange;
  /** The step-up of the request. Absent: no step-up. */
  readonly stepUp?: StepUp | undefined;
  /** The time of the check, in milliseconds since the epoch. A time that is not a finite number refuses the change. */
  readonly now: number;
  /**
   * True: the actor must read the source of a new grant. An unknown source and a source that the actor does not read then give one answer.
   * Thus the answer does not tell if a workspace exists. Absent: each workspace of the model can be the source.
   */
  readonly readableSource?: boolean | undefined;
}

/**
 * The codes of a refused change.
 *
 * - `actor`: the actor is not a person of the model. The guard checks the actor first.
 * - `model`: the model before the change has a problem, or the next model has a problem.
 * - `self-raise`: the actor asks for a higher role for their own membership, or for a definition that gives their own role a new right.
 * - `right`: the actor does not have the right that the change needs.
 * - `owner`: the actor has the right through a custom role, but is not an owner of the workspace. A passkey does not help.
 * - `step-up`: the request has no recent passkey step-up of the actor. The actor confirms, then sends the change again.
 */
export const REFUSAL_CODES: readonly ["model", "actor", "self-raise", "right", "step-up", "owner"] = ["model", "actor", "self-raise", "right", "step-up", "owner"];
export type RefusalCode = (typeof REFUSAL_CODES)[number];

/** The state that a change replaces: the member, the grant or the role before the change. Null: there was none. */
export type ChangeBefore = Member | Grant | Role | null;

/** A record grant whose state changes with a change of the owners of its home. The removal of an owner can make a grant active that this owner did not approve. */
export interface RecordGrantChange {
  readonly record: RecordRef;
  readonly home: string;
  readonly grantee: string;
  readonly before: RecordGrantState;
  readonly after: RecordGrantState;
}

/**
 * The decision of a change.
 *
 * - `ok: true`: the guard accepts the change. `changed` is false when the next model is the same as the model before.
 * - `ok: false`: the guard refuses the change for `code`. `problems` gives each problem of the model or of the next model.
 *   A problem line can name each person, login and workspace of the model. Thus a host does not give the lines to each caller.
 * - `recordGrants` gives each record grant whose state changes. Absent: no state changes.
 */
export type ChangeDecision =
  | { readonly ok: true; readonly changed: boolean; readonly model: WorkspaceModel; readonly workspace: string; readonly right: Right; readonly before: ChangeBefore; readonly recordGrants?: readonly RecordGrantChange[] | undefined }
  | { readonly ok: false; readonly code: RefusalCode; readonly why: string; readonly workspace: string; readonly problems?: readonly string[] | undefined };

/**
 * This function gives the workspace whose access list the change edits. It is the workspace of a member or of a role change,
 * or the target of a grant.
 */
export function changeWorkspace(change: PeopleChange): string {
  return change.kind === "grant.set" || change.kind === "grant.revoke" ? change.to : change.workspace;
}

/** This function gives the right that the change needs on its workspaces: `admin` for a member or a role, `share` for a grant. */
export function changeRight(change: PeopleChange): Right {
  return change.kind === "grant.set" || change.kind === "grant.revoke" ? "share" : "admin";
}

/** This function gives the role of a model with the id, also a built-in role, or undefined. */
function roleById(model: WorkspaceModel, id: string): Role | undefined {
  return DEFAULT_ROLES.find((role) => role.id === id) ?? model.memberRoles?.find((role) => role.id === id);
}

/**
 * This function gives the workspaces whose rights the change can edit, in the order of the model. A change of a member or a
 * grant has one. A change of a role has each workspace of the model where the role applies, before or after the change.
 * A role with no list of workspaces applies in each one. The removal of an unknown role has none.
 */
export function changeWorkspaces(model: WorkspaceModel, change: PeopleChange): readonly string[] {
  if (change.kind !== "role.set" && change.kind !== "role.remove") return [changeWorkspace(change)];
  const before = roleById(model, change.kind === "role.set" ? change.role.id : change.role);
  const roles = [...(before !== undefined ? [before] : []), ...(change.kind === "role.set" ? [change.role] : [])];
  return model.workspaces.map((workspace) => workspace.id).filter((id) => roles.some((role) => roleApplies(role, id)));
}

/**
 * The rank of a role in a workspace: a higher rank gives more rights. No role has the rank -1.
 *
 * - The role `owner` has the highest rank, and no other role has it. Thus a change from another role to `owner` is a raise.
 * - Each other role has the rank of the highest standard role below `owner` whose rights it holds. For example, a custom role
 *   with `admin` has the rank of `member`.
 * - A role that holds the rights of no standard role has the rank -1, for example a role with `write` only.
 */
function rank(model: WorkspaceModel, role: MemberRole | undefined, workspace: string): number {
  if (role === undefined) return -1;
  const held = MEMBER_ROLES.findIndex((standard) => (standard === "owner" ? role === "owner" : ROLE_RIGHTS[standard].every((right) => roleGives(model, role, workspace, right))));
  return held < 0 ? -1 : MEMBER_ROLES.length - 1 - held;
}

/** This function tells if a person is an owner of a workspace. Only the role `owner` counts, and not a custom role with `admin`. */
function isOwner(model: WorkspaceModel, person: string | undefined, workspace: string): boolean {
  return memberships(model, person).get(workspace) === "owner";
}

/** This function gives the member, the grant or the role that the change replaces, or null. */
export function changeBefore(model: WorkspaceModel, change: PeopleChange): ChangeBefore {
  if (change.kind === "member.set" || change.kind === "member.remove") {
    return workspaceById(model, change.workspace)?.members.find((member) => member.person === change.person) ?? null;
  }
  if (change.kind === "role.set" || change.kind === "role.remove") {
    const id = change.kind === "role.set" ? change.role.id : change.role;
    return model.memberRoles?.find((role) => role.id === id) ?? null;
  }
  if (change.kind === "owner.handover") return workspaceById(model, change.workspace)?.members.find((member) => member.person === change.from) ?? null;
  return model.grants.find((grant) => grant.from === change.from && grant.to === change.to) ?? null;
}

/** This function gives a copy of a role with only the fields of a role, in one order. */
function roleRecord(role: Role): Role {
  return {
    id: role.id,
    title: role.title,
    rights: [...role.rights],
    ...(role.includes !== undefined ? { includes: [...role.includes] } : {}),
    ...(role.workspaces !== undefined ? { workspaces: [...role.workspaces] } : {}),
  };
}

/** This function applies a change to a model with no check. The result is a new model. The input model does not change. */
export function applyChange(model: WorkspaceModel, change: PeopleChange): WorkspaceModel {
  switch (change.kind) {
    case "member.set":
    case "member.remove": {
      const workspaces = model.workspaces.map((workspace) => {
        if (workspace.id !== change.workspace) return workspace;
        if (change.kind === "member.remove") return { ...workspace, members: workspace.members.filter((member) => member.person !== change.person) };
        const index = workspace.members.findIndex((member) => member.person === change.person);
        // The member keeps its place in the list and the fields of the host, so the order of the members stays stable
        const member: Member = { ...workspace.members[index], person: change.person, role: change.role };
        const members = index < 0 ? [...workspace.members, member] : workspace.members.map((item, at) => (at === index ? member : item));
        return { ...workspace, members };
      });
      return { ...model, workspaces };
    }
    case "grant.set": {
      const index = model.grants.findIndex((item) => item.from === change.from && item.to === change.to);
      const why = change.why ?? model.grants[index]?.why;
      const grant: Grant = { from: change.from, to: change.to, access: [...change.access], ...(why !== undefined ? { why } : {}) };
      const grants = index < 0 ? [...model.grants, grant] : model.grants.map((item, at) => (at === index ? grant : item));
      return { ...model, grants };
    }
    case "grant.revoke":
      // A rule about the form of the join tree must not hold an access open, so the same step nests the join
      return nestJoin({ ...model, grants: model.grants.filter((grant) => grant.from !== change.from || grant.to !== change.to) }, change.from);
    case "role.set": {
      const roles = model.memberRoles ?? [];
      const role = roleRecord(change.role);
      const index = roles.findIndex((item) => item.id === role.id);
      return { ...model, memberRoles: index < 0 ? [...roles, role] : roles.map((item, at) => (at === index ? role : item)) };
    }
    case "role.remove":
      return { ...model, memberRoles: (model.memberRoles ?? []).filter((role) => role.id !== change.role) };
    case "owner.handover":
      return handover(model, change.workspace, change.from, change.person);
  }
}

/** This function gives the model where `person` has the place of the owner `from` in the workspace. */
function handover(model: WorkspaceModel, id: string, from: string, person: string): WorkspaceModel {
  if (from === person || !isOwner(model, from, id)) return model;
  const workspaces = model.workspaces.map((workspace) => {
    if (workspace.id !== id) return workspace;
    const members = workspace.members.filter((member) => member.person !== person).map((member): Member => (member.person === from ? { person, role: "owner" } : member));
    return { ...workspace, members, ...(workspace.priority === from ? { priority: person } : {}) };
  });
  const people = model.people.map((one) => {
    if (one.id !== from || one.home !== id) return one;
    const { home: _gone, ...rest } = one;
    return rest;
  });
  return { ...model, people, workspaces };
}

/** This function gives the JSON text of each record, sorted. Thus the order of the records makes no difference. */
function sortedTexts(records: readonly unknown[]): string[] {
  return records.map((record) => JSON.stringify(record)).sort();
}

/** This function gives the rights of a model as one text. The members, the roles, the grants and their lists are sets, so their order does not count. */
function rightsText(model: WorkspaceModel): string {
  const list = (values: readonly string[] | undefined): readonly string[] | null => (values === undefined ? null : [...values].sort());
  return JSON.stringify([
    sortedTexts(model.workspaces.flatMap((workspace) => workspace.members.map((member) => [workspace.id, member.person, member.role]))),
    sortedTexts((model.memberRoles ?? []).map((role) => [role.id, role.title, list(role.rights), list(role.includes), list(role.workspaces)])),
    sortedTexts(model.grants.map((grant) => [grant.from, grant.to, list(grant.access), grant.why ?? null])),
  ]);
}

/** This function tells if two models have the same members, roles and grants. The guard uses it to find a change with no effect. */
function sameRights(a: WorkspaceModel, b: WorkspaceModel): boolean {
  return rightsText(a) === rightsText(b);
}

/** This function gives each record grant whose state is different in the two models. */
function recordGrantChanges(model: WorkspaceModel, next: WorkspaceModel): RecordGrantChange[] {
  return recordGrantsOf(model).flatMap((grant) => {
    const before = recordGrantState(model, grant);
    const after = recordGrantState(next, grant);
    return before === after ? [] : [{ record: grant.record, home: grant.home, grantee: grant.grantee, before, after }];
  });
}

/**
 * This function tells if a change raises the actor. A new role of their own membership is a raise when its rank is higher.
 * The definition of a role is a raise when a role of the actor gives a new right in one of its workspaces. An inclusion counts too.
 */
function raisesActor(model: WorkspaceModel, actor: string, change: PeopleChange): boolean {
  const mine = memberships(model, actor);
  const given = change.kind === "member.set" ? change.role : change.kind === "owner.handover" ? "owner" : undefined;
  if ((change.kind === "member.set" || change.kind === "owner.handover") && change.person === actor) return rank(model, given, change.workspace) > rank(model, mine.get(change.workspace), change.workspace);
  if (change.kind !== "role.set") return false;
  const next = applyChange(model, change);
  return [...mine].some(([workspace, role]) => WORKSPACE_RIGHTS.all.some((right) => roleGives(next, role, workspace, right) && !roleGives(model, role, workspace, right)));
}

/** This function gives the reason that a change does not fit the workspace, the role or the owner that it names, or undefined. */
function misfitProblem(model: WorkspaceModel, change: PeopleChange, workspaces: readonly string[]): string | undefined {
  if (change.kind === "owner.handover") return isOwner(model, change.from, change.workspace) ? undefined : `"${change.from}" is not an owner of "${change.workspace}". Name the owner who leaves.`;
  if (change.kind !== "role.set" && change.kind !== "role.remove") return undefined;
  const id = change.kind === "role.set" ? change.role.id : change.role;
  if (MEMBER_ROLES.some((role) => role === id)) return `The role "${id}" is built in, and no change can edit it. Use another id.`;
  // The removal of an unknown role has no effect, so it has no workspace
  if (change.kind === "role.remove" && roleById(model, id) === undefined) return undefined;
  if (!workspaces.includes(change.workspace)) return `The role "${id}" does not apply in "${change.workspace}". Send the change with a workspace where the role applies.`;
  return undefined;
}

/** This function gives the reason that a step-up does not hold, or undefined when it holds. */
function stepUpProblem(actor: string, stepUp: StepUp | undefined, now: number): string | undefined {
  if (!Number.isFinite(now)) return "The time of the check is not a time, so no step-up holds. Correct the clock of the host.";
  if (stepUp === undefined) return "A change of rights needs a passkey step-up. Confirm with a passkey, then send the change again.";
  if (stepUp.method !== "passkey") return `The step-up method "${String(stepUp.method)}" is not a passkey. Confirm with a passkey.`;
  if (stepUp.person !== actor) return "The step-up is of another person. The actor of the change must confirm with their own passkey.";
  if (!Number.isFinite(stepUp.at) || stepUp.at > now + STEP_UP_MAX_SKEW_MS) return "The time of the step-up is after the time of the check. Confirm with a passkey again.";
  // A comparison that fails refuses the step-up
  if (!(now - stepUp.at <= STEP_UP_MAX_AGE_MS)) return `The step-up is older than ${STEP_UP_MAX_AGE_MS / 60_000} minutes. Confirm with a passkey again.`;
  return undefined;
}

/**
 * This function decides a change against the model before the change, and gives the next model.
 * A caller writes the next model only when `ok` is true. The checks come in this order.
 * The order is the actor, the model, a raise of the own role and the right of the actor. Then come the owner, the step-up and the next model.
 */
export function checkChange(model: WorkspaceModel, request: ChangeRequest): ChangeDecision {
  const { actor, change } = request;
  const workspace = changeWorkspace(change);
  const right = changeRight(change);
  const refuse = (code: RefusalCode, why: string, problems?: readonly string[]): ChangeDecision => ({ ok: false, code, why, workspace, ...(problems ? { problems } : {}) });
  // The actor check comes first: a caller that is not a person of the model learns nothing about the model, not even its problems
  if (actor === undefined || !model.people.some((person) => person.id === actor)) return refuse("actor", "The actor is not a person of the model. Sign in as a person of the model.");
  const before = modelProblems(model);
  if (before.length > 0) return refuse("model", "The model has problems. Correct the model before a change of rights.", before);
  if (raisesActor(model, actor, change)) {
    return refuse("self-raise", `A person cannot raise their own role. Ask an owner of "${workspace}" to change the role.`);
  }
  if (!canIn(model, right, workspace, personSubject(actor))) {
    return refuse("right", `The change needs the right "${right}" on "${workspace}". Ask an owner of "${workspace}".`);
  }
  // A role can apply in more workspaces than the one of the change. The refusal names none of them, because the actor can have no read there
  const workspaces = changeWorkspaces(model, change);
  if (!workspaces.every((id) => canIn(model, right, id, personSubject(actor)))) {
    return refuse("right", `The change needs the right "${right}" on each workspace where the role applies, before and after the change. Name only workspaces that you own.`);
  }
  // A custom role can give the right, so the check of the owner is here. It comes before the check of the passkey:
  // a person who cannot confirm the change gets no request for a passkey
  for (const id of new Set([workspace, ...workspaces])) {
    if (!isOwner(model, actor, id)) return refuse("owner", `Only an owner of "${id}" can confirm a change of its rights.`);
  }
  const stepUp = stepUpProblem(actor, request.stepUp, request.now);
  if (stepUp !== undefined) return refuse("step-up", stepUp);
  if (request.readableSource === true && change.kind === "grant.set" && !readable(model, actor).has(change.from)) {
    return refuse("model", `"${change.from}" is not a workspace that you read. Name a source that you read.`);
  }
  const misfit = misfitProblem(model, change, workspaces);
  if (misfit !== undefined) return refuse("model", misfit);
  const next = applyChange(model, change);
  const problems = modelProblems(next);
  if (problems.length > 0) return refuse("model", "The change gives the model a problem. Change the request.", problems);
  const recordGrants = recordGrantChanges(model, next);
  return { ok: true, changed: !sameRights(model, next), model: next, workspace, right, before: changeBefore(model, change), ...(recordGrants.length > 0 ? { recordGrants } : {}) };
}

/** The answer of `explainRight`: the decision of the engine and the facts that give it. */
export interface RightExplanation {
  readonly person: string;
  readonly right: Right;
  readonly workspace: string;
  readonly ok: boolean;
  /** The role of the person in the workspace. Absent: the person is not a member. */
  readonly role?: MemberRole | undefined;
  /** The rights that the role gives. */
  readonly roleRights: readonly Right[];
  /** The rights that the role gives, with each right that they imply. */
  readonly rights: readonly Right[];
  /** Why, in one or two sentences. */
  readonly why: string;
}

/**
 * This function tells why a person has or does not have a right in a workspace. The engine gives the decision, and the role gives the why.
 * With `viewer`, the person who reads the answer, an unknown person and a person who is not a member get the same words.
 * Thus the answer does not tell the viewer if a person exists. Without it, the answer names an unknown person as unknown.
 */
export function explainRight(model: WorkspaceModel, person: string, right: Right, workspace: string, viewer?: string): RightExplanation {
  const ok = canIn(model, right, workspace, personSubject(person));
  const base = { person, right, workspace, ok };
  if (workspaceById(model, workspace) === undefined) return { ...base, roleRights: [], rights: [], why: `"${workspace}" is not a workspace of the model.` };
  if (viewer === undefined && !model.people.some((item) => item.id === person)) return { ...base, roleRights: [], rights: [], why: `"${person}" is not a person of the model.` };
  const role = memberships(model, person).get(workspace);
  if (role === undefined) {
    return { ...base, roleRights: [], rights: [], why: `"${person}" is not a member of "${workspace}". A person gets a right only through a membership. A grant gives a person no right.` };
  }
  const named = roleRights(model, role, workspace);
  const rights = [...workspaceAccess.implied(named)];
  const builtIn = MEMBER_ROLES.some((standard) => standard === role);
  const has = builtIn ? `"${person}" is ${role === "owner" ? "an" : "a"} ${role} of "${workspace}".` : `"${person}" has the role "${role}" in "${workspace}".`;
  if (named.length === 0) return { ...base, role, roleRights: named, rights, why: `${has} The role "${role}" gives no right in "${workspace}".` };
  const gives = `The role "${role}" gives ${named.join(" and ")}${rights.length > named.length ? `, which gives ${rights.filter((item) => !named.includes(item)).join(", ")}` : ""}.`;
  return { ...base, role, roleRights: named, rights, why: `${has} ${gives} ${ok ? `Thus "${person}" has "${right}".` : `"${right}" is not one of them.`}` };
}

/** The view of one workspace in a list of people: its members and the grants into and out of it. */
export interface PeopleWorkspaceView {
  readonly id: string;
  readonly title: string;
  readonly members: readonly Member[];
  /** The grants that reach this workspace. */
  readonly grantsIn: readonly Grant[];
  /** The grants of this workspace into other workspaces. */
  readonly grantsOut: readonly Grant[];
  /** True when the viewer can change the members: an owner, with `admin`. */
  readonly canAdmin: boolean;
  /** True when the viewer can change the grants into the workspace: an owner, with `share`. */
  readonly canShare: boolean;
}

/** The view of the people and the rights that one person can read. */
export interface PeopleView {
  readonly people: readonly { readonly id: string; readonly title: string }[];
  readonly workspaces: readonly PeopleWorkspaceView[];
}

/**
 * This function gives the people, the members and the grants of each workspace that the viewer reads.
 * A workspace that the viewer does not read is not in the view.
 * A person who is not a member of a workspace of the view is not in the view.
 * The view has no identity of a person: an identity is a login.
 */
export function peopleView(model: WorkspaceModel, viewer: string | undefined): PeopleView {
  const mine = readable(model, viewer);
  const subject = personSubject(viewer);
  const workspaces = model.workspaces
    .filter((workspace) => mine.has(workspace.id))
    .map((workspace) => ({
      id: workspace.id,
      title: workspace.title,
      members: workspace.members,
      grantsIn: model.grants.filter((grant) => grant.to === workspace.id),
      grantsOut: model.grants.filter((grant) => grant.from === workspace.id),
      canAdmin: canIn(model, "admin", workspace.id, subject) && isOwner(model, viewer, workspace.id),
      canShare: canIn(model, "share", workspace.id, subject) && isOwner(model, viewer, workspace.id),
    }));
  const shown = new Set(workspaces.flatMap((workspace) => workspace.members.map((member) => member.person)));
  return { people: model.people.filter((person) => shown.has(person.id)).map((person) => ({ id: person.id, title: person.title })), workspaces };
}

/** The prefix of the type of each event of a change. */
export const CHANGE_EVENT_PREFIX = "access.";

/**
 * The event of one accepted change. A host appends it to its event log in the same step as the write of the next model.
 * Its type is `access.<kind>`, for example `access.member.set`. It names the actor, so it is audit data, not telemetry.
 */
export interface PeopleEvent {
  readonly type: `access.${ChangeKind}`;
  /** The workspace whose access list the change edits. */
  readonly workspace: string;
  /** The time of the change: RFC 3339 in UTC with milliseconds. */
  readonly time: string;
  readonly actor: string;
  readonly change: PeopleChange;
  readonly before: ChangeBefore;
  /** Each workspace where the role of a role change applies, before or after the change. Absent: a change of a member or a grant, which has one workspace. */
  readonly workspaces?: readonly string[] | undefined;
  /** Each record grant whose state changes with the change (`ChangeDecision`). Absent: no state changes. */
  readonly recordGrants?: readonly RecordGrantChange[] | undefined;
  /** The W3C `traceparent` of the span of the change. Absent: the change had no recorded span. */
  readonly traceparent?: string | undefined;
}

/**
 * This function gives the event of an accepted change. `workspaces` is the result of `changeWorkspaces` for the model before
 * the change. The event of a role change holds it. `recordGrants` is the field of the decision.
 */
export function changeEvent(
  request: ChangeRequest & { readonly actor: string },
  before: ChangeBefore,
  traceparent?: string,
  workspaces?: readonly string[],
  recordGrants?: readonly RecordGrantChange[],
): PeopleEvent {
  const ofRole = request.change.kind === "role.set" || request.change.kind === "role.remove";
  return {
    type: `${CHANGE_EVENT_PREFIX}${request.change.kind}`,
    workspace: changeWorkspace(request.change),
    time: new Date(request.now).toISOString(),
    actor: request.actor,
    change: request.change,
    before,
    ...(ofRole && workspaces !== undefined ? { workspaces } : {}),
    ...(recordGrants !== undefined && recordGrants.length > 0 ? { recordGrants } : {}),
    ...(traceparent !== undefined ? { traceparent } : {}),
  };
}
