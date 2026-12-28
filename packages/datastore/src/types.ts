/**
 * The schemas of the procedures `datastore.*`. The input schema of `datastore.catalog.check` checks the form of each
 * record, and the rules of the catalog then compare the records.
 */

import { QUERY_COLUMN_TYPES, type QueryColumn } from "@mark1russell7/coeval/query";
import { isMediaName, MAX_READ_BYTES, MEDIA_STATES, type MediaState } from "@procedures/media";
import * as z from "zod";
import { CATALOG_RULES, type CatalogCheck, type CatalogProblem, type CatalogRule } from "./catalog/check.js";
import { CAPABILITY_IDS, DIFFERENCES, EVIDENCE, LEVELS, type CapabilityId, type CapabilityLine, type CapabilityList, type DifferenceId } from "./contract/capabilities.js";
import { CONDITION_OPERATORS } from "./contract/adapter.js";
import { PAGE_LIMIT } from "./contract/key-space.js";
import type { PlanCondition } from "./contract/explain.js";
import { PLAN_STEPS, type PlanStep } from "./contract/planner.js";
import type { PlanLine } from "./query-text/index.js";
import type { SearchRequest, SearchRow } from "./contract/search.js";
import type { SchemaChange } from "./catalog/change.js";
import { CHANGE_PROBLEM_CODES, type ChangeProblem } from "./catalog/step.js";
import { CATALOG_PREFIX, type Catalog } from "./catalog/records.js";
import { COLLECTION_NAMES, CONTAINER_SHAPES, type Shape } from "./catalog/shapes.js";
import { CatalogSchema, document, name, SchemaChangeSchema } from "./catalog/schema.js";
import type { StoredCatalogRows } from "./catalog/self.js";
import type { FileCell } from "./file-cell/cell.js";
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
  rule: z.enum(Object.keys(CATALOG_RULES) as CatalogRule[]).describe("The rule that the catalog breaks, from C1 to C9, or from S1 to S6"),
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

/** The problems of a list of changes. */
const ChangeProblemsSchema = z.array(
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
);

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
    problems: ChangeProblemsSchema,
  }),
]) as unknown as z.ZodType<CatalogChangeOutput>;

/** The input of `datastore.catalog.needs`. */
export interface CatalogNeedsInput {
  /** The catalog before the changes. The default is the catalog of the store. */
  readonly catalog?: Catalog | undefined;
  /** The id of a store of the host. With it, each capability has its level in the store. */
  readonly store?: string | undefined;
  /** The typed changes, in order. */
  readonly changes: readonly SchemaChange[];
}

/** One capability that a change needs. */
export interface CatalogNeed {
  readonly capability: CapabilityId;
  /** The line of the capability in the list of the store. It is there only for an input with a store. */
  readonly line?: CapabilityLine | undefined;
}

/** The output of `datastore.catalog.needs`: the capabilities with their lines, the problems of the changes, or `NOT_FOUND`. */
export type CatalogNeedsOutput =
  | { readonly ok: true; readonly needs: readonly CatalogNeed[]; readonly noData: readonly Shape[] }
  | { readonly ok: false; readonly problems: readonly ChangeProblem[] }
  | { readonly ok: false; readonly code: "NOT_FOUND" };

/** The input schema of `datastore.catalog.needs`. */
export const CatalogNeedsInputSchema: z.ZodType<CatalogNeedsInput> = z
  .strictObject({
    catalog: CatalogSchema.optional().describe("The catalog before the changes. The default is the catalog of the store"),
    store: name("The id of a store of the host. With it, each capability has its level in the store").optional(),
    changes: z.array(SchemaChangeSchema).min(1).describe("The typed changes, in order"),
  })
  .refine(({ catalog, store }) => catalog !== undefined || store !== undefined, "Give a catalog, a store or both");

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

/** The id of a capability, for a schema. */
const CapabilityIdSchema = z.enum(CAPABILITY_IDS as readonly [CapabilityId, ...CapabilityId[]]);

const CapabilityLineSchema = z.object({
  level: z.enum(LEVELS).describe("Who does the work: the store, the core of the datastore, or no program"),
  how: z.string().describe("The words for a person: how it is done, or the reason why no program does it"),
  evidence: z.enum(EVIDENCE).describe("A contract test on this adapter, or only the documents of the product"),
  needs: z.string().optional().describe("The setting that the store needs for this level"),
  differs: z
    .array(z.enum(Object.keys(DIFFERENCES) as [DifferenceId, ...DifferenceId[]]))
    .optional()
    .describe(`The known differences between the answer of the store and the answer of the core. ${Object.entries(DIFFERENCES).map(([id, words]) => `${id}: ${words}`).join(" ")}`),
});

