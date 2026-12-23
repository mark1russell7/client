/**
 * The parse of a model of workspaces from a value of unknown type, for example a parsed JSON file.
 *
 * - The parse gives the model and its problems. A field of a wrong type is a problem, not a default.
 * - A caller that gets a problem uses no part of the model (fail closed): `parseModel` then gives no model.
 */

import { isRecord, readArray, readNumber, readText } from "@mark1russell7/optional/read";
import { modelProblems, type Budget, type LabelRule, type Member, type Person, type Role, type RulePattern } from "@procedures/access/workspaces";
import { pendingProblems, removedProblems } from "./change.js";
import { ISO } from "./ids.js";
import { readRecordGrant, recordGrantProblems } from "./record-grants.js";
import { textsOf, type Access, type Grant, type GrantApproval, type PendingGrant, type PendingModel, type Workspace, type WorkspaceArchive } from "./types.js";

/** The result of a parse: the model when it has no problem, and each problem. The engine of access reads the model without its pending grants. */
export interface ParsedModel {
  readonly model: PendingModel | undefined;
  readonly problems: readonly string[];
}

function optionalText(value: unknown, problems: string[], where: string): string | undefined {
  if (value === undefined) return undefined;
  const text = readText(value);
  if (text === undefined) problems.push(`${where}: give a text or nothing.`);
  return text;
}

function readPerson(value: unknown, problems: string[], index: number): Person | undefined {
  const where = `people[${index}]`;
  if (!isRecord(value)) return void problems.push(`${where}: give a record.`);
  const id = readText(value["id"]);
  const title = readText(value["title"]);
  const identities = textsOf(value["identities"]);
  if (id === undefined || title === undefined || identities === undefined) return void problems.push(`${where}: give "id" and "title" as texts and "identities" as a list of texts.`);
  const home = value["home"];
  if (home !== undefined && readText(home) === undefined) return void problems.push(`${where}: give "home" as a text, or remove it.`);
  return home === undefined ? { id, title, identities } : { id, title, identities, home: readText(home) };
}

function readMember(value: unknown): Member | undefined {
  if (!isRecord(value)) return undefined;
  const person = readText(value["person"]);
  const role = readText(value["role"]);
  return person === undefined || role === undefined ? undefined : { person, role };
}

/** This function reads the parent of a workspace: a workspace id as a text, or nothing. The access engine checks the id. */
function parentOf(value: unknown, problems: string[], id: string): { parent?: string } {
  if (value === undefined) return {};
  const parent = readText(value);
  if (parent === undefined) {
    problems.push(`workspace "${id}": give "parent" as the id of a workspace, or remove it.`);
    return {};
  }
  return { parent };
}

function readWorkspace(value: unknown, problems: string[], index: number): Workspace | undefined {
  const where = `workspaces[${index}]`;
  if (!isRecord(value)) return void problems.push(`${where}: give a record.`);
  const id = readText(value["id"]);
  const title = readText(value["title"]);
  const rawMembers = value["members"];
  const members = readArray(rawMembers, readMember);
  const budget = value["budget"];
  const share = isRecord(budget) ? readNumber(budget["share"]) : undefined;
  if (id === undefined || title === undefined) return void problems.push(`${where}: give "id" and "title" as texts.`);
  if (members === undefined || !Array.isArray(rawMembers) || members.length !== rawMembers.length) return void problems.push(`workspace "${id}": give "members" as a list of { person, role }.`);
  if (!isRecord(budget) || share === undefined) return void problems.push(`workspace "${id}": give "budget" as { share, flex? } with numbers.`);
  const flex = budget["flex"] === undefined ? undefined : readNumber(budget["flex"]);
  if (budget["flex"] !== undefined && flex === undefined) problems.push(`workspace "${id}": give "budget.flex" as a number or nothing.`);
  const parsedBudget: Budget = flex === undefined ? { share } : { share, flex };
  const everywhere = value["everywhere"];
  if (everywhere !== undefined && typeof everywhere !== "boolean") problems.push(`workspace "${id}": give "everywhere" as true, false or nothing.`);
  const archived = readArchive(value["archived"], problems, `workspace "${id}" archived`);
  return {
    id,
    title,
    summary: optionalText(value["summary"], problems, `workspace "${id}" summary`),
    members,
    priority: optionalText(value["priority"], problems, `workspace "${id}" priority`),
    budget: parsedBudget,
    responder: optionalText(value["responder"], problems, `workspace "${id}" responder`),
    ...(everywhere === true ? { everywhere: true } : {}),
    ...(archived === undefined ? {} : { archived }),
    ...parentOf(value["parent"], problems, id),
  };
}

