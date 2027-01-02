/**
 * The rules of access: who reads and writes a record, and what one workspace does in another one.
 *
 * - The access engine gives each decision, also the rule of the archive. A workspace in the archive takes no write, and
 *   a read does not change.
 * - This file adds only the people with the right `admin` on a list of workspaces.
 */

import * as engine from "@procedures/access/workspaces";
import type { WorkspaceModel } from "./types.js";

export { ALL, canAccess, canRead, canWrite, canWriteDoc, memberships, pickWorkspace, reach, readable, readersOf, selectionOf, writable, writeChoices } from "@procedures/access/workspaces";
export type { AccessDecision, PickResult, WriteChoice } from "@procedures/access/workspaces";

/** This function gives the people with the right `admin` on each of the workspaces, in the order of the model. A workspace that is not in the model has none. */
export function adminsOf(model: WorkspaceModel, workspaces: readonly [string, ...string[]]): string[] {
  const lists = engine.workspaceLists(model);
  const can = (person: string, id: string): boolean => engine.workspaceAccess.can("admin", engine.workspaceScope(id), engine.personSubject(person), lists);
  return model.people.map(({ id }) => id).filter((person) => workspaces.every((id) => can(person, id)));
}
