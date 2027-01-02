/**
 * The procedures of `@procedures/access`: the checks of a workspace model and of a pipeline of workspaces as typed calls.
 *
 * - `access.pipeline.check` gives the problems of the model, the findings of the pipeline and the table of its moves.
 * - `access.pipeline.plan` gives the workspaces and the grants that the model needs for the pipeline, the model with them,
 *   and the checks of that model. A person reads it before a decision: the procedure changes no data.
 * - `access.pipeline.move` is the step of a workflow in a join: the decision of the move of one record into the next stage.
 *   It refuses each move on a model or a pipeline with a problem. A refused move is an error by default, so the run stops
 *   before it writes the new record.
 *
 * - `access.model.diff` gives each decision that differs between two models. It is the gate of a change of a model.
 * - `access.flow.check` tells if data can move from one workspace into another, through which workspaces, and who sees more by it.
 *
 * The procedures are pure: the caller gives the model and the pipeline, and they read and write no store.
 * The host of the call gives the span, the counts and the durations of each call.
 */

import { createProcedure, ServerError, type AnyProcedure } from "@procedures/client/browser";
import * as z from "zod";
import { pipelineFindings, pipelineMove, pipelinePlan, pipelineTable, PIPELINE_NOTES, PIPELINE_PROBLEMS, withPipelinePlan, type MoveDecision, type Pipeline, type PipelineFinding, type PipelinePlan, type PipelineRow } from "./workspaces/pipeline.js";
import { grantSchema, budgetSchema, idSchema, labelsInputSchema, membersInputSchema, modelInputSchema, modelSchema, moveSchema, pipelineInputSchema, workspaceSchema } from "./schemas.js";
import { flowPaths, canFlow, newReaders, type FlowCheck } from "./workspaces/checks.js";
import { decisionCount, decisionDiff, decisionsOf, type DecisionChange } from "./workspaces/decisions.js";
import { modelProblems, soundModel, workspaceById, type WorkspaceModel } from "./workspaces/model.js";

const PURE = { reads: [], writes: [] };

const findingSchema: z.ZodType<PipelineFinding> = z.object({
  level: z.enum(["problem", "note"]),
  code: z.enum([...PIPELINE_PROBLEMS, ...PIPELINE_NOTES]),
  subject: z.string(),
  text: z.string(),
});
const decisionSchema = z.object({ ok: z.boolean(), why: z.string(), grant: grantSchema.optional() });
const flowSchema = z.object({ ok: z.boolean(), via: z.string(), read: decisionSchema, write: decisionSchema });
const rowSchema: z.ZodType<PipelineRow> = z.object({ move: moveSchema, flow: flowSchema, widens: z.array(z.string()), back: z.boolean() });
const moveDecisionSchema: z.ZodType<MoveDecision> = z.object({
  ok: z.boolean(),
  why: z.string(),
  via: z.string().optional(),
  flow: flowSchema.optional(),
  labels: z.array(z.string()),
  widens: z.array(z.string()),
});

/** This function gives the problems of the model and of the pipeline, one line each. No line: the pipeline can start. */
function blockers(model: WorkspaceModel, pipeline: Pipeline): string[] {
  return [...modelProblems(model), ...pipelineFindings(model, pipeline).filter((finding) => finding.level === "problem").map((finding) => finding.text)];
}

// =============================================================================
// access.pipeline.check
// =============================================================================

const CheckInputSchema = z.object({ model: modelInputSchema, pipeline: pipelineInputSchema });
type CheckInput = z.infer<typeof CheckInputSchema>;

/** The checks of a pipeline on a model. */
export interface PipelineCheckOutput {
  /** The problems of the model (`modelProblems`). */
  readonly modelProblems: readonly string[];
  /** The problems and the notes of the pipeline (`pipelineFindings`). */
  readonly findings: readonly PipelineFinding[];
  /** One row for each move (`pipelineTable`). */
  readonly rows: readonly PipelineRow[];
}
const CheckOutputSchema: z.ZodType<PipelineCheckOutput> = z.object({ modelProblems: z.array(z.string()), findings: z.array(findingSchema), rows: z.array(rowSchema) });

export const accessPipelineCheckProcedure: AnyProcedure = createProcedure()
  .path(["access", "pipeline", "check"])
  .input(CheckInputSchema)
  .output(CheckOutputSchema)
  .meta({ description: "Check a pipeline of workspaces on a model: the problems, the notes and the flow of each move", output: "json", effects: PURE })
  .handler(
    async ({ model, pipeline }: CheckInput): Promise<PipelineCheckOutput> => ({
      modelProblems: modelProblems(model),
      findings: pipelineFindings(model, pipeline),
      rows: pipelineTable(model, pipeline),
    }),
  )
  .build() as AnyProcedure;

