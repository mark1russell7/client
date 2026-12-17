/**
 * The cases of the speed gate of the typed changes: `apply-<columns>` and `diff-<columns>`, at 100 and at 1,000 columns. The
 * catalog is made-up. The count of the changes is the same at each size, so only the size of the catalog is different.
 */

import type { Catalog, SchemaChange } from "../src/catalog/index.js";

/** The counts of columns. The last one is the size of the budget. */
export const SIZES = [100, 1_000] as const;
export const BUDGET_SIZE = 1_000;

/** The count of typed changes of each call. */
export const CHANGES = 20;

/** The operations of the gate: `applyChanges` and `diffCatalogs`. */
export const OPERATIONS = ["apply", "diff"] as const;
export type Operation = (typeof OPERATIONS)[number];

export const CHANGE_CASES: readonly string[] = OPERATIONS.flatMap((operation) => SIZES.map((columns) => `${operation}-${columns}`));

/** The longest time of one child, in milliseconds. A child over it in the first round skips its case, and the gate blocks. */
export const CHILD_LIMIT_MS = 90_000;

/** This function reads the operation and the count of columns from the id of a case. */
export function parseCase(id: string): { readonly operation: Operation; readonly columns: number } {
  if (!CHANGE_CASES.includes(id)) throw new RangeError(`no case ${id}`);
  const [operation, columns] = id.split("-");
  return { operation: operation as Operation, columns: Number(columns) };
}

const TABLE_COLUMNS = 10;
const TYPES = ["text", "number", "yes-no", "date", "json"] as const;
const idOf = (prefix: "tbl" | "col", n: number): string => `${prefix}-${String(n).padStart(10, "0")}`;

/** This function gives a catalog with tables of 10 columns. Each table has a view that reads its first column. */
export function benchCatalog(columns: number): Catalog {
  const count = columns / TABLE_COLUMNS;
  const numbers = Array.from({ length: count }, (_, n) => n);
  return {
    workspace: "bench",
    tables: numbers.flatMap((n) => [
      { id: idOf("tbl", n), name: `table ${n}`, title: `Table ${n}`, kind: "table" as const, stored: `table ${n}` },
      { id: idOf("tbl", count + n), name: `view ${n}`, title: `View ${n}`, kind: "view" as const, stored: `view ${n}`, query: { from: { table: idOf("tbl", n), as: "a" }, select: [{ column: `a.${idOf("col", n * TABLE_COLUMNS)}`, as: "x" }] } },
    ]),
    columns: Array.from({ length: columns }, (_, n) => ({ id: idOf("col", n), table: idOf("tbl", Math.floor(n / TABLE_COLUMNS)), name: `column ${n}`, stored: `column ${n}`, type: TYPES[n % TYPES.length]!, order: n % TABLE_COLUMNS })),
    links: [],
  };
}

/** This function gives the 20 changes: 5 renames, 5 new columns, 5 new types and 5 drops, on the first 100 columns. */
export function benchChanges(): readonly SchemaChange[] {
  return Array.from({ length: CHANGES / 4 }, (_, n): SchemaChange[] => {
    const first = n * 2 * TABLE_COLUMNS;
    return [
      { op: "rename-column", column: idOf("col", first + 1), name: `renamed ${n}` },
      { op: "add-column", id: idOf("col", 1_000_000 + n), table: idOf("tbl", n * 2), name: `new ${n}`, type: "text" },
      { op: "set-column", column: idOf("col", first + 2), type: "text" },
      { op: "drop-column", column: idOf("col", first + 3) },
    ];
  }).flat();
}
