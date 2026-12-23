/**
 * The named parts of a key. A named group of the key pattern is one part, for example `user` in `^cart:(?<user>[^:]+)$`.
 * A query reads a container of keys as a table: `_id` is the key, `value` is its value, and each part is a text column.
 */

import type { ColumnRecord } from "../catalog/records.js";
import type { ContainerRecord } from "../catalog/shapes.js";

/** The name of the column of the value. A part with this name has no column. */
export const VALUE_COLUMN = "value";

/** The type of the column of the value, for each type of a JSON Schema that a query reads. */
const COLUMN_TYPES: Readonly<Record<string, string>> = { number: "number", integer: "number", string: "text", boolean: "yes-no" };

/** This function gives the names of the parts of a key pattern, in their order. */
export function partNames(pattern: string | undefined): readonly string[] {
  // The empty second branch accepts the empty text, so the result has the name of each group and no text.
  return Object.keys((pattern === undefined ? null : new RegExp(`${pattern}|`, "u").exec(""))?.groups ?? {});
}

/** This function gives the parts of a key. A key that does not follow the pattern has no part. */
export function keyParts(pattern: string | undefined, key: string): Readonly<Record<string, string>> {
  const groups = (pattern === undefined ? null : new RegExp(pattern, "u").exec(key))?.groups ?? {};
  return Object.fromEntries(Object.entries(groups).filter((part): part is [string, string] => part[1] !== undefined));
}

/** This function gives the columns of a container of keys for a query. No store has them. */
export function keyColumns({ id: table, keyPattern, valueType }: ContainerRecord): readonly ColumnRecord[] {
  const type = (valueType as { readonly type?: unknown } | undefined)?.type;
  const columns = [[VALUE_COLUMN, (typeof type === "string" ? COLUMN_TYPES[type] : undefined) ?? "json"], ...partNames(keyPattern).flatMap((name) => (name === VALUE_COLUMN ? [] : [[name, "text"]]))];
  return columns.map(([name, kind], order) => ({ id: `${table}.${name!}`, table, name: name!, stored: name!, type: kind!, order }));
}
