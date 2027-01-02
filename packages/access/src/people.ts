/**
 * The procedures `access.people.*` of one workspace model. A host gives the store of the model and a function that gives the
 * caller of each call, and registers the procedures. An import of this file registers nothing.
 *
 * - `list` gives the people, the members and the grants of each workspace that the caller reads.
 * - `explain` tells why a person has or does not have a right in a workspace. The caller must read the workspace, as for `list`.
 * - `check` decides a change with no write, so a page can ask for the step-up before the change.
 * - `member.set`, `member.remove`, `role.set`, `role.remove`, `grant.set` and `grant.revoke` change the model. The engine decides each change against the
 *   model before the change (`checkChange`). The store writes the next model and appends the event of the change in one step.
 *
 * The check of a call does not start a procedure: it reads the model in the process. Thus the guard does not recurse.
 */

import { createProcedure, ServerError, type AnyProcedure, type Effects, type ProcedureContext } from "@procedures/client/browser";
import { z } from "zod";
import { observeChange, PeopleChangeError, traceparentOf } from "./people-telemetry.js";
import { changeEvent, changeWorkspaces, checkChange, explainRight, peopleView, type ChangeDecision, type ClearedField, type PeopleChange, type PeopleEvent, type PeopleView, type RightExplanation, type StepUp } from "./workspaces/changes.js";
import { readable } from "./workspaces/checks.js";
import { ACCESS, type WorkspaceModel } from "./workspaces/model.js";
import { WORKSPACE_RIGHTS } from "./workspaces/roles.js";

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
}

/** The output of a change. `event` is null when the change had no effect. */
export interface PeopleChangeOutput {
  readonly changed: boolean;
  readonly version: string;
  readonly event: PeopleEvent | null;
}

/** The output of `check`: the decision with no model. */
export type PeopleCheckOutput =
  | {
      readonly ok: true;
      readonly changed: boolean;
      readonly workspace: string;
      readonly right: string;
      /** The fields that the change clears: the priority of the workspace, or the home of the person. Absent: none. */
      readonly cleared?: readonly ClearedField[] | undefined;
    }
  | { readonly ok: false; readonly code: string; readonly why: string; readonly workspace: string; readonly problems: readonly string[] };

const Id = z.string().min(1).max(200);
const MemberSetSchema = z.object({ workspace: Id, person: Id, role: Id.describe("The id of a role: owner, member, reader, or a role of the model that applies in the workspace") });
const MemberRemoveSchema = z.object({ workspace: Id, person: Id });
const GrantSetSchema = z.object({ from: Id, to: Id, access: z.array(z.enum(ACCESS)).min(1).max(ACCESS.length), why: z.string().max(500).optional() });
const GrantRevokeSchema = z.object({ from: Id, to: Id });
const RoleSchema = z.object({
  id: Id.describe("The id of the role: small letters, digits and \"-\""),
  title: z.string().min(1).max(200).describe("The name of the role for a person"),
  rights: z.array(z.enum(WORKSPACE_RIGHTS.all as [string, ...string[]])).max(WORKSPACE_RIGHTS.all.length).describe("The rights that the role gives"),
  includes: z.array(Id).max(100).optional().describe("The ids of other roles whose rights this role also gives"),
  workspaces: z.array(Id).min(1).max(1000).optional().describe("The workspaces where the role applies. Absent: each workspace"),
});
const RoleWorkspace = Id.describe("One workspace where the role applies. The event of the change goes there");
const RoleSetSchema = z.object({ workspace: RoleWorkspace, role: RoleSchema.describe("The role. It replaces the role of the same id") });
const RoleRemoveSchema = z.object({ workspace: RoleWorkspace, role: Id.describe("The id of the role") });
const ChangeSchema = z.discriminatedUnion("kind", [
  MemberSetSchema.extend({ kind: z.literal("member.set") }),
  MemberRemoveSchema.extend({ kind: z.literal("member.remove") }),
  GrantSetSchema.extend({ kind: z.literal("grant.set") }),
  GrantRevokeSchema.extend({ kind: z.literal("grant.revoke") }),
  RoleSetSchema.extend({ kind: z.literal("role.set") }),
  RoleRemoveSchema.extend({ kind: z.literal("role.remove") }),
]);
const ExplainSchema = z.object({ person: Id.optional(), right: Id, workspace: Id });

const READS: Effects = { reads: ["access"], writes: [], idempotent: true, destructive: false };
const WRITES: Effects = { reads: ["access"], writes: ["access"], idempotent: true, destructive: false };
const REMOVES: Effects = { reads: ["access"], writes: ["access"], idempotent: true, destructive: true };

/** This function makes one procedure of the path `access.people.<names>`. */
function procedure<I>(names: readonly string[], description: string, input: z.ZodType<I>, effects: Effects, handler: (input: I, context: ProcedureContext) => Promise<unknown>): AnyProcedure {
  return createProcedure()
    .path(["access", "people", ...names])
    .input(input)
    .output(z.unknown())
    .meta({ description, output: "json", effects })
    .handler(handler)
    .build() as AnyProcedure;
}

