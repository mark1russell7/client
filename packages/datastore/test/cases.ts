/**
 * The cases of the property tests of the adapters: the writes of a case, their cells, and the reads that compare two
 * stores. A step has numbers, and each number picks a table, a row or a value of the catalog. Thus a smaller number
 * gives a simpler case.
 */

import fc from "fast-check";
import { REF_TYPE, type Catalog } from "../src/catalog/records.js";
import type { Datastore, DatastoreRow } from "../src/contract/index.js";
import { schemaOf, type TableView } from "../src/contract/schema.js";

/** The types that a query reads. */
export const QUERY_TYPES = new Set(["text", "number", "yes-no", REF_TYPE]);

/** One step of a case: a write of a row, or a delete. Each number picks a table, a row or a value. */
export type Step = { readonly kind: "set"; readonly table: number; readonly row: number; readonly cells: readonly number[]; readonly skip: number } | { readonly kind: "delete"; readonly table: number; readonly row: number };

export const steps: fc.Arbitrary<Step[]> = fc.array(
  fc.oneof(
    { weight: 4, arbitrary: fc.record({ kind: fc.constant("set" as const), table: fc.nat(), row: fc.nat(5), cells: fc.array(fc.nat(), { minLength: 8, maxLength: 8 }), skip: fc.nat(9) }) },
    { weight: 1, arbitrary: fc.record({ kind: fc.constant("delete" as const), table: fc.nat(), row: fc.nat(5) }) },
  ),
  { minLength: 5, maxLength: 40 },
);

const TEXTS = ["a", "B", "ab", "b", "Z"];
export const pick = <T,>(list: readonly T[], n: number): T => list[n % list.length]!;

/** This function gives the value of a cell of a type from a number. A ref cell points to a row that can be missing. */
export function cellOf(type: string, n: number, target: string): unknown {
  if (type === "number") return (n % 9) - 4 + (n % 2) * 0.5;
  if (type === "yes-no") return n % 2 === 0;
  if (type === "json") return pick([{ k: n % 3 }, [n % 2], "j"], n);
  if (type === REF_TYPE) return `${target}r${n % 5}`;
  return pick(TEXTS, n);
}

/** The tables of a catalog with rows, in a fixed order. */
export const tablesOf = (catalog: Catalog): TableView[] => [...schemaOf(catalog).byId.values()];

/** The tables of the steps and the queries: the first three, so most queries read rows. */
export const usedOf = (catalog: Catalog): TableView[] => tablesOf(catalog).slice(0, 3);

/** This function gives the row of a step. A row of a table has the id `<table id>r<n>`, so a ref cell can name it. */
function rowOf(table: TableView, step: Extract<Step, { kind: "set" }>): DatastoreRow {
  const values: Record<string, unknown> = {};
  table.columns.forEach((column, index) => {
    if (column.type === "formula" || index === step.skip) return;
    const target = table.refs.find((ref) => ref.column.id === column.id)?.target ?? "";
    values[column.stored] = cellOf(column.type, step.cells[index % step.cells.length]!, target);
  });
  return { id: `${table.record.id}r${step.row}`, values };
}

/** This function does a step, and gives `ok` or `refused`. */
export async function stepOn(store: Datastore, catalog: Catalog, step: Step): Promise<string> {
  const table = pick(usedOf(catalog), step.table);
  const collection = store.collection(table.record.id);
  const done = step.kind === "set" ? collection.set(`${table.record.id}r${step.row}`, rowOf(table, step)) : collection.delete(`${table.record.id}r${step.row}`);
  return done.then(() => "ok", () => "refused");
}

/** This function gives the rows of a query in an order that does not depend on the store, when the query has no order. */
export const sortedRows = (query: object, rows: readonly unknown[]): unknown[] => ("order" in query ? [...rows] : rows.map((one) => JSON.stringify(one)).sort());

/** This function gives the rows of each table, by id. */
export async function contents(store: Datastore, catalog: Catalog): Promise<unknown[]> {
  return Promise.all(tablesOf(catalog).map(async ({ record }) => (await store.collection(record.id).getAll()).sort((a, b) => (a.id < b.id ? -1 : 1))));
}
