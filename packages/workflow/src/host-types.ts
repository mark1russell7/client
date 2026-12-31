/**
 * The types and the schemas of the procedures `workflows.*`, and the ports that a host gives to them.
 *
 * The ports have the form of the store of the builder and of the runner of `@mark1russell7/workflow-runner`, but this
 * package does not import the runner. A host gives its own runner, its record store and the function `endOf`.
 */

import * as z from "zod";
import { workspaceInput, type Principal } from "@procedures/client";
import type { WorkflowIssue } from "@mark1russell7/workflow";
import { WorkflowCheckOutputSchema } from "./types.js";
import type { HostAccess, HostOperationId } from "./operations.js";

/** The mode of a workflow: a general workflow, or a workflow of GitHub Actions. */
export type WorkflowMode = "general" | "github";

/** A saved workflow, as the builder saves it. */
export interface SavedWorkflow {
  /** The id in its workspace. */
  readonly id: string;
  readonly name: string;
  readonly mode: WorkflowMode;
  /** The workspace that owns the workflow. */
  readonly workspace: string;
  /** The time of the last save, as ISO 8601 text. */
  readonly updated: string;
  /** The workflow document: `{ type: "workflow", value }`. */
  readonly doc: unknown;
}

/** The store of the workflows of one workspace: the same port that the builder uses. */
export interface WorkflowStore {
  list(): Promise<readonly SavedWorkflow[]>;
  save(workflow: SavedWorkflow): Promise<unknown>;
  remove(id: string): Promise<unknown>;
}

/** The start of a run, in the form of the runner. */
export interface HostStartRequest {
  readonly doc: unknown;
  /** The workspace that owns the run. */
  readonly owner: string;
  readonly trigger: {
    readonly kind: string;
    readonly id: string;
    /** The workspace that calls. The runner asks its grant port for the right of this workspace. */
    readonly caller?: string;
    /** The data of the event. The field `caller` is the id of the principal. */
    readonly data?: unknown;
  };
  readonly inputs?: Readonly<Record<string, unknown>>;
  /** The id of the saved workflow. */
  readonly document?: string;
}

/** The end of a run, in the form of the runner. */
export interface HostRunResult {
  readonly run: string;
  readonly status: string;
  readonly why: string;
}

/** The part of the runner that the procedures use. */
export interface HostRunner {
  /** The id of the run of a start. The same document, owner and trigger give the same id. */
  readonly runIdOf: (request: HostStartRequest) => string;
  /** The run, from its first record to its end. */
  readonly start: (request: HostStartRequest) => Promise<HostRunResult>;
}

/** One entry of the record of a run. The procedures read only the entry `start` and the entry that `endOf` gives. */
export interface HostRunEntry {
  readonly type: string;
}

/** The fields of the first entry of a record. */
export interface HostRunStart extends HostRunEntry {
  readonly owner: string;
  readonly time: number;
  readonly document?: string;
}

/** The fields of the last entry of a record. */
export interface HostRunEnd extends HostRunEntry {
  readonly status: string;
  readonly why: string;
  readonly time: number;
  readonly outputs?: Readonly<Record<string, unknown>>;
}

/** The records of the runs. */
export interface HostRunRecords<Entry extends HostRunEntry = HostRunEntry> {
  /** The entries of a run in their order. A run with no record gives an empty list. */
  readonly read: (run: string) => Promise<readonly Entry[]> | readonly Entry[];
}

/** A question about the right of a caller. */
export interface HostAccessRequest {
  readonly operation: HostOperationId;
  readonly access: HostAccess;
  readonly workspace: string;
  /** The caller that the server authenticated. A local call has none. */
  readonly principal?: Principal | undefined;
}

/** The answer of the host, with its reason. */
export interface HostAccessAnswer {
  readonly ok: boolean;
  readonly why: string;
}

/** The code of a refusal. */
export type HostRefusalCode = "forbidden" | "not-found" | "invalid" | "conflict";

/** A refusal: an answer with a reason, not an error. */
export interface HostRefusal {
  readonly ok: false;
  readonly code: HostRefusalCode;
  readonly why: string;
}

/** The input that names a workspace. */
export interface WorkspaceInput {
  readonly workspace: string;
}

/** The input that names a saved workflow. */
export interface WorkflowInput extends WorkspaceInput {
  readonly workflow: string;
}

