/**
 * The procedures `workflows.*`: the operations of the workflow builder that use the store and the runner of the host.
 * An import of this file registers nothing, because each procedure needs the ports of a host.
 *
 * ```ts
 * createRegistry(workflowModule, createWorkflowHostModule({ store, runner, records, endOf, access }));
 * ```
 *
 * - The host decides each right with `access`, before the call reads something. A refused right is an answer with a
 *   reason, not an error.
 * - A run belongs to the runner, not to the connection of the caller. A caller that goes away does not stop its run, and
 *   each caller with the read right reads its state from the record.
 */

import { createProcedure, defineModule, type AnyProcedure, type Effects, type ProcedureContext, type ProcedureModule } from "@procedures/client";
import { applyOperation, checkWorkflow, proceduresOfCatalog, type Catalog } from "@mark1russell7/workflow";
import { catalogOfCall, type WorkflowHostOptions } from "./module.js";
import { HOST_OPERATIONS, type HostOperationId } from "./operations.js";
import { observed, observedRun, type CallReport } from "./telemetry.js";
import {
  WorkflowFactsSchema,
  WorkflowListInputSchema,
  WorkflowListOutputSchema,
  WorkflowReadInputSchema,
  WorkflowReadOutputSchema,
  WorkflowReadRunInputSchema,
  WorkflowReadRunOutputSchema,
  WorkflowRemoveInputSchema,
  WorkflowRemoveOutputSchema,
  WorkflowRunInputSchema,
  WorkflowRunOutputSchema,
  WorkflowSaveInputSchema,
  WorkflowSaveOutputSchema,
  type HostAccessAnswer,
  type HostAccessRequest,
  type HostRefusal,
  type HostRunEnd,
  type HostRunEntry,
  type HostRunner,
  type HostRunRecords,
  type HostRunResult,
  type HostRunStart,
  type HostStartRequest,
  type RunView,
  type SavedWorkflow,
  type SkippedWorkflow,
  type WorkflowFacts,
  type WorkflowInput,
  type WorkflowListOutput,
  type WorkflowReadOutput,
  type WorkflowReadRunInput,
  type WorkflowReadRunOutput,
  type WorkflowRemoveOutput,
  type WorkflowRunInput,
  type WorkflowRunOutput,
  type WorkflowSaveInput,
  type WorkflowSaveOutput,
  type WorkflowStore,
  type WorkspaceInput,
} from "./host-types.js";

/** The name of the module of the host operations. */
export const WORKFLOW_HOST_MODULE_NAME = "@procedures/workflow/host";

/** The trigger kind of a run that a call starts. */
const CALL_TRIGGER = "call";

/** The code of the issue of `checkWorkflow` for a value that is not a workflow. */
const FORM_ISSUE = "workflow-form";

/** The first and the longest time between two reads of the record while a call waits, in milliseconds. */
const FIRST_PAUSE_MS = 10;
const LONGEST_PAUSE_MS = 1000;

/** The ports and the settings of a host. */
export interface WorkflowServiceOptions<Entry extends HostRunEntry = HostRunEntry> extends Pick<WorkflowHostOptions, "catalog" | "check"> {
  /** This function gives the store of a workspace. */
  readonly store: (workspace: string) => WorkflowStore;
  /** The runner of the host, for example `workflowRunner` of `@mark1russell7/workflow-runner`. */
  readonly runner: HostRunner;
  /** The records of the runs: the store that the runner writes. */
  readonly records: HostRunRecords<Entry>;
  /** The function `endOf` of the runner. A run that a person opened again has an old entry `end`, and only the runner knows this rule. */
  readonly endOf: (entries: readonly Entry[]) => HostRunEnd | undefined;
  /** This function decides if the caller has the right. There is no default, so a host cannot forget it. */
  readonly access: (request: HostAccessRequest) => HostAccessAnswer | Promise<HostAccessAnswer>;
  /** The clock of the saves, in milliseconds since the epoch. The default is `Date.now`. */
  readonly now?: () => number;
}

