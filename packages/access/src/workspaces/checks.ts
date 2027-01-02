/**
 * The checks of workspaces on the engine: who reads a record, who writes it, and how data moves between workspaces.
 *
 * - Default deny. A person with no membership, a record with no label and a workspace that is not in the model give no access.
 * - A person reads and writes a workspace as the role of the membership gives it (roles.ts). `owner` and `member` write.
 * - A selection narrows what a person sees: a page shows a record only when one of its labels is in the selection.
 * - A record made from records of several workspaces, for example a search result, has all their labels.
 *   A person reads it only when the person reads each of its labels (the intersection rule).
 * - A workspace reads and writes itself. It reads or writes another workspace only through a grant of that pair.
 *   Grants do not chain, and a grant gives a person no right.
 * - Data moves from a workspace `source` to a workspace `target` only through an automation that runs as one workspace.
 *   That workspace must read the source and write the target.
 * - A link to a record that a person does not read shows only the words of `PRIVATE_ITEM`.
 * - A document label can narrow its folder. It cannot widen it.
 *
 * Each decision comes from the engine (policy.ts). The model gives only the order of the results and the words of each reason.
 */

import { ALL } from "./ids.js";
import { workspaceById, type GrantAccess, type Grant, type WorkspaceModel } from "./model.js";
import { canIn, personSubject, workspaceSubject } from "./policy.js";
import type { MemberRole } from "./roles.js";

export { ALL } from "./ids.js";

const NO_ROLES: ReadonlyMap<string, MemberRole> = new Map();
const roleIndex = new WeakMap<WorkspaceModel, ReadonlyMap<string, ReadonlyMap<string, MemberRole>>>();

/** This function gives the role of each person in each workspace, once for each model. The first membership of a pair wins. */
function rolesOfModel(model: WorkspaceModel): ReadonlyMap<string, ReadonlyMap<string, MemberRole>> {
  let index = roleIndex.get(model);
  if (index !== undefined) return index;
  const people = new Map<string, Map<string, MemberRole>>();
  for (const workspace of model.workspaces) {
    for (const member of workspace.members) {
      const roles = people.get(member.person) ?? new Map<string, MemberRole>();
      people.set(member.person, roles);
      if (!roles.has(workspace.id)) roles.set(workspace.id, member.role);
    }
  }
  index = people;
  roleIndex.set(model, index);
  return index;
}

/** This function gives the role of a person in each workspace where the person is a member. A page shows it. The guard of a change also reads it, for the role of the actor. The checks of this file do not use it. */
export function memberships(model: WorkspaceModel, person: string | undefined): ReadonlyMap<string, MemberRole> {
  return person === undefined ? NO_ROLES : (rolesOfModel(model).get(person) ?? NO_ROLES);
}

/** This function gives the ids of the workspaces of a model, once each, in the order of the model. */
function workspaceIds(model: WorkspaceModel): string[] {
  return [...new Set(model.workspaces.map((workspace) => workspace.id))];
}

/** This function gives the workspaces that a person reads, in the order of the model. */
export function readable(model: WorkspaceModel, person: string | undefined): ReadonlySet<string> {
  const subject = personSubject(person);
  return new Set(workspaceIds(model).filter((id) => canIn(model, "read", id, subject)));
}

/** This function gives the workspaces that a person writes, in the order of the model. */
export function writable(model: WorkspaceModel, person: string | undefined): ReadonlySet<string> {
  const subject = personSubject(person);
  return new Set(workspaceIds(model).filter((id) => canIn(model, "write", id, subject)));
}

/**
 * This function gives the selection of a person: the workspaces that the pages show. `all`, an absent choice and a choice that
 * the person does not read give each workspace that the person reads. Thus a stale choice shows the readable records, not more.
 * A choice of one workspace also keeps each workspace with `everywhere` that the person reads.
 */
export function selectionOf(model: WorkspaceModel, person: string | undefined, choice?: string): ReadonlySet<string> {
  const mine = readable(model, person);
  if (choice !== undefined && choice !== ALL && mine.has(choice)) {
    return new Set([choice, ...model.workspaces.filter((workspace) => workspace.everywhere === true && mine.has(workspace.id)).map((workspace) => workspace.id)]);
  }
  return mine;
}

/**
 * This function tells if a person reads a record with the labels `labels`. Each label must be a workspace that the person reads,
 * and one label must be in `selection` when the caller gives it. A record with no label is read by nobody.
 */
export function canRead(model: WorkspaceModel, person: string | undefined, labels: readonly string[], selection?: ReadonlySet<string>): boolean {
  if (labels.length === 0) return false;
  const subject = personSubject(person);
  if (!labels.every((label) => canIn(model, "read", label, subject))) return false;
  return selection === undefined || labels.some((label) => selection.has(label));
}

/** This function tells if a person writes a record of the workspace `label`. */
export function canWrite(model: WorkspaceModel, person: string | undefined, label: string): boolean {
  return canIn(model, "write", label, personSubject(person));
}

