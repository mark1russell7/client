/**
 * The tests of a SQLite file that holds more than one program. The catalog that a datastore wrote comes back from its rows. A table
 * of a different program is refused before a write. An open for reads only changes nothing.
 */

import { openDatabase } from "@mark1russell7/sqlite";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { schemaAlgebra, type Catalog } from "../catalog/index.js";
import { openDatastore } from "../contract/index.js";
import { DATASTORE_ATTRIBUTES, DATASTORE_SCOPE } from "../telemetry.js";
import { CONTRACT_CATALOG, PEOPLE } from "../testing/fixtures.js";
import { SHAPES_CATALOG } from "../testing/shape-proofs.js";
import { KEYS_TABLE, META_TABLE, readSqliteCatalog, sqliteAdapter } from "./index.js";

let folder: string;
let path: string;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "datastore-stored-"));
  path = join(folder, "store.db");
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

const { workspace } = CONTRACT_CATALOG;

/** This function writes SQL text with a second connection, as a different program does. */
function write(...texts: readonly string[]): void {
  const db = openDatabase(path, { wal: false });
  for (const text of texts) db.exec(text);
  db.close();
}

/** This function gives the names of the tables and the views of the file. */
function names(): string[] {
  const db = openDatabase(path, { wal: false });
  const found = db.prepare("SELECT name FROM sqlite_schema WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite%' ORDER BY name").all().map((one) => String(one["name"]));
  db.close();
  return found;
}

const hash = (): string => createHash("sha256").update(readFileSync(path)).digest("hex");

/** This function opens a datastore that keeps its catalog in the file. */
const open = (catalog: Catalog = CONTRACT_CATALOG, foreign?: "use" | "refuse") => openDatastore({ catalog, adapter: sqliteAdapter({ catalog, path, ...(foreign === undefined ? {} : { foreign }) }), changes: schemaAlgebra(workspace) });

describe("readSqliteCatalog", () => {
  it("gives the catalog that a datastore changed, and the names of the tables of others", async () => {
    const store = open();
    const changed = await store.change([{ op: "add-table", id: "tbl-plants0000", name: "plants", title: "Plants" }]);
    if (!changed.ok) throw new Error("the change has a problem");
    await store.close();
    write("CREATE TABLE theirs (a)", "CREATE VIEW seen AS SELECT a FROM theirs");
    const before = hash();
    expect(await readSqliteCatalog({ path, workspace })).toEqual({ catalog: changed.catalog, foreign: ["seen", "theirs"] });
    expect(hash()).toBe(before);
  });

  it("gives no catalog for a file of a different program, and for an adapter that wrote no record", async () => {
    write("CREATE TABLE theirs (a)");
    expect(await readSqliteCatalog({ path, workspace })).toEqual({ catalog: undefined, foreign: ["theirs"] });
    await sqliteAdapter({ catalog: CONTRACT_CATALOG, path: join(folder, "new.db") }).close();
    expect(await readSqliteCatalog({ path: join(folder, "new.db"), workspace })).toEqual({ catalog: undefined, foreign: [] });
  });

  it("does not name the table and the view that the adapter made for the features of a catalog", async () => {
    write("CREATE TABLE log (at INTEGER PRIMARY KEY, words TEXT)", "CREATE VIEW seen AS SELECT words FROM log");
    const empty: Catalog = { workspace, tables: [], columns: [], links: [] };
    const theirs = openDatastore({ catalog: empty, adapter: sqliteAdapter({ catalog: empty, path }), features: true });
    const catalog: Catalog = { ...empty, features: await theirs.features() };
    await theirs.close();
    const second = join(folder, "second.db");
    // The second open finds the features that the first one made, so it refuses nothing.
    for (const _ of [1, 2]) await sqliteAdapter({ catalog, path: second, foreign: "refuse" }).close();
    expect(catalog.features!.map(({ stored }) => stored)).toEqual(["log", "seen"]);
    expect(await readSqliteCatalog({ path: second, workspace })).toEqual({ catalog: undefined, foreign: [] });
  });

  it("reads a file of an older version, which has three tables of the catalog and no table of the keys", async () => {
    const store = open();
    const changed = await store.change([{ op: "rename-table", table: "tbl-people0000", name: "folk" }]);
    await store.close();
    const newer = names().filter((name) => name.startsWith("catalog-") && !["catalog-tables", "catalog-columns", "catalog-links"].includes(name));
    expect(newer.length).toBe(8);
    write("PRAGMA foreign_keys = OFF", ...[...newer, KEYS_TABLE].map((name) => `DROP TABLE "${name}"`), ...newer.map((name) => `DELETE FROM "${META_TABLE}" WHERE stored = '${name}'`));
    expect(await readSqliteCatalog({ path, workspace })).toEqual({ catalog: changed.ok && changed.catalog, foreign: [] });
  });

  it("refuses the records of a broken catalog, and closes the file", async () => {
    const store = open();
    await store.change([{ op: "rename-table", table: "tbl-people0000", name: "folk" }]);
    await store.close();
    write("PRAGMA foreign_keys = OFF", 'DELETE FROM "catalog-links"');
    await expect(readSqliteCatalog({ path, workspace })).rejects.toMatchObject({ code: "BAD_CATALOG", message: expect.stringContaining("The catalog in the store has a problem") });
  });

  it("gives one span with the count of the tables, and no name of a table", async () => {
    const store = open();
    await store.change([{ op: "rename-table", table: "tbl-people0000", name: "folk" }]);
    await store.close();
    const capture = captureTelemetry();
    const unregister = capture.register();
    try {
      await readSqliteCatalog({ path, workspace });
      const spans = (await capture.spans()).filter((span) => span.instrumentationScope.name === DATASTORE_SCOPE);
      expect(spans.map(({ name, attributes }) => [name, attributes[DATASTORE_ATTRIBUTES.tables], attributes[DATASTORE_ATTRIBUTES.outcome]])).toEqual([["datastore.stored-catalog", CONTRACT_CATALOG.tables.length, "ok"]]);
      expect(JSON.stringify(spans.map(({ attributes }) => attributes))).not.toContain("folk");
    } finally {
      unregister();
      await capture.shutdown();
    }
  });
});

