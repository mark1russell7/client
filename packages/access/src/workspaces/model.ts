/**
 * The model of workspaces: people, workspaces, their members, the grants between workspaces, the budget shares and the label rules.
 *
 * - A workspace is a scope of records and of usage. Each record has one workspace, its label (labels.ts).
 * - A person reads and writes a workspace only through a membership (policy.ts and checks.ts). The membership has a role:
 *   `owner`, `member`, `reader` or a role of the model (roles.ts).
 * - A grant lets one workspace read or write another workspace. Only an automation that runs as a workspace uses a grant.
 *   A grant gives a person no right: thus a member of a join does not read the sides through the grants of the join.
 * - A join is an ordinary workspace whose grants reach each side of the join, two or more. The model has no kind of workspace.
 * - A workspace can name a parent: a child organizes the work of its parent. The parent gives no right (joins.ts).
 * - The budget share of a workspace is a percent of the weekly usage. The shares of all workspaces add up to 100.
 * - The fallback of the label rules has one member, its owner, and no grant reaches it. Thus a missed rule hides a record.
 * - The module is pure. It names no app, no person and no workspace. The data comes from the caller.
 */

import { identityKey } from "../access.js";
import { ACCESS, ALL, ID_PATTERN } from "./ids.js";
import { joinProblems } from "./joins.js";
import { patternProblem } from "./patterns.js";
import { recordGrantProblems } from "./record-problems.js";
import { roleApplies, roleGives, roleProblems, rolesOf, type MemberRole, type Role } from "./roles.js";
import { shapeProblems } from "./shape.js";

export { ACCESS, ID_PATTERN } from "./ids.js";

/** One kind of access of a grant. The name differs from the class `Access` of the engine. */
export type GrantAccess = (typeof ACCESS)[number];

/** One person. `identities` are the names that an app gives to the person, for example a login. */
export interface Person {
  readonly id: string;
  readonly title: string;
  readonly identities: readonly string[];
  /** The workspace of a new record of the person when the person picks none, for example the workspace of a request. The person must write it. */
  readonly home?: string | undefined;
}

/** One member of a workspace. */
export interface Member {
  readonly person: string;
  /** A built-in role, or the id of a role of `memberRoles` in the model. */
  readonly role: MemberRole;
}

/** The budget of a workspace: `share` percent of the weekly usage, and up to `flex` percent more when the week has room. */
export interface Budget {
  readonly share: number;
  readonly flex?: number | undefined;
}

/** One workspace. `priority` is the person whose work comes first in it. `responder` is the id of its responder profile. */
export interface Workspace {
  readonly id: string;
  readonly title: string;
  readonly summary?: string | undefined;
  readonly members: readonly Member[];
  readonly priority?: string | undefined;
  readonly budget: Budget;
  readonly responder?: string | undefined;
  /**
   * True: each selection of a reader keeps this workspace, for example a workspace of shared tools.
   * A selection keeps only what the person reads, so the flag widens no read.
   */
  readonly everywhere?: boolean | undefined;
  /**
   * The parent of a sub-workspace, for example a directional join under the canonical join of its sides (joins.ts).
   * The parent gives no right: a child reaches only through its own grants, and each of them stays inside the scope of the parent.
   */
  readonly parent?: string | undefined;
}

/** One grant: the workspace `from` can do each access of `access` in the workspace `to`. A chain of grants gives no access. */
export interface Grant {
  readonly from: string;
  readonly to: string;
  readonly access: readonly GrantAccess[];
  /** Why the grant exists, in one line. */
  readonly why?: string | undefined;
}

/** The value of one attribute in a rule: a glob, or a list of globs of which one must match. */
export type RulePattern = string | readonly string[];

/** One label rule: a record whose attributes match each pattern of `when` goes to `workspace`. */
export interface LabelRule {
  readonly when: Readonly<Record<string, RulePattern>>;
  readonly workspace: string;
  readonly why: string;
}

/** The label rules. The first rule that matches decides. `fallback` gets each record that no rule matches. */
export interface LabelRules {
  readonly rules: readonly LabelRule[];
  readonly fallback: string;
}

/** The whole model. */
export interface WorkspaceModel {
  readonly people: readonly Person[];
  /** The custom roles of the model. The built-in roles are always there (`DEFAULT_ROLES`). */
  readonly memberRoles?: readonly Role[] | undefined;
  readonly workspaces: readonly Workspace[];
  readonly grants: readonly Grant[];
  readonly labels: LabelRules;
}

/** The tolerance of the sum of the shares. */
const SHARE_EPSILON = 1e-9;

function isNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function patternsOf(pattern: RulePattern): readonly string[] {
  // A pattern of a wrong type has no glob, and the check gives its problem
  return typeof pattern === "string" ? [pattern] : Array.isArray(pattern) ? (pattern as readonly string[]) : [];
}

