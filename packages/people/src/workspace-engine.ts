/**
 * The engine of the workspaces on a store of the host. It has the proposed changes, their decisions, the archive, the record grants and the grid of the rights.
 *
 * - A caller reads by the rights of its person. A caller with no person of the model gets a refusal.
 * - A change waits for one decision. The host tells who decides (`isDecider`) and proves each decision (`proveDecision`), for example with a passkey.
 * - An approval writes the next model and the decision in one commit. A stale commit reads the store again and checks each rule again.
 */

import { isRecord } from "@mark1russell7/optional/read";
import type { ProcedureContext } from "@procedures/client/browser";
import { recordGrantState, type RecordGrantState } from "@procedures/access/workspaces";
import { PeopleHostError, PeopleRefusedError } from "./errors.js";
import { randomPart, STALE, stampId, untilFresh, type EngineOptions, type WorkspacesCommit, type WorkspacesEvent, type WorkspacesStore } from "./store.js";
import { activeTraceparent, callHost, observeOperation, reportDropped, type Outcome } from "./telemetry.js";
import { archiveWorkspace, unarchiveWorkspace } from "./workspaces/archive.js";
import {
  applyWorkspaceChange,
  decideWorkspaceChange,
  grantApprovalGaps,
  isRoleId,
  parseWorkspaceChange,
  proposeWorkspaceChange,
  removedOf,
  withoutHiddenParent,
  workspaceChangeState,
  type MemberChangeRole,
  type ReadsWorkspace,
  type WorkspaceChange,
  type WorkspaceChangeRequest,
  type WorkspaceChangeState,
  type WorkspaceVerdict,
} from "./workspaces/change.js";
import { explainPerson, explainRecord, grantGraph, GRANT_RULE, previewRoleChange, readerCut, roleRows, usersGrid, type GrantGraph, type PersonExplain, type RecordExplain, type RolePreview, type RoleRow, type UsersGrid } from "./workspaces/grid.js";
import { parseModel } from "./workspaces/parse.js";
import { addRecordGrant, approveRecordGrant, removeRecordGrant, type RecordGrantKey, type RecordGrantRequest, type RecordGrantResult } from "./workspaces/record-grants.js";
import { readable } from "./workspaces/rights.js";
import { ownersOf, recordGrantsIn, spaceOf, type PendingModel, type RecordGrant } from "./workspaces/types.js";

/** The caller of one call, as the host proves it. */
export interface RecordsCaller {
  /** The id of a person of the model. Absent: anonymous, who reads nothing and changes nothing. */
  readonly person?: string | undefined;
}

/** A decision that the host proves before the engine writes it. */
export interface DecisionRequest {
  /** The person who decides. */
  readonly person: string;
  readonly verdict: WorkspaceVerdict;
  /** The stored change. A proof can sign its content, so a different change gets no decision. */
  readonly change: WorkspaceChange;
  /** The proof that the caller sent, for example a passkey assertion. */
  readonly proof?: unknown;
  readonly context: ProcedureContext;
}

/** The answer of a proof: a record that the store keeps with the decision, or the problem. */
export type DecisionProof = { readonly ok: true; readonly record?: unknown } | { readonly ok: false; readonly problem: string };

/** The options of the engine of the workspaces. */
export interface WorkspaceEngineOptions extends EngineOptions {
  readonly store: WorkspacesStore;
  /** This function gives the caller of a context. The host maps the principal of the call to a person. */
  readonly callerOf: (context: ProcedureContext) => RecordsCaller | Promise<RecordsCaller>;
  /** This function proves one decision. It has no default, so a host always states its rule. */
  readonly proveDecision: (request: DecisionRequest) => DecisionProof | Promise<DecisionProof>;
  /** This function tells who decides the changes. The default is each owner of the fallback workspace (`ownsFallback`). */
  readonly isDecider?: ((model: PendingModel, person: string) => boolean) | undefined;
  /** This function gives the workspace of each thing that the host places by name, for example an automation. The removal of such a workspace is refused. */
  readonly placed?: (() => Readonly<Record<string, string>> | Promise<Readonly<Record<string, string>>>) | undefined;
}

