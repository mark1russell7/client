/**
 * The read rule of a page: what one caller reads through one page.
 *
 * - A read through a page is the intersection of the rights of the caller and the rights of the workspace of the page.
 *   Thus a page gives nobody a right, and a person with many rights sees no more through a page than the page can read.
 * - A source names the workspaces that its rows come from. The caller and the workspace of the page must read each one.
 * - A source that names no workspace is refused. An unknown workspace is refused with the same words as an unreadable one.
 *
 * Each decision comes from the workspace policy of `@procedures/access`. This file makes no right of its own.
 */

import type { AccessSubject } from "@procedures/access";
import { canIn, workspaceSubject, type WorkspaceModel } from "@procedures/access/workspaces";

/** The rights of one caller through one page. */
export interface PageRights {
  /** True when the caller reads the workspace of the page. Without this right, the page does not exist for the caller. */
  readonly read: boolean;
  /** True when the caller writes the workspace of the page. */
  readonly write: boolean;
  /**
   * The class of rights: each workspace that the caller and the workspace of the page read, in the order of the ids.
   * Two callers with the same class get the same rows through the page.
   */
  readonly workspaces: readonly string[];
  /**
   * Each other workspace of the model, in the order of the ids. `pages.read` hides the arguments that name one. Do not
   * give this list to a reader.
   */
  readonly hidden: readonly string[];
}

/** This function gives the rights of a caller through a page of the workspace `workspace`. */
export function pageRights(model: WorkspaceModel, subject: AccessSubject, workspace: string): PageRights {
  const page = workspaceSubject(workspace);
  const both = new Set<string>();
  const hidden = new Set<string>();
  for (const { id } of model.workspaces) (canIn(model, "read", id, subject) && canIn(model, "read", id, page) ? both : hidden).add(id);
  return { read: canIn(model, "read", workspace, subject), write: canIn(model, "write", workspace, subject), workspaces: [...both].sort(), hidden: [...hidden].sort() };
}

/** This function gives the names that are workspaces of the model outside the class of rights. */
export const unreadable = (rights: PageRights, names: readonly string[]): string[] => names.filter((name) => rights.hidden.includes(name));

/**
 * This function applies the read rule to the workspaces of a source. It gives the words of the refusal, or `undefined`
 * when the source is open. The words name no workspace, so a reader does not learn the name of a hidden one.
 */
export function sourceRefusal(rights: PageRights, workspaces: readonly string[]): string | undefined {
  if (workspaces.length === 0) return "the source names no workspace, so the page cannot read it";
  if (workspaces.every((id) => rights.workspaces.includes(id))) return undefined;
  return "the source has data of a workspace that you or this page cannot read";
}
