/**
 * The procedures over the definitions for a page: `datastore.catalog.part`, `datastore.catalog.tables`,
 * `datastore.document.toNames` and `datastore.document.toStored`. They are pure: the catalog and the document go in, and a value
 * comes out.
 */

import { createProcedure, pathToKey, PURE_EFFECTS, type AnyProcedure } from "@procedures/client";
import * as z from "zod";
import { readCatalog } from "../catalog/algebra.js";
import type { Catalog } from "../catalog/records.js";
import { CatalogSchema } from "../catalog/schema.js";
import { recordsIn } from "../catalog/shapes.js";
import { typeTables, type TypeTable } from "../frames/tables.js";
import { DATASTORE_ATTRIBUTES, observed, type CallReport } from "../telemetry.js";
import { namedDocument, storedDocument } from "./names.js";
import { readablePart } from "./part.js";

/** The input of `datastore.catalog.part`. */
export interface CatalogPartInput {
  readonly catalog: Catalog;
  readonly hidden: readonly string[];
}

/** A refused call: the reasons for a person. */
interface Problems {
  readonly ok: false;
  readonly problems: readonly { readonly problem: string; readonly path?: string | undefined }[];
}

/** The output of `datastore.catalog.part`. */
export type CatalogPartOutput = { readonly ok: true; readonly catalog: Catalog } | Problems;

/** The output of `datastore.catalog.tables`. */
export type CatalogTablesOutput = { readonly ok: true; readonly tables: readonly TypeTable[] } | Problems;

/** The input of `datastore.document.toNames` and `datastore.document.toStored`. */
export interface DocumentNamesInput extends CatalogPartInput {
  readonly container: string;
  readonly document: Readonly<Record<string, unknown>>;
  readonly current?: Readonly<Record<string, unknown>> | undefined;
}

/** The output of `datastore.document.toNames` and `datastore.document.toStored`. */
export type DocumentNamesOutput = { readonly ok: true; readonly document: Readonly<Record<string, unknown>> } | Problems;

const catalog = CatalogSchema.describe("The full catalog of the store");
const hidden = z.array(z.string()).default([]).describe("The ids of the containers and of the fields of the first level that the reader does not see");
const container = z.string().describe("The id of the container of the document");
const document = z.record(z.string(), z.unknown());
const problems = z.object({ ok: z.literal(false), problems: z.array(z.object({ problem: z.string().describe("The reason, for a person"), path: z.string().optional().describe("The path of a name with no field in the definition") })) });

const PartInputSchema = z.strictObject({ catalog, hidden }) as unknown as z.ZodType<CatalogPartInput>;
const PartOutputSchema = z.discriminatedUnion("ok", [z.object({ ok: z.literal(true), catalog: CatalogSchema.describe("The part that the reader sees") }), problems]) as unknown as z.ZodType<CatalogPartOutput>;
const TablesOutputSchema = z.discriminatedUnion("ok", [
  z.object({
    ok: z.literal(true),
    tables: z.array(z.object({ table: z.string().describe("The name of the table in a query"), title: z.string(), container: z.string().describe("The name of the container"), shape: z.string(), fields: z.array(z.object({ name: z.string(), type: z.string() })) })),
  }),
  problems,
]) as unknown as z.ZodType<CatalogTablesOutput>;
const ToNamesInputSchema = z.strictObject({ catalog, hidden, container, document: document.describe("The document with the stored names") }) as unknown as z.ZodType<DocumentNamesInput>;
const ToStoredInputSchema = z.strictObject({
  catalog,
  hidden,
  container,
  document: document.describe("The document with the names of today"),
  current: document.optional().describe("The document that the store has now. Its dropped and hidden values stay"),
}) as unknown as z.ZodType<DocumentNamesInput>;
const DocumentOutputSchema = z.discriminatedUnion("ok", [z.object({ ok: z.literal(true), document }), problems]) as unknown as z.ZodType<DocumentNamesOutput>;

/** This function gives the problems of a catalog that does not follow its rules, or nothing. */
function catalogProblems(one: Catalog): Problems | undefined {
  const read = readCatalog(one.workspace, one);
  return read.tag === "ok" ? undefined : { ok: false, problems: read.error.map(({ message }) => ({ problem: message })) };
}

const partOf = ({ catalog: whole, hidden: ids }: CatalogPartInput): Catalog => {
  const away = new Set(ids);
  return readablePart(whole, (holder, field) => !away.has((field ?? holder).id));
};