/** This function tells if a person owns the fallback workspace of the label rules. */
export function ownsFallback(model: PendingModel, person: string): boolean {
  return ownersOf(model, model.labels.fallback).includes(person);
}

/** One read of the workspaces for one caller. */
export interface WorkspacesRead {
  readonly version: string;
  /** The checked model. */
  readonly model: PendingModel;
  /** The model as the store keeps it. */
  readonly document: Readonly<Record<string, unknown>>;
  /** The person of the caller. */
  readonly person: string;
  readonly changes: readonly WorkspaceChange[];
}

/** One change with its state. */
export interface ChangeRow extends WorkspaceChange {
  readonly state: WorkspaceChangeState;
}

/** The answer of the list of the changes. */
export interface ChangesAnswer {
  /** The changes that the caller sees, the newest first. */
  readonly changes: readonly ChangeRow[];
  /** The ids of the removed workspaces. No new workspace can take one of them. */
  readonly removed: readonly string[];
  /** True when the caller decides the changes. */
  readonly decider: boolean;
}

/** The answer of a proposal or of a decision. */
export interface ChangeAnswer {
  readonly change: ChangeRow;
  /** True when the call also changed the model. */
  readonly applied: boolean;
  readonly version: string;
}

/** The answer of the grid. */
export interface UsersAnswer {
  readonly person: string;
  readonly grid: UsersGrid;
  readonly roles: readonly RoleRow[];
  readonly graph: GrantGraph;
  readonly grantRule: string;
  /** The gaps in the approvals of the grants. Only a person who decides gets them. */
  readonly warnings: readonly string[];
}

/** The answer of an explain call. */
export type ExplainAnswer = { readonly kind: "person"; readonly person: PersonExplain } | { readonly kind: "record"; readonly record: RecordExplain };

/** The input of a proposal. The engine adds the id, the time and the person. */
export type ProposeInput = Omit<WorkspaceChangeRequest, "id" | "by" | "at">;

/** The input of a decision. */
export interface DecideInput {
  readonly change: string;
  readonly verdict: WorkspaceVerdict;
  readonly why?: string | undefined;
  readonly proof?: unknown;
}

/** One record grant with its state. */
export interface RecordGrantRow extends RecordGrant {
  readonly state: RecordGrantState;
}

/** The answer of a change of a record grant. */
export interface RecordGrantAnswer {
  readonly grant: RecordGrant;
  readonly state: RecordGrantState | "removed";
  readonly version: string;
}

/** One step of a change of many record grants: the answer, the next grants and the subject of the event. No grants: nothing changes. */
export interface GrantStep<T> {
  readonly value: T;
  readonly recordGrants?: readonly RecordGrant[] | undefined;
  readonly event: Pick<WorkspacesEvent, "workspace" | "subject">;
}

/** The lists of the stored model that a change reads or writes. A stored model can omit each of them. */
const MODEL_LISTS = ["grants", "pending", "removed"] as const;

/**
 * This function gives the stored model after a change. It changes the stored value, not the checked model. Thus each field that this package does not read stays.
 * A list that the value omits counts as empty. The change adds it only when the list then has an entry.
 */
export function documentAfter(document: Readonly<Record<string, unknown>>, change: WorkspaceChangeRequest): Record<string, unknown> {
  const labels = isRecord(document["labels"]) ? document["labels"] : {};
  const filled = {
    ...document,
    ...Object.fromEntries(MODEL_LISTS.map((key) => [key, Array.isArray(document[key]) ? document[key] : []])),
    labels: { ...labels, rules: Array.isArray(labels["rules"]) ? labels["rules"] : [] },
  };
  // `parseModel` checks the result before each commit. The model type here is only for the change
  const after: Record<string, unknown> = { ...applyWorkspaceChange(filled as unknown as PendingModel, change) };
  for (const key of MODEL_LISTS) if (!(key in document) && Array.isArray(after[key]) && after[key].length === 0) delete after[key];
  const rules = isRecord(after["labels"]) ? after["labels"]["rules"] : undefined;
  if (!("rules" in labels) && Array.isArray(rules) && rules.length === 0) after["labels"] = labels;
  return after;
}