// =============================================================================
// access.pipeline.plan
// =============================================================================

const PlanInputSchema = z.object({
  model: modelInputSchema,
  pipeline: pipelineInputSchema,
  members: membersInputSchema.describe("The members of each new workspace. The plan chooses no person."),
  budget: budgetSchema.optional().describe("The budget of each new workspace. The default is a share of 0."),
});
type PlanInput = z.infer<typeof PlanInputSchema>;

/** A plan, the model with the plan, and the checks of that model. */
export interface PipelinePlanOutput {
  readonly plan: PipelinePlan;
  /** The model with the plan. The procedure writes it nowhere. */
  readonly model: WorkspaceModel;
  readonly modelProblems: readonly string[];
  readonly findings: readonly PipelineFinding[];
}
const PlanOutputSchema: z.ZodType<PipelinePlanOutput> = z.object({
  plan: z.object({
    workspaces: z.array(workspaceSchema),
    grants: z.array(grantSchema),
    parents: z.array(z.object({ workspace: idSchema, parent: idSchema })).optional(),
  }),
  model: modelSchema,
  modelProblems: z.array(z.string()),
  findings: z.array(findingSchema),
});

export const accessPipelinePlanProcedure: AnyProcedure = createProcedure()
  .path(["access", "pipeline", "plan"])
  .input(PlanInputSchema)
  .output(PlanOutputSchema)
  .meta({ description: "Give the workspaces, the grants and the parents that a model needs for a pipeline, and check the model with them. It changes no data.", output: "json", effects: PURE })
  .handler(async ({ model, pipeline, members, budget }: PlanInput): Promise<PipelinePlanOutput> => {
    const plan = pipelinePlan(model, pipeline, { members, budget });
    const planned = withPipelinePlan(model, plan);
    return { plan, model: planned, modelProblems: modelProblems(planned), findings: pipelineFindings(planned, pipeline) };
  })
  .build() as AnyProcedure;

// =============================================================================
// access.pipeline.move
// =============================================================================

const MoveInputSchema = z.object({
  model: modelInputSchema,
  pipeline: pipelineInputSchema,
  from: idSchema.describe("The stage of the record"),
  to: idSchema.describe("The next stage"),
  labels: labelsInputSchema.describe("The labels of the record"),
  require: z.boolean().optional().describe("True (the default): a refused move is an error, so the run stops. False: the decision comes back as a value."),
});
type MoveInput = z.infer<typeof MoveInputSchema>;

/** The code of the error of a refused move. */
export const MOVE_REFUSED = "FORBIDDEN";

export const accessPipelineMoveProcedure: AnyProcedure = createProcedure()
  .path(["access", "pipeline", "move"])
  .input(MoveInputSchema)
  .output(moveDecisionSchema)
  .meta({
    description: "Decide the move of one record from a stage into the next stage, as a step of a workflow in the join of the move",
    args: ["from", "to"],
    output: "json",
    effects: PURE,
  })
  .handler(async (input: MoveInput): Promise<MoveDecision> => {
    const problems = blockers(input.model, input.pipeline);
    const decision: MoveDecision =
      problems.length > 0
        ? { ok: false, why: `No move runs on a model or a pipeline with a problem. ${problems.join(" ")}`, labels: [], widens: [] }
        : pipelineMove(input.model, input.pipeline, input.from, input.to, input.labels);
    if (!decision.ok && input.require !== false) throw new ServerError(decision.why, MOVE_REFUSED);
    return decision;
  })
  .build() as AnyProcedure;

// =============================================================================
// access.model.diff
// =============================================================================

/**
 * The most decisions of one model in `access.model.diff`. The count of the moves is the cube of the count of the workspaces, so a large
 * model of a caller can hold the host for a long time. `decisionsOf` has no limit.
 */
export const MODEL_DECISIONS_MAX = 500_000;

