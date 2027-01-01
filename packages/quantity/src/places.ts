/**
 * The limit of each count of decimal places. The library makes a power of ten with this many digits, so a large count costs
 * time. A procedure takes its input from other processes, so its schema refuses such a count before the function starts.
 *
 * The manifest comes from the types of the library, and a type `number` has no limit. This file gives a copy of the manifest
 * with the limit.
 */

import type { ExportsJsonSchema, ExportsManifest } from "@procedures/compiler";

/** The most decimal places of an amount. It is the limit of `Intl.NumberFormat` too. */
export const MAX_PLACES = 100;

/**
 * The fields that are a count of places, each with its smallest count. A negative count of `decimals` rounds to tens or
 * hundreds, so -2 rounds 1234 to 1200. The library has no such meaning for `digits`.
 */
const LEAST: Readonly<Record<string, number>> = { decimals: -MAX_PLACES, digits: 0 };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** This function gives the copy of the properties of an object, where each count of places has its limit. */
const limitedFields = (fields: Record<string, unknown>): Record<string, unknown> =>
  Object.fromEntries(
    Object.entries(fields).map(([name, field]) => {
      const least = Object.hasOwn(LEAST, name) ? LEAST[name] : undefined;
      if (least === undefined || !isRecord(field) || field["type"] !== "number") return [name, limited(field)];
      return [name, { ...field, type: "integer", minimum: least, maximum: MAX_PLACES }];
    }),
  );

/** This function gives the copy of a schema, and of each schema in it, where each count of places has its limit. */
const limited = (schema: unknown): unknown => {
  if (Array.isArray(schema)) return schema.map(limited);
  if (!isRecord(schema)) return schema;
  return Object.fromEntries(Object.entries(schema).map(([key, value]) => [key, key === "properties" && isRecord(value) ? limitedFields(value) : limited(value)]));
};

/** This function gives the manifest where each field `decimals` or `digits` takes whole numbers only, and 100 at most. */
export function withPlacesLimit(manifest: ExportsManifest): ExportsManifest {
  return {
    ...manifest,
    $defs: limited(manifest.$defs) as Readonly<Record<string, ExportsJsonSchema>>,
    procedures: manifest.procedures.map((procedure) => ({ ...procedure, input: limited(procedure.input) as ExportsJsonSchema })),
  };
}
