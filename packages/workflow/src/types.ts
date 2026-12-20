/**
 * The types and the schemas of the procedures of @procedures/workflow.
 *
 * The input schema of an operation is not here. `operationInputSchema` makes it from the entry of the operation in the
 * table of `@mark1russell7/workflow`, so a change of the table changes the procedure.
 */

import * as z from "zod";
import { OPERATIONS, type OperationResult, type OperationSpec, type OutputChoice, type WorkflowIssue } from "@mark1russell7/workflow";

/** The input of a procedure of an operation: the document, and the fields of the operation. */
export interface WorkflowOperationInput {
  /** The workflow document: `{ type: "workflow", value }`. */
  readonly doc: unknown;
  readonly [field: string]: unknown;
}

/** The input of `workflow.check`. */
export interface WorkflowCheckInput {
  /** The workflow document: `{ type: "workflow", value }`. */
  readonly doc: unknown;
}

/** The input of `workflow.outputChoices`. */
export interface WorkflowChoicesInput {
  /** The workflow document: `{ type: "workflow", value }`. */
  readonly doc: unknown;
  /** The JSON path of the expression that takes the value, as the field `at` of `takeOutput`. */
  readonly at: readonly (string | number)[];
}

/** The output of `workflow.outputChoices`. */
export interface WorkflowChoicesOutput {
  /** The choices of `outputChoices` of `@mark1russell7/workflow`, by job. */
  readonly choices: readonly OutputChoice[];
}

/** The output of `workflow.create`: the new document, in the form of the result of an operation. */
export interface WorkflowCreateOutput {
  readonly ok: true;
  /** The new workflow document. */
  readonly doc: unknown;
}

/** The output of `workflow.check`. */
export interface WorkflowCheckOutput {
  /** True when no issue has the level `error`. */
  readonly ok: boolean;
  /** The problems of the document, each with its JSON path. */
  readonly issues: readonly WorkflowIssue[];
}

/** The JSON Schema of the input field `doc`. */
const DOC = { type: "object", description: "The workflow document: { type: \"workflow\", value }. The call does not change it" } as const;

/** The input fields that the package owns. An operation of a table cannot have a field with one of these names. */
export const RESERVED_FIELDS: readonly string[] = ["doc", "op"];

const JOB = "The id of the job";
const AT = "The JSON path from the root of the document, as a list of keys and indexes";
const INDEX = "The index of the step in its job, from 0";

/**
 * The text of each field of an operation of the core, by operation and field. An MCP host shows it to a model. The table
 * of `@mark1russell7/workflow` has no text for a field yet. A text of the table replaces the text of this record.
 */
const FIELD_TEXTS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  set: { at: AT, value: "The new value. With no value, the operation removes the key or the item" },
  setName: { name: "The name of the workflow. With no name, the operation removes it" },
  setWorkspace: { workspace: "The workspace that gets the workflow" },
  addTrigger: { trigger: "The trigger document: { type: [\"trigger\", kind], value }" },
  addJob: { base: "The start of the id of the new job", job: "The job document that replaces the empty job" },
  removeJob: { job: JOB },
  renameJob: { from: "The id of the job now", to: "The new id of the job" },
  setNeed: { job: "The id of the job that waits", need: "The id of the job that it waits for", on: "True adds the need, and false removes it" },
  addStep: { job: JOB, step: "The step document: { type: \"step\", value }", index: `${INDEX}. With no index, the step goes to the end` },
  addProcedureStep: { job: JOB, procedure: "The key of a procedure of the catalog, for example git.clone" },
  moveStep: { job: JOB, from: "The index of the step now, from 0", to: "The new index of the step, from 0" },
  removeStep: { job: JOB, index: INDEX },
  takeOutput: { at: `${AT}. It is the place that takes the value`, label: "The label of a choice of workflow.outputChoices, for example needs.build.outputs.folder" },
};

/** This function gives the schema of a field with its text, when the schema of the table has none. */
function withText(id: string, name: string, schema: unknown): Readonly<Record<string, unknown>> {
  const field = schema as { readonly description?: string };
  const text = Object.hasOwn(FIELD_TEXTS, id) ? FIELD_TEXTS[id]?.[name] : undefined;
  return field.description !== undefined || text === undefined ? { ...field } : { ...field, description: text };
}

/**
 * This function gives the JSON Schema of the input of a procedure: the JSON Schema of the operation in the table, with
 * the field `doc` in front.
 *
 * @param id - The id of the operation, for the text of the error.
 * @param spec - The entry of the operation in the table.
 * @throws TypeError when the operation has a field of `RESERVED_FIELDS`.
 */
