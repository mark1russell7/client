/**
 * The property of the SQLite adapter and the graph adapter: each one gives the same rows as the memory adapter. The stores have the same
 * catalog, the same writes and the same queries. The catalogs are random good catalogs. The writes can break a rule, and then each
 * store must refuse them. The seeds come from `rigor-generators`, so each run checks the same cases.
 */

import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { isLive, REF_TYPE, type Catalog } from "../catalog/records.js";
import { openDatastore, type Datastore, type DatastoreRow } from "../contract/index.js";
import { schemaOf, type TableView } from "../contract/schema.js";
import { graphAdapter, sqliteGraph } from "../graph/index.js";
import { memoryAdapter } from "../memory/index.js";
import { fullCatalogs } from "../../test/arbitraries.js";
import { sqliteAdapter } from "./index.js";

/** The types that a query reads. */
const QUERY_TYPES = new Set(["text", "number", "yes-no", REF_TYPE]);

/** One step of a case: a write of a row, or a delete. Each number picks a table, a row or a value. */
type Step = { readonly kind: "set"; readonly table: number; readonly row: number; readonly cells: readonly number[]; readonly skip: number } | { readonly kind: "delete"; readonly table: number; readonly row: number };

/** One query of a case. Each number picks a table, a column or a value. */
interface QueryPick {
  readonly table: number;
  readonly column: number;
  readonly value: number;
  readonly shape: "filter" | "totals" | "link";
  readonly descending: boolean;
  readonly limit: number;
}

const steps: fc.Arbitrary<Step[]> = fc.array(
  fc.oneof(
    { weight: 4, arbitrary: fc.record({ kind: fc.constant("set" as const), table: fc.nat(), row: fc.nat(5), cells: fc.array(fc.nat(), { minLength: 8, maxLength: 8 }), skip: fc.nat(9) }) },
    { weight: 1, arbitrary: fc.record({ kind: fc.constant("delete" as const), table: fc.nat(), row: fc.nat(5) }) },
  ),
  { minLength: 5, maxLength: 40 },
);
const queries: fc.Arbitrary<QueryPick[]> = fc.array(
  fc.record({ table: fc.nat(), column: fc.nat(), value: fc.nat(), shape: fc.constantFrom("filter" as const, "totals" as const, "link" as const), descending: fc.boolean(), limit: fc.integer({ min: 1, max: 4 }) }),
  { minLength: 1, maxLength: 6 },
);

const TEXTS = ["a", "B", "ab", "b", "Z"];
const pick = <T,>(list: readonly T[], n: number): T => list[n % list.length]!;

/** This function gives the value of a cell of a type from a number. A ref cell points to a row that can be missing. */
function cellOf(type: string, n: number, target: string): unknown {
  if (type === "number") return (n % 9) - 4 + (n % 2) * 0.5;
  if (type === "yes-no") return n % 2 === 0;
  if (type === "json") return pick([{ k: n % 3 }, [n % 2], "j"], n);
  if (type === REF_TYPE) return `${target}r${n % 5}`;
  return pick(TEXTS, n);
}

/** The tables of a catalog with rows, in a fixed order. */
const tablesOf = (catalog: Catalog): TableView[] => [...schemaOf(catalog).byId.values()];

/** The tables of the steps and the queries: the first three, so most queries read rows. */
const usedOf = (catalog: Catalog): TableView[] => tablesOf(catalog).slice(0, 3);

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
async function stepOn(store: Datastore, catalog: Catalog, step: Step): Promise<string> {
  const table = pick(usedOf(catalog), step.table);
  const collection = store.collection(table.record.id);
  const done = step.kind === "set" ? collection.set(`${table.record.id}r${step.row}`, rowOf(table, step)) : collection.delete(`${table.record.id}r${step.row}`);
  return done.then(() => "ok", () => "refused");
}

