/** The schemas of `datastore.store.change` and of the procedures `datastore.document.*`. */

import { QUERY_COLUMN_TYPES, type QueryCell, type QueryColumn, type QueryProblem } from "@mark1russell7/coeval/query";
import * as z from "zod";
import type { SchemaChange } from "../catalog/change.js";
import type { Catalog } from "../catalog/records.js";
import { CatalogSchema, name, SchemaChangeSchema } from "../catalog/schema.js";
import { CAPABILITY_IDS, type CapabilityId } from "../contract/capabilities.js";
import type { DocumentEntry, DocumentSpan, StoreIndex } from "../contract/documents.js";
import { PAGE_LIMIT } from "../contract/key-space.js";
import type { RowProblem } from "../contract/refusal.js";

/** The codes of a refused call. `NOT_COMPLETE` tells that an upload does not have all of its bytes. Each code after `VERSION_CONFLICT` is a code of `DatastoreRefusal`. */
export const OPEN_STORE_CODES = ["NOT_FOUND", "NOT_COMPLETE", "VERSION_CONFLICT", "NO_CHANGE_LANGUAGE", "NO_TABLE", "NO_CAPABILITY", "TOO_MANY_ROWS", "BAD_ROWS", "READ_ONLY", "NO_RIGHT"] as const;

/** The answer of a refused call. The call changed nothing. */
export interface OpenStoreRefusal {
  readonly ok: false;
  readonly code: (typeof OPEN_STORE_CODES)[number];
  readonly message: string;
  /** The capability that the store does not have, for `NO_CAPABILITY`. */
  readonly capability?: CapabilityId;
}

/** The most rows with a problem in one answer of `datastore.store.change`. */
export const CHANGE_ROWS = 100;

/** The input of `datastore.store.change`. */
export interface StoreChangeInput {
  /** The id of a store of the host. */
  readonly store: string;
  /** The typed changes, in order. */
  readonly changes: readonly SchemaChange[];
}

/** The output of `datastore.store.change`: the new catalog, the problems of the changes, or the reason of a refusal. */
export type StoreChangeOutput =
  | { readonly ok: true; readonly catalog: Catalog; readonly records: number }
  | { readonly ok: false; readonly code: "PROBLEMS"; readonly problems: readonly string[]; readonly rows: readonly RowProblem[] }
  | OpenStoreRefusal;

/** The place of a container of an open store: documents, a graph, keys or files. */
export interface DocumentPlace {
  /** The id of a store of the host. */
  readonly store: string;
  /** The id or the name of a container of the shape of the procedure. */
  readonly container: string;
}

/** The input of `datastore.document.search`. */
export interface DocumentSearchInput extends DocumentPlace {
  readonly text: string;
  readonly limit?: number | undefined;
}

/** The input of `datastore.document.span`. The times are in milliseconds. */
export interface DocumentSpanInput extends DocumentPlace, DocumentSpan {}

/** The output of `datastore.document.search` and `datastore.document.span`. */
export type DocumentListOutput = { readonly ok: true; readonly documents: readonly DocumentEntry[] } | OpenStoreRefusal;

/** The output of `datastore.document.indexes`. */
export type DocumentIndexesOutput = { readonly ok: true; readonly indexes: readonly StoreIndex[] } | OpenStoreRefusal;

/** The input of `datastore.document.query`. */
export interface DocumentQueryInput extends DocumentPlace {
  /** A `document-query/1` document. The procedure checks its form, and a bad document is an answer with its problems. */
  readonly query?: unknown;
}

/** The output of `datastore.document.query`: the rows, the problems of the query, or the reason of a refusal. */
export type DocumentQueryOutput =
  | { readonly ok: true; readonly columns: readonly QueryColumn[]; readonly rows: readonly Readonly<Record<string, QueryCell | null>>[] }
  | { readonly ok: false; readonly code: "PROBLEMS"; readonly problems: readonly QueryProblem[] }
  | OpenStoreRefusal;

/** The schema of the answer of a refused call. */
export const RefusedSchema: z.ZodType<OpenStoreRefusal> = z.object({
  ok: z.literal(false),
  code: z.enum(OPEN_STORE_CODES).describe("The reason. NOT_FOUND tells that the host gives no such store or container to this caller"),
  message: z.string().describe("The words of the reason"),
  capability: z
    .enum(CAPABILITY_IDS as readonly [CapabilityId, ...CapabilityId[]])
    .optional()
    .describe("The capability that the store does not have"),
}) as unknown as z.ZodType<OpenStoreRefusal>;

/** The input schema of `datastore.store.change`. */
export const StoreChangeInputSchema: z.ZodType<StoreChangeInput> = z.strictObject({
  store: name("The id of a store of the host"),
  changes: z.array(SchemaChangeSchema).min(1).describe("The typed changes, in order. The store does all of them, or none"),
});

