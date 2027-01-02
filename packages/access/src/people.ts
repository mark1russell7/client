/**
 * The procedures `access.people.*` of one workspace model. A host gives the store of the model and a function that gives the
 * caller of each call, and registers the procedures. An import of this file registers nothing.
 *
 * - `list` gives the people, the members and the grants of each workspace that the caller reads.
 * - `explain` tells why a person has or does not have a right in a workspace. The caller must read the workspace, as for `list`.
 * - `check` decides a change with no write, so a page can ask for the step-up before the change.
 * - `member.set`, `member.remove`, `role.set`, `role.remove`, `grant.set`, `grant.revoke` and `owner.handover` change the model. The engine decides each change against the
 *   model before the change (`checkChange`). The store writes the next model and appends the event of the change in one step.
 *
 * - `list` and `explain` refuse a stored model with a problem, because a wrong model can give a wrong right.
 * - The answer of a refused change has only the problem lines that the caller can read. An owner of each workspace gets each line.
 *
 * The check of a call does not start a procedure: it reads the model in the process. Thus the guard does not recurse.
 */

import { createProcedure, ServerError, type AnyProcedure, type Effects, type ProcedureContext } from "@procedures/client/browser";
import { z } from "zod";
import { captureLink } from "@mark1russell7/otel-ts/spans";
import { observeChange, PeopleChangeError, type ChangeErrorCode } from "./people-telemetry.js";
import { accessSchema, idSchema as Id, roleFields } from "./schemas.js";
import { CHANGE_KINDS, changeEvent, changeWorkspaces, checkChange, explainRight, peopleView, type ChangeDecision, type PeopleChange, type PeopleEvent, type PeopleView, type RecordGrantChange, type RightExplanation, type StepUp } from "./workspaces/changes.js";
import { readable } from "./workspaces/checks.js";
import { ACCESS, ID_PATTERN, isSoundModel, modelProblems, type WorkspaceModel } from "./workspaces/model.js";
import { ownersOf } from "./workspaces/records.js";
import { MEMBER_ROLES } from "./workspaces/roles.js";
import { shapeProblems } from "./workspaces/shape.js";

/** One version of the model in the store. `version` changes with each write. */
export interface PeopleSnapshot {
  readonly model: WorkspaceModel;
  readonly version: string;
}

/** One write of the store: the next model and the event of its change, only when the version is still `expected`. */
export interface PeopleCommit {
  readonly expected: string;
  readonly model: WorkspaceModel;
  readonly event: PeopleEvent;
}

/** The result of a write. `stale`: the version of the store is not `expected`, so the store wrote nothing. */
export type PeopleCommitResult = { readonly ok: true; readonly version: string } | { readonly ok: false; readonly reason: "stale" };

/**
 * The store of the model. `commit` writes the model and appends the event in one step, or writes nothing.
 * For example, one SQLite transaction writes the model and appends the event to the event log.
 */
export interface PeopleStore {
  read(): PeopleSnapshot | Promise<PeopleSnapshot>;
  commit(write: PeopleCommit): PeopleCommitResult | Promise<PeopleCommitResult>;
}

/** The caller of one call, as the host proves it. */
export interface PeopleCaller {
  /** The person of the model. Absent: anonymous, which reads nothing and changes nothing. */
  readonly person?: string | undefined;
  /** The passkey step-up that the host verified for this call. */
  readonly stepUp?: StepUp | undefined;
}

/** The options of the procedures. */
export interface PeopleProceduresOptions {
  readonly store: PeopleStore;
  /** This function gives the caller of a context. The host maps the principal of the call to a person. */
  readonly callerOf: (context: ProcedureContext) => PeopleCaller | Promise<PeopleCaller>;
  /** The clock of the step-up check, in milliseconds since the epoch (default `Date.now`). */
  readonly now?: (() => number) | undefined;
  /** True: the source of a new grant is a workspace that the caller reads (`ChangeRequest.readableSource`). Absent: each workspace can be the source. */
  readonly readableSource?: boolean | undefined;
}

/** The refusal of a change as a value: its code, its reason and the problems that the caller can read. */
export interface PeopleRefusal {
  readonly code: ChangeErrorCode;
  readonly why: string;
  readonly problems: readonly string[];
}

/** The output of a change. `event` is null when the change had no effect. `refusal` is there only for a refused change with `require: false`. */
export interface PeopleChangeOutput {
  readonly changed: boolean;
  readonly version: string;
  readonly event: PeopleEvent | null;
  readonly refusal?: PeopleRefusal | undefined;
}

