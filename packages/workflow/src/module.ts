/**
 * The procedures of @procedures/workflow as data. An import of this file registers nothing.
 *
 * - Each operation of the table `OPERATIONS` of `@mark1russell7/workflow` is one procedure, for example
 *   `workflow.addJob` or `workflow.setNeed`. The table gives its id, its description and its input schema, and the
 *   procedure calls `applyOperation`. This package has no second copy of the logic of an operation.
 * - `workflow.create` gives the new workflow of the builder (`newGeneralWorkflow`).
 * - `workflow.outputChoices` gives the values that `takeOutput` can write at a path (`outputChoices`).
 * - `workflow.check` gives the problems of a document (`checkWorkflow`).
 *
 * Each procedure takes a document and gives a new one. It stores nothing.
 */

import * as z from "zod";
import {
  createProcedure,
  defineModule,
  describeRegistry,
  loadAllIn,
  registerModules,
  PROCEDURE_REGISTRY,
  REGISTRY_READ_EFFECTS,
  type AnyProcedure,
  type Effects,
  type ProcedureContext,
  type ProcedureModule,
  type ProcedureRegistry,
} from "@procedures/client";
import {
  applyOperation,
  catalogOfManifest,
  checkWorkflow,
  newGeneralWorkflow,
  OPERATIONS,
  outputChoices,
  proceduresOfCatalog,
  type Catalog,
  type OperationResult,
  type OperationSpec,
  type OperationTable,
  type WorkflowCheckOptions,
} from "@mark1russell7/workflow";
import { observed, WORKFLOW_ATTRIBUTES } from "./telemetry.js";
import {
  operationInputSchema,
  WorkflowChoicesInputSchema,
  WorkflowChoicesOutputSchema,
  WorkflowCheckInputSchema,
  WorkflowCheckOutputSchema,
  WorkflowCreateInputSchema,
  WorkflowCreateOutputSchema,
  WorkflowOperationOutputSchema,
  type WorkflowCheckInput,
  type WorkflowCheckOutput,
  type WorkflowChoicesInput,
  type WorkflowChoicesOutput,
  type WorkflowCreateOutput,
  type WorkflowOperationInput,
} from "./types.js";

/** The name of the module. */
export const WORKFLOW_MODULE_NAME = "@procedures/workflow";

/** The first segment of the path of each procedure. */
const NAMESPACE = "workflow";

/** The names of the procedures that are not operations of the table. */
const CREATE = "create";
const CHECK = "check";
const CHOICES = "outputChoices";

/** The effects of each procedure. The default catalog is the registry of the call, so a call can read the registry. */
const EFFECTS: Effects = { ...REGISTRY_READ_EFFECTS, idempotent: true, destructive: false };

/** A catalog with no procedure. An operation that does not read the catalog gets it. */
const NO_CATALOG: Catalog = { entries: [], problems: [] };

/** The source of the catalog of a call: a catalog, or a function that gives it from the context of the call. */
export type CatalogSource = Catalog | ((ctx: ProcedureContext | undefined) => Catalog | Promise<Catalog>);

/** The settings of a host. */
export interface WorkflowHostOptions {
  /**
   * The catalog of the procedures that a step can call. The default is the registry of the call, with the procedures
   * that the host exposes: the same list that `procedure.manifest` gives.
   */
  readonly catalog?: CatalogSource;
  /** The table of operations. The default is `OPERATIONS`. A host that adds operations gives its own table. */
  readonly operations?: OperationTable;
  /** The options of `workflow.check`, for example the grants and the starts. The procedures come from the catalog. */
  readonly check?: Omit<WorkflowCheckOptions, "procedures">;
}

/** This function gives the catalog of the procedures that the caller reaches: the default of `WorkflowHostOptions.catalog`. */
export async function catalogOfCall(ctx?: ProcedureContext): Promise<Catalog> {
  const registry = ctx?.registry ?? PROCEDURE_REGISTRY;
  // A lazy registry loads each package first, as for `procedure.manifest`
  await loadAllIn(registry);
  return catalogOfManifest(describeRegistry(registry, ctx?.expose === undefined ? {} : { expose: ctx.expose }));
}

/**
 * This function applies an operation with the catalog of the call. The first try has an empty catalog, and it tells if
 * the operation reads the catalog. Only then the host makes the catalog, because a large registry makes it slow. An
 * operation is a pure function, so the second try is safe.
 */
async function applyWithCatalog(table: OperationTable, id: string, input: WorkflowOperationInput, catalogOf: () => Promise<Catalog>): Promise<OperationResult> {
  const { doc, ...fields } = input;
  const operation = { ...fields, op: id };
  let read = false;
  const probe = {
    get catalog(): Catalog {
      read = true;
      return NO_CATALOG;
    },
  };
  const result = applyOperation(doc, operation, probe, table);
  return read ? applyOperation(doc, operation, { catalog: await catalogOf() }, table) : result;
}