/** The globals that browsers and Node.js share. The package has the types of neither. */
interface PlatformGlobals {
  setTimeout(run: () => void, ms: number): unknown;
  readonly crypto: { randomUUID(): string };
  readonly performance: { now(): number };
}
const PLATFORM = globalThis as unknown as PlatformGlobals;

const NO_CATALOG: Catalog = { entries: [], problems: [] };

const refused = (code: HostRefusal["code"], why: string): HostRefusal => ({ ok: false, code, why });
const noWorkflow = (id: string, workspace: string): HostRefusal => refused("not-found", `The workspace ${workspace} has no workflow ${id}.`);
const report = (answer: { readonly ok: boolean }): CallReport => ({ outcome: answer.ok ? "ok" : "refused" });
/** A run that this host has in work. */
interface Work {
  /** True when no record of the run was there, so this work starts the run. */
  readonly free: Promise<boolean>;
  /** The run to its end, or nothing when a record was there. */
  readonly run: Promise<HostRunResult | undefined>;
}

/** A record of the store, after the test of its form. */
interface StoredRecord {
  readonly id: string;
  readonly saved?: SavedWorkflow;
  readonly why: string;
}

/** This function tests a record of the store. The id is empty when the record has none. */
function storedRecordOf(record: unknown): StoredRecord {
  const facts = WorkflowFactsSchema.safeParse(record);
  if (facts.success) return { id: facts.data.id, saved: { ...facts.data, doc: (record as SavedWorkflow).doc }, why: "" };
  const { id } = (record ?? {}) as { readonly id?: unknown };
  return { id: typeof id === "string" ? id : "", why: facts.error.issues.map(({ path, message }) => [...path, message].join(": ")).join(", ") };
}

const factsOf = ({ id, name, mode, workspace, updated }: SavedWorkflow): WorkflowFacts => ({ id, name, mode, workspace, updated });
const isoOf = (time: number): string => new Date(time).toISOString();

/** This function gives the name of a workflow document, or its id when the document has no name. */
function nameOf(doc: unknown, id: string): string {
  const { name } = (doc as { readonly value: { readonly name?: unknown } }).value;
  return typeof name === "string" && name !== "" ? name : id;
}

/** This function gives a promise that ends after a time. */
function pause(ms: number): Promise<void> {
  return new Promise((resolve) => {
    PLATFORM.setTimeout(resolve, ms);
  });
}

/** This function gives a promise that ends at the abort of the signal. Without a signal it does not end. */
function abortOf(signal: ProcedureContext["signal"]): Promise<void> {
  return new Promise((resolve) => {
    if (signal?.aborted === true) resolve();
    signal?.addEventListener("abort", () => resolve(), { once: true });
  });
}

/**
 * This function gives the procedures `workflows.list`, `read`, `save`, `remove`, `run` and `readRun` on the ports of the
 * host. `HOST_OPERATIONS` gives the description and the access of each one.
 */