/** The output of `check`: the decision with no model. */
export type PeopleCheckOutput =
  | { readonly ok: true; readonly changed: boolean; readonly workspace: string; readonly right: string; readonly recordGrants?: readonly RecordGrantChange[] | undefined }
  | { readonly ok: false; readonly code: string; readonly why: string; readonly workspace: string; readonly problems: readonly string[] };

const MemberSetSchema = z.object({ workspace: Id, person: Id, role: z.enum(MEMBER_ROLES) });
const MemberRemoveSchema = z.object({ workspace: Id, person: Id });
const GrantSetSchema = z.object({ from: Id, to: Id, access: z.array(z.enum(ACCESS)).min(1).max(ACCESS.length), why: z.string().max(500).optional() });
const GrantRevokeSchema = z.object({ from: Id, to: Id });
const RoleSchema = z.object({ ...roleFields, title: z.string().min(1).max(200).describe("The name of the role for a person"), workspaces: z.array(Id).min(1).max(1000).optional().describe("The workspaces where the role applies. Absent: each workspace") });
const RoleWorkspace = Id.describe("One workspace where the role applies. The event of the change goes there");
const RoleSetSchema = z.object({ workspace: RoleWorkspace, role: RoleSchema.describe("The role. It replaces the role of the same id") });
const RoleRemoveSchema = z.object({ workspace: RoleWorkspace, role: Id.describe("The id of the role") });
const HandoverSchema = z.object({ workspace: Id, from: Id.describe("The owner who leaves the workspace"), person: Id.describe("The person who takes the place of the owner") });
const ChangeSchema = z.discriminatedUnion("kind", [
  MemberSetSchema.extend({ kind: z.literal("member.set") }),
  MemberRemoveSchema.extend({ kind: z.literal("member.remove") }),
  GrantSetSchema.extend({ kind: z.literal("grant.set") }),
  GrantRevokeSchema.extend({ kind: z.literal("grant.revoke") }),
  RoleSetSchema.extend({ kind: z.literal("role.set") }),
  RoleRemoveSchema.extend({ kind: z.literal("role.remove") }),
  HandoverSchema.extend({ kind: z.literal("owner.handover") }),
]);
const ExplainSchema = z.object({ person: Id.optional(), right: Id, workspace: Id });

const Require = {
  require: z.boolean().optional().describe("True (the default): a refused change is an error. False: the refusal comes back as a value."),
};

// An output keeps each field that a schema does not name, for example the extra fields of a host
const Texts = z.array(z.string());
const RecordGrantsOutput = z.array(z.looseObject({ record: z.looseObject({ kind: z.string(), id: z.string() }), home: z.string(), grantee: z.string(), before: z.string(), after: z.string() }));
const MemberOutput = z.looseObject({ person: z.string(), role: z.string() });
const GrantOutput = z.looseObject({ from: z.string(), to: z.string(), access: accessSchema });
const ListOutput = z.looseObject({
  people: z.array(z.looseObject({ id: z.string(), title: z.string() })),
  workspaces: z.array(
    z.looseObject({ id: z.string(), title: z.string(), members: z.array(MemberOutput), grantsIn: z.array(GrantOutput), grantsOut: z.array(GrantOutput), canAdmin: z.boolean(), canShare: z.boolean() }),
  ),
});
const ExplainOutput = z.looseObject({ person: z.string(), right: z.string(), workspace: z.string(), ok: z.boolean(), role: z.string().optional(), roleRights: Texts, rights: Texts, why: z.string() });
const CheckOutput = z.discriminatedUnion("ok", [
  z.looseObject({ ok: z.literal(true), changed: z.boolean(), workspace: z.string(), right: z.string(), recordGrants: RecordGrantsOutput.optional() }),
  z.looseObject({ ok: z.literal(false), code: z.string(), why: z.string(), workspace: z.string(), problems: Texts }),
]);
const EventOutput = z.looseObject({
  type: z.string(),
  workspace: z.string(),
  time: z.string(),
  actor: z.string(),
  change: z.looseObject({ kind: z.enum(CHANGE_KINDS) }),
  before: z.looseObject({}).nullable().describe("The member, the role or the grant before the change. Null: there was none"),
  workspaces: Texts.optional(),
  recordGrants: RecordGrantsOutput.optional(),
  traceparent: z.string().optional(),
});
const ChangeOutput = z.looseObject({
  changed: z.boolean(),
  version: z.string(),
  event: EventOutput.nullable(),
  refusal: z.looseObject({ code: z.string(), why: z.string(), problems: Texts }).optional(),
});

