/**
 * The procedures of the mapping between documents and tables. They are pure: each one gets its catalog as input, and no one reads a store.
 *
 * - `datastore.document.map` gives the mapping of a container as data, with the records of its tables. With documents, it also gives their rows.
 * - `datastore.document.unmap` gives the documents of their rows again.
 */

import { createProcedure, pathToKey, PURE_EFFECTS, type AnyProcedure } from "@procedures/client";
import * as z from "zod";
import { checkCatalog } from "../catalog/check.js";
import type { Catalog } from "../catalog/records.js";
import { CatalogSchema, document, name } from "../catalog/schema.js";
import type { DocumentValue } from "../contract/documents.js";
import { DATASTORE_ATTRIBUTES, observed } from "../telemetry.js";
import { isJson } from "./check.js";
import { documentForms } from "./form.js";
import { documentMapping, MAPPING_CASES, MAPPING_CHOICES, MAPPING_FORMAT, mappingRecords, type DocumentMapping, type MappingCase, type MappingChoice, type MappingRecords } from "./mapping.js";
import { documentOfRows, mappedRowsProblem, rowsOfDocument, type AsideValue, type MappedRows } from "./table-rows.js";

/** The container of a mapping, and the choices of a person. */
export interface MappingPlace {
  readonly catalog: Catalog;
  /** The id of the container of documents. */
  readonly container: string;
  /** The choice of each field that a person wants to change, by the id of the field. */
  readonly choices?: Readonly<Record<string, MappingChoice>> | undefined;
}

/** The input of `datastore.document.map`. */
export interface DocumentMapInput extends MappingPlace {
  /** The documents whose rows the caller wants. */
  readonly documents?: readonly { readonly id: string; readonly value: DocumentValue }[] | undefined;
}

/** The input of `datastore.document.unmap`. */
export interface DocumentUnmapInput extends MappingPlace {
  /** The rows of each document, as `datastore.document.map` gives them. */
  readonly documents: readonly { readonly tables: readonly MappedRows[] }[];
}

/** One problem of a mapping or of the rows of a document. */
export interface MappingProblem {
  /** The JSON Pointer of the part in the input. */
  readonly path: string;
  readonly problem: string;
}

/** The answer of an input with a problem. */
export interface MappingRefusal {
  readonly ok: false;
  readonly problems: readonly MappingProblem[];
}

/** The rows of one document, and the values that no typed cell holds. */
export interface MappedDocument {
  readonly id: string;
  readonly tables: readonly MappedRows[];
  readonly aside: readonly AsideValue[];
}

/** The output of `datastore.document.map`. */
export type DocumentMapOutput =
  | {
      readonly ok: true;
      readonly mapping: DocumentMapping;
      /** The tables, columns, links and keys for the catalog of a store with tables. */
      readonly records: MappingRecords;
      /** The words of each case of the notes. */
      readonly cases: Readonly<Partial<Record<MappingCase, string>>>;
      readonly documents: readonly MappedDocument[];
    }
  | MappingRefusal;

/** The output of `datastore.document.unmap`. */
export type DocumentUnmapOutput = { readonly ok: true; readonly documents: readonly { readonly id: string; readonly value: DocumentValue }[] } | MappingRefusal;

const PLACE = {
  catalog: CatalogSchema.describe("The catalog with the container of documents and its fields"),
  container: name("The id of the container of documents"),
  choices: z
    .record(z.string(), z.enum(MAPPING_CHOICES))
    .optional()
    .describe("The choice of each field to change, by the id of the field. column gives one cell, columns gives one column for each field of an object, table gives a child table, and json gives one JSON cell"),
};
const VALUE = z.record(z.string(), z.json());
const PATH = z.array(z.string());
const ROWS = z
  .array(z.object({ table: z.string().describe("The id of the table"), rows: z.array(z.object({ id: z.string(), values: VALUE.describe("The cells by the stored names of the columns") })) }))
  .describe("The rows of the document, for each table of the mapping");

