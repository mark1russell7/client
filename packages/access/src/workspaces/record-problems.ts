/**
 * The problems of the record grants of a model. `modelProblems` adds them, so each check of a model also checks its record grants.
 * The file is apart from records.ts, because records.ts builds an engine on the model, and the model needs this check.
 */

import { ACCESS, RECORD_ID_MAX, RECORD_KINDS } from "./ids.js";
import type { RecordGrantModel } from "./records.js";

// A record id is printable text with no control character. A file path can have "/" and ":".
const RECORD_ID = /^[^\u0000-\u001f\u007f]+$/;
const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;

/** This function gives each problem of the record grants of a model, one line each. An empty list means good record grants. A waiting grant is no problem. */
export function recordGrantProblems(model: RecordGrantModel): string[] {
  const problems: string[] = [];
  const workspaces = new Set(model.workspaces.map((workspace) => workspace.id));
  const seen = new Set<string>();
  for (const grant of model.recordGrants ?? []) {
    const { kind, id } = grant.record;
    const name = `record grant of the ${kind} "${id}" of "${grant.home}" to "${grant.grantee}"`;
    if (!(RECORD_KINDS as readonly string[]).includes(kind)) problems.push(`${name}: the kind "${kind}" is not ${RECORD_KINDS.join(", ")}.`);
    if (!RECORD_ID.test(id) || id.length > RECORD_ID_MAX) problems.push(`${name}: the id of a record is 1 to ${RECORD_ID_MAX} characters with no control character.`);
    if (!workspaces.has(grant.home)) problems.push(`${name}: "${grant.home}" is not a workspace.`);
    if (!workspaces.has(grant.grantee)) problems.push(`${name}: "${grant.grantee}" is not a workspace.`);
    if (grant.home === grant.grantee) problems.push(`${name}: the people of a workspace already read its records. Remove the grant.`);
    if (grant.home === model.labels.fallback) problems.push(`${name}: no grant can open a record of the fallback of the label rules, so that a missed rule hides a record.`);
    if (grant.access.length === 0) problems.push(`${name}: give at least one access (${ACCESS.join(", ")}), or remove the grant.`);
    for (const access of grant.access) if (!(ACCESS as readonly string[]).includes(access)) problems.push(`${name}: the access "${access}" is not ${ACCESS.join(" or ")}.`);
    if (new Set(grant.access).size !== grant.access.length) problems.push(`${name}: an access is there two times.`);
    if (!ISO_TIME.test(grant.at)) problems.push(`${name}: give "at" as an ISO time in UTC.`);
    const key = JSON.stringify([grant.home, grant.grantee, kind, id]);
    if (seen.has(key)) problems.push(`${name}: the grant is there two times. Keep one grant for each record and grantee.`);
    seen.add(key);
  }
  return problems;
}
