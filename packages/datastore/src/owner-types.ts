/**
 * The schemas of the procedures for the owner of a store: `datastore.store.*` and `datastore.migration.*`. A plan is JSON, so
 * the answer of `datastore.migration.plan` is the input of `datastore.migration.run`.
 */

import * as z from "zod";
import type { SchemaChange } from "./catalog/change.js";
import { name, SchemaChangeSchema } from "./catalog/schema.js";
import { CAPABILITY_IDS, LEVELS, type CapabilityId } from "./contract/capabilities.js";
import type { ImportNote, InferredField } from "./import/catalog-of.js";
import { DRIFT_KINDS, DRIFT_PARTS, type Drift } from "./import/drift.js";
import { MIGRATION_FORMAT, type MigrationPlan, type MigrationProblem } from "./migrate/plan.js";
import { RUN_OUTCOMES, STEP_STATES, type MigrationRun } from "./migrate/run.js";

/** A call that the store or the host did not do, with the reason for a person. */
export interface StoreRefusal {
  readonly ok: false;
  /** `NOT_FOUND`, the code of a refusal of the datastore, or the code of a fault of the connection. */
  readonly code: string;
  readonly message: string;
  /** This field is `true` when the same call can succeed at a second try. */
  readonly retryable: boolean;
}

const StoreRefusalSchema: z.ZodType<StoreRefusal> = z.object({
  ok: z.literal(false),
  code: z.string().describe("NOT_FOUND, the code of a refusal of the datastore, or the code of a fault of the connection, for example STORE_CUT"),
  message: z.string().describe("The reason for a person"),
  retryable: z.boolean().describe("True when the same call can succeed at a second try"),
});

const store = name("The id of a store of the host. The caller must have the right to change its definitions");

/** The input of `datastore.store.import` and of `datastore.store.drift`. */
export interface StoreInput {
  /** The id of a store of the host. */
  readonly store: string;
}

/** The input schema of `datastore.store.import` and of `datastore.store.drift`. */
export const StoreInputSchema: z.ZodType<StoreInput> = z.strictObject({ store });

/** The output of `datastore.store.import`: the change that puts the containers of the store into the catalog. */
export type StoreImportOutput =
  | { readonly ok: true; readonly system: string; readonly changes: readonly SchemaChange[]; readonly inferred: readonly InferredField[]; readonly notes: readonly ImportNote[] }
  | StoreRefusal;

/** The output schema of `datastore.store.import`. */
export const StoreImportOutputSchema: z.ZodType<StoreImportOutput> = z.union([
  z.object({
    ok: z.literal(true),
    system: z.string().describe("The kind of the store, for example sqlite"),
    changes: z.array(SchemaChangeSchema).describe("The change that adds the records to the catalog of the store. It is empty when the catalog has each container"),
    inferred: z
      .array(
        z.object({
          field: z.string().describe("The id of the record of the field"),
          container: z.string().describe("The id of the record of its container"),
          name: z.string(),
          seen: z.number().describe("The count of the documents that have the field"),
          documents: z.number().describe("The count of the documents that the reader read"),
          share: z.number().min(0).max(1),
          types: z.record(z.string(), z.number()).describe("The count of the values of each type"),
        }),
      )
      .describe("The fields that come from the documents, and not from a declaration"),
    notes: z.array(z.object({ container: z.string().optional(), note: z.string() })).describe("The parts of the store that a catalog cannot hold"),
  }),
  StoreRefusalSchema,
]) as unknown as z.ZodType<StoreImportOutput>;

/** The output of `datastore.store.drift`: each difference between the catalog and the store. */
export type StoreDriftOutput = { readonly ok: true; readonly system: string; readonly drift: readonly Drift[] } | StoreRefusal;

/** The output schema of `datastore.store.drift`. */
export const StoreDriftOutputSchema: z.ZodType<StoreDriftOutput> = z.union([
  z.object({
    ok: z.literal(true),
    system: z.string().describe("The kind of the store, for example sqlite"),
    drift: z
      .array(
        z.object({
          kind: z.enum(DRIFT_KINDS).describe("The store does not have the part, only the store has it, or the two have different values"),
          part: z.enum(DRIFT_PARTS),
          container: z.string().describe("The stored name of the container"),
          name: z.string().describe("The stored name of the part"),
          record: z.string().optional().describe("The id of the record of the catalog"),
          property: z.string().optional().describe("The property that is different, for example type"),
          catalog: z.string().nullable().describe("The value of the catalog in words"),
          store: z.string().nullable().describe("The value of the store in words"),
        }),
      )
      .describe("Each difference. An empty list tells that the two agree"),
  }),
  StoreRefusalSchema,
]) as unknown as z.ZodType<StoreDriftOutput>;

const CapabilitySchema = z.enum(CAPABILITY_IDS as readonly [CapabilityId, ...CapabilityId[]]);
const count = z.number().int().min(0).nullable();

