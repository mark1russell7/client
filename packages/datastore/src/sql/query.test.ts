/**
 * The SQL text of a query. For the dialect of SQLite, the text is the text of `compileSqlite`, the first compiler of the language. Each
 * dialect gives the rows of the reference evaluator for a corpus with each part of the language.
 */

import { compileSqlite, type QueryField } from "@mark1russell7/coeval/query";
import { openDatabase } from "@mark1russell7/sqlite";
import * as filters from "@procedures/client/query";
import { describe, expect, it } from "vitest";
import { CORPUS, CORPUS_ROWS, corpusResults } from "../../test/query-corpus.js";
import { onePool, secondAdapter, secondDialect } from "../../test/second-dialect.js";
import { openDatastore, type StoreAdapter, type StorePlan } from "../contract/index.js";
import { memoryAdapter } from "../memory/index.js";
import { MARIADB_DIALECT, MYSQL_DIALECT } from "../mysql/index.js";
import { postgresDialect } from "../postgres/index.js";
import { SQLITE_DIALECT, sqliteAdapter } from "../sqlite/index.js";
import { CONTRACT_CATALOG } from "../testing/fixtures.js";
import { compileSql, ID_COLUMN, tableName } from "./index.js";

/** This function gives the results of the corpus on an adapter. */
async function resultsOn(adapter: StoreAdapter): Promise<Record<string, unknown>> {
  const store = openDatastore({ catalog: CONTRACT_CATALOG, adapter });
  try {
    await store.write(CORPUS_ROWS);
    return await corpusResults(store);
  } finally {
    await store.close();
  }
}

/** This function gives the plan of each query of the corpus, as the core gives it to an adapter. */
async function plansOf(): Promise<Record<string, StorePlan>> {
  const plans: StorePlan[] = [];
  const adapter = sqliteAdapter({ catalog: CONTRACT_CATALOG });
  await resultsOn({ ...adapter, run: async (plan) => (plans.push(plan), adapter.run!(plan)) });
  return Object.fromEntries(Object.keys(CORPUS).map((name, index) => [name, plans[index]!]));
}

/** This function gives the text of the first compiler for a plan. */
function firstText({ query, tables }: StorePlan): { readonly text: string; readonly parameters: readonly unknown[] } {
  const fields = new Map(Object.entries(tables).map(([name, { columns }]) => [name, Object.entries(columns).map(([field, { type, table }]): QueryField => ({ name: field, type, ...(table === undefined ? {} : { table }) }))]));
  const names = new Map(Object.entries(tables).map(([name, { collection, columns }]) => [name, { table: collection, id: ID_COLUMN, fields: Object.fromEntries(Object.entries(columns).map(([field, { stored }]) => [field, stored])) }]));
  const compiled = compileSqlite(query, fields, names, filters);
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.problems));
  return { text: compiled.sql.text, parameters: compiled.sql.parameters };
}