/**
 * This function gives each problem of a model, one line each, with the fix in the line. An empty list means a good model.
 * A caller that gets a problem uses no part of the model: a bad model must hide records, not show them.
 *
 * - A model with a missing part or a field of a wrong type gives the lines of its form, and no other line.
 * - A model with `recordGrants` also gives the problems of its record grants.
 * - `soundModel` holds a good result in the type, so a caller checks a model one time.
 */
export function modelProblems(model: WorkspaceModel): string[] {
  const problems: string[] = shapeProblems(model);
  if (problems.length > 0) return problems;
  const people = new Set<string>();
  const identities = new Map<string, string>();
  for (const person of model.people) {
    if (!ID_PATTERN.test(person.id)) problems.push(`person "${person.id}": the id must be small letters, digits and "-", 1 to 40 characters.`);
    if (people.has(person.id)) problems.push(`person "${person.id}": the id is used two times. Give each person one record.`);
    people.add(person.id);
    if (person.title.trim() === "") problems.push(`person "${person.id}": give the person a title.`);
    for (const identity of person.identities) {
      const key = identityKey(identity);
      if (key === "") problems.push(`person "${person.id}": an identity is empty. Remove it.`);
      const other = identities.get(key);
      if (other !== undefined && other !== person.id) problems.push(`identity "${identity}": it is of "${other}" and of "${person.id}". Give it to one person.`);
      identities.set(key, person.id);
    }
  }
  const workspaces = new Set<string>();
  const roles = rolesOf(model);
  let shares = 0;
  for (const workspace of model.workspaces) {
    const name = `workspace "${workspace.id}"`;
    if (!ID_PATTERN.test(workspace.id)) problems.push(`${name}: the id must be small letters, digits and "-", 1 to 40 characters.`);
    if (workspace.id === ALL) problems.push(`${name}: the id "${ALL}" is the choice of each workspace on a switcher. Give the workspace another id.`);
    if (workspaces.has(workspace.id)) problems.push(`${name}: the id is used two times. Give each workspace one record.`);
    workspaces.add(workspace.id);
    if (workspace.title.trim() === "") problems.push(`${name}: give the workspace a title.`);
    const seen = new Set<string>();
    for (const member of workspace.members) {
      if (!people.has(member.person)) problems.push(`${name}: the member "${member.person}" is not a person of the model. Add the person or remove the member.`);
      if (seen.has(member.person)) problems.push(`${name}: the member "${member.person}" is there two times. Keep one membership.`);
      seen.add(member.person);
      const role = roles.get(member.role);
      if (role === undefined) problems.push(`${name}: the role "${member.role}" of "${member.person}" is not ${[...roles.keys()].join(", ")}.`);
      else if (!roleApplies(role, workspace.id)) problems.push(`${name}: the role "${member.role}" of "${member.person}" does not apply in this workspace. Give another role, or apply the role here.`);
    }
    if (!workspace.members.some((member) => member.role === "owner")) problems.push(`${name}: give the workspace at least one owner.`);
    if (workspace.priority !== undefined && !seen.has(workspace.priority)) problems.push(`${name}: the priority "${workspace.priority}" is not a member. Make the person a member, or remove the priority.`);
    const { share, flex } = workspace.budget;
    if (!isNumber(share) || share < 0 || share > 100) problems.push(`${name}: the share must be a number from 0 to 100.`);
    else shares += share;
    if (flex !== undefined && (!isNumber(flex) || flex < 0 || (isNumber(share) && share + flex > 100))) problems.push(`${name}: the flex must be 0 or more, and the share plus the flex 100 or less.`);
  }
  if (model.workspaces.length > 0 && Math.abs(shares - 100) > SHARE_EPSILON) problems.push(`The shares add up to ${shares}, not 100. Change the shares.`);
  const pairs = new Set<string>();
  for (const grant of model.grants) {
    const name = `grant "${grant.from}" to "${grant.to}"`;
    if (!workspaces.has(grant.from)) problems.push(`${name}: "${grant.from}" is not a workspace.`);
    if (!workspaces.has(grant.to)) problems.push(`${name}: "${grant.to}" is not a workspace.`);
    if (grant.from === grant.to) problems.push(`${name}: a workspace always reads and writes itself. Remove the grant.`);
    if (pairs.has(`${grant.from}\u0000${grant.to}`)) problems.push(`${name}: the pair is there two times. Keep one grant for each pair.`);
    pairs.add(`${grant.from}\u0000${grant.to}`);
    if (grant.access.length === 0) problems.push(`${name}: give at least one access (${ACCESS.join(", ")}), or remove the grant.`);
    for (const access of grant.access) if (!(ACCESS as readonly string[]).includes(access)) problems.push(`${name}: the access "${access}" is not ${ACCESS.join(" or ")}.`);
    if (new Set(grant.access).size !== grant.access.length) problems.push(`${name}: an access is there two times.`);
  }
  for (const person of model.people) {
    if (person.home === undefined) continue;
    const home = model.workspaces.find((workspace) => workspace.id === person.home);
    const role = home?.members.find((member) => member.person === person.id)?.role;
    if (home === undefined) problems.push(`person "${person.id}": the home "${person.home}" is not a workspace.`);
    else if (role === undefined || !roleGives(model, role, home.id, "write")) problems.push(`person "${person.id}": the person does not write the home "${person.home}". Make the person an owner or a member, or change the home.`);
  }
  if (!workspaces.has(model.labels.fallback)) problems.push(`The fallback "${model.labels.fallback}" of the label rules is not a workspace.`);
  // Default deny: a record that no rule matches is hidden from each person but the owner of the fallback, and from each other workspace.
  const fallback = model.workspaces.find((space) => space.id === model.labels.fallback);
  if (fallback !== undefined && (fallback.members.length !== 1 || fallback.members[0]?.role !== "owner")) {
    problems.push(`The fallback "${fallback.id}" of the label rules has ${fallback.members.length === 1 ? `1 ${fallback.members[0]?.role ?? ""}` : `${fallback.members.length} members`}. Give it one member, its owner, so that a missed rule hides a record.`);
  }
  for (const grant of model.grants) {
    if (grant.to === model.labels.fallback) problems.push(`grant "${grant.from}" to "${grant.to}": no grant can reach the fallback of the label rules, so that a missed rule hides a record.`);
  }
  model.labels.rules.forEach((rule, index) => {
    const name = `label rule ${index + 1}`;
    if (!workspaces.has(rule.workspace)) problems.push(`${name}: "${rule.workspace}" is not a workspace.`);
    if (Object.keys(rule.when).length === 0) problems.push(`${name}: give at least one attribute in "when". A rule for each record is the fallback.`);
    for (const [key, pattern] of Object.entries(rule.when)) {
      const list = patternsOf(pattern);
      if (list.length === 0 || list.some((item) => typeof item !== "string" || item.trim() === "")) problems.push(`${name}: the attribute "${key}" needs a pattern with text.`);
      for (const item of list) {
        const problem = typeof item === "string" ? patternProblem(item) : undefined;
        if (problem !== undefined) problems.push(`${name}: the attribute "${key}" has the pattern "${item}", and ${problem}`);
      }
    }
    if (rule.why.trim() === "") problems.push(`${name}: tell why in "why".`);
  });
  problems.push(...joinProblems(model), ...roleProblems(model), ...recordGrantProblems(model));
  return problems;
}

