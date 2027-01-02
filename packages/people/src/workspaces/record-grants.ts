/**
 * The grants on one record: a person shares one table, workflow, unit or file with another workspace, not by a copy.
 *
 * - A record grant names one record (its kind and its id), the home of the record, the workspace that gets the share (`grantee`) and the access.
 * - The record keeps its home label. The people of the home keep their rights. The grant adds rights for the grantee only.
 * - A member of the grantee gets the rights of the role in the grantee, cut to the access of the grant. Thus a reader of the grantee only reads.
 *   An automation that runs as the grantee gets the access of the grant. Unlike a grant between workspaces, a record grant is a share for people.
 *   It names one record, so it opens no other record of the home.
 * - A grant gives a right only when each owner of the home approved it (the owners of the target). Until then it waits, and gives no right.
 *   A new owner of the home makes each grant wait again, until that owner approves it.
 * - A grant can share a view of a table: some columns, some rows, or the two. A grant with a view does not open the whole table.
 *   `viewGrantsTo` gives such grants to the host, and the host reads the part of the table.
 * - Grants do not chain: a grant into the grantee gives no right on the shared record.
 * - The engine of access gives each decision (`Access` of `@procedures/access` with the workspace policy).
 *   The scope of a record is `record:<home>:<kind>:<id>`, and its parent is the scope of its home.
 *   A record with no grant has no access list, so the engine takes the list of its home. A removed grant thus ends the read at once.
 * - The module is pure. It names no app, no person and no workspace. The data comes from the caller.
 *
 * The read side (the scope, the state and the lists of a grant) is in `@procedures/access/workspaces`. This file has the changes and the checks.
 */

import { isRecord, readText } from "@mark1russell7/optional/read";
import type { AccessSubject, Right } from "@procedures/access";
import {
  ACCESS,
  memberships,
  personSubject,
  RECORD_KINDS,
  recordAccess,
  recordGrantState,
  recordLists,
  recordScope,
  roleGives,
  workspaceAccess,
  workspaceById,
  workspaceLists,
  workspaceScope,
  workspaceSubject,
  type RecordGrantState,
  type RecordKind,
  type RecordRef,
} from "@procedures/access/workspaces";
import { archivedWords, isArchived } from "./archive.js";
import { ownersOf, recordGrantsIn, textsOf, type Access, type GrantApproval, type RecordGrant, type RecordGrantModel, type RecordView } from "./types.js";

/** The longest id of a shared record. */
export const RECORD_ID_MAX = 200;

/** The longest reason of a record grant. */
export const RECORD_WHY_MAX = 500;

/** The most columns that a view names. */
export const VIEW_COLUMNS_MAX = 40;

// A record id is printable text with no control character. A file path can have "/" and ":".
const RECORD_ID = /^[^\u0000-\u001f\u007f]+$/;
const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;

/** This function tells if two grants name the same record of the same home for the same grantee. */
export function sameRecordGrant(a: Pick<RecordGrant, "record" | "home" | "grantee">, b: Pick<RecordGrant, "record" | "home" | "grantee">): boolean {
  return a.home === b.home && a.grantee === b.grantee && a.record.kind === b.record.kind && a.record.id === b.record.id;
}

const wholeIndex = new WeakMap<RecordGrantModel, RecordGrantModel>();

/**
 * This function gives the model with only the grants of whole records, once for each model.
 * @deprecated `recordLists` of `@procedures/access/workspaces` gives no entry to a grant with a view. Give it the model as it is.
 */
export function wholeRecords(model: RecordGrantModel): RecordGrantModel {
  if (!recordGrantsIn(model).some((grant) => grant.view !== undefined)) return model;
  let whole = wholeIndex.get(model);
  if (whole === undefined) wholeIndex.set(model, (whole = { ...model, recordGrants: recordGrantsIn(model).filter((grant) => grant.view === undefined) }));
  return whole;
}

/** This function tells if the subject has the right on one record of the workspace `home` under the model and its record grants. A grant with a view gives no right on the whole record. */
export function canOnRecord(model: RecordGrantModel, right: Right, home: string, record: RecordRef, subject: AccessSubject): boolean {
  if (workspaceById(model, home) === undefined) return false;
  // A home in the archive keeps only its reads. The engine refuses the write, and this line refuses each other change.
  if (right !== "read" && isArchived(model, home)) return false;
  return recordAccess.can(right, recordScope(home, record), subject, recordLists(model));
}

/** This function tells if a person reads one record of the workspace `home`: through the home, or through an active record grant. */
export function canReadRecord(model: RecordGrantModel, person: string | undefined, home: string, record: RecordRef): boolean {
  return canOnRecord(model, "read", home, record, personSubject(person));
}

