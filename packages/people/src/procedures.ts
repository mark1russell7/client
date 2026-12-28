/**
 * The procedures `people.workspaces.*` and `people.projects.*` of the two engines. A host gives its stores and its rules, and registers the procedures.
 * An import of this file registers nothing.
 *
 * - `people.workspaces.*`: `users`, `preview`, `explain`, `changes`, `propose`, `decide`, `nest`, `archive`, `unarchive`, `grants`, `share`, `approve` and `unshare`.
 * - `people.projects.*`: `create`, `update`, `get`, `list`, `of-record`, `add`, `remove`, `merge`, `split`, `move`, `move-member`, `preview-move`, `ledger`, `shares`, `share` and `unshare`.
 */

import { ACCESS, RECORD_KINDS } from "@procedures/access/workspaces";
import { createProcedure, type AnyProcedure, type Effects, type ProcedureContext } from "@procedures/client/browser";
import { z } from "zod";
import { PeopleRefusedError } from "./errors.js";
import { LEDGER_LIMIT_MAX, type MoveMemberInput, type MoveProjectInput, type ProjectEngine } from "./project-engine.js";
import { LEDGER_KINDS } from "./projects/ledger.js";
import { PROJECT_REF_MAX } from "./projects/members.js";
import { PROJECT_CALL_MAX, PROJECT_GOAL_MAX, PROJECT_NAME_MAX } from "./projects/project.js";
import { PROJECT_WHY_MAX } from "./projects/share.js";
import type { WorkspaceEngine } from "./workspace-engine.js";
import { JOIN_SIDES_MAX, TITLE_MAX } from "./workspaces/change.js";
import { RECORD_ID_MAX, RECORD_WHY_MAX, VIEW_COLUMNS_MAX } from "./workspaces/record-grants.js";

const READS: Effects = { reads: ["people"], writes: [], idempotent: true, destructive: false };
const ADDS: Effects = { reads: ["people"], writes: ["people"], idempotent: false, destructive: false };
const WRITES: Effects = { reads: ["people"], writes: ["people"], idempotent: true, destructive: false };
const REMOVES: Effects = { reads: ["people"], writes: ["people"], idempotent: true, destructive: true };

const Id = z.string().min(1).max(200);
const Workspace = Id.describe("The id of a workspace");
const Person = Id.describe("The id of a person");
const Access = z.array(z.enum(ACCESS)).min(1).max(ACCESS.length).describe('The rights: ["read"], or ["read", "write"]');
const Sides = z.array(Workspace).min(1).max(JOIN_SIDES_MAX);
const None = z.strictObject({});

const Preview = z.strictObject({ workspace: Workspace, person: Person, role: Id.describe("The new role, or none to remove the person") });
const Explain = z.strictObject({
  person: Person.optional().describe("A person: the answer tells the rights of the person in each workspace"),
  labels: Sides.optional().describe("The workspaces of a record: the answer tells who reads the record"),
});
const Propose = z.strictObject({
  kind: z.enum(["make", "join", "member", "remove"]).describe("make: a new workspace. join: a new workspace over others. member: a role of a person. remove: no workspace"),
  workspace: Id.describe("The id of the new workspace, of the workspace of the member, or of the workspace to remove"),
  person: Person.optional().describe("The person of a member change"),
  role: Id.optional().describe("The role of a member change. none removes the person from the workspace"),
  title: z.string().min(1).max(TITLE_MAX).optional().describe("The title of a new workspace"),
  sides: Sides.optional().describe("The workspaces of a join"),
  access: Access.optional().describe("The access of a join to each side"),
  parent: Workspace.optional().describe("The parent of a new workspace"),
  read: Sides.optional().describe("The sides that a join reads, when the sides do not all have the same access"),
  write: Sides.optional().describe("The sides that a join writes, when the sides do not all have the same access"),
  reverts: Id.optional().describe("The id of the approved change that this change reverts"),
  why: z.string().trim().min(1).max(500).describe("The reason of the change"),
});
const Nest = z.strictObject({
  child: Workspace.describe("The narrow join of today. It gets the new join as its parent"),
  parent: Id.describe("The id of the new full join. It reads and writes each side of the narrow join"),
  title: z.string().trim().min(1).max(TITLE_MAX),
  why: z.string().trim().min(1).max(500).describe("The reason of the change"),
  proof: z.unknown().optional().describe("The proof of the decision in the form of the host, for example a passkey assertion"),
});
const Decide = z.strictObject({
  change: Id.describe("The id of the change"),
  verdict: z.enum(["approve", "reject"]),
  why: z.string().trim().max(500).optional().describe("The reason. A reject needs one"),
  proof: z.unknown().optional().describe("The proof of the decision in the form of the host, for example a passkey assertion"),
});
const Space = z.strictObject({ workspace: Workspace });
const Grant = z.strictObject({
  record: z.strictObject({ kind: z.enum(RECORD_KINDS), id: z.string().min(1).max(RECORD_ID_MAX) }).describe("The record"),
  home: Workspace.describe("The workspace that owns the record"),
  grantee: Workspace.describe("The workspace that gets the record"),
});
const View = z
  .strictObject({
    columns: z.array(z.string().min(1).max(200)).min(1).max(VIEW_COLUMNS_MAX).optional().describe("The columns that the grantee reads. Absent: each column"),
    rows: z.record(z.string(), z.unknown()).optional().describe("The filter of the rows in the filter language of the host. Absent: each row"),
  })
  .describe("The part of a table that the grant shares. Absent: the whole record");