/** This function gives the procedure of one operation of the table. */
function operationProcedure(table: OperationTable, id: string, spec: OperationSpec, catalogOf: (ctx?: ProcedureContext) => Promise<Catalog>): AnyProcedure {
  const method = `${NAMESPACE}.${id}`;
  return createProcedure()
    .path([NAMESPACE, id])
    .input(z.fromJSONSchema(operationInputSchema(id, spec) as never) as unknown as z.ZodType<WorkflowOperationInput>)
    .output(WorkflowOperationOutputSchema)
    .meta({ description: spec.summary, tags: ["workflow", "operation"], args: ["doc"], shorts: {}, output: "json", effects: EFFECTS, appRight: "workflows.write" })
    .handler(async (input: WorkflowOperationInput, ctx?: ProcedureContext) =>
      observed(
        method,
        () => applyWithCatalog(table, id, input, () => catalogOf(ctx)),
        (result) => ({ outcome: result.ok ? "ok" : "refused" }),
      ),
    )
    .build();
}

/**
 * This function gives the procedures with the settings of the host: `workflow.create`, one procedure for each operation
 * of the table, `workflow.outputChoices` and `workflow.check`.
 *
 * @throws TypeError when an operation of the table has the id of one of these three, or an input field `doc` or `op`.
 */
export function createWorkflowProcedures(options: WorkflowHostOptions = {}): AnyProcedure[] {
  const source = options.catalog ?? catalogOfCall;
  const catalogOf = async (ctx?: ProcedureContext): Promise<Catalog> => (typeof source === "function" ? source(ctx) : source);
  const table = options.operations ?? OPERATIONS;
  for (const id of [CREATE, CHOICES, CHECK]) if (Object.hasOwn(table, id)) throw new TypeError(`The table has the operation ${id}, and the package owns the procedure ${NAMESPACE}.${id}.`);

  const createWorkflow: AnyProcedure = createProcedure()
    .path([NAMESPACE, CREATE])
    .input(WorkflowCreateInputSchema)
    .output(WorkflowCreateOutputSchema)
    .meta({
      description: "Create a workflow document: a manual start, and the job main with one call of the first procedure of the catalog",
      tags: ["workflow"],
      args: [],
      shorts: {},
      output: "json",
      effects: EFFECTS,
      appRight: "workflows.write",
    })
    .handler(async (_input: unknown, ctx?: ProcedureContext) =>
      observed(
        `${NAMESPACE}.${CREATE}`,
        async (): Promise<WorkflowCreateOutput> => ({ ok: true, doc: newGeneralWorkflow(await catalogOf(ctx)) }),
        () => ({ outcome: "ok" }),
      ),
    )
    .build();

  const choicesOfOutput: AnyProcedure = createProcedure()
    .path([NAMESPACE, CHOICES])
    .input(WorkflowChoicesInputSchema)
    .output(WorkflowChoicesOutputSchema)
    .meta({
      description: "List the values of other jobs that takeOutput can write at a path. Give the label of a choice to takeOutput",
      tags: ["workflow"],
      args: ["doc"],
      shorts: {},
      output: "json",
      effects: EFFECTS,
      appRight: "workflows.read",
    })
    .handler(async (input: WorkflowChoicesInput, ctx?: ProcedureContext) =>
      observed(
        `${NAMESPACE}.${CHOICES}`,
        // The same catalog as takeOutput, so each label that this procedure gives is a label that takeOutput takes
        async (): Promise<WorkflowChoicesOutput> => ({ choices: outputChoices(input.doc, input.at, await catalogOf(ctx)) }),
        (result) => ({ outcome: "ok", spanAttributes: { [WORKFLOW_ATTRIBUTES.choices]: result.choices.length } }),
      ),
    )
    .build();

  const checkDocument: AnyProcedure = createProcedure()
    .path([NAMESPACE, CHECK])
    .input(WorkflowCheckInputSchema)
    .output(WorkflowCheckOutputSchema)
    .meta({
      description: "Check a workflow document: each problem has a level, a code, a JSON path and a message",
      tags: ["workflow", "check"],
      args: ["doc"],
      shorts: {},
      output: "json",
      effects: EFFECTS,
      appRight: "workflows.read",
    })
    .handler(async (input: WorkflowCheckInput, ctx?: ProcedureContext) =>
      observed(
        `${NAMESPACE}.${CHECK}`,
        async (): Promise<WorkflowCheckOutput> => {
          const issues = checkWorkflow(input.doc, { ...options.check, procedures: proceduresOfCatalog(await catalogOf(ctx)) });
          return { ok: issues.every((issue) => issue.level !== "error"), issues };
        },
        (result) => ({ outcome: result.ok ? "ok" : "problems", spanAttributes: { [WORKFLOW_ATTRIBUTES.issues]: result.issues.length } }),
      ),
    )
    .build();

  return [createWorkflow, ...Object.entries(table).map(([id, spec]) => operationProcedure(table, id, spec, catalogOf)), choicesOfOutput, checkDocument];
}

/**
 * This function gives the module with the settings of the host.
 *
 * ```ts
 * createRegistry(createWorkflowModule({ catalog: catalogOfManifest(manifest) }));
 * ```
 */
export function createWorkflowModule(options: WorkflowHostOptions = {}): ProcedureModule {
  return defineModule(WORKFLOW_MODULE_NAME, createWorkflowProcedures(options));
}

/** The module with the operations of the core. Its catalog is the registry of each call. */
export const workflowModule: ProcedureModule = createWorkflowModule();

export default workflowModule;

/**
 * This function registers the procedures of @procedures/workflow in a registry. The default is the
 * global registry.
 */
export function registerWorkflowProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [workflowModule]);
}
