/**
 * The flow gate with the archive: how data moves from one workspace to another one.
 *
 * - Data moves from a workspace `source` to a workspace `target` only through an automation that runs as one workspace.
 *   That workspace must read the source and write the target (`canAccess`). Grants do not chain.
 * - Nothing else moves data between workspaces. A person reads only through a membership, and a grant gives a person no right.
 * - Data from several workspaces has the label of each input (`mixedLabels`). A person reads it only when the person reads each label.
 * - A link to a record that a person does not read shows only the words of `PRIVATE_ITEM` (`linkView`).
 * - A document label can narrow its folder. It cannot widen it (`canReadDoc`).
 * - The access engine gives each decision. No data moves into a workspace in the archive (archive.ts). Data moves out of it as before.
 */

import * as engine from "@procedures/access/workspaces";
import type { FlowCheck, FlowRow } from "@procedures/access/workspaces";
import { isArchived } from "./archive.js";
import { canAccess } from "./rights.js";
import type { WorkspaceModel } from "./types.js";

export { canReadDoc, linkView, mixedLabels, PRIVATE_ITEM } from "@procedures/access/workspaces";
export type { FlowCheck, FlowRow, LinkTarget, LinkView } from "@procedures/access/workspaces";

/** This function tells if an automation that runs as the workspace `via` can move data from `source` into `target`. */
export function canFlow(model: WorkspaceModel, via: string, source: string, target: string): FlowCheck {
  const check = engine.canFlow(model, via, source, target);
  if (!isArchived(model, target)) return check;
  const write = canAccess(model, via, "write", target);
  return { ...check, ok: check.read.ok && write.ok, write };
}

/** This function gives each workspace whose automations can move data from `source` into `target`, in the order of the model. */
export function flowPaths(model: WorkspaceModel, source: string, target: string): readonly FlowCheck[] {
  return isArchived(model, target) ? [] : engine.flowPaths(model, source, target);
}

/** This function gives the flow table: each ordered pair of different workspaces, in the order of the model, with its paths. */
export function flowTable(model: WorkspaceModel): FlowRow[] {
  return engine.flowTable(model).map((row) => (isArchived(model, row.target) ? { ...row, paths: [] } : row));
}