const ShareRecord = Grant.extend({ access: Access, view: View.optional(), why: z.string().trim().min(1).max(RECORD_WHY_MAX) });

const Project = Id.describe("The id of a project, for example 20261214-031500-a1b2. The old id of a merged project is good too");
const Ref = z.strictObject({ kind: Id.describe("The kind of the record, for example project"), ref: z.string().min(1).max(PROJECT_REF_MAX).describe("The id of the record in its kind") });
const Name = z.string().trim().min(1).max(PROJECT_NAME_MAX);
const Goal = z.string().trim().max(PROJECT_GOAL_MAX);
const Members = z.array(Ref).min(1).max(PROJECT_CALL_MAX);
const Create = z.strictObject({
  name: Name,
  workspace: Workspace.optional().describe("The workspace that owns the project. Absent: the one workspace that the caller writes"),
  goal: Goal.optional(),
  members: z.array(Ref).max(PROJECT_CALL_MAX).optional(),
  main: Ref.optional().describe("The main member. It must be one of the members"),
});
const Update = z.strictObject({
  project: Project,
  name: Name.optional(),
  goal: Goal.optional().describe("The new goal. An empty text removes the goal"),
  main: Ref.nullable().optional().describe("The new main member. null removes the main member"),
});
const OneProject = z.strictObject({ project: Project });
const ChangeMembers = z.strictObject({ project: Project, members: Members });
const Merge = z.strictObject({ project: Project, into: Project.describe("The project that stays") });
const Move = z.strictObject({ project: Project, workspace: Workspace.describe("The workspace that owns the project after the move") });
const MoveMember = z.strictObject({ member: Ref, from: Project.describe("The project that the member leaves"), to: Project.describe("The project that the member joins") });
/** One object, and not a union: a tool list shows the fields only for an input with an object at its root. */
const PreviewMove = z.strictObject({
  project: Project.optional().describe("The project of a project move. Give workspace with it"),
  workspace: Workspace.optional().describe("The workspace that owns the project after the move"),
  member: Ref.optional().describe("The record of a member move. Give from and to with it"),
  from: Project.optional().describe("The project that the member leaves"),
  to: Project.optional().describe("The project that the member joins"),
});

/** This function gives the move of a preview: a project and a workspace, or a member and its two projects. */
function previewed({ project, workspace, member, from, to }: z.infer<typeof PreviewMove>): MoveProjectInput | MoveMemberInput {
  if (project !== undefined && workspace !== undefined && member === undefined && from === undefined && to === undefined) return { project, workspace };
  if (member !== undefined && from !== undefined && to !== undefined && project === undefined && workspace === undefined) return { member, from, to };
  throw new PeopleRefusedError("input", "Give project and workspace, or member, from and to.");
}

const Ledger = z.strictObject({
  project: Project,
  limit: z.number().int().min(1).max(LEDGER_LIMIT_MAX).optional(),
  before: Id.optional().describe("The id of an entry. The answer has only older entries"),
  kind: z.enum(LEDGER_KINDS).optional(),
});
const ShareProject = z.strictObject({ project: Project, workspace: Workspace, access: Access, why: z.string().trim().min(1).max(PROJECT_WHY_MAX) });
const UnshareProject = z.strictObject({ project: Project, workspace: Workspace });

/** This function makes one procedure of the path `people.<area>.<name>`. */
function procedure<I>(area: string, name: string, description: string, input: z.ZodType<I>, effects: Effects, handler: (input: I, context: ProcedureContext) => Promise<unknown>): AnyProcedure {
  return createProcedure()
    .path(["people", area, name])
    .input(input)
    .output(z.unknown())
    .meta({ description, output: "json", effects })
    .handler(handler)
    .build() as AnyProcedure;
}