export function operationInputSchema(id: string, spec: OperationSpec): Record<string, unknown> {
  const { properties = {}, required = [] } = spec.input as { readonly properties?: Readonly<Record<string, unknown>>; readonly required?: readonly string[] };
  const taken = RESERVED_FIELDS.find((name) => Object.hasOwn(properties, name));
  if (taken !== undefined) throw new TypeError(`The operation ${id} has the input field ${taken}, and the procedure owns this name.`);
  const described = Object.fromEntries(Object.entries(properties).map(([name, schema]) => [name, withText(id, name, schema)]));
  return { ...spec.input, properties: { doc: DOC, ...described }, required: ["doc", ...required] };
}

/** The output of a procedure of an operation: the `OperationResult` of `@mark1russell7/workflow`. */
export const WorkflowOperationOutputSchema: z.ZodType<OperationResult> = z.discriminatedUnion("ok", [
  z.object({
    ok: z.literal(true),
    doc: z.unknown().describe("The new workflow document"),
    created: z.string().optional().describe("The id of the job that the operation added"),
  }),
  z.object({ ok: z.literal(false), why: z.string().describe("The reason of the refusal. The document did not change") }),
]) as unknown as z.ZodType<OperationResult>;

/** The input schema of `workflow.create`. */
export const WorkflowCreateInputSchema: z.ZodType<Readonly<Record<string, never>>> = z.strictObject({});

/** The output schema of `workflow.create`. */
export const WorkflowCreateOutputSchema: z.ZodType<WorkflowCreateOutput> = z.object({ ok: z.literal(true).describe("Always true"), doc: z.unknown().describe("The new workflow document") }) as unknown as z.ZodType<WorkflowCreateOutput>;

/** The input schema of `workflow.check`. The check gives the issue `workflow-form` for a value that is not a workflow. */
export const WorkflowCheckInputSchema: z.ZodType<WorkflowCheckInput> = z.strictObject({ doc: z.unknown().describe("The workflow document: { type: \"workflow\", value }") }) as unknown as z.ZodType<WorkflowCheckInput>;

/** The output schema of `workflow.check`. */
export const WorkflowCheckOutputSchema: z.ZodType<WorkflowCheckOutput> = z.object({
  ok: z.boolean().describe("True when no issue has the level error"),
  issues: z.array(
    z.object({
      level: z.enum(["error", "warning"]),
      code: z.string().describe("The stable code of the issue, for example needs-unknown"),
      at: z.array(z.union([z.string(), z.number()])).describe("The JSON path from the root of the document to the value with the problem"),
      message: z.string(),
    }),
  ).describe("The problems of the document. An empty list tells that it has none"),
}) as unknown as z.ZodType<WorkflowCheckOutput>;

/** This function gives the JSON Schema of the field `at` of the operation `takeOutput` in the table of the core. */
const atSchema = (): unknown => (OPERATIONS.takeOutput.input as { readonly properties: Readonly<Record<string, unknown>> }).properties["at"];

/** The input schema of `workflow.outputChoices`. Its field `at` is the field of `takeOutput`, from the table. */
export const WorkflowChoicesInputSchema: z.ZodType<WorkflowChoicesInput> = z.fromJSONSchema({
  type: "object",
  properties: { doc: DOC, at: withText("takeOutput", "at", atSchema()) },
  required: ["doc", "at"],
  additionalProperties: false,
} as never) as unknown as z.ZodType<WorkflowChoicesInput>;

/** The output schema of `workflow.outputChoices`. A field that a later home adds to a choice passes too. */
export const WorkflowChoicesOutputSchema: z.ZodType<WorkflowChoicesOutput> = z.object({
  choices: z.array(
    z.looseObject({
      group: z.string().describe("The group of the value: needs, or jobs in the outputs of the workflow"),
      label: z.string().describe("The text of the value. Give it to takeOutput in the field label"),
      doc: z.unknown().describe("The reference that takeOutput writes at the path"),
      type: z.unknown().optional().describe("The type of the value, when the catalog tells it"),
      job: z.string().describe("The job that gives the value"),
      source: z.string().optional().describe("The step value of a new output of the job"),
      edits: z
        .array(
          z.discriminatedUnion("kind", [
            z.object({ kind: z.literal("need"), job: z.string(), need: z.string() }),
            z.object({ kind: z.literal("output"), job: z.string(), name: z.string(), value: z.unknown() }),
          ]),
        )
        .describe("The changes of the document before the reference, in their order"),
      lastRow: z.literal(true).optional().describe("The job has a matrix, so the value is from one row only"),
    }),
  ).describe("The values of other jobs, by job. An empty list tells that the path takes none"),
}) as unknown as z.ZodType<WorkflowChoicesOutput>;