/** This function tells if a person writes one record of the workspace `home`: through the home, or through an active record grant with `write`. */
export function canWriteRecord(model: RecordGrantModel, person: string | undefined, home: string, record: RecordRef): boolean {
  return canOnRecord(model, "write", home, record, personSubject(person));
}

/** This function tells if an automation that runs as the workspace `from` can do `access` on one record of the workspace `home`. */
export function canAccessRecord(model: RecordGrantModel, from: string, access: Access, home: string, record: RecordRef): boolean {
  return workspaceById(model, from) !== undefined && canOnRecord(model, access, home, record, workspaceSubject(from));
}

/** This function gives the active grants of the records of the kind `kind` that a person reads only through a grant. The order is the order of the model. */
export function sharedWith(model: RecordGrantModel, person: string | undefined, kind?: RecordKind): RecordGrant[] {
  return recordGrantsIn(model).filter(
    (grant) =>
      (kind === undefined || grant.record.kind === kind) &&
      recordGrantState(model, grant) === "active" &&
      !workspaceAccess.can("read", workspaceScope(grant.home), personSubject(person), workspaceLists(model)) &&
      canReadRecord(model, person, grant.home, grant.record),
  );
}

/**
 * This function gives the active view grants into a workspace where the person is a member with the right to read. The order is the order of the model.
 * A grant into its own home, or with a workspace that is not in the model, gives nothing.
 */
export function viewGrantsTo(model: RecordGrantModel, person: string | undefined): RecordGrant[] {
  if (person === undefined) return [];
  return recordGrantsIn(model).filter(
    (grant) =>
      grant.view !== undefined &&
      grant.home !== grant.grantee &&
      grant.access.includes("read") &&
      // An active grant has an owner in its home, so its home is in the model
      recordGrantState(model, grant) === "active" &&
      (workspaceById(model, grant.grantee)?.members.some((member) => member.person === person && roleGives(model, member.role, grant.grantee, "read")) ?? false),
  );
}

/** This function gives the first problem of the form of a view, or undefined. The host checks the view against the columns of its table. */
function viewFormProblem(grant: Pick<RecordGrant, "record" | "access" | "view">): string | undefined {
  const { view } = grant;
  if (view === undefined) return undefined;
  if (grant.record.kind !== "table") return "only a table has a view. Share the whole record, or remove the view.";
  if (grant.access.length !== 1 || grant.access[0] !== "read") return 'a view is only to read. Give the access "read", or share the whole table.';
  if (view.columns === undefined && view.rows === undefined) return "a view names its columns, a filter of its rows, or the two. For the whole table, remove the view.";
  if (view.columns !== undefined && (view.columns.length === 0 || view.columns.length > VIEW_COLUMNS_MAX)) return `a view names 1 to ${VIEW_COLUMNS_MAX} columns.`;
  return new Set(view.columns).size === (view.columns?.length ?? 0) ? undefined : "a view names a column two times.";
}

/** This function gives each problem of the record grants of a model, one line each. An empty list means good record grants. A waiting grant is no problem. */
export function recordGrantProblems(model: RecordGrantModel): string[] {
  const problems: string[] = [];
  const seen: RecordGrant[] = [];
  for (const grant of recordGrantsIn(model)) {
    const name = `record grant of the ${grant.record.kind} "${grant.record.id}" of "${grant.home}" to "${grant.grantee}"`;
    if (!(RECORD_KINDS as readonly string[]).includes(grant.record.kind)) problems.push(`${name}: the kind "${grant.record.kind}" is not ${RECORD_KINDS.join(", ")}.`);
    if (!RECORD_ID.test(grant.record.id) || grant.record.id.length > RECORD_ID_MAX) problems.push(`${name}: the id of a record is 1 to ${RECORD_ID_MAX} characters with no control character.`);
    if (workspaceById(model, grant.home) === undefined) problems.push(`${name}: "${grant.home}" is not a workspace.`);
    if (workspaceById(model, grant.grantee) === undefined) problems.push(`${name}: "${grant.grantee}" is not a workspace.`);
    if (grant.home === grant.grantee) problems.push(`${name}: the people of a workspace already read its records. Remove the grant.`);
    if (grant.home === model.labels.fallback) problems.push(`${name}: no grant can open a record of the fallback of the label rules, so that a missed rule hides a record.`);
    if (grant.access.length === 0) problems.push(`${name}: give at least one access (${ACCESS.join(", ")}), or remove the grant.`);
    for (const access of grant.access) if (!(ACCESS as readonly string[]).includes(access)) problems.push(`${name}: the access "${access}" is not ${ACCESS.join(" or ")}.`);
    if (new Set(grant.access).size !== grant.access.length) problems.push(`${name}: an access is there two times.`);
    const view = viewFormProblem(grant);
    if (view !== undefined) problems.push(`${name}: ${view}`);
    if (!ISO_TIME.test(grant.at)) problems.push(`${name}: give "at" as an ISO time in UTC.`);
    if (seen.some((one) => sameRecordGrant(one, grant))) problems.push(`${name}: the grant is there two times. Keep one grant for each record and grantee.`);
    seen.push(grant);
  }
  return problems;
}

