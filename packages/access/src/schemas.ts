/**
 * The zod schemas that the procedures of the package share: the parts of a workspace model, and the limits of their sizes.
 * A schema of an input drops a field that it does not know.
 */

import * as z from "zod";
import { ACCESS, type Grant, type Member, type Workspace, type WorkspaceModel } from "./workspaces/model.js";
import type { Pipeline } from "./workspaces/pipeline.js";
import { WORKSPACE_RIGHTS, type Role } from "./workspaces/roles.js";

/** An id: 1 to 200 characters. `modelProblems` checks the form of an id of a model. */
export const idSchema: z.ZodString = z.string().min(1).max(200);

/** The kinds of access of a grant. */
export const accessSchema: z.ZodType<Grant["access"]> = z.array(z.enum(ACCESS)).max(ACCESS.length);

export const memberSchema: z.ZodType<Member> = z.object({ person: idSchema, role: idSchema });

export const grantSchema: z.ZodType<Grant> = z.object({ from: idSchema, to: idSchema, access: accessSchema, why: z.string().optional() });

/** The fields of a custom role of a model. The built-in roles are always there. */
export const roleFields: {
  readonly id: z.ZodType<string>;
  readonly title: z.ZodType<string>;
  readonly rights: z.ZodType<string[]>;
  readonly includes: z.ZodOptional<z.ZodType<string[]>>;
  readonly workspaces: z.ZodOptional<z.ZodType<string[]>>;
} = {
  id: idSchema.describe('The id of the role: small letters, digits and "-"'),
  title: z.string().describe("The name of the role for a person"),
  rights: z
    .array(z.enum(WORKSPACE_RIGHTS.all as [string, ...string[]]))
    .max(WORKSPACE_RIGHTS.all.length)
    .describe("The rights that the role gives"),
  includes: z.array(idSchema).max(100).optional().describe("The ids of other roles whose rights this role also gives"),
  workspaces: z.array(idSchema).max(1000).optional().describe("The workspaces where the role applies. Absent: each workspace"),
};
export const roleSchema: z.ZodType<Role> = z.object(roleFields);

export const budgetSchema: z.ZodType<Workspace["budget"]> = z.object({ share: z.number(), flex: z.number().optional() });

export const workspaceSchema: z.ZodType<Workspace> = z.object({
  id: idSchema,
  title: z.string(),
  summary: z.string().optional(),
  members: z.array(memberSchema),
  priority: z.string().optional(),
  budget: budgetSchema,
  responder: z.string().optional(),
  everywhere: z.boolean().optional(),
  parent: z.string().optional(),
});

/** A workspace model of any size. The output of a procedure uses it. */
export const modelSchema: z.ZodType<WorkspaceModel> = z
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

/** The largest count of each part of an input. A larger input gives an error that names the limit, before a check of the model starts. */
export const INPUT_LIMITS = {
  people: 10_000,
  identities: 20_000,
  roles: 200,
  workspaces: 1000,
  memberships: 20_000,
  grants: 10_000,
  rules: 1000,
  patterns: 10_000,
  stages: 200,
  moves: 500,
  labels: 1000,
} as const;

/** This function adds an issue for each count that is larger than its limit. The issue stops the later checks of the input. */
function limit(context: z.RefinementCtx, counts: Partial<Record<keyof typeof INPUT_LIMITS, number>>): void {
  for (const [name, count] of Object.entries(counts) as [keyof typeof INPUT_LIMITS, number][]) {
    if (count > INPUT_LIMITS[name]) context.addIssue({ code: "custom", continue: false, message: `The input has ${count} ${name}, more than ${INPUT_LIMITS[name]}. Call the function of the package in your own process.` });
  }
}

/** This function gives the sum of the lengths of some lists. */
function total<T>(items: readonly T[], lengthOf: (item: T) => number): number {
  return items.reduce((sum, item) => sum + lengthOf(item), 0);
}

/** A workspace model of an input, in the limits. */
export const modelInputSchema: z.ZodType<WorkspaceModel> = modelSchema.superRefine((model, context) => {
  limit(context, {
    people: model.people.length,
    identities: total(model.people, (person) => person.identities.length),
    roles: model.memberRoles?.length ?? 0,
    workspaces: model.workspaces.length,
    memberships: total(model.workspaces, (workspace) => workspace.members.length),
    grants: model.grants.length,
    rules: model.labels.rules.length,
    patterns: total(model.labels.rules, (rule) => total(Object.values(rule.when), (when) => (typeof when === "string" ? 1 : when.length))),
  });
});

export const moveSchema: z.ZodType<Pipeline["moves"][number]> = z.object({ from: idSchema, to: idSchema, via: idSchema, title: z.string().optional(), parent: z.string().optional() });

/** A pipeline of an input, in the limits. */
export const pipelineInputSchema: z.ZodType<Pipeline> = z
  .object({
    id: z.string(),
    title: z.string(),
    stages: z.array(z.object({ workspace: idSchema, title: z.string().optional(), parent: z.string().optional() })),
    moves: z.array(moveSchema),
  })
  .superRefine((pipeline, context) => limit(context, { stages: pipeline.stages.length, moves: pipeline.moves.length }))
  .describe("The pipeline: its stages in their order, and the moves of the work through a join");

/** The members of each new workspace of a plan, in the limits. */
export const membersInputSchema: z.ZodType<Member[]> = z.array(memberSchema).max(INPUT_LIMITS.memberships);

/** The labels of a record, in the limits. */
export const labelsInputSchema: z.ZodType<string[]> = z.array(z.string()).max(INPUT_LIMITS.labels);
