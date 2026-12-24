/** The schemas of `datastore.feature.list` and of the procedures `datastore.native.*`. */

import * as z from "zod";
import { name } from "../catalog/schema.js";
import { SHAPE_RECORD_SCHEMAS } from "../catalog/shape-schema.js";
import type { FeatureRecord } from "../catalog/shapes.js";
import { NATIVE_ROWS, NATIVE_ROWS_LIMIT, type NativeRow, type NativeValue } from "../contract/native.js";
import { RefusedSchema, type OpenStoreRefusal } from "../document/procedure-schemas.js";

/** The input of `datastore.feature.list`. */
export interface FeatureListInput {
  /** The id of a store of the host. */
  readonly store: string;
}

/** The output of `datastore.feature.list`: the records of the features, or the reason of a refusal. */
export type FeatureListOutput = { readonly ok: true; readonly features: readonly FeatureRecord[] } | OpenStoreRefusal;

/** The input of `datastore.native.read`. */
export interface NativeReadInput extends FeatureListInput {
  /** The text in the language of the store. */
  readonly text: string;
  /** The values of the marks of the text, in their order. */
  readonly values?: readonly NativeValue[] | undefined;
  readonly limit?: number | undefined;
}

/** The input of `datastore.native.write`. */
export interface NativeWriteInput extends NativeReadInput {
  /** The confirm text of the first call. With no such text, the call changes nothing. */
  readonly confirm?: string | undefined;
}

/** The answer for a text that the store cannot do, for example a text with a wrong word. */
export interface StoreErrorAnswer {
  readonly ok: false;
  readonly code: "STORE_ERROR";
  readonly message: string;
}

/** The output of `datastore.native.read`: the rows, the error of the store, or the reason of a refusal. */
export type NativeReadOutput = { readonly ok: true; readonly rows: readonly NativeRow[]; readonly more: boolean } | StoreErrorAnswer | OpenStoreRefusal;

/** The output of `datastore.native.write`: the text to confirm, the result, the error of the store, or the reason of a refusal. */
export type NativeWriteOutput =
  | { readonly ok: true; readonly done: false; readonly confirm: string }
  | { readonly ok: true; readonly done: true; readonly rows: readonly NativeRow[]; readonly more: boolean; readonly changes: number }
  | StoreErrorAnswer
  | OpenStoreRefusal;

const store = name("The id of a store of the host");
const OK = z.literal(true);
const ROWS = {
  rows: z.array(z.record(z.string(), z.unknown())).describe("The rows of the answer, by the names of the columns"),
  more: z.boolean().describe("True: the text has more rows than the limit"),
};
const CALL = {
  store,
  text: z.string().min(1).max(100_000).describe("The text in the language of the store, for example SQL"),
  values: z.array(z.union([z.string(), z.number(), z.boolean(), z.null()])).max(1000).optional().describe("The values of the marks of the text, in their order"),
  limit: z.number().int().min(1).max(NATIVE_ROWS_LIMIT).optional().describe(`The most rows of the answer. The default is ${NATIVE_ROWS}`),
};
const StoreErrorSchema = z.object({
  ok: z.literal(false),
  code: z.literal("STORE_ERROR").describe("The store cannot do the text"),
  message: z.string().describe("The words of the store"),
});

/** The input schema of `datastore.feature.list`. */
export const FeatureListInputSchema: z.ZodType<FeatureListInput> = z.strictObject({ store });

/** The output schema of `datastore.feature.list`. */
export const FeatureListOutputSchema: z.ZodType<FeatureListOutput> = z.union([z.object({ ok: OK, features: z.array(SHAPE_RECORD_SCHEMAS.features).describe("The features of the store, for example its views, checks and triggers") }), RefusedSchema]) as unknown as z.ZodType<FeatureListOutput>;

/** The input schema of `datastore.native.read`. */
export const NativeReadInputSchema: z.ZodType<NativeReadInput> = z.strictObject(CALL);

/** The output schema of `datastore.native.read`. */
export const NativeReadOutputSchema: z.ZodType<NativeReadOutput> = z.union([z.object({ ok: OK, ...ROWS }), StoreErrorSchema, RefusedSchema]) as unknown as z.ZodType<NativeReadOutput>;

/** The input schema of `datastore.native.write`. */
export const NativeWriteInputSchema: z.ZodType<NativeWriteInput> = z.strictObject({ ...CALL, confirm: z.string().optional().describe("The confirm text of the first call. Without it, the call changes nothing and gives the confirm text") });

/** The output schema of `datastore.native.write`. */
export const NativeWriteOutputSchema: z.ZodType<NativeWriteOutput> = z.union([
  z.object({ ok: OK, done: z.literal(false).describe("The call changed nothing"), confirm: z.string().describe("The confirm text for the second call") }),
  z.object({ ok: OK, done: z.literal(true).describe("The store did the text"), ...ROWS, changes: z.number().int().describe("The count of the rows that the text wrote") }),
  StoreErrorSchema,
  RefusedSchema,
]) as unknown as z.ZodType<NativeWriteOutput>;