/** This function adds the first problem of a model as an issue. The check of a sound model runs one time: `soundModel` keeps the result. */
function needSound(model: WorkspaceModel, context: z.RefinementCtx): void {
  const sound = soundModel(model);
  if (!sound.ok) context.addIssue({ code: "custom", continue: false, message: `The model has a problem: ${sound.problems[0]}` });
}
const soundModelSchema = modelInputSchema.superRefine(needSound);
// The count is cheap and the check of the model is not, so the count comes first
const comparedModelSchema = modelInputSchema.superRefine((model, context) => {
  const count = decisionCount(model);
  if (count <= MODEL_DECISIONS_MAX) return needSound(model, context);
  context.addIssue({ code: "custom", continue: false, message: `The model has ${count} decisions, more than ${MODEL_DECISIONS_MAX}. Call decisionsOf in your own process.` });
});

const DiffInputSchema = z.object({ before: comparedModelSchema, after: comparedModelSchema });
type DiffInput = z.infer<typeof DiffInputSchema>;

/** The decisions that differ between two models. */
export interface ModelDiffOutput {
  /** True when the two models decide the same. */
  readonly same: boolean;
  /** Each decision that differs, in the order of its words (`decisionDiff`). */
  readonly changes: readonly DecisionChange[];
  /** The count of the decisions of each model. */
  readonly decisions: { readonly before: number; readonly after: number };
}
const sideSchema = z.union([z.boolean(), z.literal("absent")]);
const DiffOutputSchema: z.ZodType<ModelDiffOutput> = z.object({
  same: z.boolean(),
  changes: z.array(z.object({ decision: z.string(), before: sideSchema, after: sideSchema })),
  decisions: z.object({ before: z.number(), after: z.number() }),
});

export const accessModelDiffProcedure: AnyProcedure = createProcedure()
  .path(["access", "model", "diff"])
  .input(DiffInputSchema)
  .output(DiffOutputSchema)
  .meta({ description: "Give each right and each move of data that differs between two workspace models. No change: the two models decide the same.", output: "json", effects: PURE })
  .handler(async ({ before, after }: DiffInput): Promise<ModelDiffOutput> => {
    const [old, next] = [decisionsOf(before), decisionsOf(after)];
    const changes = decisionDiff(old, next);
    return { same: changes.length === 0, changes, decisions: { before: old.size, after: next.size } };
  })
  .build() as AnyProcedure;

// =============================================================================
// access.flow.check
// =============================================================================

const FlowInputSchema = z
  .object({
    model: soundModelSchema,
    from: idSchema.describe("The workspace that has the data"),
    to: idSchema.describe("The workspace that gets the data"),
    via: idSchema.optional().describe("The workspace that the automation acts as. Without it, the answer has each workspace that can move the data."),
  })
  .superRefine(({ model, from, to, via }, context) => {
    // A refusal for an unknown workspace looks like a missing right, so a wrong id is an error of the input
    for (const [field, id] of Object.entries({ from, to, via })) {
      if (id !== undefined && workspaceById(model, id) === undefined) context.addIssue({ code: "custom", path: [field], message: `"${id}" is not a workspace of the model. Give the id of a workspace.` });
    }
  });
type FlowInput = z.infer<typeof FlowInputSchema>;

/** The answer of a move of data between two workspaces. */
export interface FlowCheckOutput {
  /** True when the workspace `via` can move the data. With no `via`: true when a workspace can. */
  readonly ok: boolean;
  /** The check of `via`, also when it refuses. With no `via`: each workspace that can move the data (`flowPaths`). */
  readonly paths: readonly FlowCheck[];
  /** The people who read the target but not the source. A move shows them data that they did not read before. */
  readonly widens: readonly string[];
}
const FlowOutputSchema: z.ZodType<FlowCheckOutput> = z.object({ ok: z.boolean(), paths: z.array(flowSchema), widens: z.array(z.string()) });

export const accessFlowCheckProcedure: AnyProcedure = createProcedure()
  .path(["access", "flow", "check"])
  .input(FlowInputSchema)
  .output(FlowOutputSchema)
  .meta({ description: "Tell if data can move from one workspace into another, through which workspaces, and which people then see more", args: ["from", "to"], output: "json", effects: PURE })
  .handler(async ({ model, from, to, via }: FlowInput): Promise<FlowCheckOutput> => {
    const paths = via === undefined ? flowPaths(model, from, to) : [canFlow(model, via, from, to)];
    return { ok: paths.some((path) => path.ok), paths, widens: newReaders(model, [from], to) };
  })
  .build() as AnyProcedure;

/** The procedures of this package. */
export const accessProcedures: readonly AnyProcedure[] = [accessPipelineCheckProcedure, accessPipelinePlanProcedure, accessPipelineMoveProcedure, accessModelDiffProcedure, accessFlowCheckProcedure];