/** The output schema of `datastore.catalog.needs`. */
export const CatalogNeedsOutputSchema: z.ZodType<CatalogNeedsOutput> = z.union([
  z.object({
    ok: z.literal(true),
    needs: z.array(z.object({ capability: CapabilityIdSchema, line: CapabilityLineSchema.optional().describe("The line of the store. It is there only for an input with a store") })).describe("Each capability that the changes need, one time"),
    noData: z.array(z.enum(CONTAINER_SHAPES)).describe("The shapes of new containers whose data no open datastore gives. It is empty now, because each shape has a line in the list of capabilities"),
  }),
  z.object({ ok: z.literal(false), problems: ChangeProblemsSchema }),
  z.object({ ok: z.literal(false), code: z.literal("NOT_FOUND").describe("The host gives no store with this id to this caller, or the store has no catalog") }),
]) as unknown as z.ZodType<CatalogNeedsOutput>;

/** The output schema of `datastore.capabilities`. */
export const CapabilitiesOutputSchema: z.ZodType<CapabilitiesOutput> = z.discriminatedUnion("ok", [
  z.object({
    ok: z.literal(true),
    system: z.string().describe("The kind of the store, for example sqlite"),
    capabilities: z.record(CapabilityIdSchema, CapabilityLineSchema).describe("One line for each capability"),
  }),
  z.object({ ok: z.literal(false), code: z.literal("NOT_FOUND").describe("The host gives no store with this id to this caller") }),
]) as unknown as z.ZodType<CapabilitiesOutput>;

/** The input of `datastore.catalog.fromRows`. */
export interface CatalogFromRowsInput {
  /** The id of the workspace of the catalog. The rows do not hold it. */
  readonly workspace: string;
  /** The rows of each table of the catalog, by the stored name of the table. */
  readonly rows: StoredCatalogRows;
}

/** The output of `datastore.catalog.fromRows`: the catalog, or the problems of its records. */
export type CatalogFromRowsOutput = { readonly ok: true; readonly catalog: Catalog } | { readonly ok: false; readonly problems: readonly ChangeProblem[] };

/** The input schema of `datastore.catalog.fromRows`. */
export const CatalogFromRowsInputSchema: z.ZodType<CatalogFromRowsInput> = z.strictObject({
  workspace: name("The id of the workspace of the catalog. The rows do not hold it"),
  rows: z
    .strictObject(Object.fromEntries(COLLECTION_NAMES.map((collection) => [`${CATALOG_PREFIX}${collection}`, z.array(z.strictObject({ id: z.string(), cells: document("The cells of the row, by the stored name of the column") })).optional()])))
    .describe("The rows of each table of the catalog. A table that the store does not have has no key"),
}) as unknown as z.ZodType<CatalogFromRowsInput>;

/** The output schema of `datastore.catalog.fromRows`. */
export const CatalogFromRowsOutputSchema: z.ZodType<CatalogFromRowsOutput> = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), catalog: CatalogSchema }),
  z.object({ ok: z.literal(false), problems: ChangeProblemsSchema }),
]) as unknown as z.ZodType<CatalogFromRowsOutput>;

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

/**
 * The input of `datastore.query.bind`, `datastore.query.name` and `datastore.query.expand`: a query, and the catalog of a
 * store of the host or a catalog. Give one of `store` and `catalog`.
 */
export interface QueryNamesInput {
  /** The id of a store of the host. The procedure reads the current catalog of the store. */
  readonly store?: string | undefined;
  /** A catalog. With it, the procedure reads no store. */
  readonly catalog?: Catalog | undefined;
  /** The query: a `query/1` document with names or with ids. coeval checks its form. */
  readonly query?: unknown;
}

/** The input schema of `datastore.query.bind`, `datastore.query.name` and `datastore.query.expand`. */
export const QueryNamesInputSchema: z.ZodType<QueryNamesInput> = z
  .strictObject({
    store: name("The id of a store of the host. The procedure reads the current catalog of the store").optional(),
    catalog: CatalogSchema.optional().describe("A catalog. With it, the procedure reads no store"),
    query: z.unknown().describe("A query/1 document. coeval checks its form, and each problem has its JSON Pointer"),
  })
  .refine(({ store, catalog }) => (store === undefined) !== (catalog === undefined), "Give one of store and catalog") as unknown as z.ZodType<QueryNamesInput>;

/** One problem of a query: the JSON Pointer of its part in the document of the caller, and the words. */
export interface QueryNamesProblem {
  readonly path: string;
  readonly problem: string;
}