/** This function gives the procedures `people.workspaces.*` of an engine. */
export function workspaceProcedures(engine: WorkspaceEngine): AnyProcedure[] {
  const area = "workspaces";
  return [
    procedure(area, "users", "Show the people in each workspace that the caller reads, the roles and the grants", None, READS, (_input, context) => engine.users(context)),
    procedure(area, "preview", "Show what a person gains and loses by a new role. Nothing changes", Preview, READS, (input, context) => engine.preview(context, input)),
    procedure(area, "explain", "Tell what a person can do in each workspace, or who reads a record of some workspaces", Explain, READS, (input, context) => engine.explain(context, input)),
    procedure(area, "changes", "List the changes of the workspaces that the caller sees, the newest first", None, READS, (_input, context) => engine.changes(context)),
    procedure(area, "propose", "Propose a new workspace, a join, a member change or a removal. The change waits for a decision", Propose, ADDS, (input, context) => engine.propose(context, input)),
    procedure(area, "decide", "Approve or reject a change of the workspaces, with the proof that the host needs", Decide, REMOVES, (input, context) => engine.decide(context, input)),
    procedure(area, "nest", "Make the full join above a narrow join. The caller owns each side, and the host proves the decision", Nest, ADDS, (input, context) => engine.nest(context, input)),
    procedure(area, "archive", "Close a workspace to writes. Its data stays, and its readers still read it", Space, WRITES, (input, context) => engine.archive(context, input.workspace)),
    procedure(area, "unarchive", "Open an archived workspace again", Space, WRITES, (input, context) => engine.unarchive(context, input.workspace)),
    procedure(area, "grants", "List the record grants of the workspaces that the caller reads, with their states", None, READS, (_input, context) => engine.grants(context)),
    procedure(area, "share", "Share one record with another workspace. The grant waits for the owners of the record", ShareRecord, WRITES, (input, context) => engine.share(context, input)),
    procedure(area, "approve", "Approve a record grant as an owner of the home of the record", Grant, WRITES, (input, context) => engine.approve(context, input)),
    procedure(area, "unshare", "Remove a record grant. The record itself stays", Grant, REMOVES, (input, context) => engine.unshare(context, input)),
  ];
}

/** This function gives the procedures `people.projects.*` of an engine. */
export function projectProcedures(engine: ProjectEngine): AnyProcedure[] {
  const area = "projects";
  return [
    procedure(area, "create", "Make a project in a workspace that the caller writes", Create, ADDS, (input, context) => engine.create(context, input)),
    procedure(area, "update", "Change the name, the goal or the main member of a project", Update, WRITES, (input, context) => engine.update(context, input)),
    procedure(area, "get", "Show a project with the members that the caller reads", OneProject, READS, (input, context) => engine.get(context, input.project)),
    procedure(area, "list", "List the projects that the caller reads, by name", None, READS, (_input, context) => engine.list(context)),
    procedure(area, "of-record", "List the projects of one record", Ref, READS, (input, context) => engine.ofRecord(context, input)),
    procedure(area, "add", "Add records to a project. One bad record refuses the whole call", ChangeMembers, WRITES, (input, context) => engine.add(context, input)),
    procedure(area, "remove", "Take records out of a project. The records themselves stay", ChangeMembers, WRITES, (input, context) => engine.remove(context, input)),
    procedure(area, "merge", "Merge a project into another one. The old id opens the project that stays, and split undoes it", Merge, WRITES, (input, context) => engine.merge(context, input)),
    procedure(area, "split", "Take a merged project out of the other one again", OneProject, WRITES, (input, context) => engine.split(context, input.project)),
    procedure(area, "move", "Move a project to another workspace. The answer has the call that takes the move back", Move, WRITES, (input, context) => engine.move(context, input)),
    procedure(area, "move-member", "Move a record from one project to another one, in one step. The record itself stays", MoveMember, WRITES, (input, context) => engine.moveMember(context, input)),
    procedure(area, "preview-move", "Show who gains and who loses a project by a move. Nothing changes", PreviewMove, READS, async (input, context) => engine.previewMove(context, previewed(input))),
    procedure(area, "ledger", "List the changes of a project, the newest first", Ledger, READS, (input, context) => engine.ledger(context, input)),
    procedure(area, "shares", "Show the workspaces that a project is shared with", OneProject, READS, (input, context) => engine.shares(context, input.project)),
    procedure(area, "share", "Share the records of a project with another workspace. A second share adds only the new records", ShareProject, WRITES, (input, context) => engine.share(context, input)),
    procedure(area, "unshare", "End the share of a project with a workspace. Each grant for one record stays", UnshareProject, REMOVES, (input, context) => engine.unshare(context, input)),
  ];
}