describe("the SQL text of a query", () => {
  // Since coeval 0.43, a `$in` is an `IN` and a comparison has no `COALESCE`, but not below a `$not` or a `$nor`.
  // Both texts give the same rows. The new text is the right one, because SQLite finds its rows in one step of an index.
  it("is the text of the first compiler in the dialect of SQLite", async () => {
    const plans = await plansOf();
    expect(Object.keys(plans)).toHaveLength(Object.keys(CORPUS).length);
    for (const [name, plan] of Object.entries(plans)) {
      const { text, parameters } = compileSql(SQLITE_DIALECT, plan);
      expect({ text, parameters }, name).toEqual(firstText(plan));
    }
  });

  it("finds the rows of $in and of a comparison in an index, in the dialect of SQLite", async () => {
    const [plan] = Object.values(await plansOf());
    const id = "people._id";
    const db = openDatabase(":memory:");
    const { collection, columns } = plan!.tables["people"]!;
    db.exec(`CREATE TABLE ${tableName(SQLITE_DIALECT, collection)} (${[`"${ID_COLUMN}" TEXT PRIMARY KEY`, ...Object.values(columns).map(({ stored }) => `"${stored}"`)].join(", ")})`);
    const stepsOf = (condition: object): unknown[] => {
      const { text, parameters } = compileSql(SQLITE_DIALECT, { ...plan!, query: { format: "query/1", from: { table: "people" }, where: { [id]: condition }, select: [{ column: id, as: "id" }] } });
      return db.prepare(`EXPLAIN QUERY PLAN ${text}`).all(...(parameters as string[])).map(({ detail }) => detail);
    };
    expect(stepsOf({ $in: ["p1", "p3"] })).toEqual([expect.stringMatching(/^SEARCH t0 .*\(_id=\?\)$/)]);
    expect(stepsOf({ $gt: "p1" })).toEqual([expect.stringMatching(/^SEARCH t0 .*\(_id>\?\)$/)]);
    db.close();
  });

  it("is not there for a query with a part that only the core does", async () => {
    const plan = (await plansOf())["groups with a computed column and a condition"]!;
    expect(() => compileSql(SQLITE_DIALECT, { ...plan, query: { ...plan.query, distinct: false } })).not.toThrow();
    expect(() => compileSql(SQLITE_DIALECT, { ...plan, query: { ...plan.query, distinct: true } })).toThrow("it has a part that only the core does");
  });

  it("has no value of the document, and its marks have the order of the parameters", async () => {
    const plans = await plansOf();
    const { text, parameters } = compileSql(secondDialect("late"), plans["$and, $or and $nor"]!);
    expect(text).not.toContain("Ada");
    expect(parameters).toEqual(["Ada", 20, 1, 24]);
    expect(text.match(/\?\d+/g)).toEqual(["?1", "?2", "?3", "?4"]);
  });

  it.each([
    ["Postgres", postgresDialect({ schema: "garden", writer: "w" }), /\$\d+/g],
    ["MySQL", MYSQL_DIALECT, /\?/g],
    ["MariaDB", MARIADB_DIALECT, /\?/g],
  ])("has a mark for each parameter in the dialect of %s, and names its tables", async (_name, dialect, marks) => {
    for (const [name, plan] of Object.entries(await plansOf())) {
      const { text, parameters } = compileSql(dialect, plan);
      expect(text.match(marks) ?? [], name).toHaveLength(parameters.length);
      expect(text, name).toContain(tableName(dialect, plan.tables[plan.query.from.table]!.collection));
    }
  });

  it("keeps the words of each product", async () => {
    const plan = (await plansOf())["groups with a computed column and a condition"]!;
    const [postgres, mysql] = [postgresDialect({ schema: "garden", writer: "w" }), MYSQL_DIALECT].map((dialect) => compileSql(dialect, plan).text);
    expect(postgres).toContain("CAST($1 AS double precision)");
    expect(postgres).toMatch(/ASC NULLS FIRST/);
    expect(mysql).toContain("CAST(? AS DOUBLE)");
    expect(mysql).not.toMatch(/NULLS|"/);
  });

  it.each([
    ["SQLite", SQLITE_DIALECT],
    ["Postgres", postgresDialect({ schema: "garden", writer: "w" })],
    ["MySQL", MYSQL_DIALECT],
    ["MariaDB", MARIADB_DIALECT],
  ])("stops at one row more than the most rows in the dialect of %s", async (_name, dialect) => {
    const [plan] = Object.values(await plansOf()).filter(({ query }) => query.limit === undefined);
    const limitOf = (limit: number | undefined, maxRows: number | undefined): unknown => {
      const query = limit === undefined ? plan!.query : { ...plan!.query, limit };
      const { text, parameters } = compileSql(dialect, { ...plan!, query, maxRows });
      const word = / LIMIT (\S+)$/.exec(text)?.[1];
      if (word === undefined) return undefined;
      return dialect.expressions.limit === "mark" ? parameters.at(-1) : Number(word);
    };
    expect([limitOf(undefined, undefined), limitOf(undefined, 5), limitOf(2, 5), limitOf(9, 5), limitOf(9, undefined)]).toEqual([undefined, 6, 2, 6, 9]);
  });

  it("is not there for a document with a problem", () => {
    expect(() => compileSql(SQLITE_DIALECT, { query: { format: "query/1", from: { table: "nothing" } }, tables: {} } as unknown as StorePlan)).toThrow(/has no SQL text/);
  });
});

describe("the queries of the corpus", () => {
  it.each([
    ["the dialect of SQLite", () => sqliteAdapter({ catalog: CONTRACT_CATALOG })],
    ["a dialect with keys at the commit", () => secondAdapter(CONTRACT_CATALOG, "late", onePool())],
    ["a dialect with keys at each write", () => secondAdapter(CONTRACT_CATALOG, "early", onePool())],
  ])("give the rows of the reference evaluator in %s", async (_name, open) => {
    const expected = await resultsOn(memoryAdapter());
    expect(Object.entries(expected).filter(([, rows]) => !Array.isArray(rows))).toEqual([]);
    expect(await resultsOn(await open())).toEqual(expected);
  });

  it("sorts texts by their code points in an SQL store", async () => {
    const store = openDatastore({ catalog: CONTRACT_CATALOG, adapter: await secondAdapter(CONTRACT_CATALOG, "late") });
    const names = ["\u{1F33B}", "\uFFFD", "a"];
    await store.write(names.map((name, index) => ({ type: "set", table: "teams", id: `g${index}`, row: { id: `g${index}`, values: { s_title: name } } })));
    expect(await store.query({ format: "query/1", from: { table: "teams" }, order: [{ column: "teams.title" }], select: [{ column: "teams.title", as: "title" }] })).toMatchObject({ rows: [{ title: "a" }, { title: "\uFFFD" }, { title: "\u{1F33B}" }] });
    await store.close();
  });
});