describe("the option foreign", () => {
  it.each<[string, string]>([
    ["a table", "CREATE TABLE \"s-people\" (a, b)"],
    ["a table with other letters", "CREATE TABLE \"S-People\" (a, b)"],
    ["a view", "CREATE VIEW \"s-people\" AS SELECT 1 AS a"],
    ["a table of the catalog", "CREATE TABLE \"catalog-tables\" (a)"],
    ["a table of the records of the adapter", `CREATE TABLE "${META_TABLE}" (a)`],
    ["a table of the keys", `CREATE TABLE "${KEYS_TABLE}" (a)`],
  ])("refuse keeps the file as it was: %s of a different program", (_name, text) => {
    write(text);
    const before = names();
    expect(() => sqliteAdapter({ catalog: CONTRACT_CATALOG, path, foreign: "refuse" })).toThrow(expect.objectContaining({ code: "FOREIGN_TABLE" }));
    expect(names()).toEqual(before);
  });

  it("refuse permits the tables of the adapter and each other table, also at a second open", async () => {
    write("CREATE TABLE theirs (a)", "INSERT INTO theirs VALUES (1)");
    const store = open(CONTRACT_CATALOG, "refuse");
    await store.collection("people").set("p1", PEOPLE[0]!);
    await store.close();
    const again = open(CONTRACT_CATALOG, "refuse");
    expect(await again.collection("people").get("p1")).toEqual(PEOPLE[0]);
    await again.close();
    expect(names()).toContain("theirs");
  });

  it("refuse stops a change of the catalog that makes a table with a taken name, and keeps the catalog", async () => {
    const store = open(CONTRACT_CATALOG, "refuse");
    const free = await store.change([{ op: "rename-table", table: "tbl-people0000", name: "folk" }]);
    write("CREATE TABLE plants (a)");
    await expect(store.change([{ op: "add-table", id: "tbl-plants0000", name: "plants", title: "Plants" }])).rejects.toMatchObject({ code: "FOREIGN_TABLE" });
    await store.close();
    expect(await readSqliteCatalog({ path, workspace })).toEqual({ catalog: free.ok && free.catalog, foreign: ["plants"] });
  });

  it("use is the default: the table of a different program follows the catalog", async () => {
    write('CREATE TABLE "s-people" ("_id" TEXT, a)');
    await open().close();
    expect(await readSqliteCatalog({ path, workspace })).toEqual({ catalog: undefined, foreign: [] });
  });

  /** This function opens the file two times, and gives its people each time. The second open finds a file that follows the catalog. */
  async function peopleOfTwoOpens(): Promise<unknown[]> {
    const found: unknown[] = [];
    for (const _ of [1, 2]) {
      const store = open();
      found.push(await store.collection("people").getAll());
      await store.close();
    }
    return found;
  }

  it("use opens an empty table with no column of the catalog", async () => {
    write('CREATE TABLE "s-people" (a, b)');
    expect(await peopleOfTwoOpens()).toEqual([[], []]);
    const store = open();
    await store.collection("people").set("p1", PEOPLE[0]!);
    expect(await store.collection("people").getAll()).toEqual([PEOPLE[0]]);
    await store.close();
  });

  it.each([
    ["no column of the catalog", 'CREATE TABLE "s-people" (a, b)'],
    ["no id", `CREATE TABLE "s-people" (a, "s_name" TEXT)`],
  ])("use refuses a table that has rows and %s, and keeps the rows", (_name, text) => {
    write(text, 'INSERT INTO "s-people" (a) VALUES (7)');
    expect(() => open()).toThrow(expect.objectContaining({ code: "FOREIGN_TABLE", message: expect.stringContaining('no column "_id"') }));
    const db = openDatabase(path, { wal: false });
    expect(db.prepare('SELECT a FROM "s-people"').all().map(({ a }) => a)).toEqual([7]);
    db.close();
  });

  it.each([
    ["the table", "S-People", "_id", "s_name"],
    ["a column", "s-people", "_id", "S_NAME"],
    ["the table, the id and a column", "S-PEOPLE", "_ID", "S_NAME"],
  ])("use keeps the rows of a file with other cases of the letters of %s", async (_name, table, id, column) => {
    write(`CREATE TABLE "${table}" ("${id}" TEXT, "${column}" TEXT)`, `INSERT INTO "${table}" VALUES ('p1', 'Ada')`);
    const ada = { id: "p1", values: { s_name: "Ada" } };
    expect(await peopleOfTwoOpens()).toEqual([[ada], [ada]]);
    expect(names()).toContain("s-people");
  });

  it("knows that a store has two names for two letters that are not from A to Z", async () => {
    const catalog: Catalog = { ...CONTRACT_CATALOG, tables: CONTRACT_CATALOG.tables.map((table) => (table.stored === "s-people" ? { ...table, stored: "é" } : table)) };
    write('CREATE TABLE "É" (a)', 'INSERT INTO "É" VALUES (1)');
    for (const rule of ["refuse", "use"] as const) await open(catalog, rule).close();
    expect(names()).toEqual(expect.arrayContaining(["É", "é"]));
  });
});

