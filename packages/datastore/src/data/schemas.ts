/** The schemas of the procedures `datastore.data.*`. A file has its bytes as canonical base64 text, because JSON has no bytes. */

import * as z from "zod";
import { CAPABILITY_IDS, type CapabilityId } from "../contract/capabilities.js";
import { PAGE_LIMIT, type ExpectedOptions, type PageOptions } from "../contract/key-space.js";
import { TRANSACTION_LEVELS, type DataRecord, type DataWrite, type TransactionLevel } from "../contract/operations.js";

/** The place of the records of a container of any shape. */
export interface DataPlace {
  /** The id of the store. */
  readonly store: string;
  /** The id or the name of the container. */
  readonly container: string;
}

/** The input of `datastore.data.get`. */
export interface DataGetInput extends DataPlace {
  /** The id of a row or a document, a key, or the name of a file. */
  readonly id: string;
}
/** The input of `datastore.data.list`. */
export interface DataListInput extends DataPlace, PageOptions {}
/** The input of `datastore.data.write`. The value of a file is `{ type, base64 }`. */
export interface DataWriteInput extends DataGetInput, ExpectedOptions {
  readonly value: unknown;
}
/** The input of `datastore.data.patch`. */
export interface DataPatchInput extends DataGetInput {
  readonly fields: Readonly<Record<string, unknown>>;
}
/** The input of `datastore.data.delete`. */
export interface DataDeleteInput extends DataGetInput, ExpectedOptions {}
/** The input of `datastore.data.stream`. `limit` is the most records of one page of the stream. */
export type DataStreamInput = DataListInput;
/** The input of `datastore.data.writeMany`. */
export interface DataWriteManyInput extends DataPlace {
  /** The records in the order of their writes. The value of a file is `{ type, base64 }`. */
  readonly records: readonly { readonly id: string; readonly value: unknown }[];
}
/** The input of `datastore.data.transact`. */
export interface DataTransactInput {
  readonly store: string;
  readonly level: TransactionLevel;
  readonly writes: readonly DataWrite[];
}

/** The codes of a refused call of `datastore.data.*`. The codes after `TOO_LARGE` are the codes of `DatastoreRefusal`. */
export const DATA_CODES = ["NOT_FOUND", "BAD_LEVEL", "VERSION_CONFLICT", "TOO_LARGE", "NO_TABLE", "NO_CAPABILITY", "TOO_MANY_ROWS", "BAD_ROWS", "READ_ONLY"] as const;

/** The most records of one call of `datastore.data.writeMany`. */
export const WRITE_MANY_LIMIT = 10_000;

/** The answer of a refused call. The call changed nothing, but `datastore.data.writeMany` keeps the records before the refused one. */
export interface DataRefusal {
  readonly ok: false;
  readonly code: (typeof DATA_CODES)[number];
  readonly message: string;
  /** The capability that the store does not have, for `NO_CAPABILITY`. */
  readonly capability?: CapabilityId;
}

/** The output of `datastore.data.get` and `datastore.data.patch`. An answer with no `record` tells that the record is not there. */
export type DataRecordOutput = { readonly ok: true; readonly record?: DataRecord } | DataRefusal;
/** The output of `datastore.data.list`, and one page of `datastore.data.stream`. */
export type DataListOutput = { readonly ok: true; readonly records: readonly DataRecord[] } | DataRefusal;
/** The output of `datastore.data.writeMany`: the count of the written records. After a refusal, the records of the count stay in the store. */
export type DataWriteManyOutput = ({ readonly ok: true } | DataRefusal) & { readonly count: number };
/** The output of `datastore.data.write`, `datastore.data.delete` and `datastore.data.transact`: for each write, `true` when it changed the store. */
export type DataWriteOutput = { readonly ok: true; readonly changed: readonly boolean[] } | DataRefusal;

const text = (words: string): z.ZodString => z.string().min(1).describe(words);
const PLACE = { store: text("The id of the store"), container: text("The id or the name of a table, or of a container of keys, documents or files") };
const RECORD = { ...PLACE, id: text("The id of a row or a document, a key, or the name of a file") };
const VALUE = z.unknown().refine((value) => value !== undefined, "The value is not there").describe("The cells of a row, the value of a key, the fields of a document, or the type and the bytes of a file: { type, base64 }");
const FIELDS = z.record(z.string(), z.unknown()).describe("The fields that change: cells of a row, fields of a value or a document, or type or base64 of a file");
const EXPECTED = z.string().nullable().optional().describe("The version that the record must have. The value null is for a record that is not there");