/** The input schema of `datastore.document.map`. */
export const DocumentMapInputSchema: z.ZodType<DocumentMapInput> = z.strictObject({
  ...PLACE,
  documents: z
    .array(z.strictObject({ id: name("The id of the document"), value: VALUE.describe("The fields of the document by their stored names") }))
    .optional()
    .describe("The documents whose rows the caller wants"),
}) as unknown as z.ZodType<DocumentMapInput>;

/** The input schema of `datastore.document.unmap`. */
export const DocumentUnmapInputSchema: z.ZodType<DocumentUnmapInput> = z.strictObject({
  ...PLACE,
  documents: z.array(z.object({ tables: ROWS })).describe("The rows of each document, as datastore.document.map gives them"),
}) as unknown as z.ZodType<DocumentUnmapInput>;

const RefusalSchema = z.object({
  ok: z.literal(false),
  problems: z.array(z.object({ path: z.string().describe("The JSON Pointer of the part in the input"), problem: z.string() })).describe("Each problem of the catalog, the choices or the rows"),
});

/** The output schema of `datastore.document.map`. */
export const DocumentMapOutputSchema: z.ZodType<DocumentMapOutput> = z.union([
  z.object({
    ok: z.literal(true),
    mapping: z
      .object({
        format: z.literal(MAPPING_FORMAT),
        container: z.string(),
        choices: z.record(z.string(), z.enum(MAPPING_CHOICES)).describe("The choice of each live field with a value"),
        tables: z
          .array(
            z.object({
              id: z.string(),
              name: z.string(),
              stored: z.string(),
              field: z.string().optional().describe("The id of the field of the list. The table of the documents has none"),
              parent: z.string().optional().describe("The id of the table whose items have the list"),
              path: PATH.describe("The stored names from the item of the parent to the list"),
              columns: z.array(z.object({ id: z.string(), name: z.string(), stored: z.string(), field: z.string(), path: PATH, type: z.enum(["text", "number", "yes-no", "json"]) })),
            }),
          )
          .describe("The table of the documents first, and then a table for each list"),
        keys: z.array(z.object({ id: z.string(), name: z.string(), columns: z.array(z.string()) })).describe("The keys that the table of the documents holds"),
        notes: z.array(z.object({ case: z.enum(Object.keys(MAPPING_CASES) as MappingCase[]), record: z.string().optional() })).describe("Each case that the tables do not hold as a typed cell"),
      })
      .describe("The mapping as data"),
    records: z
      .object({ tables: z.array(document("A table")), columns: z.array(document("A column")), links: z.array(document("A link")), keys: z.array(document("A key")) })
      .describe("The records of the tables, for the catalog of a store with tables"),
    cases: z.record(z.string(), z.string()).describe("The words of each case of the notes"),
    documents: z
      .array(
        z.object({
          id: z.string(),
          tables: ROWS,
          aside: z
            .array(z.object({ table: z.string(), row: z.string(), path: PATH, reason: z.enum(["empty", "type", "no-column"]) }))
            .describe("Each value that no typed cell holds. The cell of the rest of its row keeps it"),
        }),
      )
      .describe("The rows of each document of the input"),
  }),
  RefusalSchema,
]) as unknown as z.ZodType<DocumentMapOutput>;

/** The output schema of `datastore.document.unmap`. */
export const DocumentUnmapOutputSchema: z.ZodType<DocumentUnmapOutput> = z.union([
  z.object({ ok: z.literal(true), documents: z.array(z.object({ id: z.string(), value: VALUE })).describe("The documents, in the order of the input") }),
  RefusalSchema,
]) as unknown as z.ZodType<DocumentUnmapOutput>;

/** This function gives the mapping of an input, or the problems of its catalog, its container and its choices. */
function mappingOf({ catalog, container, choices }: MappingPlace): { readonly ok: true; readonly mapping: DocumentMapping } | MappingRefusal {
  const { ok, problems } = checkCatalog(catalog);
  if (!ok) return { ok, problems: problems.map(({ pointer, message }) => ({ path: `/catalog${pointer}`, problem: message })) };
  const answer = documentMapping(catalog, container, choices);
  if (answer.ok) return answer;
  const path = documentForms(catalog).has(container) ? "/choices" : "/container";
  return { ok: false, problems: answer.problems.map((problem) => ({ path, problem })) };
}

