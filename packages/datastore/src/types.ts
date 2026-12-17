/**
 * The schemas of the procedures `datastore.*`. The input schema of `datastore.catalog.check` checks the form of each
 * record, and the checks C1 to C9 then compare the records.
 */

import * as z from "zod";
import { CATALOG_RULES, type CatalogCheck, type CatalogProblem, type CatalogRule } from "./catalog/check.js";
import { CAPABILITY_IDS, EVIDENCE, LEVELS, type CapabilityId, type CapabilityList } from "./contract/capabilities.js";
import type { SchemaChange } from "./catalog/change.js";
import { CHANGE_PROBLEM_CODES, type ChangeProblem } from "./catalog/changes.js";
import type { Catalog } from "./catalog/records.js";
import { CatalogSchema, document, name, SchemaChangeSchema } from "./catalog/schema.js";
import { SchemaDocumentsSchema } from "./move/documents.js";
import { MOVE_CODES, type CatalogOfSchemas, type MoveCode, type SchemasOfCatalog } from "./move/move.js";

export { CatalogSchema, SchemaChangeSchema } from "./catalog/schema.js";

/** The input of `datastore.catalog.check`. */
export interface CatalogCheckInput {
  /** The catalog: the id of its workspace, and the records of its tables, columns and links. */
  readonly catalog: Catalog;
}

/** The input schema of `datastore.catalog.check`. */
export const CatalogCheckInputSchema: z.ZodType<CatalogCheckInput> = z.strictObject({
  catalog: CatalogSchema.describe("The catalog: its workspace, and the records of its tables, columns and links"),
});

const CatalogProblemSchema: z.ZodType<CatalogProblem> = z.object({
  rule: z.enum(Object.keys(CATALOG_RULES) as CatalogRule[]).describe("The rule that the catalog breaks, from C1 to C9"),
  record: z.string().describe("The id of the record with the problem"),
  path: z.array(z.union([z.string(), z.number()])).describe("The path of the bad field from the root of the catalog"),
  pointer: z.string().describe("The path as a JSON Pointer"),
  message: z.string(),
});

/** The output schema of `datastore.catalog.check`. */
export const CatalogCheckOutputSchema: z.ZodType<CatalogCheck> = z.object({
  ok: z.boolean().describe("True when the catalog has no problem"),
  problems: z.array(CatalogProblemSchema),
});

/** The input of `datastore.catalog.change`. */
export interface CatalogChangeInput extends CatalogCheckInput {
  /** The typed changes, in order. */
  readonly changes: readonly SchemaChange[];
}

/** The output of `datastore.catalog.change`: the new catalog with the words and the undo of the changes, or the problems. */
export type CatalogChangeOutput =
  | { readonly ok: true; readonly catalog: Catalog; readonly words: readonly string[]; readonly undo: readonly SchemaChange[] }
  | { readonly ok: false; readonly problems: readonly ChangeProblem[] };

/** The input schema of `datastore.catalog.change`. */
export const CatalogChangeInputSchema: z.ZodType<CatalogChangeInput> = z.strictObject({
  catalog: CatalogSchema.describe("The catalog before the changes"),
  changes: z.array(SchemaChangeSchema).min(1).describe("The typed changes, in order. Each change applies to the catalog after the change before it"),
});

/** The output schema of `datastore.catalog.change`. */
export const CatalogChangeOutputSchema: z.ZodType<CatalogChangeOutput> = z.discriminatedUnion("ok", [
  z.object({
    ok: z.literal(true),
    catalog: CatalogSchema.describe("The catalog after the changes"),
    words: z.array(z.string()).describe("The words of each change for a person"),
    undo: z.array(SchemaChangeSchema).describe("The changes that undo the list. They apply to the new catalog"),
  }),
  z.object({
    ok: z.literal(false),
    problems: z.array(
      z.object({
        code: z.enum(CHANGE_PROBLEM_CODES),
        message: z.string(),
        change: z.number().optional().describe("The place of the change in the list. A problem of the first catalog has no place"),
        record: z.string().optional().describe("The id of the record with the problem"),
        readers: z
          .array(z.object({ id: z.string(), kind: z.enum(["view", "formula"]), words: z.string(), reads: z.array(z.string()).describe("The ids of the records that it reads") }))
          .optional()
          .describe("The views and the formulas that read the record"),
        problem: CatalogProblemSchema.optional().describe("The broken rule of the catalog"),
      }),
    ),
  }),
]) as unknown as z.ZodType<CatalogChangeOutput>;

