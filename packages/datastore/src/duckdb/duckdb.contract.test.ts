/**
 * The contract tests of a store adapter, on the DuckDB adapter, with a real DuckDB. Set `DUCKDB_TEST_FOLDER` to a folder that has the
 * package `@duckdb/node-api`. Without the folder, the tests do not start. Each place is a new
 * instance in memory, and two adapters on one place use one instance.
 */

import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { rejects } from "@mark1russell7/rigor-testkit";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { tableOf } from "../../test/capability-table.js";
import { describeServerStore } from "../../test/server-store.js";
import { localFiles } from "../blob/index.js";
import type { Catalog } from "../catalog/records.js";
import { openDatastore, type Datastore, type StoreAdapter } from "../contract/index.js";
import { folderAdapter } from "../folder/index.js";
import type { SqlRecord } from "../sql/index.js";
import { CONTRACT_CATALOG, PEOPLE, TO_CATALOG } from "../testing/fixtures.js";
import { describeAdapterContract } from "../testing/index.js";
import { SHAPES_CATALOG } from "../testing/shape-proofs.js";
import { duckdbAdapter, type DuckdbFiles, type DuckdbInstance } from "./index.js";

/** An instance that the tests close. */
type TestInstance = DuckdbInstance & { closeSync(): void };

const folder = process.env["DUCKDB_TEST_FOLDER"];
const live = folder !== undefined && folder !== "";
const instances = new Map<string, Promise<TestInstance>>();

/** This function gives the instance of a place. The first use of a place makes it. */
function instanceOf(where: string): Promise<TestInstance> {
  const { DuckDBInstance } = createRequire(join(folder!, "package.json"))("@duckdb/node-api") as { readonly DuckDBInstance: { create(path: string): Promise<TestInstance> } };
  const instance = instances.get(where) ?? DuckDBInstance.create(":memory:");
  instances.set(where, instance);
  return instance;
}

let places = 0;
const place = (): string => `place ${(places += 1)}`;
const open = async (catalog: Catalog, where: string): Promise<StoreAdapter> => duckdbAdapter({ catalog, instance: await instanceOf(where) });

/** This function does one statement on an instance with no adapter, and gives its rows. */
async function ask(instance: DuckdbInstance, sql: string): Promise<readonly SqlRecord[]> {
  const connection = await instance.connect();
  try {
    return (await (await connection.prepare(sql)).runAndReadAll()).getRowObjectsJson();
  } finally {
    connection.closeSync();
  }
}

afterAll(async () => {
  for (const instance of instances.values()) (await instance).closeSync();
});

describeAdapterContract("duckdbAdapter", { create: (catalog) => open(catalog, place()), table: tableOf("DuckDB") }, { describe: describe.runIf(live), it });
describeServerStore("the DuckDB adapter", { live, place, open, checkedAt: "commit" });