// =============================================================================
// Parse
// =============================================================================

/** This function reads the view of a grant, or gives undefined for a value that is not a view. */
function viewOf(value: unknown): RecordView | undefined {
  if (!isRecord(value) || Object.keys(value).some((key) => key !== "columns" && key !== "rows")) return undefined;
  const { columns, rows } = value;
  const names = textsOf(columns);
  if ((columns !== undefined && names === undefined) || (rows !== undefined && !isRecord(rows))) return undefined;
  return { ...(names === undefined ? {} : { columns: names }), ...(rows === undefined ? {} : { rows }) };
}

/** This function reads one record grant of a value of unknown type. A field of a wrong type is a problem, not a default. */
export function readRecordGrant(value: unknown, problems: string[], index: number): RecordGrant | undefined {
  const where = `recordGrants[${index}]`;
  if (!isRecord(value)) return void problems.push(`${where}: give a record.`);
  const record = value["record"];
  const kind = isRecord(record) ? readText(record["kind"]) : undefined;
  const id = isRecord(record) ? readText(record["id"]) : undefined;
  const home = readText(value["home"]);
  const grantee = readText(value["grantee"]);
  const access = textsOf(value["access"]);
  const by = readText(value["by"]);
  const at = readText(value["at"]);
  if (kind === undefined || id === undefined || home === undefined || grantee === undefined || access === undefined || by === undefined || at === undefined) {
    return void problems.push(`${where}: give "record" as { kind, id }, "home", "grantee", "by" and "at" as texts, and "access" as a list of texts.`);
  }
  const view = viewOf(value["view"]);
  // A grant with a bad view goes away. With no view, the grant opens the whole record
  if (value["view"] !== undefined && view === undefined) return void problems.push(`${where}: give "view" as { columns, rows }, with a list of texts and a filter.`);
  const why = value["why"];
  if (why !== undefined && readText(why) === undefined) problems.push(`${where}: give "why" as a text, or remove it.`);
  const rawApprovals = value["approvals"];
  let approvals: GrantApproval[] | undefined;
  if (rawApprovals !== undefined) {
    if (!Array.isArray(rawApprovals)) problems.push(`${where} approvals: give a list of { "person", "at" }.`);
    else {
      approvals = rawApprovals.flatMap((item, at) => {
        const person = isRecord(item) ? readText(item["person"]) : undefined;
        const time = isRecord(item) ? readText(item["at"]) : undefined;
        if (person !== undefined && time !== undefined && ISO_TIME.test(time)) return [{ person, at: time }];
        problems.push(`${where} approvals[${at}]: give "person" as a text and "at" as an ISO time in UTC.`);
        return [];
      });
    }
  }
  return {
    record: { kind: kind as RecordKind, id },
    home,
    grantee,
    access: access as Access[],
    ...(view === undefined ? {} : { view }),
    ...(typeof why === "string" ? { why } : {}),
    by,
    at,
    ...(approvals === undefined ? {} : { approvals }),
  };
}

// =============================================================================
// Changes
// =============================================================================

/** The address of one record grant: the record, its home and the grantee. */
export interface RecordGrantKey {
  readonly record: RecordRef;
  readonly home: string;
  readonly grantee: string;
}

/** A request for a new record grant. `by` writes the record in its home. An owner of the home who asks also approves it. */
export interface RecordGrantRequest extends RecordGrantKey {
  readonly access: readonly Access[];
  /** The part of a table that the grant shares. With no view, the grant shares the whole record. */
  readonly view?: RecordView | undefined;
  readonly why: string;
  readonly by: string;
  readonly at: string;
}

/** A request to approve or to remove one record grant. */
export interface RecordGrantAct extends RecordGrantKey {
  readonly by: string;
  readonly at: string;
}