declare const SOUND: unique symbol;

/** A model with no problem. Only `soundModel` gives this type, so a function that takes it needs no check of the model. */
export type SoundModel<TModel extends WorkspaceModel = WorkspaceModel> = TModel & { readonly [SOUND]: true };

/** The result of `soundModel`: the model with no problem, or its problems. */
export type SoundModelResult<TModel extends WorkspaceModel = WorkspaceModel> =
  | { readonly ok: true; readonly model: SoundModel<TModel> }
  | { readonly ok: false; readonly problems: readonly string[] };

const sound = new WeakSet<WorkspaceModel>();

/** This function freezes a value and each value in it. A frozen value can hold a part that is not frozen, so `seen` stops a cycle. */
function freezeAll(value: unknown, seen = new Set<object>()): void {
  if (typeof value !== "object" || value === null || seen.has(value)) return;
  seen.add(value);
  Object.freeze(value);
  for (const part of Object.values(value)) freezeAll(part, seen);
}

/**
 * This function checks a model one time and gives it the type `SoundModel`. Call it for each version of a stored model.
 *
 * - It freezes the model and each part of it. The checks keep an index for each model, so a model must not change in place.
 * - A second call with the same model gives the result with no new check.
 */
export function soundModel<TModel extends WorkspaceModel>(model: TModel): SoundModelResult<TModel> {
  if (!sound.has(model)) {
    const problems = modelProblems(model);
    if (problems.length > 0) return { ok: false, problems };
    freezeAll(model);
    sound.add(model);
  }
  return { ok: true, model: model as SoundModel<TModel> };
}

/** This function tells if `soundModel` accepted the model. */
export function isSoundModel<TModel extends WorkspaceModel>(model: TModel): model is SoundModel<TModel> {
  return sound.has(model);
}

const workspaceIndex = new WeakMap<WorkspaceModel, ReadonlyMap<string, Workspace>>();

/** This function gives the workspace of an id, or undefined. An index for each model makes each look-up quick. */
export function workspaceById(model: WorkspaceModel, id: string): Workspace | undefined {
  let index = workspaceIndex.get(model);
  if (index === undefined) {
    // The first record of an id wins, as in a search from the start. modelProblems refuses a model with two records of one id.
    index = new Map([...model.workspaces].reverse().map((workspace) => [workspace.id, workspace] as const));
    workspaceIndex.set(model, index);
  }
  return index.get(id);
}

/** This function gives the person of an identity, for example a login, or undefined. The case of the letters does not count. */
export function personOf(model: WorkspaceModel, identity: string): Person | undefined {
  const key = identityKey(identity);
  if (key === "") return undefined;
  return model.people.find((person) => person.identities.some((item) => identityKey(item) === key));
}