/** The schema of a plan of a migration. */
export const MigrationPlanSchema: z.ZodType<MigrationPlan> = z.strictObject({
  format: z.literal(MIGRATION_FORMAT),
  system: z.string().describe("The kind of the store, for example sqlite"),
  catalog: z.string().describe("The hash of the catalog that the plan is for"),
  store: z.string().optional().describe("The hash of the definitions in the store"),
  steps: z.array(
    z.strictObject({
      change: SchemaChangeSchema,
      words: z.string().describe("The words of the change for a person"),
      needs: z.array(z.strictObject({ capability: CapabilitySchema, level: z.enum(LEVELS) })),
      touches: z.array(z.strictObject({ container: z.string(), name: z.string(), rows: count })).describe("The containers whose rows the step reads or writes"),
      checked: z.boolean().describe("False when a table has too many rows for the check of the plan. The store then finds a bad row in the step itself"),
      loses: z
        .array(z.strictObject({ container: z.string(), name: z.string(), field: z.string().optional(), fieldName: z.string().optional(), values: count.describe("The count of the values or the records that go. null tells that no program can count them") }))
        .describe("The data that goes away from the people"),
      locks: z
        .array(z.strictObject({ scope: z.enum(["store", "container"]), stops: z.enum(["writes", "reads-and-writes"]), how: z.string() }))
        .nullable()
        .describe("The locks of the step. null tells that no table of locks knows the store"),
      back: SchemaChangeSchema.describe("The change that undoes the step"),
    }),
  ),
}) as unknown as z.ZodType<MigrationPlan>;

/** The input of `datastore.migration.plan`. */
export interface MigrationPlanInput extends StoreInput {
  /** The typed changes, in order. Each one becomes a step. */
  readonly changes: readonly SchemaChange[];
}

/** The input schema of `datastore.migration.plan`. */
export const MigrationPlanInputSchema: z.ZodType<MigrationPlanInput> = z.strictObject({
  store,
  changes: z.array(SchemaChangeSchema).min(1).describe("The typed changes of the catalog of the store, in order. Each one becomes a step"),
});

/** The output of `datastore.migration.plan`: the plan, or the problems of the changes. */
export type MigrationPlanOutput = { readonly ok: true; readonly plan: MigrationPlan } | { readonly ok: false; readonly problems: readonly MigrationProblem[] } | StoreRefusal;

/** The output schema of `datastore.migration.plan`. */
export const MigrationPlanOutputSchema: z.ZodType<MigrationPlanOutput> = z.union([
  z.object({ ok: z.literal(true), plan: MigrationPlanSchema }),
  z.object({
    ok: z.literal(false),
    problems: z.array(
      z.object({
        step: z.number().optional().describe("The place of the change in the list. A problem of the full list has no place"),
        code: z.string().describe("The code of the problem, for example BAD_ROWS or NO_CAPABILITY"),
        message: z.string(),
        capability: CapabilitySchema.optional(),
      }),
    ),
  }),
  StoreRefusalSchema,
]) as unknown as z.ZodType<MigrationPlanOutput>;

/** The input of `datastore.migration.run`. */
export interface MigrationRunInput extends StoreInput {
  /** The plan of `datastore.migration.plan` for the same store. */
  readonly plan: MigrationPlan;
  /** What occurs after a stop or a failure: `stay` keeps the done steps, and `back` takes them away. The default is `stay`. */
  readonly atStop?: "stay" | "back" | undefined;
}

/** The input schema of `datastore.migration.run`. */
export const MigrationRunInputSchema: z.ZodType<MigrationRunInput> = z.strictObject({
  store,
  plan: MigrationPlanSchema.describe("The plan of datastore.migration.plan for the same store"),
  atStop: z.enum(["stay", "back"]).optional().describe("What occurs after a stop or a failure: stay keeps the done steps, and back takes them away. The default is stay"),
});

/** The output of `datastore.migration.run`: the state of the store after the run. `ok` is `true` when each step is done. */
export type MigrationRunOutput = { readonly ok: boolean; readonly run: MigrationRun } | StoreRefusal;

const StepFailureSchema = z.object({
  step: z.number().describe("The place of the step in the plan"),
  code: z.string(),
  message: z.string().describe("The reason for a person"),
  retryable: z.boolean().describe("True when the same step can succeed at a second start"),
});

/** The output schema of `datastore.migration.run`. */
export const MigrationRunOutputSchema: z.ZodType<MigrationRunOutput> = z.union([
  z.object({
    ok: z.boolean().describe("True when each step is done"),
    run: z.object({
      outcome: z.enum(RUN_OUTCOMES),
      steps: z.array(z.enum(STEP_STATES)).describe("The state of each step, in the order of the plan"),
      failure: StepFailureSchema.optional(),
      backFailure: StepFailureSchema.optional().describe("The failure of the way back"),
      rest: z.array(SchemaChangeSchema).describe("The changes that the store does not have. A new plan of them does the rest"),
      undo: z.array(SchemaChangeSchema).describe("The changes that take the done steps away, in the order to apply them. After an unknown step, do the first change of rest before them"),
    }),
  }),
  StoreRefusalSchema,
]) as unknown as z.ZodType<MigrationRunOutput>;