export function createWorkflowHostProcedures<Entry extends HostRunEntry>(options: WorkflowServiceOptions<Entry>): AnyProcedure[] {
  const { runner, records, endOf, now = Date.now } = options;
  const source = options.catalog ?? catalogOfCall;
  /** The runs that this host has in work, by id. */
  const live = new Map<string, Work>();

  /** This function asks the host for the right of the call, and then does the call. A refusal does not start it. */
  async function guarded<T>(operation: HostOperationId, workspace: string, ctx: ProcedureContext | undefined, run: () => Promise<T>): Promise<T | HostRefusal> {
    const right = await options.access({ operation, access: HOST_OPERATIONS[operation].access, workspace, principal: ctx?.principal });
    return right.ok ? run() : refused("forbidden", right.why);
  }

  /** This function reads the store of a workspace. A record that does not fit is a part of the answer, and stops nothing. */
  const recordsOf = async (workspace: string): Promise<StoredRecord[]> => ((await options.store(workspace).list()) as readonly unknown[]).map(storedRecordOf);
  const find = async (workspace: string, id: string): Promise<StoredRecord | undefined> => (await recordsOf(workspace)).find((record) => record.id === id);

  /** This function gives a saved workflow, or the refusal for no workflow and for a record that does not fit. */
  async function open({ workspace, workflow }: WorkflowInput): Promise<{ readonly ok: true; readonly workflow: SavedWorkflow } | HostRefusal> {
    const record = await find(workspace, workflow);
    if (record === undefined) return noWorkflow(workflow, workspace);
    return record.saved === undefined ? refused("invalid", `The record of the workflow ${workflow} is not a saved workflow: ${record.why}.`) : { ok: true, workflow: record.saved };
  }

  /** This function gives the state of a run from its record, or nothing when the workspace has no such run. */
  function viewOf(run: string, workspace: string, entries: readonly Entry[]): RunView | undefined {
    const start = entries.find((entry) => entry.type === "start") as HostRunStart | undefined;
    // A run of a different workspace gets the same answer as no run, so the answer tells nothing about it
    if (start?.owner !== workspace) return undefined;
    const end = endOf(entries);
    return {
      run,
      workspace,
      ...(start.document === undefined ? {} : { workflow: start.document }),
      status: end?.status ?? "running",
      started: isoOf(start.time),
      ...(end === undefined ? {} : { why: end.why, ended: isoOf(end.time), ...(end.outputs === undefined ? {} : { outputs: end.outputs }) }),
    };
  }

  /** This function gives the state of a run from the record store. */
  const stateOf = async (run: string, workspace: string): Promise<RunView | undefined> => viewOf(run, workspace, await records.read(run));

  /**
   * This function starts a run and keeps it to its end. The run does not get the signal of the call, so a lost caller
   * does not stop it. No caller waits for a run in the background, so its span and its failure record tell its fate.
   *
   * The work is in `live` before the first read of the record, so two calls with one key cannot both start the run. A run
   * that already has a record does not start again: to continue a run that stopped with its host is work of the host.
   */
  function launch(id: string, request: HostStartRequest): Work {
    const free = stateOf(id, request.owner).then((known) => known === undefined);
    const run = free.then((yes) => (yes ? observedRun(() => runner.start(request)) : undefined));
    const work: Work = { free, run };
    live.set(id, work);
    const forget = (): void => void live.delete(id);
    run.then(forget, forget);
    return work;
  }

  async function startRun(input: WorkflowRunInput, ctx: ProcedureContext | undefined): Promise<WorkflowRunOutput> {
    const { workspace } = input;
    const opened = await open(input);
    if (!opened.ok) return opened;
    const { id: workflow, doc } = opened.workflow;
    const key = input.key ?? PLATFORM.crypto.randomUUID();
    const request: HostStartRequest = {
      doc,
      owner: workspace,
      document: workflow,
      trigger: {
        kind: CALL_TRIGGER,
        // The id has the workflow too, so two workflows with equal documents and one key have two runs
        id: `${encodeURIComponent(workflow)}/${key}`,
        // For the runner, the caller is a workspace. The host gave the principal its right on this workspace before
        caller: workspace,
        ...(ctx?.principal === undefined ? {} : { data: { caller: ctx.principal.id } }),
      },
      ...(input.inputs === undefined ? {} : { inputs: input.inputs }),
    };
    const id = runner.runIdOf(request);
    const working = live.get(id);
    const work = working ?? launch(id, request);
    const free = await work.free;
    const started = free && working === undefined;
    const left = abortOf(ctx?.signal).then(() => "left" as const);
    const from = PLATFORM.performance.now();
    const remaining = (): number => (input.waitMs ?? Infinity) - (PLATFORM.performance.now() - from);
    let result: HostRunResult | undefined;
    let gone = false;
    // A run of a different process has no promise here, so the wait reads the record until it has its end
    for (let ms = FIRST_PAUSE_MS; ; ms = Math.min(2 * ms, LONGEST_PAUSE_MS)) {
      const view = await stateOf(id, workspace);
      if (view !== undefined && (input.wait !== true || view.ended !== undefined)) return { ok: true, run: view, started };
      // A runner can refuse or queue a start before the first record. Then the answer has the facts that are known
      if (result !== undefined || gone || remaining() <= 0)
        return { ok: true, run: view ?? { run: id, workspace, workflow, ...(result === undefined ? { status: "starting" } : { status: result.status, why: result.why }) }, started };
      const next = await Promise.race<HostRunResult | "left" | void>([pause(Math.min(ms, remaining())), left, ...(free ? [work.run as Promise<HostRunResult>] : [])]);
      gone = next === "left";
      result = typeof next === "object" ? next : undefined;
    }
  }

  /** This function gives the metadata of a procedure from its entry in `HOST_OPERATIONS`. */
  const metaOf = (operation: HostOperationId, args: string[], effects: Effects) => ({
    description: HOST_OPERATIONS[operation].summary,
    tags: ["workflow", HOST_OPERATIONS[operation].on],
    args,
    shorts: {},
    output: "json" as const,
    effects,
  });

  const list: AnyProcedure = createProcedure()
    .path(["workflows", "list"])
    .input(WorkflowListInputSchema)
    .output(WorkflowListOutputSchema)
    .meta(metaOf("list", ["workspace"], { reads: ["workflows"], writes: [], idempotent: true, destructive: false }))
    .handler(async ({ workspace }: WorkspaceInput, ctx?: ProcedureContext) =>
      observed(
        "workflows.list",
        () =>
          guarded("list", workspace, ctx, async (): Promise<WorkflowListOutput> => {
            const workflows: WorkflowFacts[] = [];
            const skipped: SkippedWorkflow[] = [];
            // One bad record does not hide the good ones: the answer names it
            for (const { id, saved, why } of await recordsOf(workspace)) {
              if (saved === undefined) skipped.push({ id, why });
              else workflows.push(factsOf(saved));
            }
            return { ok: true, workflows: workflows.sort((a, b) => (a.id < b.id ? -1 : 1)), skipped };
          }),
        (answer) => (answer.ok && answer.skipped.length > 0 ? { outcome: "problems", issues: answer.skipped.length } : report(answer)),
      ),
    )
    .build();

  const read: AnyProcedure = createProcedure()
    .path(["workflows", "read"])
    .input(WorkflowReadInputSchema)
    .output(WorkflowReadOutputSchema)
    .meta(metaOf("read", ["workspace", "workflow"], { reads: ["workflows"], writes: [], idempotent: true, destructive: false }))
    .handler(async (input: WorkflowInput, ctx?: ProcedureContext) =>
      observed(
        "workflows.read",
        () =>
          guarded("read", input.workspace, ctx, async (): Promise<WorkflowReadOutput> => {
            return open(input);
          }),
        report,
      ),
    )
    .build();

  const save: AnyProcedure = createProcedure()
    .path(["workflows", "save"])
    .input(WorkflowSaveInputSchema)
    .output(WorkflowSaveOutputSchema)
    .meta(metaOf("save", ["workspace", "workflow"], { reads: ["workflows", "registry"], writes: ["workflows"], idempotent: true, destructive: true }))
    .handler(async (input: WorkflowSaveInput, ctx?: ProcedureContext) =>
      observed(
        "workflows.save",
        () =>
          guarded("save", input.workspace, ctx, async (): Promise<WorkflowSaveOutput> => {
            // A document with problems is a draft, and a person saves drafts too. A value of a different type is no workflow
            const form = checkWorkflow(input.doc).find(({ code }) => code === FORM_ISSUE);
            // The document gets the workspace of the call, so a saved document cannot name a workspace that the caller cannot write
            const placed = applyOperation(input.doc, { op: "setWorkspace", workspace: input.workspace }, { catalog: NO_CATALOG });
            if (form !== undefined || !placed.ok) return refused("invalid", form?.message ?? `The workspace ${input.workspace} is not a name.`);
            const catalog = typeof source === "function" ? await source(ctx) : source;
            const issues = checkWorkflow(placed.doc, { ...options.check, procedures: proceduresOfCatalog(catalog) });
            const replaced = await find(input.workspace, input.workflow);
            const before = replaced?.saved;
            if (input.updated !== undefined && input.updated !== before?.updated)
              return refused("conflict", `The workflow ${input.workflow} has ${before === undefined ? "no saved document" : `a save of ${before.updated}`}, and your read is of ${input.updated}. Read it again.`);
            const workflow: SavedWorkflow = {
              id: input.workflow,
              name: nameOf(placed.doc, input.workflow),
              mode: input.mode ?? before?.mode ?? "general",
              workspace: input.workspace,
              updated: isoOf(now()),
              doc: placed.doc,
            };
            await options.store(input.workspace).save(workflow);
            return { ok: true, workflow: factsOf(workflow), created: replaced === undefined, issues };
          }),
        report,
      ),
    )
    .build();

  const remove: AnyProcedure = createProcedure()
    .path(["workflows", "remove"])
    .input(WorkflowRemoveInputSchema)
    .output(WorkflowRemoveOutputSchema)
    .meta(metaOf("remove", ["workspace", "workflow"], { reads: ["workflows"], writes: ["workflows"], idempotent: true, destructive: true }))
    .handler(async (input: WorkflowInput, ctx?: ProcedureContext) =>
      observed(
        "workflows.remove",
        () =>
          guarded("remove", input.workspace, ctx, async (): Promise<WorkflowRemoveOutput> => {
            if ((await find(input.workspace, input.workflow)) === undefined) return noWorkflow(input.workflow, input.workspace);
            await options.store(input.workspace).remove(input.workflow);
            return { ok: true, removed: input.workflow };
          }),
        report,
      ),
    )
    .build();

  const run: AnyProcedure = createProcedure()
    .path(["workflows", "run"])
    .input(WorkflowRunInputSchema)
    .output(WorkflowRunOutputSchema)
    // A step can call each procedure that the runner has, so the call can overwrite data
    .meta(metaOf("run", ["workspace", "workflow"], { reads: ["workflows"], writes: ["runs"], idempotent: false, destructive: true }))
    .handler(async (input: WorkflowRunInput, ctx?: ProcedureContext) => observed("workflows.run", () => guarded("run", input.workspace, ctx, () => startRun(input, ctx)), report))
    .build();

  const readRun: AnyProcedure = createProcedure()
    .path(["workflows", "readRun"])
    .input(WorkflowReadRunInputSchema)
    .output(WorkflowReadRunOutputSchema)
    .meta(metaOf("readRun", ["workspace", "run"], { reads: ["runs"], writes: [], idempotent: true, destructive: false }))
    .handler(async (input: WorkflowReadRunInput, ctx?: ProcedureContext) =>
      observed(
        "workflows.readRun",
        () =>
          guarded("readRun", input.workspace, ctx, async (): Promise<WorkflowReadRunOutput> => {
            const entries = await records.read(input.run);
            const view = viewOf(input.run, input.workspace, entries);
            if (view === undefined) return refused("not-found", `The workspace ${input.workspace} has no run ${input.run}.`);
            return { ok: true, run: view, ...(input.entries === true ? { entries } : {}) };
          }),
        report,
      ),
    )
    .build();

  return [list, read, save, remove, run, readRun];
}

/** This function gives the module of the host operations. Give it to the registry next to `workflowModule`. */
export function createWorkflowHostModule<Entry extends HostRunEntry>(options: WorkflowServiceOptions<Entry>): ProcedureModule {
  return defineModule(WORKFLOW_HOST_MODULE_NAME, createWorkflowHostProcedures(options));
}