/** The output of `datastore.query.bind`, `datastore.query.name` and `datastore.query.expand`. */
export type QueryNamesOutput =
  | { readonly ok: true; readonly query: Readonly<Record<string, unknown>> }
  | { readonly ok: false; readonly problems: readonly QueryNamesProblem[] }
  | { readonly ok: false; readonly code: "NOT_FOUND" };

/** The output schema of `datastore.query.bind`, `datastore.query.name` and `datastore.query.expand`. */
export const QueryNamesOutputSchema: z.ZodType<QueryNamesOutput> = z.union([
  z.object({ ok: z.literal(true), query: z.record(z.string(), z.unknown()).describe("The query in its new form") }),
  z.object({
    ok: z.literal(false),
    problems: z.array(z.object({ path: z.string().describe("The JSON Pointer of the part in the query of the caller"), problem: z.string() })).describe("Each problem of the query"),
  }),
  z.object({ ok: z.literal(false), code: z.literal("NOT_FOUND").describe("The host gives no store with this id to this caller, or the store has no catalog") }),
]) as unknown as z.ZodType<QueryNamesOutput>;

/** The input of `datastore.explain`: a store of the host, and a query with the names of a person. */
export interface ExplainInput {
  /** The id of a store of the host. The procedure reads its catalog and its capability list. */
  readonly store: string;
  /** A `query/1` document. coeval checks its form. */
  readonly query?: unknown;
}

/** The input schema of `datastore.explain`. */
export const ExplainInputSchema: z.ZodType<ExplainInput> = z.strictObject({
  store: name("The id of a store of the host"),
  query: z.unknown().describe("A query/1 document with the names of a person. The procedure reads no row"),
});

/** The output of `datastore.explain`: the plan of the query, its problems, or the reason why there is no plan. */
export type ExplainOutput =
  | { readonly ok: true; readonly system: string; readonly columns: readonly QueryColumn[]; readonly steps: readonly PlanStep[]; readonly conditions?: readonly PlanCondition[] | undefined; readonly lines: readonly PlanLine[]; readonly whole: readonly string[] }
  | { readonly ok: false; readonly problems: readonly QueryNamesProblem[] }
  | { readonly ok: false; readonly code: "NOT_FOUND" }
  | { readonly ok: false; readonly code: "NO_CAPABILITY"; readonly capability: CapabilityId; readonly message: string };

/** The output schema of `datastore.explain`. */
export const ExplainOutputSchema: z.ZodType<ExplainOutput> = z.union([
  z.object({
    ok: z.literal(true),
    system: z.string().describe("The kind of the store"),
    columns: z.array(z.object({ name: z.string(), type: z.enum(QUERY_COLUMN_TYPES) })).describe("The columns of the result"),
    steps: z
      .array(z.object({ step: z.enum(PLAN_STEPS), by: z.enum(["store", "core"]), capability: CapabilityIdSchema.optional() }))
      .describe("Each step of the query, in the order of the work, with the program that does it"),
    conditions: z
      .array(
        z.object({
          table: z.string(),
          column: z.string(),
          operator: z.enum(CONDITION_OPERATORS),
          by: z.enum(["store", "core"]).describe("The program that filters with the condition first"),
          why: z.string().optional().describe("The reason why the store does not take the condition"),
        }),
      )
      .optional()
      .describe("Each simple condition of a query on rows that the store gives in pages"),
    lines: z
      .array(
        z.object({
          step: z.enum(PLAN_STEPS),
          words: z.string().describe("The words of the line for a person, with the names of the query"),
          by: z.enum(["store", "core"]),
          how: z.string().describe("How the program does it, with the words of the capability list, or why it is the core"),
          capability: CapabilityIdSchema.optional(),
        }),
      )
      .describe("The plan in words. A step has one line or more"),
    whole: z.array(z.string()).describe("Each table that the query reads with no filter and no link, so with each of its rows"),
  }),
  z.object({
    ok: z.literal(false),
    problems: z.array(z.object({ path: z.string().describe("The JSON Pointer of the part in the query of the caller"), problem: z.string() })).describe("Each problem of the query"),
  }),
  z.object({ ok: z.literal(false), code: z.literal("NOT_FOUND").describe("The host gives no store with this id to this caller, or the store has no catalog") }),
  z.object({
    ok: z.literal(false),
    code: z.literal("NO_CAPABILITY").describe("No program does a step of the query"),
    capability: CapabilityIdSchema.describe("The capability of that step"),
    message: z.string().describe("The reason, with the words of the capability list"),
  }),
]) as unknown as z.ZodType<ExplainOutput>;

