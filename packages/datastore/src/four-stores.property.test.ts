/**
 * Four stores, one answer: the memory adapter, the SQLite adapter, the MongoDB adapter and the graph adapter get the same
 * random run. A run has typed changes of the catalog, writes of rows and queries, in a random order. Each store must
 * give the same outcome of each step, the same catalog, the same rows and the same result of each query.
 *
 * A write or a change can break a rule, and then each store must refuse it. After the run, no store has a cell of a
 * missing column, a link to a missing row or a view that reads a missing record. Each query goes to each store in three
 * forms: the document, its SQL text and its pipeline text.
 *
 * MongoDB is the fake server of `test/fake-mongo.ts`. The seeds come from `rigor-generators`, so each run checks the same cases.
 */

import { parsePipeline, parseSql, printPipeline, printSql, type QueryDocument } from "@mark1russell7/coeval/query";
import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { fullCatalogs } from "../test/arbitraries.js";
import { changeOf, OPS, type Step as ChangeStep } from "../test/changes.js";
import { FakeServer, fakeClient } from "../test/fake-mongo.js";
import { checkCatalog } from "./catalog/check.js";
import { schemaAlgebra, type SchemaChange } from "./catalog/index.js";
import { isLive, REF_TYPE, type Catalog } from "./catalog/records.js";
import { openDatastore, type Datastore, type DatastoreRow, type StoreAdapter } from "./contract/index.js";
import { schemaOf, type TableView } from "./contract/schema.js";
import { graphAdapter, sqliteGraph } from "./graph/index.js";
import { memoryAdapter } from "./memory/index.js";
import { mongoAdapter } from "./mongo/index.js";
import { sqliteAdapter } from "./sqlite/index.js";
import { SchemaChangeSchema } from "./types.js";

type Store = Datastore<SchemaChange>;

/** The types that a query reads. */
const QUERY_TYPES = new Set(["text", "number", "yes-no", REF_TYPE]);

/** The changes of the records of the other shapes. Each one needs a capability, and the four stores do not have the same ones: the contract tests check each store. */
const SHAPE_OPS = new Set<SchemaChange["op"]>(["add-record", "rename-record", "edit-record", "move-record", "drop-record"]);

/** The changes that each of the four stores can do: the changes of tables, columns, views and links. */
const TABLE_OPS = OPS.filter((op) => !SHAPE_OPS.has(op));

/** One step of a run: a write of a row, a delete or a change of the catalog. Each number picks a table, a row or a value. */
type Step =
  | { readonly kind: "set"; readonly table: number; readonly row: number; readonly cells: readonly number[]; readonly skip: number }
  | { readonly kind: "delete"; readonly table: number; readonly row: number }
  | { readonly kind: "change"; readonly change: ChangeStep };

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
    { weight: 4, arbitrary: fc.record({ kind: fc.constant("set" as const), table: fc.nat(), row: fc.nat(2), cells: fc.array(fc.nat(), { minLength: 8, maxLength: 8 }), skip: fc.nat(9) }) },
    { weight: 1, arbitrary: fc.record({ kind: fc.constant("delete" as const), table: fc.nat(), row: fc.nat(2) }) },
    { weight: 2, arbitrary: fc.record({ kind: fc.constant("change" as const), change: fc.record({ op: fc.constantFrom(...TABLE_OPS), a: fc.nat(99), b: fc.nat(99), c: fc.nat(99), stamped: fc.boolean() }) }) },
  ),
  { minLength: 5, maxLength: 60, size: "max" },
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
  if (type === REF_TYPE) return `${target}r${n % 4}`;
  return pick(TEXTS, n);
}

/** The tables of a catalog with rows, in a fixed order. */
const tablesOf = (catalog: Catalog): TableView[] => [...schemaOf(catalog).byId.values()];

/** The tables of the steps and the queries: the first three, so most queries read rows. */
const usedOf = (catalog: Catalog): TableView[] => tablesOf(catalog).slice(0, 3);

/** This function gives the row of a step. A row of a table has the id `<table id>r<n>`, so a ref cell can name it. */
function rowOf(table: TableView, used: readonly TableView[], step: Extract<Step, { kind: "set" }>): DatastoreRow {
  const values: Record<string, unknown> = {};
  table.columns.forEach((column, index) => {
    if (column.type === "formula" || index === step.skip) return;
    const target = table.refs.find((ref) => ref.column.id === column.id)?.target ?? "";
    // The steps write no row of the other tables, so an optional link to one of them stays empty
    if (target !== "" && column.required !== true && !used.some(({ record }) => record.id === target)) return;
    values[column.stored] = cellOf(column.type, step.cells[index % step.cells.length]!, target);
  });
  return { id: `${table.record.id}r${step.row}`, values };
}

