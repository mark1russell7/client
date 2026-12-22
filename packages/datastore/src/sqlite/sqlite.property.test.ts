/**
 * The property of the SQLite adapter: SQLite and the memory adapter give the same rows. The two stores have the same
 * catalog, the same writes and the same queries. The catalogs are random good catalogs. The writes can break a rule, and then the two
 * stores must refuse them both. The seeds come from `rigor-generators`, so each run checks the same cases.
 */

import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { isLive, type Catalog } from "../catalog/records.js";
import { openDatastore } from "../contract/index.js";
import { schemaOf } from "../contract/schema.js";
import { memoryAdapter } from "../memory/index.js";
import { fullCatalogs } from "../../test/arbitraries.js";
import { cellOf, contents, pick, QUERY_TYPES, sortedRows, stepOn, steps, tablesOf, usedOf } from "../../test/cases.js";
import { sqliteAdapter } from "./index.js";

/** One query of a case. Each number picks a table, a column or a value. */
interface QueryPick {
  readonly table: number;
  readonly column: number;
  readonly value: number;
  readonly shape: "filter" | "totals" | "link";
  readonly descending: boolean;
  readonly limit: number;
}

const queries: fc.Arbitrary<QueryPick[]> = fc.array(
  fc.record({ table: fc.nat(), column: fc.nat(), value: fc.nat(), shape: fc.constantFrom("filter" as const, "totals" as const, "link" as const), descending: fc.boolean(), limit: fc.integer({ min: 1, max: 4 }) }),
  { minLength: 1, maxLength: 6 },
);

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

describe("the SQLite adapter and the memory adapter", () => {
  it("give the same outcome of each write, the same rows and the same result of each query", async () => {
    const cases = fullCatalogs.filter((catalog) => tablesOf(catalog).length > 0 && catalog.columns.some(isLive));
    await fc.assert(
      fc.asyncProperty(cases, steps, queries, async (catalog, plan, picks) => {
        const stores = [openDatastore({ catalog, adapter: memoryAdapter() }), openDatastore({ catalog, adapter: sqliteAdapter({ catalog }) })] as const;
        try {
          for (const step of plan) {
            const [memory, sqlite] = await Promise.all(stores.map((store) => stepOn(store, catalog, step)));
            expect(sqlite, `the outcome of ${JSON.stringify(step)}`).toBe(memory);
          }
          const [memoryRows, sqliteRows] = await Promise.all(stores.map((store) => contents(store, catalog)));
          expect(sqliteRows).toEqual(memoryRows);
          for (const one of picks) {
            const query = queryOf(catalog, one);
            if (query === undefined) continue;
            const [memory, sqlite] = await Promise.all(stores.map((store) => store.query(query)));
            if (!memory!.ok || !sqlite!.ok) throw new Error(`the query ${JSON.stringify(query)} gave problems: ${JSON.stringify([memory, sqlite])}`);
            expect(sortedRows(query, sqlite!.rows), `the rows of ${JSON.stringify(query)}`).toEqual(sortedRows(query, memory!.rows));
          }
        } finally {
          await Promise.all(stores.map((store) => store.close()));
        }
      }),
      { seed: seedOf("datastore: SQLite and memory give the same rows"), numRuns: 60 },
    );
  });
});
