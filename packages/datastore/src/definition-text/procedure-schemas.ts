/** The inputs and the outputs of the procedures `datastore.catalog.fromText` and `datastore.catalog.toText`. */

import * as z from "zod";
import type { SchemaChange } from "../catalog/change.js";
import type { Catalog } from "../catalog/records.js";
import { CatalogSchema, SchemaChangeSchema } from "../catalog/schema.js";
import { CAPABILITY_IDS, type CapabilityId } from "../contract/capabilities.js";
import { DEFINITION_LANGUAGES, MAX_DEFINITION_TEXT, type DefinitionLanguage } from "./languages.js";

/** The input of `datastore.catalog.toText`. */
export interface CatalogToTextInput {
  readonly language: DefinitionLanguage;
  readonly catalog: Catalog;
}

/** The input of `datastore.catalog.fromText`. */
export interface CatalogFromTextInput extends CatalogToTextInput {
  readonly text: string;
}

/** One problem of a text. A problem of the catalog has no place in the text. */
export interface CatalogTextProblem {
  readonly line?: number;
  readonly column?: number;
  readonly problem: string;
}

/** The output of `datastore.catalog.fromText`. */
export type CatalogFromTextOutput =
  | {
      readonly ok: true;
      readonly changes: readonly SchemaChange[];
      readonly words: readonly string[];
      readonly undo: readonly SchemaChange[];
      readonly needs: readonly CapabilityId[];
      readonly catalog: Catalog;
    }
  | { readonly ok: false; readonly problems: readonly CatalogTextProblem[] };

/** The output of `datastore.catalog.toText`. */
export type CatalogToTextOutput = { readonly ok: true; readonly text: string; readonly kept: readonly string[] } | { readonly ok: false; readonly problems: readonly CatalogTextProblem[] };

const language = z.enum(DEFINITION_LANGUAGES).describe("The language of the text: the GraphQL schema language, SQL definition statements or JSON Schema");
const problems = z.object({
  ok: z.literal(false),
  problems: z.array(z.object({ line: z.number().optional().describe("The line in the text, from 1. A problem of the catalog has no line"), column: z.number().optional().describe("The column in the line, from 1"), problem: z.string().describe("The reason, for a person") })),
});

/** The input schema of `datastore.catalog.toText`. */
export const CatalogToTextInputSchema: z.ZodType<CatalogToTextInput> = z.strictObject({ language, catalog: CatalogSchema.describe("The catalog that the text shows") });

/** The input schema of `datastore.catalog.fromText`. */
export const CatalogFromTextInputSchema: z.ZodType<CatalogFromTextInput> = z.strictObject({
  language,
  text: z.string().max(MAX_DEFINITION_TEXT).describe("A GraphQL or JSON Schema text has all tables, so a missing part is a drop. An SQL text has the statements of the change"),
  catalog: CatalogSchema.describe("The catalog before the change"),
});

/** The output schema of `datastore.catalog.toText`. */
export const CatalogToTextOutputSchema: z.ZodType<CatalogToTextOutput> = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), text: z.string(), kept: z.array(z.string()).describe("The names of the tables and columns that the text cannot show, for example a view or a formula. A change of the text does not change them") }),
  problems,
]) as unknown as z.ZodType<CatalogToTextOutput>;

/** The output schema of `datastore.catalog.fromText`. */
export const CatalogFromTextOutputSchema: z.ZodType<CatalogFromTextOutput> = z.discriminatedUnion("ok", [
  z.object({
    ok: z.literal(true),
    changes: z.array(SchemaChangeSchema).describe("The typed changes, in order. Give them to datastore.store.change to change a store"),
    words: z.array(z.string()).describe("The words of each change for a person"),
    undo: z.array(SchemaChangeSchema).describe("The changes that undo the list. They apply to the new catalog"),
    needs: z.array(z.enum(CAPABILITY_IDS as readonly [CapabilityId, ...CapabilityId[]])).describe("Each capability that the changes need, one time"),
    catalog: CatalogSchema.describe("The catalog after the changes"),
  }),
  problems,
]) as unknown as z.ZodType<CatalogFromTextOutput>;