/** The result of a change of the record grants: the new list of the model, and the grant that changed. */
export type RecordGrantResult =
  | { readonly ok: true; readonly recordGrants: readonly RecordGrant[]; readonly grant: RecordGrant; readonly state: RecordGrantState | "removed" }
  | { readonly ok: false; readonly problem: string };

function refuse(problem: string): RecordGrantResult {
  return { ok: false, problem };
}

/** This function gives the new grants or the first problem of the model with them. */
function checked(model: RecordGrantModel, recordGrants: readonly RecordGrant[], grant: RecordGrant, state: RecordGrantState | "removed"): RecordGrantResult {
  const problems = recordGrantProblems({ ...model, recordGrants });
  return problems.length > 0 ? refuse(problems[0]!) : { ok: true, recordGrants, grant, state };
}

/**
 * This function adds a record grant. The person `by` must write the record in its home.
 * The grant waits for each owner of the home. An owner who asks approves it at once, so a home with one owner gets an active grant.
 */
export function addRecordGrant(model: RecordGrantModel, request: RecordGrantRequest): RecordGrantResult {
  const name = `the ${request.record.kind} "${request.record.id}" of "${request.home}"`;
  if (workspaceById(model, request.home) === undefined) return refuse(`"${request.home}" is not a workspace.`);
  // A writer of the home gets the words of the archive. The engine gives nobody the write there.
  const role = memberships(model, request.by).get(request.home);
  if (isArchived(model, request.home) && role !== undefined && roleGives(model, role, request.home, "write")) return refuse(archivedWords(request.home));
  if (!workspaceAccess.can("write", workspaceScope(request.home), personSubject(request.by), workspaceLists(model))) {
    return refuse(`"${request.by}" does not write "${request.home}", so the person cannot share ${name}. An owner or a member of "${request.home}" shares it.`);
  }
  if (recordGrantsIn(model).some((one) => sameRecordGrant(one, request))) return refuse(`${name} already has a grant to "${request.grantee}". Remove it first, then share it again.`);
  const why = request.why.trim();
  if (why === "" || why.length > RECORD_WHY_MAX) return refuse(`give the reason of the share in 1 to ${RECORD_WHY_MAX} characters.`);
  const approvals = ownersOf(model, request.home).includes(request.by) ? [{ person: request.by, at: request.at }] : [];
  const grant: RecordGrant = { record: { kind: request.record.kind, id: request.record.id }, home: request.home, grantee: request.grantee, access: [...request.access], ...(request.view === undefined ? {} : { view: request.view }), why, by: request.by, at: request.at, approvals };
  return checked(model, [...recordGrantsIn(model), grant], grant, recordGrantState(model, grant));
}

/** This function adds the approval of an owner of the home to one record grant. Only an owner of the home approves. */
export function approveRecordGrant(model: RecordGrantModel, act: RecordGrantAct): RecordGrantResult {
  const grants = recordGrantsIn(model);
  const index = grants.findIndex((one) => sameRecordGrant(one, act));
  if (index < 0) return refuse(`the ${act.record.kind} "${act.record.id}" of "${act.home}" has no grant to "${act.grantee}".`);
  if (!ownersOf(model, act.home).includes(act.by)) return refuse(`"${act.by}" is not an owner of "${act.home}". Only the owners of the home of a record approve its grants.`);
  const old = grants[index]!;
  if ((old.approvals ?? []).some((approval) => approval.person === act.by)) return refuse(`"${act.by}" already approved this grant.`);
  const grant: RecordGrant = { ...old, approvals: [...(old.approvals ?? []), { person: act.by, at: act.at }] };
  return checked(model, grants.map((one, at) => (at === index ? grant : one)), grant, recordGrantState(model, grant));
}

/**
 * This function removes one record grant. An owner of the home, an owner of the grantee, or the person who made the grant removes it.
 * The engine then takes the list of the home again, so the read of the grantee ends at once.
 */
export function removeRecordGrant(model: RecordGrantModel, act: RecordGrantAct): RecordGrantResult {
  const grants = recordGrantsIn(model);
  const grant = grants.find((one) => sameRecordGrant(one, act));
  if (grant === undefined) return refuse(`the ${act.record.kind} "${act.record.id}" of "${act.home}" has no grant to "${act.grantee}".`);
  const may = grant.by === act.by || ownersOf(model, act.home).includes(act.by) || ownersOf(model, act.grantee).includes(act.by);
  if (!may) return refuse(`"${act.by}" cannot remove this grant. An owner of "${act.home}", an owner of "${act.grantee}" or the person who made it removes it.`);
  return checked(model, grants.filter((one) => one !== grant), grant, "removed");
}
