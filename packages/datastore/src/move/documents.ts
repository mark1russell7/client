/**
 * The schema documents: the older form of the schema of a table, with one document for each table. The name of a column
 * is its identity there, and a `ref` field has the name of its target table.
 *
 * The schemas of this file are the list of the fields that have a place in the catalog. They are strict, so a field that
 * is not in the list stops the move.
 */

import * as z from "zod";
import { DELETE_RULES, FORMULA_TYPE, REF_TYPE, type DeleteRule, type Stamp } from "../catalog/records.js";

/** The value of the field `kind` of each schema document. */
export const SCHEMA_DOCUMENT_KIND = "table-schema";

/** One column in a schema document. */
export interface SchemaField {
  readonly name: string;
  readonly type: string;
  readonly required?: boolean;
  /** For a `ref` field: the name of the table that it points to. No other field has it. */
  readonly table?: string;
  /** For a `ref` field: the delete rule. No other field has it. */
  readonly onDelete?: DeleteRule;
  /** For a formula: the type of its result. No other field has it. */
  readonly result?: string;
  /** For a formula: its program, with the names of the columns. No other field has it. */
  readonly program?: Readonly<Record<string, unknown>>;
}

/** The schema of one table as one document. */
export interface SchemaDocument {
  readonly kind: typeof SCHEMA_DOCUMENT_KIND;
  /** The name of the table, and of its collection in the store. */
  readonly table: string;
  readonly title: string;
  /** The id of the workspace of the table. */
  readonly workspace: string;
  readonly fields: readonly SchemaField[];
  /** The person who made the table. */
  readonly by: string;
  /** The time when the person made the table, as an ISO 8601 text. */
  readonly at: string;
  /** The last change of the schema. */
  readonly changed?: Stamp;
}

const name = z.string().min(1);

/** The fields that each column has. */
const COLUMN = { name, type: name, required: z.boolean().optional() };

/** The forms of a column: a `ref` field, a formula, and each other field. */
const COLUMN_FORMS = {
  [REF_TYPE]: z.strictObject({ ...COLUMN, table: name, onDelete: z.enum(DELETE_RULES) }),
  [FORMULA_TYPE]: z.strictObject({ ...COLUMN, result: z.string(), program: z.record(z.string(), z.unknown()) }),
  other: z.strictObject(COLUMN),
} as const;

/** The form of a document. `columnFormOf` gives the form of each column. */
const DOCUMENT_FORM = z.strictObject({
  kind: z.literal(SCHEMA_DOCUMENT_KIND),
  table: name,
  title: z.string(),
  workspace: z.string(),
  fields: z.array(z.unknown()),
  by: z.string(),
  at: z.string(),
  changed: z.strictObject({ by: z.string(), at: z.string() }).optional(),
});

/** This function gives the form of a column from its type. */
function columnFormOf(column: unknown): z.ZodType {
  const type = (column as { readonly type?: unknown } | null | undefined)?.type;
  return type === REF_TYPE || type === FORMULA_TYPE ? COLUMN_FORMS[type] : COLUMN_FORMS.other;
}

/** This function gives the problems of the form of one document: each unknown field, and each missing or wrong value. */
export function documentIssues(document: unknown): z.core.$ZodIssue[] {
  const issues: z.core.$ZodIssue[] = [...(DOCUMENT_FORM.safeParse(document).error?.issues ?? [])];
  const fields = (document as { readonly fields?: unknown } | null | undefined)?.fields;
  for (const [index, column] of (Array.isArray(fields) ? fields : []).entries()) {
    for (const issue of columnFormOf(column).safeParse(column).error?.issues ?? []) issues.push({ ...issue, path: ["fields", index, ...issue.path] });
  }
  return issues;
}

/** The output schema of a list of schema documents. The function `schemasOfCatalog` makes the documents, so this schema is not strict about a column. */
export const SchemaDocumentsSchema: z.ZodType<readonly SchemaDocument[]> = z.array(
  DOCUMENT_FORM.extend({
    fields: z.array(z.union([COLUMN_FORMS[REF_TYPE], COLUMN_FORMS[FORMULA_TYPE], COLUMN_FORMS.other])),
  }),
) as unknown as z.ZodType<readonly SchemaDocument[]>;