/** The input of `workflows.save`. */
export interface WorkflowSaveInput extends WorkflowInput {
  readonly doc: unknown;
  readonly mode?: WorkflowMode | undefined;
  readonly updated?: string | undefined;
}

/** The input of `workflows.run`. */
export interface WorkflowRunInput extends WorkflowInput {
  readonly inputs?: Readonly<Record<string, unknown>> | undefined;
  readonly key?: string | undefined;
  readonly wait?: boolean | undefined;
  readonly waitMs?: number | undefined;
}

/** The input of `workflows.readRun`. */
export interface WorkflowReadRunInput extends WorkspaceInput {
  readonly run: string;
  readonly entries?: boolean | undefined;
}

/** The facts of a saved workflow, without its document. */
export type WorkflowFacts = Omit<SavedWorkflow, "doc">;

/** The state of a run. */
export interface RunView {
  readonly run: string;
  readonly workspace: string;
  /** The id of the saved workflow, when the record has it. */
  readonly workflow?: string;
  /** `starting` before the first record, `running`, or the status that the runner gave at the end. */
  readonly status: string;
  /** The reason of the status, after the end. */
  readonly why?: string;
  /** The time of the start, as ISO 8601 text. A run with no record yet has none. */
  readonly started?: string;
  readonly ended?: string;
  readonly outputs?: Readonly<Record<string, unknown>>;
}

/** A record of the store that is not a saved workflow. */
export interface SkippedWorkflow {
  /** The id of the record, or an empty text when it has none. */
  readonly id: string;
  /** The field that does not fit, and the reason. */
  readonly why: string;
}

/** The output of `workflows.list`. */
export type WorkflowListOutput = HostRefusal | { readonly ok: true; readonly workflows: readonly WorkflowFacts[]; readonly skipped: readonly SkippedWorkflow[] };
/** The output of `workflows.read`. */
export type WorkflowReadOutput = HostRefusal | { readonly ok: true; readonly workflow: SavedWorkflow };
/** The output of `workflows.save`. */
export type WorkflowSaveOutput = HostRefusal | { readonly ok: true; readonly workflow: WorkflowFacts; readonly created: boolean; readonly issues: readonly WorkflowIssue[] };
/** The output of `workflows.remove`. */
export type WorkflowRemoveOutput = HostRefusal | { readonly ok: true; readonly removed: string };
/** The output of `workflows.run`. */
export type WorkflowRunOutput = HostRefusal | { readonly ok: true; readonly run: RunView; readonly started: boolean };
/** The output of `workflows.readRun`. */
export type WorkflowReadRunOutput = HostRefusal | { readonly ok: true; readonly run: RunView; readonly entries?: readonly unknown[] };

const workspace = (access: HostAccess): z.ZodType<string> => workspaceInput(z.string().min(1).describe("The id of the workspace that owns the workflow"), access);
const workflow = z.string().min(1).describe("The id of the saved workflow in its workspace");

const refusal = z.object({
  ok: z.literal(false),
  code: z.enum(["forbidden", "not-found", "invalid", "conflict"]).describe("The kind of the refusal: no right, no such workflow or run, a bad document, or a different save after the read"),
  why: z.string().describe("The reason of the refusal. Nothing changed"),
});

const FACTS = {
  id: z.string().describe("The id of the workflow in its workspace"),
  name: z.string(),
  mode: z.enum(["general", "github"]).describe("A general workflow, or a workflow of GitHub Actions"),
  workspace: z.string(),
  updated: z.string().describe("The time of the last save, as ISO 8601 text"),
};

/** The schema of the facts of a saved workflow. `workflows.list` tests each record of the store with it. */
export const WorkflowFactsSchema = z.object(FACTS) as unknown as z.ZodType<WorkflowFacts>;

const runView = z.object({
  run: z.string().describe("The id of the run. Give it to workflows.readRun"),
  workspace: z.string(),
  workflow: z.string().optional().describe("The id of the saved workflow"),
  status: z.string().describe("starting before the first record, running, or the status at the end, for example succeeded, failed or refused"),
  why: z.string().optional().describe("The reason of the status, after the end"),
  started: z.string().optional().describe("The time of the start, as ISO 8601 text. A run with no record yet has none"),
  ended: z.string().optional().describe("The time of the end, as ISO 8601 text"),
  outputs: z.record(z.string(), z.unknown()).optional().describe("The outputs of the workflow, after the end"),
});

