/**
 * The schemas of the procedures `datastore.*`. The input schema of `datastore.catalog.check` checks the form of each
 * record, and the checks C1 to C9 then compare the records.
 */

import * as z from "zod";
import { CATALOG_RULES, type CatalogCheck, type CatalogRule } from "./catalog/check.js";
import { CAPABILITY_IDS, EVIDENCE, LEVELS, type CapabilityId, type CapabilityList } from "./contract/capabilities.js";
import { MOVE_CODES, type CatalogOfSchemas, type MoveCode, type SchemasOfCatalog } from "./move/move.js";
import { SchemaDocumentsSchema } from "./move/documents.js";
import { CARDINALITIES, DELETE_RULES, ID_PATTERNS, SIDES, TABLE_KINDS, type Catalog } from "./catalog/records.js";

/** The input of `datastore.catalog.check`. */
export interface CatalogCheckInput {
  /** The catalog: the id of its workspace, and the records of its tables, columns and links. */
  readonly catalog: Catalog;
}

/** This function gives the schema of a name. A name is not empty. */
const name = (what: string) => z.string().min(1).describe(what);

/** A JSON document whose form a different package checks. */
const document = (what: string) => z.record(z.string(), z.unknown()).describe(what);

/** The fields that each record has. */
const COMMON = {
  dropped: z.literal(true).optional().describe("True after a drop. The record stays, so its id and its stored name are not given again"),
  by: z.string().optional().describe("The person who made the record"),
  at: z.string().optional().describe("The time when the person made the record, as an ISO 8601 text"),
  changed: z.strictObject({ by: z.string(), at: z.string() }).optional().describe("The last change of the record"),
};

const TableSchema = z.strictObject({
  id: z.string().regex(ID_PATTERNS.tables),
  name: name("The name that a person sees"),
  title: z.string(),
  kind: z.enum(TABLE_KINDS),
  stored: name("The name in the store. It never changes"),
  link: z.string().optional().describe("For a join table: the id of its link"),
  query: document("For a view: its query, with ids in the place of names").optional(),
  ...COMMON,
});

const ColumnSchema = z.strictObject({
  id: z.string().regex(ID_PATTERNS.columns),
  table: z.string().describe("The id of the table"),
  name: name("The name that a person sees"),
  stored: name("The key of the cells in the store. It never changes"),
  type: name("The type of the cells, for example text, ref or formula"),
  order: z.number().describe("The place of the column in its table"),
  required: z.boolean().optional(),
  link: z.string().optional().describe("For a ref column: the id of its link"),
  side: z.enum(SIDES).optional().describe("For a ref column: the side that it points to"),
  result: z.string().optional().describe("For a formula: the type of its result"),
  program: document("For a formula: its program, with ids in the place of names").optional(),
  ...COMMON,
});

const LinkSideSchema = z.strictObject({
  table: z.string().describe("The id of the table of this side"),
  name: name("The name that a row of this table gives to the other side").optional(),
});

const LinkSchema = z.strictObject({
  id: z.string().regex(ID_PATTERNS.links),
  cardinality: z.enum(CARDINALITIES),
  left: LinkSideSchema,
  right: LinkSideSchema,
  onDelete: z.enum(DELETE_RULES),
  ...COMMON,
});

/** The schema of a catalog: the form of each record, with no rule between two records. */
export const CatalogSchema: z.ZodType<Catalog> = z.strictObject({
  workspace: z.string(),
  tables: z.array(TableSchema),
  columns: z.array(ColumnSchema),
  links: z.array(LinkSchema),
}) as unknown as z.ZodType<Catalog>;

/** The input schema of `datastore.catalog.check`. */
export const CatalogCheckInputSchema: z.ZodType<CatalogCheckInput> = z.strictObject({
  catalog: CatalogSchema.describe("The catalog: its workspace, and the records of its tables, columns and links"),
});

/** The output schema of `datastore.catalog.check`. */
export const CatalogCheckOutputSchema: z.ZodType<CatalogCheck> = z.object({
  ok: z.boolean().describe("True when the catalog has no problem"),
  problems: z.array(
    z.object({
      rule: z.enum(Object.keys(CATALOG_RULES) as CatalogRule[]).describe("The rule that the catalog breaks, from C1 to C9"),
      record: z.string().describe("The id of the record with the problem"),
      path: z.array(z.union([z.string(), z.number()])).describe("The path of the bad field from the root of the catalog"),
      pointer: z.string().describe("The path as a JSON Pointer"),
      message: z.string(),
    }),
  ),
});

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
  workspace: z.string().describe("The id of the workspace of the documents"),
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