/** The input of `datastore.capabilities`. */
export interface CapabilitiesInput {
  /** The id of a store of the host. */
  readonly store: string;
}

/** The output of `datastore.capabilities`: the kind of the store and its list, or `NOT_FOUND`. */
export type CapabilitiesOutput = { readonly ok: true; readonly system: string; readonly capabilities: CapabilityList } | { readonly ok: false; readonly code: "NOT_FOUND" };

/** The input schema of `datastore.capabilities`. */
export const CapabilitiesInputSchema: z.ZodType<CapabilitiesInput> = z.strictObject({
  store: name("The id of a store of the host"),
});

const CapabilityLineSchema = z.object({
  level: z.enum(LEVELS).describe("Who does the work: the store, the core of the datastore, or no program"),
  how: z.string().describe("The words for a person: how it is done, or the reason why no program does it"),
  evidence: z.enum(EVIDENCE).describe("A contract test on this adapter, or only the documents of the product"),
  needs: z.string().optional().describe("The setting that the store needs for this level"),
});

/** The output schema of `datastore.capabilities`. */
export const CapabilitiesOutputSchema: z.ZodType<CapabilitiesOutput> = z.discriminatedUnion("ok", [
  z.object({
    ok: z.literal(true),
    system: z.string().describe("The kind of the store, for example sqlite"),
    capabilities: z.record(z.enum(CAPABILITY_IDS as readonly [CapabilityId, ...CapabilityId[]]), CapabilityLineSchema).describe("One line for each capability"),
  }),
  z.object({ ok: z.literal(false), code: z.literal("NOT_FOUND").describe("The host gives no store with this id to this caller") }),
]) as unknown as z.ZodType<CapabilitiesOutput>;

/** The input of `datastore.catalog.fromSchemas`. */
export interface CatalogFromSchemasInput {
  /** The id of the workspace of the documents. */
  readonly workspace: string;
  /** The schema documents. The procedure checks their form, and a bad document is a refusal in the answer. */
  readonly documents: readonly Readonly<Record<string, unknown>>[];
}

/** The input schema of `datastore.catalog.fromSchemas`. */
export const CatalogFromSchemasInputSchema: z.ZodType<CatalogFromSchemasInput> = z.strictObject({
  workspace: name("The id of the workspace of the documents"),
  documents: z.array(document("One schema document: the table, its title and its fields")).describe("The schema documents, one for each table"),
});

/** The fields of the answer of the two directions of the move. */
const MOVE_ANSWER = {
  ok: z.boolean().describe("True when the move has no refusal"),
  counts: z
    .object({ documents: z.number(), tables: z.number(), columns: z.number(), links: z.number(), refusals: z.number() })
    .describe("The count of the documents, of the records of each kind and of the refusals"),
  refusals: z.array(
    z.object({
      code: z.enum(Object.keys(MOVE_CODES) as MoveCode[]).describe("The reason why the move stops"),
      rule: z.enum(Object.keys(CATALOG_RULES) as CatalogRule[]).optional().describe("The broken rule of the catalog, for BROKEN_RULE"),
      path: z.array(z.union([z.string(), z.number()])).describe("The path of the bad field from the root of the input"),
      pointer: z.string().describe("The path as a JSON Pointer"),
      message: z.string(),
    }),
  ),
};

/** The output schema of `datastore.catalog.fromSchemas`. */
export const CatalogFromSchemasOutputSchema: z.ZodType<CatalogOfSchemas> = z.object({
  ...MOVE_ANSWER,
  catalog: CatalogSchema.optional().describe("The catalog, only when the move has no refusal"),
}) as unknown as z.ZodType<CatalogOfSchemas>;

/** The output schema of `datastore.catalog.toSchemas`. */
export const CatalogToSchemasOutputSchema: z.ZodType<SchemasOfCatalog> = z.object({
  ...MOVE_ANSWER,
  documents: SchemaDocumentsSchema.optional().describe("The schema documents, only when the move has no refusal"),
}) as unknown as z.ZodType<SchemasOfCatalog>;
