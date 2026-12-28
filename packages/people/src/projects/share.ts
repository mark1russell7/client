/**
 * The share of a project with another workspace. The functions are pure.
 *
 * - A project has no access list of its own. A share makes one record grant for each record of the project that a grant can hold. No copy exists.
 * - The reason of each grant starts with the mark of the project (`projectMark`). So a removal finds the grants of the project, and it leaves each grant that a person made for one record.
 * - The rules are the ones of a record grant: the person writes the home of each record, and each owner of the home approves.
 * - A record that the person cannot share stays out, and the answer tells the reason. A second share adds only the new records.
 * - A grant of a view does not open the record. Such a record counts as missing, and a share refuses it with the reason.
 */

import { ACCESS, recordGrantState, type RecordRef } from "@procedures/access/workspaces";
import { addRecordGrant, removeRecordGrant, sameRecordGrant } from "../workspaces/record-grants.js";
import { recordGrantsIn, type Access, type RecordGrant, type RecordGrantModel } from "../workspaces/types.js";

/** The most characters of the reason of a share. The mark of the project takes the rest of the reason of the grant. */
export const PROJECT_WHY_MAX = 400;

/** This function gives the mark of a project at the start of the reason of a grant. */
export function projectMark(project: string): string {
  return `project ${project}: `;
}

/** This function tells if a grant opens the whole record of a key. A grant of a view does not. */
function opensRecord(grant: RecordGrant, key: Pick<RecordGrant, "record" | "home" | "grantee">): boolean {
  return grant.view === undefined && sameRecordGrant(grant, key);
}

/** This function gives the record grants that the shares of a project made. */
export function projectGrants(model: RecordGrantModel, project: string): RecordGrant[] {
  return recordGrantsIn(model).filter((grant) => grant.why?.startsWith(projectMark(project)) === true);
}

/** One record of a project that a grant can hold. */
export interface Shareable {
  readonly record: RecordRef;
  /** The workspace that is the home of the record. */
  readonly home: string;
  /** The title of the record, for an answer to the caller. */
  readonly title: string;
}

/** One workspace that a project is shared with. */
export interface ProjectShareRow {
  readonly id: string;
  readonly title: string;
  /** The rights that each grant of the share has. */
  readonly access: readonly Access[];
  /** The count of the records that the workspace opens at this time. */
  readonly active: number;
  /** The count of the records that wait for the approval of an owner of their home. */
  readonly waiting: number;
  /** The count of the records that came after the share. A second share adds them. */
  readonly missing: number;
}

/** This function gives the workspaces that have a share of a project, in the order of the model. */
export function projectShareRows(model: RecordGrantModel, project: string, records: readonly Shareable[]): ProjectShareRow[] {
  const all = recordGrantsIn(model);
  const grants = projectGrants(model, project);
  return model.workspaces.flatMap(({ id, title }): ProjectShareRow[] => {
    const own = grants.filter((grant) => grant.grantee === id);
    if (own.length === 0) return [];
    const active = own.filter((grant) => recordGrantState(model, grant) === "active").length;
    const missing = records.filter(({ record, home }) => home !== id && !all.some((grant) => opensRecord(grant, { record, home, grantee: id }))).length;
    return [{ id, title, access: ACCESS.filter((right) => own.every((grant) => grant.access.includes(right))), active, waiting: own.length - active, missing }];
  });
}

/** One record that a share or its end leaves out, with the reason. */
export interface ShareRefusal {
  readonly title: string;
  readonly problem: string;
}

/** The result of a share or of its end: the next record grants, the count of the changes and the records that stay out. */
export interface ShareResult {
  readonly recordGrants: readonly RecordGrant[];
  readonly changed: number;
  readonly refused: readonly ShareRefusal[];
}

/** The request of a share. */
export interface ShareRequest {
  readonly project: string;
  /** The workspace that gets the records. */
  readonly grantee: string;
  readonly records: readonly Shareable[];
  readonly access: readonly Access[];
  readonly why: string;
  readonly by: string;
  readonly at: string;
}

/** This function adds a record grant for each record of a project that the workspace `grantee` does not have. */
export function shareProject(model: RecordGrantModel, { project, grantee, records, access, why, by, at }: ShareRequest): ShareResult {
  let recordGrants = recordGrantsIn(model);
  let changed = 0;
  const refused: ShareRefusal[] = [];
  for (const { record, home, title } of records) {
    const key = { record, home, grantee };
    // The workspace reads its own record. A grant of the whole record stays as it is, and `addRecordGrant` refuses a record with a grant of a view
    if (home === grantee || recordGrants.some((grant) => opensRecord(grant, key))) continue;
    const result = addRecordGrant({ ...model, recordGrants }, { ...key, access, why: `${projectMark(project)}${why}`, by, at });
    if (result.ok) {
      recordGrants = result.recordGrants;
      changed += 1;
    } else refused.push({ title, problem: result.problem });
  }
  return { recordGrants, changed, refused };
}

/** The request of the end of a share. */
export interface UnshareRequest {
  readonly project: string;
  readonly grantee: string;
  readonly by: string;
  readonly at: string;
}

/** This function removes each record grant that the shares of a project made for the workspace `grantee`. */
export function unshareProject(model: RecordGrantModel, { project, grantee, by, at }: UnshareRequest): ShareResult {
  let recordGrants = recordGrantsIn(model);
  let changed = 0;
  const refused: ShareRefusal[] = [];
  for (const { record, home } of projectGrants(model, project).filter((grant) => grant.grantee === grantee)) {
    const result = removeRecordGrant({ ...model, recordGrants }, { record, home, grantee, by, at });
    if (result.ok) {
      recordGrants = result.recordGrants;
      changed += 1;
    } else refused.push({ title: record.id, problem: result.problem });
  }
  return { recordGrants, changed, refused };
}