const READS: Effects = { reads: ["access"], writes: [], idempotent: true, destructive: false };
const WRITES: Effects = { reads: ["access"], writes: ["access"], idempotent: true, destructive: false };
const REMOVES: Effects = { reads: ["access"], writes: ["access"], idempotent: true, destructive: true };

/** This function makes one procedure of the path `access.people.<names>`. */
function procedure<I>(names: readonly string[], description: string, input: z.ZodType<I>, output: z.ZodType, effects: Effects, handler: (input: I, context: ProcedureContext) => Promise<unknown>): AnyProcedure {
  return createProcedure()
    .path(["access", "people", ...names])
    .input(input)
    .output(output)
    .meta({ description, output: "json", effects })
    .handler(handler)
    .build() as AnyProcedure;
}

/** The line in place of each problem line that the caller cannot read. */
const HIDDEN_PROBLEMS = "Some problems name records that you do not read. Ask an owner of each workspace.";

/**
 * This function gives the problem lines that a caller can read. An owner of each workspace reads each line.
 * For another caller, a line goes away when it names a login, a label rule, or a workspace, a person or a role that the caller does not read.
 */
function problemsFor(model: WorkspaceModel, caller: string | undefined, problems: readonly string[]): readonly string[] {
  if (problems.length === 0) return problems;
  // A model of a wrong shape has no owners and no readers that a function can trust
  if (caller === undefined || shapeProblems(model).length > 0) return [HIDDEN_PROBLEMS];
  if (model.workspaces.every((workspace) => ownersOf(model, workspace.id).includes(caller))) return problems;
  const mine = readable(model, caller);
  const known = new Set(peopleView(model, caller).people.map((person) => person.id));
  const hidden = [
    ...model.workspaces.filter((workspace) => !mine.has(workspace.id)).map((workspace) => workspace.id),
    ...model.people.filter((person) => !known.has(person.id)).map((person) => person.id),
    ...(model.memberRoles ?? []).filter((role) => role.workspaces !== undefined && !role.workspaces.some((id) => mine.has(id))).map((role) => role.id),
  ];
  const ids = new Set(hidden.filter((id) => ID_PATTERN.test(id)));
  // An id of a wrong form is not one word of a line
  const odd = hidden.filter((id) => !ids.has(id));
  const shown = problems.filter(
    (line) => !/^(?:identity|label rule) /.test(line) && !(line.match(/[a-z0-9-]+/g) ?? []).some((word) => ids.has(word)) && !odd.some((id) => line.includes(id)),
  );
  return shown.length === problems.length ? problems : [...shown, HIDDEN_PROBLEMS];
}

/** This function throws for a model with a problem. The text names no record, because each caller gets it. */
function needSound(model: WorkspaceModel): void {
  if (isSoundModel(model) || modelProblems(model).length === 0) return;
  throw new ServerError("The stored model has a problem, so it gives no answer about rights. Correct the model of the host first.", "INTERNAL_ERROR", false);
}

/** This function gives the decision without the next model, for an answer to a caller. */
function checkOutput(decision: ChangeDecision, problems: readonly string[]): PeopleCheckOutput {
  return decision.ok
    ? { ok: true, changed: decision.changed, workspace: decision.workspace, right: decision.right, ...(decision.recordGrants !== undefined ? { recordGrants: decision.recordGrants } : {}) }
    : { ok: false, code: decision.code, why: decision.why, workspace: decision.workspace, problems };
}