const catalogPart = (input: CatalogPartInput): CatalogPartOutput => catalogProblems(input.catalog) ?? { ok: true, catalog: partOf(input) };

const catalogTables = (input: CatalogPartInput): CatalogTablesOutput => catalogProblems(input.catalog) ?? { ok: true, tables: typeTables(partOf(input)) };

/** This function gives the refusal of a call for a container that the reader does not see, or nothing. */
function containerProblems(input: DocumentNamesInput, part: Catalog): Problems | undefined {
  return recordsIn(part, "containers").some(({ id }) => id === input.container) ? undefined : { ok: false, problems: [{ problem: "The catalog has no such container for this reader." }] };
}

function toNames(input: DocumentNamesInput): DocumentNamesOutput {
  const bad = catalogProblems(input.catalog);
  if (bad !== undefined) return bad;
  const part = partOf(input);
  return containerProblems(input, part) ?? { ok: true, document: namedDocument({ ...input, part }, input.document) as Readonly<Record<string, unknown>> };
}

function toStored(input: DocumentNamesInput): DocumentNamesOutput {
  const bad = catalogProblems(input.catalog);
  if (bad !== undefined) return bad;
  const part = partOf(input);
  const refused = containerProblems(input, part);
  if (refused !== undefined) return refused;
  const made = storedDocument({ ...input, part }, input.document, input.current);
  if (made.ok) return { ok: true, document: made.value as Readonly<Record<string, unknown>> };
  return { ok: false, problems: made.unknown.map((path) => ({ path, problem: `The definition has no field "${path}". Add the field to the definition first.` })) };
}

/** This function gives the report of a call. It has counts only: no name, no id and no value. */
const reportOf = (answer: CatalogPartOutput | CatalogTablesOutput | DocumentNamesOutput): CallReport => ({
  outcome: answer.ok ? "ok" : "problems",
  spanAttributes: {
    ...(!answer.ok && { [DATASTORE_ATTRIBUTES.problems]: answer.problems.length }),
    ...("catalog" in answer && { [DATASTORE_ATTRIBUTES.containers]: answer.catalog.tables.length + recordsIn(answer.catalog, "containers").length }),
  },
});

/** One procedure of the entry. */
interface DefineProcedure<I, O> {
  readonly path: readonly string[];
  readonly input: z.ZodType<I>;
  readonly output: z.ZodType<O>;
  readonly description: string;
  readonly run: (input: I) => O;
}

const procedureOf = <I, O extends CatalogPartOutput | CatalogTablesOutput | DocumentNamesOutput>({ path, input, output, description, run }: DefineProcedure<I, O>): AnyProcedure =>
  createProcedure()
    .path([...path])
    .input(input)
    .output(output)
    .meta({ description, tags: ["datastore", path[1]!, "define"], args: [], shorts: {}, output: "json", effects: PURE_EFFECTS })
    .handler(async (given: I) => observed(pathToKey([...path]), async () => run(given), reportOf))
    .build();

/** The procedures of the shapes and the define form. */
export const defineProcedures: readonly AnyProcedure[] = [
  procedureOf({
    path: ["datastore", "catalog", "part"],
    input: PartInputSchema,
    output: PartOutputSchema,
    description: "Give the part of a catalog that a reader sees. No record of the part names a hidden container or field, so a view or a key that reads one is not in it. The part follows the rules of a catalog",
    run: catalogPart,
  }),
  procedureOf({
    path: ["datastore", "catalog", "tables"],
    input: PartInputSchema,
    output: TablesOutputSchema,
    description: "Give the tables that a query reads from the containers of a catalog that are not tables, with the name and the type of each column. For example, an event log has one table for each type of its events, and a series is a table of its values",
    run: catalogTables,
  }),
  procedureOf({
    path: ["datastore", "document", "toNames"],
    input: ToNamesInputSchema,
    output: DocumentOutputSchema,
    description: "Give a stored document with the names of today. A dropped field and a hidden field are not in it. datastore.document.toStored gives the stored names again",
    run: toNames,
  }),
  procedureOf({
    path: ["datastore", "document", "toStored"],
    input: ToStoredInputSchema,
    output: DocumentOutputSchema,
    description: "Give a document of a person with the stored names of its fields, ready for a store. A dropped or hidden value of the current document stays. A name with no field gives a problem with its path",
    run: toStored,
  }),
];
