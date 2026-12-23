/** The changes of the type of a column with their cells: the values before the change, and the values after it. */

import { expect } from "vitest";
import type { Catalog, ColumnRecord } from "../src/catalog/records.js";
import type { DatastoreRow, StoreAdapter } from "../src/contract/index.js";

/** The stored name of the table of `typedCatalog`. */
export const THINGS = "s-things";

/** This function gives a catalog with one table and one column of a type. The other columns are texts. */
export const typedCatalog = (type: string, others: readonly string[] = []): Catalog => ({
  workspace: "types",
  tables: [{ id: "tbl-things0000", name: "things", title: "things", kind: "table", stored: THINGS }],
  columns: ["value", ...others].map((name, order): ColumnRecord => ({ id: `col-${name.padEnd(10, "0")}`, table: "tbl-things0000", name, stored: `s_${name}`, type: name === "value" ? type : "text", order })),
  links: [],
});

/** Each change: the type before, the type after, and the values that keep their meaning. */
export const TYPE_CHANGES: readonly (readonly [from: string, to: string, values: readonly unknown[]])[] = [
  ["text", "json", ["Ada's \"x\" \\ \u{1F33B}", "", "5"]],
  ["number", "json", [1.5, 0, -3]],
  ["yes-no", "json", [true, false]],
  ["json", "text", ["a \"b\"", "5"]],
  ["json", "number", [1.5, 0]],
  ["json", "yes-no", [true, false]],
  ["link", "text", ["https://example.com"]],
];

/** This function writes the values, changes the type, and compares the cells. The caller closes the adapter. */
export async function checkTypeChange(adapter: StoreAdapter, from: string, to: string, values: readonly unknown[]): Promise<void> {
  const rows = [...values.map((value, index): DatastoreRow => ({ id: `r${index}`, values: { s_value: value } })), { id: "empty", values: {} }];
  await adapter.write(rows.map((row) => ({ type: "set", collection: THINGS, id: row.id, row })));
  await adapter.reshape!({ before: typedCatalog(from), after: typedCatalog(to) });
  expect(await adapter.collection(THINGS).getAll()).toEqual(rows);
  // The new column takes a value of the new type.
  const next: DatastoreRow = { id: "r9", values: { s_value: values[0] } };
  await adapter.write([{ type: "set", collection: THINGS, id: "r9", row: next }]);
  expect(await adapter.collection(THINGS).get("r9")).toEqual(next);
}