/** The input schema of `datastore.data.get`. */
export const DataGetInputSchema: z.ZodType<DataGetInput> = z.strictObject(RECORD);
/** The input schema of `datastore.data.list`. */
export const DataListInputSchema: z.ZodType<DataListInput> = z.strictObject({
  ...PLACE,
  prefix: z.string().optional().describe("The start of each id"),
  after: z.string().optional().describe("The list starts after this id. Give the last id of a page to get the next page"),
  limit: z.number().int().min(1).max(PAGE_LIMIT).optional().describe(`The most records of the page. The default is ${PAGE_LIMIT}`),
});
/** The input schema of `datastore.data.stream`. */
export const DataStreamInputSchema: z.ZodType<DataStreamInput> = DataListInputSchema;
/** The input schema of `datastore.data.writeMany`. */
export const DataWriteManyInputSchema: z.ZodType<DataWriteManyInput> = z.strictObject({
  ...PLACE,
  records: z.array(z.strictObject({ id: RECORD.id, value: VALUE })).min(1).max(WRITE_MANY_LIMIT).describe(`The records, in the order of their writes: ${WRITE_MANY_LIMIT} at most`),
}) as unknown as z.ZodType<DataWriteManyInput>;
/** The input schema of `datastore.data.write`. */
export const DataWriteInputSchema: z.ZodType<DataWriteInput> = z.strictObject({ ...RECORD, value: VALUE, expectedVersion: EXPECTED }) as unknown as z.ZodType<DataWriteInput>;
/** The input schema of `datastore.data.patch`. */
export const DataPatchInputSchema: z.ZodType<DataPatchInput> = z.strictObject({ ...RECORD, fields: FIELDS });
/** The input schema of `datastore.data.delete`. */
export const DataDeleteInputSchema: z.ZodType<DataDeleteInput> = z.strictObject({ ...RECORD, expectedVersion: EXPECTED });

const WRITE = { container: PLACE.container, id: RECORD.id, expectedVersion: EXPECTED };
/** The input schema of `datastore.data.transact`. */
export const DataTransactInputSchema: z.ZodType<DataTransactInput> = z.strictObject({
  store: PLACE.store,
  level: z.enum(TRANSACTION_LEVELS).describe("The level of the transaction. A store that does not have it refuses the call before the first write"),
  writes: z
    .array(
      z.discriminatedUnion("type", [
        z.strictObject({ type: z.literal("set"), ...WRITE, value: VALUE }),
        z.strictObject({ type: z.literal("patch"), ...WRITE, fields: FIELDS }),
        z.strictObject({ type: z.literal("delete"), ...WRITE }),
      ]),
    )
    .min(1)
    .describe("The writes, in order. The store does all of them or none"),
}) as unknown as z.ZodType<DataTransactInput>;

const RECORD_OUT = z.object({ id: z.string(), value: z.unknown().describe("The cells of a row, the value of a key, the bytes of a file as { type, base64 }, or in a list the metadata of a file"), version: z.string().optional() });
const REFUSED = z.object({
  ok: z.literal(false),
  code: z.enum(DATA_CODES).describe("The reason. NOT_FOUND tells that the host gives no such container to this caller"),
  message: z.string(),
  capability: z.enum(CAPABILITY_IDS as readonly [CapabilityId, ...CapabilityId[]]).optional().describe("The capability that the store does not have"),
});

/** The output schema of `datastore.data.get` and `datastore.data.patch`. */
export const DataRecordOutputSchema: z.ZodType<DataRecordOutput> = z.discriminatedUnion("ok", [z.object({ ok: z.literal(true), record: RECORD_OUT.optional().describe("The record. It is not there when the container does not have the id") }), REFUSED]) as unknown as z.ZodType<DataRecordOutput>;
/** The output schema of `datastore.data.list`, and of each page of `datastore.data.stream`. */
export const DataListOutputSchema: z.ZodType<DataListOutput> = z.discriminatedUnion("ok", [z.object({ ok: z.literal(true), records: z.array(RECORD_OUT).describe("The records, in the order of their ids") }), REFUSED]) as unknown as z.ZodType<DataListOutput>;
const COUNT = { count: z.number().int().min(0).describe("The count of the written records. After a refusal, these records stay in the store") };
/** The output schema of `datastore.data.writeMany`. */
export const DataWriteManyOutputSchema: z.ZodType<DataWriteManyOutput> = z.discriminatedUnion("ok", [z.object({ ok: z.literal(true), ...COUNT }), REFUSED.extend(COUNT)]) as unknown as z.ZodType<DataWriteManyOutput>;
/** The output schema of `datastore.data.write`, `datastore.data.delete` and `datastore.data.transact`. */
export const DataWriteOutputSchema: z.ZodType<DataWriteOutput> = z.discriminatedUnion("ok", [z.object({ ok: z.literal(true), changed: z.array(z.boolean()).describe("For each write, true when it changed the store") }), REFUSED]) as unknown as z.ZodType<DataWriteOutput>;