/** This function gives a stored model with other workspace marks: the archive mark of one workspace comes or goes, and each other field stays. */
function documentWithArchive(document: Readonly<Record<string, unknown>>, id: string, archived: unknown): Record<string, unknown> {
  const workspaces = (document["workspaces"] as readonly Readonly<Record<string, unknown>>[]).map((one) => {
    if (one["id"] !== id) return one;
    const { archived: _archived, ...open } = one;
    return archived === undefined ? open : { ...open, archived };
  });
  return { ...document, workspaces };
}

const rowOf = (change: WorkspaceChange): ChangeRow => ({ ...change, state: workspaceChangeState(change) });

/** The engine of the workspaces. Each function takes the context of its call. */
export class WorkspaceEngine {
  readonly #options: WorkspaceEngineOptions;
  readonly #now: () => number;
  readonly #random: () => string;

  constructor(options: WorkspaceEngineOptions) {
    this.#options = options;
    this.#now = options.now ?? Date.now;
    this.#random = options.random ?? randomPart;
  }

  /** This function reads the workspaces for a caller. A caller with no person of the model gets a refusal. */
  async read(context: ProcedureContext): Promise<WorkspacesRead> {
    const { store, callerOf, placed } = this.#options;
    const caller = await callHost("caller", () => callerOf(context));
    if (caller.person === undefined) throw new PeopleRefusedError("caller", "This call needs a person of the workspaces.");
    const snapshot = await callHost("workspaces.read", () => store.read());
    const { model, problems } = parseModel(snapshot.model);
    if (model === undefined || !isRecord(snapshot.model)) throw new PeopleHostError("workspaces.read", "BAD_STORE", new Error(problems.join(" ")));
    const { person } = caller;
    if (!model.people.some((one) => one.id === person)) throw new PeopleRefusedError("caller", "This call needs a person of the workspaces.");
    const names = placed === undefined ? undefined : await callHost("placed", placed);
    const changes = snapshot.changes.flatMap((value) => parseWorkspaceChange(value, isRoleId) ?? []);
    reportDropped("workspaces.read", snapshot.changes.length - changes.length);
    return { version: snapshot.version, model: names === undefined ? model : { ...model, placed: names }, document: snapshot.model, person, changes };
  }