/** The input of `datastore.search`: a store of the host, and the search of one of its tables. */
export interface SearchInput extends SearchRequest {
  /** The id of a store of the host. */
  readonly store: string;
}

/** The input schema of `datastore.search`. */
export const SearchInputSchema: z.ZodType<SearchInput> = z
  .strictObject({
    store: name("The id of a store of the host"),
    table: name("The id or the name of the table"),
    index: name("The id or the name of the index"),
    words: z.string().optional().describe("The words of a person, for an index of words. A row with one of the words is a result"),
    vector: z
      .strictObject({ model: name("The name of the model that made the vector"), values: z.array(z.number()).min(1).describe("The numbers of the vector") })
      .optional()
      .describe("The vector to compare, for an index of vectors"),
    limit: z.number().int().min(1).max(PAGE_LIMIT).optional().describe("The most rows of the result. The default is 10"),
  })
  .refine(({ words, vector }) => (words === undefined) !== (vector === undefined), "Give one of words and vector");

/** The codes of a refusal of `datastore.search`. */
export const SEARCH_REFUSALS: readonly ["NO_TABLE", "NO_CAPABILITY", "TOO_MANY_ROWS", "WRONG_MODEL", "WRONG_INDEX", "BAD_ROWS"] = ["NO_TABLE", "NO_CAPABILITY", "TOO_MANY_ROWS", "WRONG_MODEL", "WRONG_INDEX", "BAD_ROWS"];

/** The output of `datastore.search`: the best rows, the reason of a refusal, or `NOT_FOUND`. */
export type SearchOutput =
  | { readonly ok: true; readonly system: string; readonly rows: readonly SearchRow[] }
  | { readonly ok: false; readonly code: "NOT_FOUND" }
  | { readonly ok: false; readonly code: (typeof SEARCH_REFUSALS)[number]; readonly capability?: CapabilityId | undefined; readonly message: string };

/** The output schema of `datastore.search`. */
export const SearchOutputSchema: z.ZodType<SearchOutput> = z.union([
  z.object({
    ok: z.literal(true),
    system: z.string().describe("The kind of the store"),
    rows: z
      .array(
        z.object({
          id: z.string(),
          score: z.number().describe("A higher score is a better row. Compare only the scores of one search"),
          values: z.record(z.string(), z.unknown()).describe("The cells by the name of each column"),
        }),
      )
      .describe("The rows, the best one first"),
  }),
  z.object({ ok: z.literal(false), code: z.literal("NOT_FOUND").describe("The host gives no search of a store with this id to this caller") }),
  z.object({
    ok: z.literal(false),
    code: z.enum(SEARCH_REFUSALS).describe("The reason of the refusal, for example WRONG_MODEL for a vector of a different model"),
    capability: CapabilityIdSchema.optional().describe("The capability that the search needs"),
    message: z.string().describe("The reason in words"),
  }),
]) as unknown as z.ZodType<SearchOutput>;

/** The input of `datastore.catalog.fromGraphql`. */
export interface CatalogFromGraphqlInput {
  /** The catalog that gets the definitions of the service. */
  readonly catalog: Catalog;
  /** The name of the container of the service. An import with the same name refreshes the container. */
  readonly name: string;
  /** The title of the container. The default is the name. */
  readonly title?: string | undefined;
  /** The id of the container to refresh, for a container that a person renamed. */
  readonly container?: string | undefined;
  /** The field `data` of the answer of the service to the introspection. */
  readonly introspection: Readonly<Record<string, unknown>>;
}

/** The input schema of `datastore.catalog.fromGraphql`. */
export const CatalogFromGraphqlInputSchema: z.ZodType<CatalogFromGraphqlInput> = z.strictObject({
  catalog: CatalogSchema.describe("The catalog that gets the definitions of the service"),
  name: name("The name of the container of the service. An import with the same name refreshes the container"),
  title: name("The title of the container. The default is the name").optional(),
  container: name("The id of the container to refresh, for a container that a person renamed").optional(),
  introspection: document("The field data of the answer of the service to the introspection query. It has the field __schema"),
});

/** The output of `datastore.catalog.fromGraphql`: the typed changes with the count of the definitions, or the reason why there are none. */
export type CatalogFromGraphqlOutput =
  | { readonly ok: true; readonly changes: readonly SchemaChange[]; readonly counts: { readonly types: number; readonly operations: number } }
  | { readonly ok: false; readonly code: "BAD_INTROSPECTION" | "NO_CONTAINER"; readonly message: string };