/** The workspaces in which a person can put a new record, and the one that the form shows first. */
export interface WriteChoice {
  /** The workspaces that the person writes, in the order of the model. */
  readonly choices: readonly string[];
  /** The selected workspace or else the home of the person, when the person writes it. Null: the label rules give the workspace. */
  readonly preset: string | null;
}

/**
 * This function gives the workspaces in which a person can put a new record, and the preset of the form.
 * `selected`: the workspace that the person selected, for example on a switcher. A new record lands in it when the person writes it.
 */
export function writeChoices(model: WorkspaceModel, person: string | undefined, selected?: string): WriteChoice {
  const mine = writable(model, person);
  const choices = model.workspaces.filter((workspace) => mine.has(workspace.id)).map((workspace) => workspace.id);
  if (selected !== undefined && mine.has(selected)) return { choices, preset: selected };
  const home = model.people.find((one) => one.id === person)?.home;
  return { choices, preset: home !== undefined && mine.has(home) ? home : null };
}

/** The workspace of a new record, or the problem of the pick. */
export type PickResult = { readonly workspace: string | null; readonly problem?: undefined } | { readonly workspace?: undefined; readonly problem: string };

/**
 * This function gives the workspace of a new record of a person. A pick must be a workspace that the person writes.
 * With no pick, it gives the preset of `writeChoices`: the selected workspace, else the home, else null for the label rules.
 */
export function pickWorkspace(model: WorkspaceModel, person: string | undefined, pick: string | undefined, selected?: string): PickResult {
  const { choices, preset } = writeChoices(model, person, selected);
  if (pick === undefined) return { workspace: preset };
  if (choices.includes(pick)) return { workspace: pick };
  return { problem: choices.length > 0 ? `You do not write the workspace "${pick}". Pick one of ${choices.join(", ")}.` : `You do not write the workspace "${pick}".` };
}

const readerIndex = new WeakMap<WorkspaceModel, Map<string, ReadonlySet<string>>>();

/** This function gives the people who read one workspace, once for each model and workspace. An unknown workspace has no reader. */
function workspaceReaders(model: WorkspaceModel, id: string): ReadonlySet<string> {
  if (workspaceById(model, id) === undefined) return new Set();
  let index = readerIndex.get(model);
  if (index === undefined) readerIndex.set(model, (index = new Map()));
  let readers = index.get(id);
  if (readers === undefined) index.set(id, (readers = new Set(model.people.map((person) => person.id).filter((person) => canRead(model, person, [id])))));
  return readers;
}

/** This function gives the people who read a record with the labels `labels`: the intersection of the readers of each label. */
export function readersOf(model: WorkspaceModel, labels: readonly string[]): ReadonlySet<string> {
  const [first, ...others] = [...new Set(labels)].map((label) => workspaceReaders(model, label));
  return new Set([...(first ?? [])].filter((person) => others.every((readers) => readers.has(person))));
}

/**
 * This function gives the people who read the workspace `target`, but not a record with the labels `labels`.
 * A move of the record into the target shows them data that they did not read before.
 */
export function newReaders(model: WorkspaceModel, labels: readonly string[], target: string): readonly string[] {
  const before = readersOf(model, labels);
  return [...workspaceReaders(model, target)].filter((person) => !before.has(person));
}

const grantIndex = new WeakMap<WorkspaceModel, ReadonlyMap<string, Grant>>();

/** This function gives the grant of a pair, or undefined. The index is made once for each model, and the first grant of a pair wins. */
function grantOf(model: WorkspaceModel, from: string, to: string): Grant | undefined {
  let index = grantIndex.get(model);
  if (index === undefined) grantIndex.set(model, (index = new Map([...model.grants].reverse().map((grant) => [`${grant.from}\u0000${grant.to}`, grant] as const))));
  return index.get(`${from}\u0000${to}`);
}

/** The decision of a check of access between workspaces. */
export interface AccessDecision {
  readonly ok: boolean;
  readonly why: string;
  readonly grant?: Grant | undefined;
}

/**
 * This function tells if the workspace `from` can do `access` in the workspace `target`. An automation, for example a workflow,
 * runs as one workspace and asks this check at each effect. It is the only rule of access between workspaces.
 * The engine gives `ok`. The model gives the words of `why` and the grant.
 */
export function canAccess(model: WorkspaceModel, from: string, access: GrantAccess, target: string): AccessDecision {
  const ok = canIn(model, access, target, workspaceSubject(from));
  if (workspaceById(model, from) === undefined) return { ok, why: `"${from}" is not a workspace.` };
  if (workspaceById(model, target) === undefined) return { ok, why: `"${target}" is not a workspace.` };
  if (from === target) return { ok, why: `A workspace ${access}s itself.` };
  const grant = grantOf(model, from, target);
  if (grant === undefined) return { ok, why: `"${from}" has no grant in "${target}".` };
  if (!ok) return { ok, why: `The grant of "${from}" in "${target}" gives ${grant.access.join(" and ")}, not ${access}.`, grant };
  return { ok, why: `The grant of "${from}" in "${target}" gives ${access}${grant.why === undefined ? "." : `: ${grant.why}`}`, grant };
}