/** The output schema of `datastore.store.change`. */
export const StoreChangeOutputSchema: z.ZodType<StoreChangeOutput> = z.union([
  z.object({
    ok: z.literal(true),
    catalog: CatalogSchema.describe("The catalog of the store after the changes"),
    records: z.number().int().describe("The number of the records of the catalog that the store wrote"),
  }),
  z.object({
    ok: z.literal(false),
    code: z.literal("PROBLEMS").describe("The changes do not fit the catalog or the data of the store"),
    problems: z.array(z.string()).describe("Each problem in words for a person"),
    rows: z
      .array(
        z.object({
          capability: z.enum(["values", "unique", "keys"]).describe("The kind of the broken rule"),
          table: z.string().describe("The id of the table or of the container"),
          row: z.string().describe("The id of the row or of the document"),
          column: z.string().optional().describe("The id of the column or of the field"),
          rule: z.string().optional().describe("The id of the broken rule"),
          problem: z.string().describe("The problem in words"),
        }),
      )
      .describe(`The rows and documents that break a new rule, ${CHANGE_ROWS} at most`),
  }),
  RefusedSchema,
]) as unknown as z.ZodType<StoreChangeOutput>;

const PLACE = {
  store: name("The id of a store of the host"),
  container: name("The id or the name of a container of documents"),
};
const LIMIT = z.number().int().min(1).max(PAGE_LIMIT).optional().describe(`The most documents of the answer. The default is ${PAGE_LIMIT}`);

/** The input schema of `datastore.document.search`. */
export const DocumentSearchInputSchema: z.ZodType<DocumentSearchInput> = z.strictObject({
  ...PLACE,
  text: z.string().describe("The words to find. A document with one of the words is in the answer"),
  limit: LIMIT,
});

/** The input schema of `datastore.document.span`. */
export const DocumentSpanInputSchema: z.ZodType<DocumentSpanInput> = z.strictObject({
  ...PLACE,
  from: z.number().optional().describe("The start of the span, in milliseconds since 1970"),
  to: z.number().optional().describe("The end of the span, in milliseconds since 1970. A document with this time is not in the span"),
  limit: LIMIT,
});

/** The input schema of `datastore.document.indexes`. */
export const DocumentPlaceSchema: z.ZodType<DocumentPlace> = z.strictObject(PLACE);

/** The output schema of `datastore.document.search` and `datastore.document.span`. */
export const DocumentListOutputSchema: z.ZodType<DocumentListOutput> = z.union([
  z.object({
    ok: z.literal(true),
    documents: z
      .array(
        z.object({
          id: z.string().describe("The id of the document"),
          value: z.record(z.string(), z.unknown()).describe("The fields of the document by their stored names"),
          version: z.string().describe("The version of the document. Each write gives a new one"),
        }),
      )
      .describe("The documents"),
  }),
  RefusedSchema,
]) as unknown as z.ZodType<DocumentListOutput>;

/** The output schema of `datastore.document.indexes`. */
export const DocumentIndexesOutputSchema: z.ZodType<DocumentIndexesOutput> = z.union([
  z.object({
    ok: z.literal(true),
    indexes: z
      .array(z.object({ id: z.string().describe("The id of the record of the key or of the index"), kind: z.enum(["key", "value", "text"]).describe("The kind of the index") }))
      .describe("The keys and the indexes that the store holds for the container"),
  }),
  RefusedSchema,
]) as unknown as z.ZodType<DocumentIndexesOutput>;

/** The input schema of `datastore.document.query`. */
export const DocumentQueryInputSchema: z.ZodType<DocumentQueryInput> = z.strictObject({
  ...PLACE,
  query: z.unknown().describe("A document-query/1 document: the steps of query/1, paths into nested fields such as doc.buyer.city, and the steps over lists in the part lists"),
});

/** The output schema of `datastore.document.query`. */
export const DocumentQueryOutputSchema: z.ZodType<DocumentQueryOutput> = z.union([
  z.object({
    ok: z.literal(true),
    columns: z.array(z.object({ name: z.string(), type: z.enum(QUERY_COLUMN_TYPES) })).describe("The columns of the result"),
    rows: z.array(z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()]))).describe("The rows of the result, by the names of the columns"),
  }),
  z.object({
    ok: z.literal(false),
    code: z.literal("PROBLEMS").describe("The query does not fit the container, or it needs more rows than the core reads"),
    problems: z.array(z.object({ path: z.string().describe("The JSON Pointer of the part in the query"), problem: z.string() })).describe("Each problem of the query"),
  }),
  RefusedSchema,
]) as unknown as z.ZodType<DocumentQueryOutput>;