/** The output schema of `datastore.catalog.fromGraphql`. */
export const CatalogFromGraphqlOutputSchema: z.ZodType<CatalogFromGraphqlOutput> = z.discriminatedUnion("ok", [
  z.object({
    ok: z.literal(true),
    changes: z.array(SchemaChangeSchema).describe("The changes that make the catalog follow the service. An equal service gives no change"),
    counts: z.object({ types: z.number().int(), operations: z.number().int() }).describe("The count of the types and of the operations of the service"),
  }),
  z.object({
    ok: z.literal(false),
    code: z.enum(["BAD_INTROSPECTION", "NO_CONTAINER"]).describe("The introspection has a wrong form, or the catalog has no such live container"),
    message: z.string(),
  }),
]) as unknown as z.ZodType<CatalogFromGraphqlOutput>;

/** The input of `datastore.file.list`: the place of a cell, with the ids of its store, its table, its row and its column. */
export type FileListInput = FileCell;

/** The fields of the place of a cell. */
const CELL = {
  store: name("The id of the store"),
  table: name("The id of the table"),
  row: name("The id of the row"),
  column: name("The id of the column"),
};

/** The input schema of `datastore.file.list`. */
export const FileListInputSchema: z.ZodType<FileListInput> = z.strictObject(CELL);

/** One file of a cell, for a view of the cell. */
export interface FileOfCell {
  /** The name of the media document. The cell holds it, and a read of the file needs it. */
  readonly document: string;
  /** The name of the file, for a person. */
  readonly name: string;
  readonly type: string;
  readonly size: number;
  readonly state: MediaState;
  /** The count of the bytes that the store has. */
  readonly received: number;
}

/** The output of `datastore.file.list`. */
export type FileListOutput = { readonly ok: true; readonly files: readonly FileOfCell[]; readonly missing: readonly string[] } | { readonly ok: false; readonly code: "NOT_FOUND" };

/** The answer for a cell that the caller cannot read. */
const NO_CELL = "The host gives no such cell or file to this caller";

/** The output schema of `datastore.file.list`. */
export const FileListOutputSchema: z.ZodType<FileListOutput> = z.discriminatedUnion("ok", [
  z.object({
    ok: z.literal(true),
    files: z
      .array(
        z.object({
          document: z.string().describe("The name of the media document of the file. A read of the file needs it"),
          name: z.string().describe("The name of the file, for a person"),
          type: z.string().describe("The media type that the person who uploaded the file gave"),
          size: z.number().int().describe("The number of bytes of the file"),
          state: z.enum(MEDIA_STATES).describe("The state of the bytes in the store"),
          received: z.number().int().describe("The number of bytes that the store has"),
        }),
      )
      .describe("The files, in the order of the cell"),
    missing: z.array(z.string()).describe("The names in the cell with no document for this cell"),
  }),
  z.object({ ok: z.literal(false), code: z.literal("NOT_FOUND").describe(NO_CELL) }),
]);

/** The input of `datastore.file.read`. */
export interface FileReadInput extends FileCell {
  /** The name of the media document, from the cell. */
  readonly document: string;
  readonly offset?: number | undefined;
  readonly length?: number | undefined;
}

/** The input schema of `datastore.file.read`. */
export const FileReadInputSchema: z.ZodType<FileReadInput> = z.strictObject({
  ...CELL,
  document: z.string().refine(isMediaName, "The name of a media document has 1 to 200 characters of A-Z a-z 0-9 . _ + -").describe("The name of the media document of the file"),
  offset: z.number().int().min(0).optional().describe("The position of the first byte to read. The default is 0"),
  length: z.number().int().min(0).max(MAX_READ_BYTES).optional().describe("The number of bytes to read. The default is the bytes to the end, at most 4 MiB"),
});

/** The output of `datastore.file.read`. */
export type FileReadOutput =
  | { readonly ok: true; readonly type: string; readonly size: number; readonly offset: number; readonly base64: string }
  | { readonly ok: false; readonly code: "NOT_FOUND" | "NOT_COMPLETE" | "BAD_RANGE" };

/** The output schema of `datastore.file.read`. */
export const FileReadOutputSchema: z.ZodType<FileReadOutput> = z.discriminatedUnion("ok", [
  z.object({
    ok: z.literal(true),
    type: z.string().describe("The media type of the file"),
    size: z.number().int().describe("The number of bytes of all the file"),
    offset: z.number().int().describe("The position of the first byte of the range in the file"),
    base64: z.string().describe("The bytes of the range as canonical base64 text"),
  }),
  z.object({ ok: z.literal(false), code: z.enum(["NOT_FOUND", "NOT_COMPLETE", "BAD_RANGE"]).describe(`${NO_CELL}, the upload is not complete, or the range is not in the file`) }),
]);
