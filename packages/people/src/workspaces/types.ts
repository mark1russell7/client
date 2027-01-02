/**
 * The model of the workspaces with the fields that the changes of this package keep. The access engine reads its own fields only.
 *
 * - A workspace can be in the archive. A grant can have the approval of each owner of its target.
 * - A model can have pending grants, record grants and the ids of the removed workspaces.
 * - Each extra field narrows or records. No extra field gives a right.
 */

import {
  workspaceById,
  type Grant as EngineGrant,
  type GrantAccess,
  type RecordGrant as EngineRecordGrant,
  type RecordGrantApproval,
  type Workspace as EngineWorkspace,
  type WorkspaceArchive as EngineArchive,
  type WorkspaceModel as EngineModel,
} from "@procedures/access/workspaces";

/** One kind of access of a grant. */
export type Access = GrantAccess;

/** The approval of a grant by one owner of its target: the id of the person and the ISO time. */
export type GrantApproval = RecordGrantApproval;

/** The mark of an archived workspace: the owner who archived it and the ISO time. */
export type WorkspaceArchive = EngineArchive;

/** One workspace. The access engine tells the other fields. */
export interface Workspace extends EngineWorkspace {
  /** The workspace is in the archive: its data stays, each reader reads it, and nobody writes it. */
  readonly archived?: WorkspaceArchive | undefined;
}

/** One grant between two workspaces. */
export interface Grant extends EngineGrant {
  /** The approval of each owner of the target. `grantApprovalGaps` gives each owner with no approval. */
  readonly approvals?: readonly GrantApproval[] | undefined;
}

/** The model of the workspaces with the extra fields of this package. */
export interface WorkspaceModel extends EngineModel {
  readonly workspaces: readonly Workspace[];
  readonly grants: readonly Grant[];
  /**
   * The workspace of each thing that the host places by name, for example an automation. The key is the name of the thing.
   * A removal of a workspace that a thing names is a problem. The host fills the field, and no change writes it.
   */
  readonly placed?: Readonly<Record<string, string>> | undefined;
}

/** A view of a table: the part of the table that a grant shares. A view has columns, a filter of the rows, or the two. */
export interface RecordView {
  /** The columns that the grantee reads. With no list, the grantee reads each column. */
  readonly columns?: readonly string[] | undefined;
  /** The filter of the rows, in the filter language of the host. This package keeps the filter and does not read it. With no filter, the grantee reads each row. */
  readonly rows?: Readonly<Record<string, unknown>> | undefined;
}

/** One record grant: the workspace `grantee` gets each access of `access` on one record of the workspace `home`. */
export interface RecordGrant extends EngineRecordGrant {
  readonly access: readonly Access[];
  /** The part of the table that the grant shares. With no view, the grant shares the whole record. */
  readonly view?: RecordView | undefined;
}

/** A model with its record grants. */
export interface RecordGrantModel extends WorkspaceModel {
  readonly recordGrants?: readonly RecordGrant[] | undefined;
}

/** A grant that waits for the approval of the owners of its target. It gives no right. */
export interface PendingGrant {
  readonly from: string;
  readonly to: string;
  readonly access: readonly Access[];
  readonly why?: string | undefined;
  /** The id of the change that made the grant. */
  readonly change?: string | undefined;
}

/** A model with its pending grants, its record grants and the ids of its removed workspaces. */
export interface PendingModel extends RecordGrantModel {
  readonly pending?: readonly PendingGrant[] | undefined;
  /** The ids of the removed workspaces. No new workspace can take one of them. */
  readonly removed?: readonly string[] | undefined;
}

/** This function gives the workspace of an id with its extra fields, or undefined. */
export function spaceOf(model: WorkspaceModel, id: string): Workspace | undefined {
  // The engine gives the same object that the model holds.
  return workspaceById(model, id) as Workspace | undefined;
}

/** This function gives the record grants of a model with their typed access, or an empty list. */
export function recordGrantsIn(model: RecordGrantModel): readonly RecordGrant[] {
  return model.recordGrants ?? [];
}

/** This function gives the people who own the workspace `id`, in the order of the model. */
export function ownersOf(model: WorkspaceModel, id: string): string[] {
  return (workspaceById(model, id)?.members ?? []).filter((member) => member.role === "owner").map((member) => member.person);
}

/** This function gives the list of texts of a value of unknown type, or undefined. */
export function textsOf(value: unknown): readonly string[] | undefined {
  return Array.isArray(value) && value.every((item) => typeof item === "string") ? (value as string[]) : undefined;
}
