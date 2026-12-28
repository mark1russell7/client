/**
 * The rules of access with the archive: who writes a record, and what one workspace writes in another one.
 *
 * - The access engine gives each decision. This file asks the engine, then the archive (archive.ts).
 * - A workspace in the archive takes no write. A read does not change.
 * - With no archived workspace, each answer is the answer of the engine.
 */

import * as engine from "@procedures/access/workspaces";
import type { AccessDecision, PickResult, WriteChoice } from "@procedures/access/workspaces";
import { archivedIn, archivedWords, isArchived } from "./archive.js";
import type { Access, Workspace, WorkspaceModel } from "./types.js";

export { ALL, canRead, memberships, readable, readersOf, selectionOf } from "@procedures/access/workspaces";
export type { AccessDecision, PickResult, WriteChoice } from "@procedures/access/workspaces";

const openIndex = new WeakMap<WorkspaceModel, WorkspaceModel>();

/** This function gives the model for the choices of a write: each member of an archived workspace is a reader there. */
function writeModelOf(model: WorkspaceModel): WorkspaceModel {
  const archived = archivedIn(model);
  if (archived.size === 0) return model;
  let open = openIndex.get(model);
  if (open === undefined) {
    const closed = (space: Workspace): Workspace => ({ ...space, members: space.members.map((member) => ({ ...member, role: "reader" as const })) });
    open = { ...model, workspaces: model.workspaces.map((space) => (archived.has(space.id) ? closed(space) : space)) };
    openIndex.set(model, open);
  }
  return open;
}

/** This function tells if a person writes a record of the workspace `label`. Nobody writes a workspace in the archive. */
export function canWrite(model: WorkspaceModel, person: string | undefined, label: string): boolean {
  return !isArchived(model, label) && engine.canWrite(model, person, label);
}

/** This function tells if a person writes a document with the label `doc` in a folder with the label `folder`. Both must be open. */
export function canWriteDoc(model: WorkspaceModel, person: string | undefined, folder: string, doc: string): boolean {
  return !isArchived(model, folder) && !isArchived(model, doc) && engine.canWriteDoc(model, person, folder, doc);
}

/** This function gives the workspaces that a person writes, in the order of the model. */
export function writable(model: WorkspaceModel, person: string | undefined): ReadonlySet<string> {
  return engine.writable(writeModelOf(model), person);
}

/** This function gives the workspaces in which a person can put a new record, and the preset of the form (the engine tells the rule). */
export function writeChoices(model: WorkspaceModel, person: string | undefined, selected?: string): WriteChoice {
  return engine.writeChoices(writeModelOf(model), person, selected);
}

/** This function gives the workspace of a new record of a person (the engine tells the rule). A pick in the archive is a problem. */
export function pickWorkspace(model: WorkspaceModel, person: string | undefined, pick?: string, selected?: string): PickResult {
  return engine.pickWorkspace(writeModelOf(model), person, pick, selected);
}

/** This function tells if the workspace `from` can do `access` in the workspace `target`. An archived target takes no write, also from its own automations. */
export function canAccess(model: WorkspaceModel, from: string, access: Access, target: string): AccessDecision {
  const decision = engine.canAccess(model, from, access, target);
  return access === "write" && decision.ok && isArchived(model, target) ? { ...decision, ok: false, why: archivedWords(target) } : decision;
}

/** This function gives the people with the right `admin` on each of the workspaces, in the order of the model. A workspace that is not in the model has none. */
export function adminsOf(model: WorkspaceModel, workspaces: readonly [string, ...string[]]): string[] {
  const lists = engine.workspaceLists(model);
  const can = (person: string, id: string): boolean => engine.workspaceAccess.can("admin", engine.workspaceScope(id), engine.personSubject(person), lists);
  return model.people.map(({ id }) => id).filter((person) => workspaces.every((id) => can(person, id)));
}

/** This function gives the workspaces that the workspace `from` reads and writes: itself and the targets of its grants. An archived target is not in the writes. */
export function reach(model: WorkspaceModel, from: string): ReturnType<typeof engine.reach> {
  const all = engine.reach(model, from);
  const archived = archivedIn(model);
  return archived.size === 0 ? all : { read: all.read, write: new Set([...all.write].filter((target) => !archived.has(target))) };
}