describe("an open for reads only", () => {
  const readOnly = (catalog: Catalog = CONTRACT_CATALOG) => sqliteAdapter({ catalog, path, open: { readOnly: true, wal: false } });

  it("reads the rows and the catalog of a file, and changes nothing", async () => {
    const store = open();
    await store.collection("people").set("p1", PEOPLE[0]!);
    await store.close();
    const before = hash();
    const reads = openDatastore({ catalog: CONTRACT_CATALOG, adapter: readOnly() });
    expect(await reads.collection("people").getAll()).toEqual([PEOPLE[0]]);
    await reads.close();
    expect(hash()).toBe(before);
  });

  it("refuses a file that does not have the tables of the catalog", () => {
    write("CREATE TABLE theirs (a)");
    expect(() => readOnly()).toThrow(expect.objectContaining({ code: "OLD_DEFINITIONS" }));
    expect(names()).toEqual(["theirs"]);
  });

  it("refuses a file whose tables are of an older catalog", async () => {
    await open().close();
    const catalog = { ...CONTRACT_CATALOG, tables: [...CONTRACT_CATALOG.tables, { ...CONTRACT_CATALOG.tables[0]!, id: "tbl-plants0000", name: "plants", stored: "plants" }] };
    expect(() => readOnly(catalog)).toThrow(expect.objectContaining({ code: "OLD_DEFINITIONS" }));
  });

  it("opens each file for a catalog with no table", async () => {
    write("CREATE TABLE theirs (a)");
    await readOnly({ workspace, tables: [], columns: [], links: [] }).close();
    expect(names()).toEqual(["theirs"]);
  });

  it("reads the keys of a file, and refuses a file with no table for them", async () => {
    const keysOf = (adapter: ReturnType<typeof sqliteAdapter>) => openDatastore({ catalog: SHAPES_CATALOG, adapter });
    const writes = keysOf(sqliteAdapter({ catalog: SHAPES_CATALOG, path }));
    await writes.keySpace("cache").set("a", 1);
    await writes.close();
    const reads = keysOf(readOnly(SHAPES_CATALOG));
    expect(await reads.keySpace("cache").get("a")).toMatchObject({ value: 1 });
    await reads.close();
    write(`DROP TABLE "${KEYS_TABLE}"`);
    const old = keysOf(readOnly(SHAPES_CATALOG));
    await expect((async () => old.keySpace("cache").get("a"))()).rejects.toMatchObject({ code: "OLD_DEFINITIONS" });
    await old.close();
  });
});