/** This function gives the workspaces that the workspace `from` reads and writes: itself and the targets of its grants. */
export function reach(model: WorkspaceModel, from: string): { readonly read: ReadonlySet<string>; readonly write: ReadonlySet<string> } {
  if (workspaceById(model, from) === undefined) return { read: new Set(), write: new Set() };
  const subject = workspaceSubject(from);
  const targets = [from, ...model.grants.filter((grant) => grant.from === from).map((grant) => grant.to)];
  return {
    read: new Set(targets.filter((target) => canIn(model, "read", target, subject))),
    write: new Set(targets.filter((target) => canIn(model, "write", target, subject))),
  };
}

/** The two checks of one move of data: the automation reads the source, then writes the target. */
export interface FlowCheck {
  readonly ok: boolean;
  /** The workspace that the automation acts as. */
  readonly via: string;
  readonly read: AccessDecision;
  readonly write: AccessDecision;
}

/**
 * This function tells if an automation that runs as the workspace `via` can move data from `source` into `target`.
 * A runner asks it before each move, and keeps the two decisions in the record of the run.
 */
export function canFlow(model: WorkspaceModel, via: string, source: string, target: string): FlowCheck {
  const read = canAccess(model, via, "read", source);
  const write = canAccess(model, via, "write", target);
  return { ok: read.ok && write.ok, via, read, write };
}

/** This function gives each workspace whose automations can move data from `source` into `target`, in the order of the model. */
export function flowPaths(model: WorkspaceModel, source: string, target: string): readonly FlowCheck[] {
  return model.workspaces.map((workspace) => canFlow(model, workspace.id, source, target)).filter((check) => check.ok);
}

/** One ordered pair of different workspaces in the flow table. */
export interface FlowRow {
  readonly source: string;
  readonly target: string;
  /** Each workspace whose automations can move data from the source into the target. No path: no data moves. */
  readonly paths: readonly FlowCheck[];
  /** The people who read the target but not the source. A move shows them data that they did not read before. */
  readonly widens: readonly string[];
}

/** This function gives the flow table: each ordered pair of different workspaces, in the order of the model, with its paths. */
export function flowTable(model: WorkspaceModel): readonly FlowRow[] {
  const rows: FlowRow[] = [];
  for (const source of model.workspaces) {
    for (const target of model.workspaces) {
      if (target.id === source.id) continue;
      rows.push({ source: source.id, target: target.id, paths: flowPaths(model, source.id, target.id), widens: newReaders(model, [source.id], target.id) });
    }
  }
  return rows;
}

/**
 * This function gives the labels of a record that is made from the inputs `inputs`: each label of each input, once, sorted.
 * A builder gives the result these labels, so `canRead` and `readersOf` apply the intersection rule to it.
 */
export function mixedLabels(...inputs: readonly (readonly string[])[]): readonly string[] {
  return [...new Set(inputs.flat())].sort();
}

/**
 * This function tells if a person reads a document with the label `doc` in a folder with the label `folder`.
 * The person must read the folder and the document. With a selection, the document label must be in it.
 * Thus a document label narrows its folder, and it does not widen it.
 */
export function canReadDoc(model: WorkspaceModel, person: string | undefined, folder: string, doc: string, selection?: ReadonlySet<string>): boolean {
  const subject = personSubject(person);
  return canIn(model, "read", folder, subject) && canIn(model, "read", doc, subject) && (selection === undefined || selection.has(doc));
}

/**
 * This function tells if a person writes a document with the label `doc` in a folder with the label `folder`.
 * The person must write the folder and the document. Thus a document label cannot open a write in a folder that the person only reads.
 */
export function canWriteDoc(model: WorkspaceModel, person: string | undefined, folder: string, doc: string): boolean {
  const subject = personSubject(person);
  return canIn(model, "write", folder, subject) && canIn(model, "write", doc, subject);
}

/** The words of a link to a record that the reader does not read. They name no title, no id and no workspace. */
export const PRIVATE_ITEM = "A private item";

/** The target of a link: its title, its address and the labels of the record. */
export interface LinkTarget {
  readonly title: string;
  readonly href: string;
  readonly labels: readonly string[];
}

/** A link as a reader sees it: the target, or `PRIVATE_ITEM` with no address. */
export type LinkView = { readonly private: false; readonly title: string; readonly href: string } | { readonly private: true; readonly title: typeof PRIVATE_ITEM; readonly href: null };

/** This function gives the link to `target` as `person` sees it. A target that the person does not read gives `PRIVATE_ITEM`. */
export function linkView(model: WorkspaceModel, person: string | undefined, target: LinkTarget, selection?: ReadonlySet<string>): LinkView {
  return canRead(model, person, target.labels, selection) ? { private: false, title: target.title, href: target.href } : { private: true, title: PRIVATE_ITEM, href: null };
}