/** This function gives the mapping of a container, and the rows of the documents of the input. */
function mapDocuments(input: DocumentMapInput): DocumentMapOutput {
  const answer = mappingOf(input);
  if (!answer.ok) return answer;
  const { mapping } = answer;
  const documents = input.documents ?? [];
  const problems = documents.flatMap(({ value }, index): MappingProblem[] => (isJson(value) ? [] : [{ path: `/documents/${index}/value`, problem: "The document has a half of a character, or a name with the sign NUL. No store keeps it" }]));
  if (problems.length > 0) return { ok: false, problems };
  return {
    ok: true,
    mapping,
    records: mappingRecords(mapping),
    cases: Object.fromEntries(mapping.notes.map((note) => [note.case, MAPPING_CASES[note.case]])),
    documents: documents.map(({ id, value }) => ({ id, ...rowsOfDocument(mapping, id, value) })),
  };
}

/** This function gives the documents of their rows, or the problem of each group of rows that is not one document. */
function unmapDocuments(input: DocumentUnmapInput): DocumentUnmapOutput {
  const answer = mappingOf(input);
  if (!answer.ok) return answer;
  const { mapping } = answer;
  const root = mapping.tables[0]!.id;
  const problems: MappingProblem[] = [];
  const documents = input.documents.flatMap(({ tables }, index) => {
    const wrong = (problem: string): [] => (problems.push({ path: `/documents/${index}`, problem }), []);
    try {
      const value = documentOfRows(mapping, tables);
      return value === undefined ? wrong("The table of the documents has no row for this document") : [{ id: tables.find(({ table }) => table === root)!.rows[0]!.id, value }];
    } catch (error) {
      return wrong(mappedRowsProblem(error));
    }
  });
  return problems.length > 0 ? { ok: false, problems } : { ok: true, documents };
}

/** This function makes one pure procedure of a mapping. Its span has counts only. */
const pure = <I extends MappingPlace, O extends DocumentMapOutput | DocumentUnmapOutput>(path: string[], input: z.ZodType<I>, output: z.ZodType<O>, args: string[], description: string, run: (input: I) => O): AnyProcedure =>
  createProcedure()
    .path(path)
    .input(input)
    .output(output)
    .meta({ description, tags: ["datastore", "document", "table", "mapping"], args: ["catalog", "container", ...args], shorts: {}, output: "json", effects: PURE_EFFECTS })
    .handler(async (own: I) =>
      observed(
        pathToKey(path),
        () => run(own),
        (answer: DocumentMapOutput | DocumentUnmapOutput) =>
          answer.ok
            ? { outcome: "ok", spanAttributes: { [DATASTORE_ATTRIBUTES.documents]: answer.documents.length, ...("mapping" in answer && { [DATASTORE_ATTRIBUTES.tables]: answer.mapping.tables.length }) } }
            : { outcome: "problems", spanAttributes: { [DATASTORE_ATTRIBUTES.problems]: answer.problems.length } },
      ),
    )
    .build();

/** The procedures of the mapping between documents and tables. */
export const mappingProcedures: readonly AnyProcedure[] = [
  /* @__PURE__ */ pure<DocumentMapInput, DocumentMapOutput>(
    ["datastore", "document", "map"],
    DocumentMapInputSchema,
    DocumentMapOutputSchema,
    [],
    "Give the mapping of a container of documents to tables: a list becomes a child table with its order, or a JSON column. The answer has the records of the tables, each case that the tables do not hold, and the rows of the documents of the input. It writes nothing",
    mapDocuments,
  ),
  /* @__PURE__ */ pure<DocumentUnmapInput, DocumentUnmapOutput>(
    ["datastore", "document", "unmap"],
    DocumentUnmapInputSchema,
    DocumentUnmapOutputSchema,
    ["documents"],
    "Give the documents of their rows again. It is the inverse of datastore.document.map. Rows that are not the rows of one version of a document are a problem",
    unmapDocuments,
  ),
];