/** This function gives a change with names that a query can write: small letters, digits and hyphens. */
const writable = (change: SchemaChange): unknown => JSON.parse(JSON.stringify(change), (key, value: unknown) => (key === "name" && typeof value === "string" ? value.toLowerCase().replaceAll(/[^a-z0-9]+/g, "-").replaceAll(/^[-0-9]+|-+$/g, "") : value));

/** This function does the step `n` of a run, and gives `ok` or `refused`. */
async function stepOn(store: Store, step: Step, n: number): Promise<string> {
  const { catalog } = store;
  if (step.kind === "change") return (await store.change([SchemaChangeSchema.parse(writable(changeOf(catalog, step.change, n)))])).ok ? "ok" : "refused";
  const used = usedOf(catalog);
  if (used.length === 0) return "no table";
  const table = pick(used, step.table);
  const collection = store.collection(table.record.id);
  const done = step.kind === "set" ? collection.set(`${table.record.id}r${step.row}`, rowOf(table, used, step)) : collection.delete(`${table.record.id}r${step.row}`);
  return done.then(() => "ok", () => "refused");
}

/** This function gives the query document of a pick, or nothing when the table has no column for it. */
function queryOf(catalog: Catalog, query: QueryPick): QueryDocument | undefined {
  const schema = schemaOf(catalog);
  if (usedOf(catalog).length === 0) return undefined;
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
    const sums = numbers === undefined ? [] : [{ as: "sum", fn: "sum" as const, column: `${name}.${numbers.name}` }, { as: "most", fn: "max" as const, column: `${name}.${numbers.name}` }];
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
async function contents(store: Store): Promise<Map<string, DatastoreRow[]>> {
  return new Map(await Promise.all(tablesOf(store.catalog).map(async ({ record }) => [record.id, (await store.collection(record.id).getAll()).sort((a, b) => (a.id < b.id ? -1 : 1))] as const)));
}

/** This function gives each cell of a missing column, each link to a missing row, and each broken rule of the catalog. The rule C9 finds a view or a formula that reads a missing record. */
async function faultsOf(store: Store): Promise<string[]> {
  const { catalog } = store;
  const faults = checkCatalog(catalog).problems.map(({ message }) => message);
  const rows = await contents(store);
  for (const { record, refs } of tablesOf(catalog)) {
    const known = new Set(catalog.columns.filter(({ table }) => table === record.id).map(({ stored }) => stored));
    for (const { id, values } of rows.get(record.id)!) {
      for (const stored of Object.keys(values)) if (!known.has(stored)) faults.push(`the row ${id} has a cell of the missing column ${stored}`);
      for (const { column, target } of refs) {
        const to = values[column.stored];
        if (to !== undefined && !rows.get(target)!.some((row) => row.id === to)) faults.push(`the row ${id} links to the missing row ${String(to)}`);
      }
    }
  }
  return faults;
}

/** This function gives the document of a text of a query. */
function documentOf(parsed: ReturnType<typeof parseSql>): QueryDocument {
  if (!parsed.ok) throw new Error(`the text of a query gave problems: ${JSON.stringify(parsed.problems)}`);
  return parsed.query;
}

/** This function opens a store of each kind with one catalog. */
async function openStores(catalog: Catalog): Promise<Readonly<Record<"memory" | "sqlite" | "mongo" | "graph", Store>>> {
  const open = (adapter: StoreAdapter): Store => openDatastore({ catalog, adapter, changes: schemaAlgebra(catalog.workspace) });
  return {
    memory: open(memoryAdapter()),
    sqlite: open(sqliteAdapter({ catalog })),
    mongo: open(await mongoAdapter({ client: fakeClient(new FakeServer()), database: "fake", catalog })),
    graph: open(await graphAdapter({ catalog, store: sqliteGraph() })),
  };
}

/** The steps of all runs, by kind and outcome. */
const seen = new Map<string, number>();

describe("the memory, SQLite, MongoDB and graph adapters", () => {
  it("give the same outcome of each change and write, the same rows and the same result of each query", async () => {
    const cases = fullCatalogs.filter((catalog) => tablesOf(catalog).length > 0 && catalog.columns.some(isLive));
    await fc.assert(
      fc.asyncProperty(cases, steps, queries, async (catalog, plan, picks) => {
        const stores = await openStores(catalog);
        const kinds = Object.keys(stores) as (keyof typeof stores)[];
        const all = <T,>(work: (store: Store) => Promise<T>): Promise<[string, T][]> => Promise.all(kinds.map(async (kind) => [kind, await work(stores[kind])] as [string, T]));
        /** This function checks that each store gives the answer of the memory adapter. */
        const same = <T,>(answers: readonly [string, T][], what: string): T => {
          const [, first] = answers[0]!;
          for (const [kind, answer] of answers) expect(answer, `${kind}: ${what}`).toEqual(first);
          return first;
        };
        try {
          for (const [n, step] of plan.entries()) {
            const outcome = same(await all((store) => stepOn(store, step, n)), `the outcome of step ${n}, ${JSON.stringify(step)}`);
            const key = `${step.kind} ${outcome}`;
            seen.set(key, (seen.get(key) ?? 0) + 1);
          }
          same(await all(async (store) => store.catalog), "the catalog");
          same(await all(contents), "the rows");
          for (const [kind, faults] of await all(faultsOf)) expect(faults, `${kind}: the faults after the run`).toEqual([]);
          for (const one of picks) {
            const query = queryOf(stores.memory.catalog, one);
            if (query === undefined) continue;
            const forms = { document: query, sql: documentOf(parseSql(printSql(query))), pipeline: documentOf(parsePipeline(printPipeline(query))) };
            const results = await Promise.all(
              Object.entries(forms).map(async ([form, document]) =>
                same(
                  await all(async (store) => {
                    const result = await store.query(document);
                    if (!result.ok) throw new Error(`the query ${JSON.stringify(document)} gave problems: ${JSON.stringify(result.problems)}`);
                    return sortedRows(query, result.rows);
                  }),
                  `the rows of the ${form} ${JSON.stringify(document)}`,
                ),
              ),
            );
            for (const rows of results) expect(rows, `the three forms of ${JSON.stringify(query)}`).toEqual(results[0]);
          }
        } finally {
          await Promise.all(Object.values(stores).map((store) => store.close()));
        }
      }),
      { seed: seedOf("datastore: four stores give one answer"), numRuns: 120 },
    );
    // Each kind of step occurs, with a good end and with a refusal
    for (const kind of ["set ok", "set refused", "delete ok", "delete refused", "change ok", "change refused"]) expect(seen.get(kind) ?? 0, kind).toBeGreaterThan(5);
  }, 60_000);

  it("give the problem of a stricter link when two rows have the same value, and keep the catalog", async () => {
    // SQLite found the pair at its unique index, and the change threw in place of giving the problem
    const catalog: Catalog = {
      workspace: "w",
      tables: [
        { id: "tbl-people0000", name: "people", title: "People", kind: "table", stored: "people" },
        { id: "tbl-badges0000", name: "badges", title: "Badges", kind: "table", stored: "badges" },
      ],
      columns: [{ id: "col-person0000", table: "tbl-badges0000", name: "person", stored: "person", type: REF_TYPE, order: 0, link: "lnk-person0000", side: "left" }],
      links: [{ id: "lnk-person0000", cardinality: "one-to-many", left: { table: "tbl-people0000", name: "badges" }, right: { table: "tbl-badges0000" }, onDelete: "refuse" }],
    };
    const stores = await openStores(catalog);
    for (const [kind, store] of Object.entries(stores)) {
      await store.collection("people").set("p1", { id: "p1", values: {} });
      for (const id of ["b1", "b2"]) await store.collection("badges").set(id, { id, values: { person: "p1" } });
      const answer = await store.change([{ op: "set-link", link: "lnk-person0000", cardinality: "one-to-one" }]);
      expect(answer, kind).toMatchObject({ ok: false, problems: [expect.any(String)] });
      expect(store.catalog, kind).toEqual(catalog);
      expect(await store.collection("badges").getAll(), kind).toHaveLength(2);
      await store.close();
    }
  });

  it("do not hide a bad row: the check after a run finds a cell of a missing column and a link to a missing row", async () => {
    const [catalog] = fc.sample(fullCatalogs.filter((one) => tablesOf(one).some(({ refs }) => refs.some(({ target }) => tablesOf(one).some(({ record }) => record.id === target)))), { seed: seedOf("datastore: a catalog with a link"), numRuns: 1 });
    const memory = memoryAdapter();
    const store: Store = openDatastore({ catalog: catalog!, adapter: memory, changes: schemaAlgebra(catalog!.workspace) });
    const child = tablesOf(catalog!).find(({ refs }) => refs.length > 0)!;
    // These writes go to the adapter, so no rule of the datastore reads them. They are the end of a bad store.
    await memory.write([
      { type: "set", collection: child.record.stored, id: "bad", row: { id: "bad", values: { "no column": 1, [child.refs[0]!.column.stored]: "no row" } } },
    ]);
    expect(await faultsOf(store)).toEqual(["the row bad has a cell of the missing column no column", "the row bad links to the missing row no row"]);
    await store.close();
  });
});
