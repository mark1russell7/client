/** The personal workspace of a person: a fact of the model that the grid (grid.ts) and the archive (archive.ts) read. */

import { workspaceById, type WorkspaceModel } from "@procedures/access/workspaces";

/**
 * This function gives the person of a personal workspace, or null.
 * A workspace is personal when its id is the id of a person, and that person is its only owner.
 */
export function personalOf(model: WorkspaceModel, workspace: string): string | null {
  const space = workspaceById(model, workspace);
  if (space === undefined || !model.people.some((person) => person.id === workspace)) return null;
  const owners = space.members.filter((member) => member.role === "owner").map((member) => member.person);
  return owners.length === 1 && owners[0] === workspace ? workspace : null;
}