/** This function reads the archive mark of a workspace. A bad mark is a problem, so a typing error does not open the workspace. */
function readArchive(value: unknown, problems: string[], where: string): WorkspaceArchive | undefined {
  if (value === undefined) return undefined;
  const by = isRecord(value) ? readText(value["by"]) : undefined;
  const at = isRecord(value) ? readText(value["at"]) : undefined;
  if (by !== undefined && at !== undefined && ISO.test(at)) return { by, at };
  return void problems.push(`${where}: give "by" as a text and "at" as an ISO time in UTC, or remove the field.`);
}

/** This function reads the approvals of a grant: a list of `{ person, at }`, with `at` as an ISO time in UTC. */
function readApprovals(value: unknown, problems: string[], where: string): GrantApproval[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) return void problems.push(`${where} approvals: give a list of { "person", "at" }.`);
  return value.flatMap((item, index) => {
    const person = isRecord(item) ? readText(item["person"]) : undefined;
    const at = isRecord(item) ? readText(item["at"]) : undefined;
    if (person !== undefined && at !== undefined && ISO.test(at)) return [{ person, at }];
    problems.push(`${where} approvals[${index}]: give "person" as a text and "at" as an ISO time in UTC.`);
    return [];
  });
}

function readGrant(value: unknown, problems: string[], index: number): Grant | undefined {
  const where = `grants[${index}]`;
  if (!isRecord(value)) return void problems.push(`${where}: give a record.`);
  const from = readText(value["from"]);
  const to = readText(value["to"]);
  const access = textsOf(value["access"]);
  if (from === undefined || to === undefined || access === undefined) return void problems.push(`${where}: give "from" and "to" as texts and "access" as a list of texts.`);
  const approvals = readApprovals(value["approvals"], problems, where);
  return { from, to, access: access as Access[], why: optionalText(value["why"], problems, `${where} why`), ...(approvals === undefined ? {} : { approvals }) };
}

function readPendingGrant(value: unknown, problems: string[], index: number): PendingGrant | undefined {
  const where = `pending[${index}]`;
  if (!isRecord(value)) return void problems.push(`${where}: give a record.`);
  const from = readText(value["from"]);
  const to = readText(value["to"]);
  const access = textsOf(value["access"]);
  if (from === undefined || to === undefined || access === undefined) return void problems.push(`${where}: give "from" and "to" as texts and "access" as a list of texts.`);
  return { from, to, access: access as Access[], why: optionalText(value["why"], problems, `${where} why`), change: optionalText(value["change"], problems, `${where} change`) };
}

function readPattern(value: unknown): RulePattern | undefined {
  return readText(value) ?? textsOf(value);
}

function readRule(value: unknown, problems: string[], index: number): LabelRule | undefined {
  const where = `labels.rules[${index}]`;
  if (!isRecord(value) || !isRecord(value["when"])) return void problems.push(`${where}: give a record with "when" as a record.`);
  const workspace = readText(value["workspace"]);
  const why = readText(value["why"]);
  if (workspace === undefined || why === undefined) return void problems.push(`${where}: give "workspace" and "why" as texts.`);
  const when: Record<string, RulePattern> = {};
  for (const [key, raw] of Object.entries(value["when"])) {
    const pattern = readPattern(raw);
    if (pattern === undefined) problems.push(`${where}: the attribute "${key}" needs a text or a list of texts.`);
    else when[key] = pattern;
  }
  return { when, workspace, why };
}