  /** This function gives the people in each workspace, the roles and the graph of the grants. A person who does not decide gets the cut of the person. */
  users(context: ProcedureContext): Promise<UsersAnswer> {
    return this.#reads("workspaces.users", context, (read) => {
      const model = this.#cut(read);
      return { person: read.person, grid: usersGrid(model), roles: roleRows(model), graph: grantGraph(model), grantRule: GRANT_RULE, warnings: this.#decides(read) ? grantApprovalGaps(read.model) : [] };
    });
  }

  /** This function shows what a person gains and loses by a new role. It changes nothing. The answer names only the workspaces and the people that the caller sees. */
  preview(context: ProcedureContext, input: { readonly workspace: string; readonly person: string; readonly role: MemberChangeRole }): Promise<RolePreview> {
    return this.#reads("workspaces.preview", context, (read) => {
      const cut = this.#cut(read);
      this.#checkWorkspaces(cut, [input.workspace]);
      const people = new Set(cut.people.map((person) => person.id));
      const spaces = new Set(cut.workspaces.map((space) => space.id));
      // The check uses the whole model, and the answer has the cut
      const preview = previewRoleChange(read.model, { ...input, by: read.person, at: this.#iso() });
      const seen = (ids: readonly string[]): string[] => ids.filter((id) => people.has(id) || id === input.person);
      return {
        ...preview,
        gains: preview.gains.filter((one) => spaces.has(one.workspace)),
        losses: preview.losses.filter((one) => spaces.has(one.workspace)),
        owners: seen(preview.owners),
        readersBefore: seen(preview.readersBefore),
        readersAfter: seen(preview.readersAfter),
      };
    });
  }

  /** This function explains what a person can do in each workspace, or who reads a record with some labels. */
  explain(context: ProcedureContext, input: { readonly person?: string | undefined; readonly labels?: readonly string[] | undefined }): Promise<ExplainAnswer> {
    return this.#reads("workspaces.explain", context, (read): ExplainAnswer => {
      if ((input.person === undefined) === (input.labels === undefined)) throw new PeopleRefusedError("input", "Give a person or the labels of a record, not both.");
      const model = this.#cut(read);
      if (input.labels !== undefined) {
        this.#checkWorkspaces(model, input.labels);
        return { kind: "record", record: explainRecord(model, input.labels) };
      }
      const person = explainPerson(model, input.person ?? "");
      if (person === undefined) throw new PeopleRefusedError("unknown", `"${input.person}" is not a person that you see.`);
      return { kind: "person", person };
    });
  }

  /** This function gives the changes that the caller sees, the newest first. */
  changes(context: ProcedureContext): Promise<ChangesAnswer> {
    return this.#reads("workspaces.changes", context, (read) => {
      const reads = this.#parents(read);
      const changes = read.changes
        .filter((change) => this.#sees(read, change))
        .sort((a, b) => (a.at === b.at ? b.id.localeCompare(a.id) : b.at.localeCompare(a.at)))
        .map((change) => rowOf(withoutHiddenParent(change, reads)));
      return { changes, removed: removedOf(read.model), decider: this.#decides(read) };
    });
  }

  /** This function proposes a change. It waits for a decision, and the model stays as it is. */
  propose(context: ProcedureContext, input: ProposeInput): Promise<ChangeAnswer> {
    return this.#writes("workspaces.propose", context, async (read) => {
      const at = this.#iso();
      const reads = this.#parents(read);
      const result = proposeWorkspaceChange(read.model, { ...input, why: input.why.trim(), id: this.#changeId(read, at), by: read.person, at }, reads);
      if (!result.ok) throw new PeopleRefusedError("rule", result.problem);
      const version = await this.#commit(read, { change: result.change, event: { type: "change.proposed", workspace: result.change.workspace, subject: result.change.id, actor: read.person, at } });
      return version === STALE ? STALE : { value: { change: rowOf(withoutHiddenParent(result.change, reads)), applied: false, version } };
    });
  }

  /** This function approves or rejects a change. An approval writes the next model in the same commit. */
  decide(context: ProcedureContext, input: DecideInput): Promise<ChangeAnswer> {
    let proven: { readonly content: string; readonly record: unknown } | undefined;
    return this.#writes("workspaces.decide", context, async (read) => {
      const stored = read.changes.find((change) => change.id === input.change);
      if (stored === undefined || !this.#sees(read, stored)) throw new PeopleRefusedError("unknown", `unknown change "${input.change}".`);
      if (!this.#decides(read)) throw new PeopleRefusedError("right", "You do not decide the changes of the workspaces.");
      const at = this.#iso();
      const why = input.why?.trim();
      const result = decideWorkspaceChange(read.model, stored, { verdict: input.verdict, by: read.person, at, ...(why ? { why } : {}) });
      if (!result.ok) throw new PeopleRefusedError("rule", result.problem);
      // A proof is good for one content of the change. After a stale commit, the same content does not ask for a second proof
      const content = JSON.stringify(stored);
      if (proven?.content !== content) {
        const proof = await callHost("proof", () => this.#options.proveDecision({ person: read.person, verdict: input.verdict, change: stored, proof: input.proof, context }));
        if (!proof.ok) throw new PeopleRefusedError("right", proof.problem);
        proven = { content, record: proof.record };
      }
      const approved = result.state === "approved";
      const model = approved ? this.#checked(documentAfter(read.document, stored)) : undefined;
      const version = await this.#commit(read, {
        model,
        change: result.change,
        ...(proven.record === undefined ? {} : { proof: proven.record }),
        event: { type: approved ? "change.approved" : "change.rejected", workspace: stored.workspace, subject: stored.id, actor: read.person, at },
      });
      return version === STALE ? STALE : { value: { change: rowOf(result.change), applied: approved, version } };
    });
  }

  /** This function closes a workspace to writes. Its data stays, and each reader reads it. Only an owner does it. */
  archive(context: ProcedureContext, workspace: string): Promise<{ readonly workspace: string; readonly archived: boolean; readonly version: string }> {
    return this.#setArchive("workspaces.archive", context, workspace, true);
  }

  /** This function opens an archived workspace again. Only an owner does it. */
  unarchive(context: ProcedureContext, workspace: string): Promise<{ readonly workspace: string; readonly archived: boolean; readonly version: string }> {
    return this.#setArchive("workspaces.unarchive", context, workspace, false);
  }

  /** This function gives the record grants between the workspaces that the caller reads, with their states. A grant into or out of a workspace of the caller is one of them. */
  grants(context: ProcedureContext): Promise<{ readonly grants: readonly RecordGrantRow[] }> {
    return this.#reads("workspaces.grants", context, ({ model, person }) => {
      const mine = readable(model, person);
      return { grants: recordGrantsIn(model).filter((grant) => mine.has(grant.home) || (mine.has(grant.grantee) && recordGrantState(model, grant) === "active")).map((grant) => ({ ...grant, state: recordGrantState(model, grant) })) };
    });
  }

  /** This function shares one record, or a view of a table, with another workspace. The grant waits for each owner of the home. */
  share(context: ProcedureContext, input: RecordGrantKey & Pick<RecordGrantRequest, "access" | "view" | "why">): Promise<RecordGrantAnswer> {
    return this.#grant("workspaces.share", context, input, (read, at) => addRecordGrant(read.model, { ...input, by: read.person, at }));
  }

  /** This function adds the approval of an owner of the home to one record grant. */
  approve(context: ProcedureContext, input: RecordGrantKey): Promise<RecordGrantAnswer> {
    return this.#grant("workspaces.approve", context, input, (read, at) => approveRecordGrant(read.model, { ...input, by: read.person, at }));
  }

  /** This function removes one record grant. */
  unshare(context: ProcedureContext, input: RecordGrantKey): Promise<RecordGrantAnswer> {
    return this.#grant("workspaces.unshare", context, input, (read, at) => removeRecordGrant(read.model, { ...input, by: read.person, at }));
  }

  /** This function does one change of many record grants in one commit, for example the share of a project. A step with no grants writes nothing. */
  async changeGrants<T>(operation: string, context: ProcedureContext, step: (read: WorkspacesRead, at: string) => Promise<GrantStep<T>>): Promise<Outcome<T>> {
    return untilFresh(operation, async () => {
      const read = await this.read(context);
      const at = this.#iso();
      const { value, recordGrants, event } = await step(read, at);
      if (recordGrants === undefined) return { value, changed: false };
      const version = await this.#commit(read, { model: this.#checked({ ...read.document, recordGrants }), event: { type: "record-grants.changed", ...event, actor: read.person, at } });
      return version === STALE ? STALE : { value, changed: true };
    });
  }

  #iso(): string {
    return new Date(this.#now()).toISOString();
  }

  #changeId(read: WorkspacesRead, at: string): string {
    // A host can give the same random part again. The own random part of this package ends the search
    for (let id = stampId(at, this.#random()); ; id = stampId(at, randomPart())) if (!read.changes.some((change) => change.id === id)) return id;
  }

  #decides({ model, person }: WorkspacesRead): boolean {
    return (this.#options.isDecider ?? ownsFallback)(model, person);
  }

  /** A person who decides sees the whole model. Each other person sees the cut of the person. */
  #cut(read: WorkspacesRead): PendingModel {
    return this.#decides(read) ? read.model : readerCut(read.model, read.person);
  }

  /** A person who decides reads each parent of a change, because the decision holds the parent. */
  #parents(read: WorkspacesRead): ReadsWorkspace {
    if (this.#decides(read)) return () => true;
    const mine = readable(read.model, read.person);
    return (workspace) => mine.has(workspace);
  }

  /** This function tells if a person sees a change. The person decides, proposed it, is its person, or is a member of its workspace, its parent or a side. */
  #sees(read: WorkspacesRead, change: WorkspaceChange): boolean {
    const { model, person } = read;
    if (this.#decides(read) || change.by === person || change.person === person) return true;
    const member = (id: string | undefined): boolean => id !== undefined && (spaceOf(model, id)?.members.some((one) => one.person === person) ?? false);
    return member(change.workspace) || member(change.parent) || (change.sides ?? []).some(member);
  }

  #checkWorkspaces(model: PendingModel, ids: readonly string[]): void {
    const hidden = ids.find((id) => spaceOf(model, id) === undefined);
    if (hidden !== undefined) throw new PeopleRefusedError("unknown", `"${hidden}" is not a workspace that you read.`);
  }

  /** This function gives a next model that passes each check. */
  #checked(document: Readonly<Record<string, unknown>>): Readonly<Record<string, unknown>> {
    const { problems } = parseModel(document);
    if (problems.length > 0) throw new PeopleRefusedError("rule", `the change does not fit the model: ${problems.join(" ")}`);
    return document;
  }

  async #commit(read: WorkspacesRead, write: Omit<WorkspacesCommit, "expected">): Promise<string | typeof STALE> {
    const traceparent = activeTraceparent();
    const event = traceparent === undefined ? write.event : { ...write.event, traceparent };
    const result = await callHost("workspaces.commit", () => this.#options.store.commit({ ...write, event, expected: read.version }));
    return result.ok ? result.version : STALE;
  }

  #reads<T>(operation: string, context: ProcedureContext, answer: (read: WorkspacesRead) => T): Promise<T> {
    return observeOperation(operation, async () => ({ value: answer(await this.read(context)) }));
  }

  #writes<T>(operation: string, context: ProcedureContext, attempt: (read: WorkspacesRead) => Promise<Outcome<T> | typeof STALE>): Promise<T> {
    return observeOperation(operation, () => untilFresh(operation, async () => attempt(await this.read(context))));
  }

  #setArchive(operation: string, context: ProcedureContext, workspace: string, close: boolean): Promise<{ readonly workspace: string; readonly archived: boolean; readonly version: string }> {
    return this.#writes(operation, context, async (read) => {
      const at = this.#iso();
      const result = (close ? archiveWorkspace : unarchiveWorkspace)(read.model, { workspace, by: read.person, at });
      if (!result.ok) throw new PeopleRefusedError("rule", result.problem);
      const mark = result.workspaces.find((one) => one.id === workspace)?.archived;
      const version = await this.#commit(read, {
        model: this.#checked(documentWithArchive(read.document, workspace, mark)),
        event: { type: close ? "workspace.archived" : "workspace.unarchived", workspace, actor: read.person, at },
      });
      return version === STALE ? STALE : { value: { workspace, archived: close, version } };
    });
  }

  #grant(operation: string, context: ProcedureContext, { home, grantee }: RecordGrantKey, step: (read: WorkspacesRead, at: string) => RecordGrantResult): Promise<RecordGrantAnswer> {
    return this.#writes(operation, context, async (read) => {
      // A caller who reads neither side gets the answer of no workspace, so the refusal tells nothing of the two
      const mine = readable(read.model, read.person);
      if (!mine.has(home) && !mine.has(grantee)) throw new PeopleRefusedError("unknown", `"${home}" is not a workspace that you read.`);
      const at = this.#iso();
      const result = step(read, at);
      if (!result.ok) throw new PeopleRefusedError("rule", result.problem);
      const version = await this.#commit(read, { model: this.#checked({ ...read.document, recordGrants: result.recordGrants }), event: { type: "record-grants.changed", workspace: home, actor: read.person, at } });
      return version === STALE ? STALE : { value: { grant: result.grant, state: result.state, version } };
    });
  }
}
