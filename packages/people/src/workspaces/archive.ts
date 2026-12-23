/**
 * The archive and the export of a workspace.
 *
 * - An archive closes a workspace to writes and keeps its data. It is the field `archived` of the workspace, not a move and not a delete.
 * - Each reader keeps the read of an archived workspace. The checks of a write (rights.ts, record-grants.ts) refuse each person and each automation.
 * - Only an owner archives a workspace, and only an owner opens it again. No step removes a record.
 * - An export is the answer of one query over the label of a workspace. It has a header line, a line for each folder and each record, and an end line.
 *   The end line has the counts, so a reader finds a file that stopped too soon.
 * - The module is pure. It names no app, no person and no workspace.
 */

import { personalOf } from "./personal.js";
import { spaceOf, type Workspace, type WorkspaceArchive, type WorkspaceModel } from "./types.js";

const NONE: ReadonlySet<string> = new Set();
const archiveIndex = new WeakMap<WorkspaceModel, ReadonlySet<string>>();

/** This function gives the ids of the archived workspaces of a model, once for each model. */
export function archivedIn(model: WorkspaceModel): ReadonlySet<string> {
  let known = archiveIndex.get(model);
  if (known === undefined) {
    const ids = model.workspaces.filter((workspace) => workspace.archived !== undefined).map((workspace) => workspace.id);
    known = ids.length === 0 ? NONE : new Set(ids);
    archiveIndex.set(model, known);
  }
  return known;
}

/** This function tells if a workspace is in the archive. A workspace that the model does not have is not. */
export function isArchived(model: WorkspaceModel, workspace: string): boolean {
  return archivedIn(model).has(workspace);
}

/** This function gives the words of a refused write in an archived workspace. */
export function archivedWords(workspace: string): string {
  return `The workspace "${workspace}" is in the archive, so it takes no write. An owner opens it again.`;
}

/** A request to archive a workspace or to open it again. `by` is the id of the person and `at` the ISO time. */
export interface ArchiveRequest {
  readonly workspace: string;
  readonly by: string;
  readonly at: string;
}

/** The result of a change of the archive: the workspaces after it, or the first problem. */
export type ArchiveResult = { readonly ok: true; readonly workspaces: readonly Workspace[] } | { readonly ok: false; readonly problem: string };

const refuse = (problem: string): ArchiveResult => ({ ok: false, problem });

/** This function gives the problem of a caller who does not own the workspace, or undefined. The words do not tell if the workspace exists. */
export function ownerProblem(model: WorkspaceModel, workspace: string, person: string): string | undefined {
  const owns = spaceOf(model, workspace)?.members.some((member) => member.person === person && member.role === "owner") ?? false;
  return owns ? undefined : `"${person}" is not an owner of "${workspace}". Only an owner exports or archives a workspace.`;
}

/**
 * This function archives a workspace. The person `by` must own it.
 * A workspace that takes new records by a rule stays open: the fallback of the labels, a personal workspace, a home, and one with `everywhere`.
 */
export function archiveWorkspace(model: WorkspaceModel, request: ArchiveRequest): ArchiveResult {
  const { workspace: id, by, at } = request;
  const problem = ownerProblem(model, id, by);
  if (problem !== undefined) return refuse(problem);
  if (isArchived(model, id)) return refuse(`"${id}" is already in the archive.`);
  if (id === model.labels.fallback) return refuse(`"${id}" is the fallback of the label rules. Each record with no other label goes there, so it stays open.`);
  if (personalOf(model, id) !== null || model.people.some((person) => person.home === id)) return refuse(`"${id}" is the workspace of the new records of a person, so it stays open.`);
  if (spaceOf(model, id)?.everywhere === true) return refuse(`"${id}" is a part of each selection, so it stays open.`);
  const archived: WorkspaceArchive = { by, at };
  return { ok: true, workspaces: model.workspaces.map((workspace) => (workspace.id === id ? { ...workspace, archived } : workspace)) };
}

/** This function opens an archived workspace again. The person `by` must own it. */
export function unarchiveWorkspace(model: WorkspaceModel, request: ArchiveRequest): ArchiveResult {
  const { workspace: id, by } = request;
  const problem = ownerProblem(model, id, by);
  if (problem !== undefined) return refuse(problem);
  if (!isArchived(model, id)) return refuse(`"${id}" is not in the archive.`);
  return {
    ok: true,
    workspaces: model.workspaces.map((workspace) => {
      if (workspace.id !== id) return workspace;
      const { archived: _archived, ...open } = workspace;
      return open;
    }),
  };
}

// =============================================================================
// The export
// =============================================================================

/** The format of an export file. Each line is one JSON object. */
export const EXPORT_FORMAT = "workspace-export/1";

/** The first line of an export: the workspace, the person and the time. */
export interface ExportHeader {
  readonly line: "workspace";
  readonly format: typeof EXPORT_FORMAT;
  readonly workspace: Workspace;
  readonly by: string;
  readonly at: string;
}

/** A folder of the workspace, with its settings. */
export interface ExportFolder {
  readonly line: "folder";
  readonly folder: string;
  readonly settings: unknown;
}

/** A record of the workspace: its folder, the path of its document and its whole data. `kind` is the kind of resource, when it has one. */
export interface ExportRecord {
  readonly line: "record";
  readonly folder: string;
  readonly path: string;
  readonly kind?: string;
  readonly data: unknown;
}

/** The last line of an export: the counts of the lines before it. */
export interface ExportEnd {
  readonly line: "end";
  readonly folders: number;
  readonly records: number;
}

/** One line of an export file. */
export type ExportLine = ExportHeader | ExportFolder | ExportRecord | ExportEnd;

/** The result of a read of an export file: its parts, or each problem. */
export type ExportRead =
  | { readonly ok: true; readonly header: ExportHeader; readonly folders: readonly ExportFolder[]; readonly records: readonly ExportRecord[] }
  | { readonly ok: false; readonly problems: readonly string[] };

/** This function gives the text of one line of an export, with its line end. */
export function exportLineText(line: ExportLine): string {
  return `${JSON.stringify(line)}\n`;
}

/** This function reads the text of an export file. A file with no end line, or with a wrong count, is a problem. */
export function readExport(text: string): ExportRead {
  const problems: string[] = [];
  const lines: ExportLine[] = [];
  for (const [index, row] of text.split("\n").entries()) {
    if (row === "") continue;
    try {
      lines.push(JSON.parse(row) as ExportLine);
    } catch {
      problems.push(`line ${index + 1}: this is not JSON.`);
    }
  }
  const header = lines[0];
  const end = lines.at(-1);
  const folders = lines.filter((line): line is ExportFolder => line.line === "folder");
  const records = lines.filter((line): line is ExportRecord => line.line === "record");
  if (header?.line !== "workspace" || header.format !== EXPORT_FORMAT) problems.push(`the first line is not the header of the format ${EXPORT_FORMAT}.`);
  if (end?.line !== "end") problems.push("the file has no end line, so it is not complete.");
  else if (end.folders !== folders.length || end.records !== records.length) problems.push(`the end line tells ${end.folders} folders and ${end.records} records, and the file has ${folders.length} and ${records.length}.`);
  if (problems.length > 0 || header?.line !== "workspace") return { ok: false, problems };
  return { ok: true, header, folders, records };
}
