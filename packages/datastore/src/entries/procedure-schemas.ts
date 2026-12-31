/** The schemas of the procedures `datastore.entries.*`. */

import * as z from "zod";
import { name } from "../catalog/schema.js";
import { WRITE_MANY_LIMIT } from "../data/schemas.js";
import { RefusedSchema, type DocumentPlace, type OpenStoreRefusal } from "../document/procedure-schemas.js";
import type { DeletedEntry, EntryRefusalCode, SavedEntry } from "./index.js";

/** The codes that only a refused save or delete of entries has. `NO_RIGHT` is a code of each open store. */
const ENTRY_CODES = ["CONFLICT", "BAD_ENTRY", "NO_RIGHT"] as const satisfies readonly EntryRefusalCode[];

/** The answer of a refused save or delete. The words tell what changed: a stop in the middle keeps the entries before it. */
export interface EntriesRefusal {
  readonly ok: false;
  readonly code: EntryRefusalCode;
  readonly message: string;
  /** The field that the caller cannot write, for `NO_RIGHT`. A field that the caller does not see is not here. */
  readonly field?: { readonly id: string; readonly name: string };
}

/** The input of `datastore.entries.save`. The container has the shape `document`, `key` or `file`. */
export interface EntriesSaveInput extends DocumentPlace {
  readonly entries: readonly SavedEntry[];
}

/** The output of `datastore.entries.save`: the ids in the order of the call, or the reason of a refusal. */
export type EntriesSaveOutput = { readonly ok: true; readonly ids: readonly string[] } | EntriesRefusal | OpenStoreRefusal;

/** The input of `datastore.entries.delete`. */
export interface EntriesDeleteInput extends DocumentPlace {
  readonly entries: readonly DeletedEntry[];
}

/** The output of `datastore.entries.delete`: the count of the deleted entries, or the reason of a refusal. */
export type EntriesDeleteOutput = { readonly ok: true; readonly count: number } | EntriesRefusal | OpenStoreRefusal;

const PLACE = {
  store: name("The id of a store of the host"),
  container: name("The id or the name of a container of the shape document, key or file"),
};
const ID = z.string().min(1);
const VERSION = z.union([z.string(), z.number()]);

/** The input schema of `datastore.entries.save`. An absent `value` stays absent, because a save with no value changes only the time limit. */
export const EntriesSaveInputSchema: z.ZodType<EntriesSaveInput> = z.strictObject({
  ...PLACE,
  entries: z
    .array(
      z.strictObject({
        id: ID.optional().describe("The id of the entry. A new document can have none, and then it gets a random id"),
        version: VERSION.optional().describe("The version of the read of the caller. An entry with no version is new"),
        value: z.unknown().optional().describe("The value of a document or of a key. A document has the names of its fields as a person sees them"),
        data: z.string().optional().describe("The bytes of a file in base64"),
        type: z.string().optional().describe("The media type of a file. With no type, a save keeps the current one"),
        size: z.number().optional().describe("The count of the bytes of a file. The procedure compares it with the data"),
        seconds: z.number().nullable().optional().describe("The time limit in seconds, or null for the limit of the container. A change of it needs the right to write each field"),
      }),
    )
    .max(WRITE_MANY_LIMIT)
    .describe(`The entries, in the order of their writes: ${WRITE_MANY_LIMIT} at most. The procedure examines each one before the first write`),
}) as unknown as z.ZodType<EntriesSaveInput>;

/** The input schema of `datastore.entries.delete`. */
export const EntriesDeleteInputSchema: z.ZodType<EntriesDeleteInput> = z.strictObject({
  ...PLACE,
  entries: z
    .array(z.strictObject({ id: ID.describe("The id of the entry"), version: VERSION.describe("The version of the read of the caller") }))
    .max(WRITE_MANY_LIMIT)
    .describe(`The entries with their versions: ${WRITE_MANY_LIMIT} at most. The procedure examines each one before the first delete`),
});

/** The schema of a refused save or delete, without the codes of an open store. */
const EntriesRefusedSchema = z.object({
  ok: z.literal(false),
  code: z.enum(ENTRY_CODES).describe("The reason. CONFLICT tells that an entry has a newer version, and BAD_ENTRY that an entry breaks a rule"),
  message: z.string().describe("The words of the reason for a person. They tell what changed"),
  field: z.object({ id: z.string().describe("The id of the field"), name: z.string().describe("The name of the field") }).optional().describe("The field that the caller cannot write"),
});

/** The output schema of `datastore.entries.save`. */
export const EntriesSaveOutputSchema: z.ZodType<EntriesSaveOutput> = z.union([
  z.object({ ok: z.literal(true), ids: z.array(z.string()).describe("The ids of the entries, in the order of the call") }),
  EntriesRefusedSchema,
  RefusedSchema,
]) as unknown as z.ZodType<EntriesSaveOutput>;

/** The output schema of `datastore.entries.delete`. */
export const EntriesDeleteOutputSchema: z.ZodType<EntriesDeleteOutput> = z.union([
  z.object({ ok: z.literal(true), count: z.number().int().describe("The count of the deleted entries") }),
  EntriesRefusedSchema,
  RefusedSchema,
]) as unknown as z.ZodType<EntriesDeleteOutput>;