describe.runIf(live)("a real DuckDB", () => {
  let root = "";
  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), "duckdb-"));
  });
  afterAll(() => rmSync(root, { recursive: true, force: true }));

  /** A catalog with one table. The files have a column for each of its columns. */
  const VISITS: Catalog = {
    workspace: "files",
    tables: [{ id: "tbl-visits0000", name: "visits", title: "visits", kind: "table", stored: "visits" }],
    columns: [
      { id: "col-guest00000", table: "tbl-visits0000", name: "guest", stored: "guest", type: "text", order: 0 },
      { id: "col-days000000", table: "tbl-visits0000", name: "days", stored: "days", type: "number", order: 1 },
    ],
    links: [],
  };
  const ROWS = "SELECT 'v' || n AS visit, 'guest ' || n % 10 AS guest, n AS days FROM range(1, 1001) AS r(n)";
  /** The query of the days of three guests. */
  const TOTALS = {
    format: "query/1",
    from: { table: "visits" },
    group: { by: ["visits.guest"], totals: [{ as: "days", fn: "sum", column: "visits.days" }] },
    order: [{ column: "visits.guest" }],
    limit: 3,
  };
  const sums = [["guest 0", 50_500], ["guest 1", 49_600], ["guest 2", 49_700]];

  /** This function opens a store with a table that reads files. */
  const visits = async (instance: DuckdbInstance, files: DuckdbFiles): Promise<Datastore<Catalog>> =>
    openDatastore({ catalog: VISITS, adapter: await duckdbAdapter({ catalog: VISITS, instance, files: { visits: files } }) });
  const sumsOf = async (store: Datastore<Catalog>): Promise<unknown> => {
    const result = await store.query(TOTALS);
    return result.ok ? result.rows.map((one) => Object.values(one)) : result.problems;
  };

  it.each([
    ["parquet", "(FORMAT parquet)"],
    ["csv", "(FORMAT csv, HEADER)"],
    ["json", "(FORMAT json)"],
  ] as const)("answers a query of a %s file with no import, and refuses a write", async (format, options) => {
    const instance = await instanceOf(place());
    const path = join(root, `visits.${format}`);
    await ask(instance, `COPY (${ROWS}) TO '${path}' ${options}`);
    const store = await visits(instance, { format, paths: [path], id: "visit" });
    expect(await sumsOf(store)).toEqual(sums);
    expect(await store.collection("visits").get("v7")).toEqual({ id: "v7", values: { guest: "guest 7", days: 7 } });
    expect(await ask(instance, "SELECT table_name FROM duckdb_tables() WHERE table_name = 'visits'")).toEqual([]);
    expect(await rejects(() => store.collection("visits").set("v1", { id: "v1", values: {} }), "a write to a file table")).toMatchObject({ code: "READ_ONLY" });
    // Each query reads the files as they are at that time.
    await ask(instance, `COPY (${ROWS.replace("1001", "3")}) TO '${path}' ${options}`);
    expect((await store.collection("visits").getAll()).map(({ id }) => id)).toEqual(["v1", "v2"]);
  });

  it("answers a query of a Parquet file from a file store", async () => {
    const instance = await instanceOf(place());
    const [made, copies] = [join(root, "made.parquet"), mkdtempSync(join(root, "copies-"))];
    await ask(instance, `COPY (${ROWS}) TO '${made}' (FORMAT parquet)`);
    const files = openDatastore({ catalog: SHAPES_CATALOG, adapter: await folderAdapter({ root: mkdtempSync(join(root, "store-")) }) });
    await files.bucket("papers").put("visits.parquet", readFileSync(made), { type: "application/vnd.apache.parquet" });
    // The file store keeps the chunks of a file, and DuckDB needs a path. Thus the bytes go to a local file first.
    const paths = await localFiles(files.bucket("papers"), { names: ["visits.parquet"], folder: copies });
    expect(await sumsOf(await visits(instance, { format: "parquet", paths, id: "visit" }))).toEqual(sums);
    expect(await ask(instance, "SELECT table_name FROM duckdb_tables() WHERE table_name = 'visits'")).toEqual([]);
    await files.close();
  });

  it("refuses each way out of a text that reads", async () => {
    const instance = await instanceOf(place());
    const out = join(root, "out.csv");
    const store = openDatastore({ catalog: CONTRACT_CATALOG, adapter: await duckdbAdapter({ catalog: CONTRACT_CATALOG, instance }), changes: TO_CATALOG, native: { record: async () => undefined } });
    await store.collection("people").set("p1", PEOPLE[0]!);
    const escapes = [
      'SELECT 1); DELETE FROM "s-people"; SELECT * FROM (SELECT 1',
      'ROLLBACK; DELETE FROM "s-people"',
      'WITH gone AS (DELETE FROM "s-people" RETURNING *) SELECT * FROM gone',
      `COPY "s-people" TO '${out}'`,
      `ATTACH '${join(root, "other.duckdb")}'`,
      "SET threads = 1",
      "SELECT nextval('_datastore_places')",
    ];
    for (const text of escapes) await rejects(() => store.native.read(text), text);
    expect(await ask(instance, 'SELECT "_id" FROM "s-people"')).toEqual([{ _id: "p1" }]);
    expect(() => readFileSync(out)).toThrow();
    await store.close();
  });
});
