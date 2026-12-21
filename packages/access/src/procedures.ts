/**
 * The procedures of `@procedures/access`: the checks of a pipeline of workspaces as typed calls.
 *
 * - `access.pipeline.check` gives the problems of the model, the findings of the pipeline and the table of its moves.
 * - `access.pipeline.plan` gives the workspaces and the grants that the model needs for the pipeline, the model with them,
 *   and the checks of that model. A person reads it before a decision: the procedure changes no data.
 * - `access.pipeline.move` is the step of a workflow in a join: the decision of the move of one record into the next stage.
 *   It refuses each move on a model or a pipeline with a problem. A refused move is an error by default, so the run stops
 *   before it writes the new record.
 *
 * The procedures are pure: the caller gives the model and the pipeline, and they read and write no store.
 * The host of the call gives the span, the counts and the durations of each call.
 */

import { createProcedure, ServerError, type AnyProcedure } from "@procedures/client/browser";
import * as z from "zod";
import { pipelineFindings, pipelineMove, pipelinePlan, pipelineTable, PIPELINE_NOTES, PIPELINE_PROBLEMS, withPipelinePlan, type MoveDecision, type Pipeline, type PipelineFinding, type PipelinePlan, type PipelineRow } from "./workspaces/pipeline.js";
import { ACCESS, modelProblems, type Grant, type Member, type Workspace, type WorkspaceModel } from "./workspaces/model.js";
import { WORKSPACE_RIGHTS, type Role } from "./workspaces/roles.js";

const PURE = { reads: [], writes: [] };

const idSchema = z.string().min(1);
const memberSchema: z.ZodType<Member> = z.object({ person: idSchema, role: idSchema });
// A custom role of the model is a role with its rights. The built-in roles are always there.
const roleSchema: z.ZodType<Role> = z.object({
  id: idSchema,
  title: z.string(),
  rights: z.array(z.enum(WORKSPACE_RIGHTS.all as [string, ...string[]])),
  includes: z.array(z.string()).optional(),
  workspaces: z.array(z.string()).optional(),
});
const workspaceSchema: z.ZodType<Workspace> = z.object({
  id: idSchema,
  title: z.string(),
  summary: z.string().optional(),
  members: z.array(memberSchema),
  priority: z.string().optional(),
  budget: z.object({ share: z.number(), flex: z.number().optional() }),
  responder: z.string().optional(),
  everywhere: z.boolean().optional(),
  parent: z.string().optional(),
});
const grantSchema: z.ZodType<Grant> = z.object({ from: idSchema, to: idSchema, access: z.array(z.enum(ACCESS)), why: z.string().optional() });
const modelSchema: z.ZodType<WorkspaceModel> = z
  .object({
    people: z.array(z.object({ id: idSchema, title: z.string(), identities: z.array(z.string()), home: z.string().optional() })),
    memberRoles: z.array(roleSchema).optional(),
    workspaces: z.array(workspaceSchema),
    grants: z.array(grantSchema),
    labels: z.object({
      rules: z.array(z.object({ when: z.record(z.string(), z.union([z.string(), z.array(z.string())])), workspace: idSchema, why: z.string() })),
      fallback: idSchema,
    }),
  })
  .describe("The workspace model: people, workspaces, grants and label rules");
const moveSchema = z.object({ from: idSchema, to: idSchema, via: idSchema, title: z.string().optional(), parent: z.string().optional() });
const pipelineSchema: z.ZodType<Pipeline> = z
  .object({
    id: z.string(),
    title: z.string(),
    stages: z.array(z.object({ workspace: idSchema, title: z.string().optional(), parent: z.string().optional() })),
    moves: z.array(moveSchema),
  })
  .describe("The pipeline: its stages in their order, and the moves of the work through a join");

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

const CheckInputSchema = z.object({ model: modelSchema, pipeline: pipelineSchema });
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
  model: modelSchema,
  pipeline: pipelineSchema,
  members: z.array(memberSchema).describe("The members of each new workspace. The plan chooses no person."),
  budget: z.object({ share: z.number(), flex: z.number().optional() }).optional().describe("The budget of each new workspace. The default is a share of 0."),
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
  plan: z.object({ workspaces: z.array(workspaceSchema), grants: z.array(grantSchema) }),
  model: modelSchema,
  modelProblems: z.array(z.string()),
  findings: z.array(findingSchema),
});

export const accessPipelinePlanProcedure: AnyProcedure = createProcedure()
  .path(["access", "pipeline", "plan"])
  .input(PlanInputSchema)
  .output(PlanOutputSchema)
  .meta({ description: "Give the workspaces and grants that a model needs for a pipeline, and check the model with them. It changes no data.", output: "json", effects: PURE })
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
  model: modelSchema,
  pipeline: pipelineSchema,
  from: idSchema.describe("The stage of the record"),
  to: idSchema.describe("The next stage"),
  labels: z.array(z.string()).describe("The labels of the record"),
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

/** The procedures of this package. */
export const accessProcedures: readonly AnyProcedure[] = [accessPipelineCheckProcedure, accessPipelinePlanProcedure, accessPipelineMoveProcedure];