/** This function gives the query document of a pick, or nothing when the table has no column for it. */
function queryOf(catalog: Catalog, query: QueryPick): object | undefined {
  const schema = schemaOf(catalog);
  const table = pick(usedOf(catalog), query.table);
  const name = table.record.name;
  const readable = table.columns.filter(({ type }) => QUERY_TYPES.has(type));
  if (readable.length === 0) return undefined;
  const column = pick(readable, query.column);
  const path = `${name}.${column.name}`;
  if (query.shape === "link") {
    const ref = table.refs.find(({ target }) => target !== table.record.id);
    if (ref === undefined) return undefined;
    const other = schema.byId.get(ref.target)!.record.name;
    return {
      format: "query/1",
      from: { table: name },
      joins: [{ table: other, on: [{ left: `${name}.${ref.column.name}`, right: `${other}._id` }], kind: query.descending ? "left" : "inner" }],
      select: [{ column: `${name}._id`, as: "a" }, { column: `${other}._id`, as: "b" }],
    };
  }
  if (query.shape === "totals") {
    const numbers = table.columns.find(({ type }) => type === "number");
    const sums = numbers === undefined ? [] : [{ as: "sum", fn: "sum", column: `${name}.${numbers.name}` }, { as: "most", fn: "max", column: `${name}.${numbers.name}` }];
    return { format: "query/1", from: { table: name }, group: { by: [path], totals: [{ as: "rows", fn: "count" }, ...sums] } };
  }
  const value = cellOf(column.type, query.value, table.refs.find((ref) => ref.column.id === column.id)?.target ?? "");
  const where = column.type === "number" ? { [path]: { $gte: value } } : column.type === "yes-no" ? { [path]: value } : query.value % 3 === 0 ? { [path]: { $exists: false } } : { [path]: { $ne: value } };
  return {
    format: "query/1",
    from: { table: name },
    where,
    order: [{ column: path, direction: query.descending ? "desc" : "asc" }, { column: `${name}._id` }],
    limit: query.limit,
    select: [{ column: `${name}._id`, as: "id" }, { column: path, as: "value" }],
  };
}

/** This function gives the rows of a query in an order that does not depend on the store, when the query has no order. */
const sortedRows = (query: object, rows: readonly unknown[]): unknown[] => ("order" in query ? [...rows] : rows.map((one) => JSON.stringify(one)).sort());

/** This function gives the rows of each table, by id. */
async function contents(store: Datastore, catalog: Catalog): Promise<unknown[]> {
  return Promise.all(tablesOf(catalog).map(async ({ record }) => (await store.collection(record.id).getAll()).sort((a, b) => (a.id < b.id ? -1 : 1))));
}

describe("the SQLite adapter, the graph adapter and the memory adapter", () => {
  it("give the same outcome of each write, the same rows and the same result of each query", async () => {
    const cases = fullCatalogs.filter((catalog) => tablesOf(catalog).length > 0 && catalog.columns.some(isLive));
    await fc.assert(
      fc.asyncProperty(cases, steps, queries, async (catalog, plan, picks) => {
        const stores = [openDatastore({ catalog, adapter: memoryAdapter() }), openDatastore({ catalog, adapter: sqliteAdapter({ catalog }) }), openDatastore({ catalog, adapter: await graphAdapter({ catalog, store: sqliteGraph() }) })] as const;
        try {
          for (const step of plan) {
            const [memory, sqlite, graph] = await Promise.all(stores.map((store) => stepOn(store, catalog, step)));
            expect([sqlite, graph], `the outcome of ${JSON.stringify(step)}`).toEqual([memory, memory]);
          }
          const [memoryRows, sqliteRows, graphRows] = await Promise.all(stores.map((store) => contents(store, catalog)));
          expect(sqliteRows).toEqual(memoryRows);
          expect(graphRows).toEqual(memoryRows);
          for (const one of picks) {
            const query = queryOf(catalog, one);
            if (query === undefined) continue;
            const [memory, ...others] = await Promise.all(stores.map((store) => store.query(query)));
            for (const other of others) {
              if (!memory!.ok || !other.ok) throw new Error(`the query ${JSON.stringify(query)} gave problems: ${JSON.stringify([memory, other])}`);
              expect(sortedRows(query, other.rows), `the rows of ${JSON.stringify(query)}`).toEqual(sortedRows(query, memory!.rows));
            }
          }
        } finally {
          await Promise.all(stores.map((store) => store.close()));
        }
      }),
      { seed: seedOf("datastore: SQLite and memory give the same rows"), numRuns: 60 },
    );
  });
});