/** This function gives the output schema of a procedure: its answer, or a refusal. */
const answer = <T>(shape: z.ZodRawShape): z.ZodType<T> => z.discriminatedUnion("ok", [z.object({ ok: z.literal(true), ...shape }), refusal]) as unknown as z.ZodType<T>;

/** The input schema of `workflows.list`. */
export const WorkflowListInputSchema = z.strictObject({ workspace: workspace("read") }) as unknown as z.ZodType<WorkspaceInput>;
/** The output schema of `workflows.list`. */
export const WorkflowListOutputSchema: z.ZodType<WorkflowListOutput> = answer({
  workflows: z.array(WorkflowFactsSchema).describe("The saved workflows, by id"),
  skipped: z.array(z.object({ id: z.string(), why: z.string() })).describe("The records of the store that are not saved workflows, each with its reason"),
});

/** The input schema of `workflows.read`. */
export const WorkflowReadInputSchema = z.strictObject({ workspace: workspace("read"), workflow }) as unknown as z.ZodType<WorkflowInput>;
/** The output schema of `workflows.read`. */
export const WorkflowReadOutputSchema: z.ZodType<WorkflowReadOutput> = answer({ workflow: z.object({ ...FACTS, doc: z.unknown().describe("The workflow document") }) });

/** The input schema of `workflows.save`. */
export const WorkflowSaveInputSchema = z.strictObject({
  workspace: workspace("write"),
  workflow: z.string().min(1).describe("The id for the workflow. A used id replaces the saved document"),
  doc: z.unknown().describe("The workflow document: { type: \"workflow\", value }. The save writes the workspace into it"),
  mode: z.enum(["general", "github"]).optional().describe("The mode of the workflow. The default is the mode of the replaced workflow, or general for a new one"),
  updated: z.string().optional().describe("The field updated from your read of the workflow. When a different save came after it, the answer is the refusal conflict"),
}) as unknown as z.ZodType<WorkflowSaveInput>;
/** The output schema of `workflows.save`. */
export const WorkflowSaveOutputSchema: z.ZodType<WorkflowSaveOutput> = answer({
  workflow: z.object(FACTS),
  created: z.boolean().describe("True when the id was free, and false when the save replaced a document"),
  issues: (WorkflowCheckOutputSchema as unknown as z.ZodObject<{ issues: z.ZodType }>).shape.issues,
});

/** The input schema of `workflows.remove`. */
export const WorkflowRemoveInputSchema = z.strictObject({ workspace: workspace("write"), workflow }) as unknown as z.ZodType<WorkflowInput>;
/** The output schema of `workflows.remove`. */
export const WorkflowRemoveOutputSchema: z.ZodType<WorkflowRemoveOutput> = answer({ removed: z.string().describe("The id of the workflow that the call removed") });

/** The input schema of `workflows.run`. */
export const WorkflowRunInputSchema = z.strictObject({
  workspace: workspace("write"),
  workflow,
  inputs: z.record(z.string(), z.unknown()).optional().describe("The values of the inputs of the workflow, by name"),
  key: z.string().min(1).optional().describe("A key of the start. A second call with the same workflow, key and saved document gives the same run, and starts no new run. That run keeps its first inputs"),
  wait: z.boolean().optional().describe("True: the answer comes at the end of the run. A lost connection does not stop the run"),
  waitMs: z.number().int().positive().optional().describe("The longest time of the wait, in milliseconds. After it, the answer has the state of the run at that time. A run that stopped with its host has no end"),
}) as unknown as z.ZodType<WorkflowRunInput>;
/** The output schema of `workflows.run`. */
export const WorkflowRunOutputSchema: z.ZodType<WorkflowRunOutput> = answer({
  run: runView,
  started: z.boolean().describe("True when this call started the run, and false when the key already had it"),
});

/** The input schema of `workflows.readRun`. */
export const WorkflowReadRunInputSchema = z.strictObject({
  workspace: workspace("read"),
  run: z.string().min(1).describe("The id of the run, from workflows.run"),
  entries: z.boolean().optional().describe("True: the answer also has each entry of the record, with the state of each job and step"),
}) as unknown as z.ZodType<WorkflowReadRunInput>;
/** The output schema of `workflows.readRun`. */
export const WorkflowReadRunOutputSchema: z.ZodType<WorkflowReadRunOutput> = answer({
  run: runView,
  entries: z.array(z.unknown()).optional().describe("The entries of the record in their order"),
});