/** This function reads one role of the model. A field of a wrong type is a problem, so a typing error gives no right. */
function readRole(value: unknown, problems: string[], index: number): Role | undefined {
  const where = `memberRoles[${index}]`;
  if (!isRecord(value)) return void problems.push(`${where}: give a record.`);
  const id = readText(value["id"]);
  const title = readText(value["title"]);
  const rights = textsOf(value["rights"]);
  if (id === undefined || title === undefined || rights === undefined) return void problems.push(`${where}: give "id" and "title" as texts and "rights" as a list of texts.`);
  const includes = value["includes"] === undefined ? undefined : textsOf(value["includes"]);
  const workspaces = value["workspaces"] === undefined ? undefined : textsOf(value["workspaces"]);
  if (value["includes"] !== undefined && includes === undefined) return void problems.push(`${where}: give "includes" as a list of texts, or remove it.`);
  if (value["workspaces"] !== undefined && workspaces === undefined) return void problems.push(`${where}: give "workspaces" as a list of texts, or remove it.`);
  return { id, title, rights, ...(includes === undefined ? {} : { includes }), ...(workspaces === undefined ? {} : { workspaces }) };
}

function list<T>(value: unknown, problems: string[], name: string, read: (item: unknown, problems: string[], index: number) => T | undefined): T[] {
  if (!Array.isArray(value)) {
    problems.push(`Give "${name}" as a list.`);
    return [];
  }
  return value.flatMap((item, index) => {
    const parsed = read(item, problems, index);
    return parsed === undefined ? [] : [parsed];
  });
}

/**
 * This function parses a model and checks it with `modelProblems`, `pendingProblems`, `removedProblems` and `recordGrantProblems`. A model with a problem is not given.
 * A value with no `pending` list gives a model with no `pending` field. The same applies to `removed`, `recordGrants` and `memberRoles`.
 */
export function parseModel(value: unknown): ParsedModel {
  const problems: string[] = [];
  if (!isRecord(value)) return { model: undefined, problems: ["Give the model as a record."] };
  const people = list(value["people"], problems, "people", readPerson);
  const memberRoles = value["memberRoles"] === undefined ? undefined : list(value["memberRoles"], problems, "memberRoles", readRole);
  const workspaces = list(value["workspaces"], problems, "workspaces", readWorkspace);
  const grants = value["grants"] === undefined ? [] : list(value["grants"], problems, "grants", readGrant);
  const pending = value["pending"] === undefined ? undefined : list(value["pending"], problems, "pending", readPendingGrant);
  const removed = value["removed"] === undefined ? undefined : textsOf(value["removed"]);
  const recordGrants = value["recordGrants"] === undefined ? undefined : list(value["recordGrants"], problems, "recordGrants", readRecordGrant);
  if (value["removed"] !== undefined && removed === undefined) problems.push(`Give "removed" as a list of texts.`);
  const labels = value["labels"];
  const fallback = isRecord(labels) ? readText(labels["fallback"]) : undefined;
  const rules = isRecord(labels) ? list(labels["rules"], problems, "labels.rules", readRule) : [];
  if (fallback === undefined) problems.push(`Give "labels" as { rules, fallback } with "fallback" as a text.`);
  const model: PendingModel = {
    people,
    ...(memberRoles === undefined ? {} : { memberRoles }),
    workspaces,
    grants,
    ...(pending === undefined ? {} : { pending }),
    ...(removed === undefined ? {} : { removed }),
    ...(recordGrants === undefined ? {} : { recordGrants }),
    labels: { rules, fallback: fallback ?? "" },
  };
  problems.push(...modelProblems(model), ...pendingProblems(model), ...removedProblems(model), ...recordGrantProblems(model));
  return { model: problems.length === 0 ? model : undefined, problems };
}
