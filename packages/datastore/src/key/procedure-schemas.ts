/** The schemas of the procedures `datastore.key.*`. */

import * as z from "zod";
import { name } from "../catalog/schema.js";
import { PAGE_LIMIT, type KeySpaceEntry } from "../contract/key-space.js";
import { RefusedSchema, type DocumentPlace, type OpenStoreRefusal } from "../document/procedure-schemas.js";

/** The input of `datastore.key.scan`. The container has the shape `key`. */
export interface KeyScanInput extends DocumentPlace {
  /** The start of each key. */
  readonly prefix?: string | undefined;
  /** The page starts after this key. */
  readonly after?: string | undefined;
  readonly limit?: number | undefined;
}

/** The input of `datastore.key.set`. */
export interface KeySetInput extends DocumentPlace {
  readonly key: string;
  readonly value: unknown;
  /** The time in seconds after which the store has no such key. The default is the time limit of the container. */
  readonly seconds?: number | undefined;
  /** The version of the current value, or `null` for none. */
  readonly expectedVersion?: string | null | undefined;
}

/** The input of `datastore.key.add`. */
export interface KeyAddInput extends Pick<KeySetInput, "store" | "container" | "key" | "seconds"> {
  readonly by: number;
}

/** The output of `datastore.key.scan`. */
export type KeyScanOutput = { readonly ok: true; readonly entries: readonly KeySpaceEntry[] } | OpenStoreRefusal;

/** The output of `datastore.key.set`. */
export type KeySetOutput = { readonly ok: true } | OpenStoreRefusal;

/** The output of `datastore.key.add`. */
export type KeyAddOutput = { readonly ok: true; readonly sum: number } | OpenStoreRefusal;

const PLACE = {
  store: name("The id of a store of the host"),
  container: name("The id or the name of a container of the shape key"),
};
const KEY = z.string().min(1).describe("The key. It follows the pattern of the container");
const SECONDS = z.number().positive().optional().describe("The time in seconds after which the store has no such key. The default is the time limit of the container");

/** The input schema of `datastore.key.scan`. */
export const KeyScanInputSchema: z.ZodType<KeyScanInput> = z.strictObject({
  ...PLACE,
  prefix: z.string().optional().describe("The start of each key of the answer"),
  after: z.string().optional().describe("The page starts after this key"),
  limit: z.number().int().min(1).max(PAGE_LIMIT).optional().describe(`The most keys of the answer. The default is ${PAGE_LIMIT}`),
});

/** The input schema of `datastore.key.set`. */
export const KeySetInputSchema: z.ZodType<KeySetInput> = z.strictObject({
  ...PLACE,
  key: KEY,
  value: z.unknown().describe("The value. It has the type of the values of the container"),
  seconds: SECONDS,
  expectedVersion: z.string().nullable().optional().describe("The version of the current value, or null for none. The store refuses the write when a different version is there"),
});

/** The input schema of `datastore.key.add`. */
export const KeyAddInputSchema: z.ZodType<KeyAddInput> = z.strictObject({ ...PLACE, key: KEY, by: z.number().describe("The number to add. A key that is not there has the number 0"), seconds: SECONDS });

/** The output schema of `datastore.key.scan`. */
export const KeyScanOutputSchema: z.ZodType<KeyScanOutput> = z.union([
  z.object({
    ok: z.literal(true),
    entries: z
      .array(
        z.object({
          key: z.string().describe("The key"),
          value: z.unknown().describe("The value"),
          version: z.string().describe("The version of the value"),
          parts: z.record(z.string(), z.string()).describe("The text of each named group of the pattern of the keys"),
        }),
      )
      .describe("The keys with their values, in the order of the keys"),
  }),
  RefusedSchema,
]) as unknown as z.ZodType<KeyScanOutput>;

/** The output schema of `datastore.key.set`. */
export const KeySetOutputSchema: z.ZodType<KeySetOutput> = z.union([z.object({ ok: z.literal(true) }), RefusedSchema]) as unknown as z.ZodType<KeySetOutput>;

/** The output schema of `datastore.key.add`. */
export const KeyAddOutputSchema: z.ZodType<KeyAddOutput> = z.union([
  z.object({ ok: z.literal(true), sum: z.number().describe("The number of the key after the write") }),
  RefusedSchema,
]) as unknown as z.ZodType<KeyAddOutput>;