/** This function gives the procedures `access.people.*` of a store. */
export function peopleProcedures(options: PeopleProceduresOptions): AnyProcedure[] {
  const now = options.now ?? Date.now;

  const requestOf = (caller: PeopleCaller, change: PeopleChange) => ({
    actor: caller.person,
    change,
    stepUp: caller.stepUp,
    now: now(),
    ...(options.readableSource === true ? { readableSource: true } : {}),
  });

  const change = async (input: PeopleChange, context: ProcedureContext, require = true): Promise<PeopleChangeOutput> => {
    let seen = "";
    const run = observeChange(input.kind, async () => {
      const caller = await options.callerOf(context);
      const snapshot = await options.store.read();
      seen = snapshot.version;
      const request = requestOf(caller, input);
      const decision = checkChange(snapshot.model, request);
      if (!decision.ok) throw new PeopleChangeError(decision.code, decision.why, problemsFor(snapshot.model, caller.person, decision.problems ?? []));
      if (!decision.changed || request.actor === undefined) return { outcome: "unchanged" as const, changed: false, version: snapshot.version, event: null };
      const event = changeEvent({ ...request, actor: request.actor }, decision.before, captureLink(), changeWorkspaces(snapshot.model, input), decision.recordGrants);
      const written = await options.store.commit({ expected: snapshot.version, model: decision.model, event });
      if (!written.ok) throw new PeopleChangeError("stale", "The model changed after the read. Read the model again, then send the change again.");
      return { outcome: "applied" as const, changed: true, version: written.version, event };
    });
    try {
      const { changed, version, event } = await run;
      return { changed, version, event };
    } catch (error) {
      // The span and the counter have the refusal already, so the two forms of the answer have the same telemetry
      if (require || !(error instanceof PeopleChangeError)) throw error;
      return { changed: false, version: seen, event: null, refusal: { code: error.refusal, why: error.why, problems: error.problems } };
    }
  };

  return [
    procedure(["list"], "List the people, the members and the grants of each workspace that the caller reads", z.object({}), ListOutput, READS, async (_input, context): Promise<PeopleView> => {
      const caller = await options.callerOf(context);
      const { model } = await options.store.read();
      needSound(model);
      return peopleView(model, caller.person);
    }),
    procedure(["explain"], "Tell why a person has or does not have a right in a workspace. The default person is the caller", ExplainSchema, ExplainOutput, READS, async (input, context): Promise<RightExplanation> => {
      const caller = await options.callerOf(context);
      const { model } = await options.store.read();
      needSound(model);
      // The read rule of `list`: a caller learns about a workspace only when the caller reads it, also about their own rights
      const person = input.person ?? caller.person;
      if (person === undefined || !readable(model, caller.person).has(input.workspace)) {
        throw new ServerError(`The caller does not read "${input.workspace}". Ask about a workspace that you read.`, "FORBIDDEN", false);
      }
      return explainRight(model, person, input.right, input.workspace, caller.person);
    }),
    procedure(["check"], "Decide a change of a member, a role, a grant or an owner with no write: the refusal and its reason, or the right that it uses", ChangeSchema, CheckOutput, READS, async (input, context): Promise<PeopleCheckOutput> => {
      const caller = await options.callerOf(context);
      const { model } = await options.store.read();
      const decision = checkChange(model, requestOf(caller, input));
      return checkOutput(decision, decision.ok ? [] : problemsFor(model, caller.person, decision.problems ?? []));
    }),
    procedure(["member", "set"], "Make a person a member of a workspace with a role, or change the role. It needs admin and a passkey step-up of an owner", MemberSetSchema.extend(Require), ChangeOutput, WRITES, ({ require, ...input }, context) =>
      change({ kind: "member.set", ...input }, context, require),
    ),
    procedure(["member", "remove"], "Remove a member from a workspace. It needs admin and a passkey step-up of an owner", MemberRemoveSchema.extend(Require), ChangeOutput, REMOVES, ({ require, ...input }, context) =>
      change({ kind: "member.remove", ...input }, context, require),
    ),
    procedure(["grant", "set"], "Give a workspace read or write access in another workspace. It needs share on the target and a passkey step-up", GrantSetSchema.extend(Require), ChangeOutput, WRITES, ({ require, ...input }, context) =>
      change({ kind: "grant.set", from: input.from, to: input.to, access: input.access, ...(input.why !== undefined ? { why: input.why } : {}) }, context, require),
    ),
    procedure(["grant", "revoke"], "Stop the grant of a workspace in another workspace. It needs share on the target and a passkey step-up", GrantRevokeSchema.extend(Require), ChangeOutput, REMOVES, ({ require, ...input }, context) =>
      change({ kind: "grant.revoke", ...input }, context, require),
    ),
    procedure(["role", "set"], "Define a role as a set of rights, or change it. It needs admin and a passkey step-up of an owner in each workspace where the role applies", RoleSetSchema.extend(Require), ChangeOutput, WRITES, ({ require, ...input }, context) =>
      change({ kind: "role.set", ...input }, context, require),
    ),
    procedure(["role", "remove"], "Remove a role that no member has. It needs admin and a passkey step-up of an owner in each workspace where the role applies", RoleRemoveSchema.extend(Require), ChangeOutput, REMOVES, ({ require, ...input }, context) =>
      change({ kind: "role.remove", ...input }, context, require),
    ),
    procedure(
      ["owner", "handover"],
      "Give the place of an owner of a workspace to another person in one step. The membership of the old owner stops. It needs admin and a passkey step-up of an owner",
      HandoverSchema.extend(Require),
      ChangeOutput,
      REMOVES,
      ({ require, ...input }, context) => change({ kind: "owner.handover", ...input }, context, require),
    ),
  ];
}