/** This function gives the decision without the next model, for an answer to a caller. */
function checkOutput(decision: ChangeDecision): PeopleCheckOutput {
  return decision.ok
    ? { ok: true, changed: decision.changed, workspace: decision.workspace, right: decision.right, ...(decision.cleared.length > 0 ? { cleared: decision.cleared } : {}) }
    : { ok: false, code: decision.code, why: decision.why, workspace: decision.workspace, problems: decision.problems ?? [] };
}

/** This function gives the procedures `access.people.*` of a store. */
export function peopleProcedures(options: PeopleProceduresOptions): AnyProcedure[] {
  const now = options.now ?? Date.now;

  const change = (input: PeopleChange, context: ProcedureContext): Promise<PeopleChangeOutput> =>
    observeChange(input.kind, async (span) => {
      const caller = await options.callerOf(context);
      const snapshot = await options.store.read();
      const request = { actor: caller.person, change: input, stepUp: caller.stepUp, now: now() };
      const decision = checkChange(snapshot.model, request);
      if (!decision.ok) throw new PeopleChangeError(decision.code, decision.why, decision.problems);
      if (!decision.changed || request.actor === undefined) return { outcome: "unchanged" as const, changed: false, version: snapshot.version, event: null };
      const event = changeEvent({ ...request, actor: request.actor }, decision.before, traceparentOf(span), changeWorkspaces(snapshot.model, input), decision.cleared);
      const written = await options.store.commit({ expected: snapshot.version, model: decision.model, event });
      if (!written.ok) throw new PeopleChangeError("stale", "The model changed after the read. Read the model again, then send the change again.");
      return { outcome: "applied" as const, changed: true, version: written.version, event };
    }).then(({ changed, version, event }) => ({ changed, version, event }));

  return [
    procedure(["list"], "List the people, the members and the grants of each workspace that the caller reads", z.object({}), READS, async (_input, context): Promise<PeopleView> => {
      const caller = await options.callerOf(context);
      return peopleView((await options.store.read()).model, caller.person);
    }),
    procedure(["explain"], "Tell why a person has or does not have a right in a workspace. The default person is the caller", ExplainSchema, READS, async (input, context): Promise<RightExplanation> => {
      const caller = await options.callerOf(context);
      const { model } = await options.store.read();
      // The read rule of `list`: a caller learns about a workspace only when the caller reads it, also about their own rights
      const person = input.person ?? caller.person;
      if (person === undefined || !readable(model, caller.person).has(input.workspace)) {
        throw new ServerError(`The caller does not read "${input.workspace}". Ask about a workspace that you read.`, "FORBIDDEN", false);
      }
      return explainRight(model, person, input.right, input.workspace);
    }),
    procedure(["check"], "Decide a change of a member, a role or a grant with no write: the refusal and its reason, or the right that it uses", ChangeSchema, READS, async (input, context): Promise<PeopleCheckOutput> => {
      const caller = await options.callerOf(context);
      return checkOutput(checkChange((await options.store.read()).model, { actor: caller.person, change: input, stepUp: caller.stepUp, now: now() }));
    }),
    procedure(["member", "set"], "Make a person a member of a workspace with a role, or change the role. It needs admin and a passkey step-up of an owner", MemberSetSchema, WRITES, (input, context) =>
      change({ kind: "member.set", ...input }, context),
    ),
    procedure(["member", "remove"], "Remove a member from a workspace. It needs admin and a passkey step-up of an owner", MemberRemoveSchema, REMOVES, (input, context) =>
      change({ kind: "member.remove", ...input }, context),
    ),
    procedure(["grant", "set"], "Give a workspace read or write access in another workspace. It needs share on the target and a passkey step-up", GrantSetSchema, WRITES, (input, context) =>
      change({ kind: "grant.set", from: input.from, to: input.to, access: input.access, ...(input.why !== undefined ? { why: input.why } : {}) }, context),
    ),
    procedure(["grant", "revoke"], "Stop the grant of a workspace in another workspace. It needs share on the target and a passkey step-up", GrantRevokeSchema, REMOVES, (input, context) =>
      change({ kind: "grant.revoke", ...input }, context),
    ),
    procedure(["role", "set"], "Define a role as a set of rights, or change it. It needs admin and a passkey step-up of an owner in each workspace where the role applies", RoleSetSchema, WRITES, (input, context) =>
      change({ kind: "role.set", ...input }, context),
    ),
    procedure(["role", "remove"], "Remove a role that no member has. It needs admin and a passkey step-up of an owner in each workspace where the role applies", RoleRemoveSchema, REMOVES, (input, context) =>
      change({ kind: "role.remove", ...input }, context),
    ),
  ];
}
