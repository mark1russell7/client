/**
 * The tests of the tables of the SQLite adapter in a file. They examine the STRICT tables, the foreign keys and the indexes.
 * They also examine a rename that writes only the catalog, and a live file after a change of the catalog.
 */

import { openDatabase } from "@mark1russell7/sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { schemaAlgebra, type SchemaChange } from "../catalog/index.js";
import { openDatastore, type StoreChange } from "../contract/index.js";
import { CONTRACT_CATALOG, PEOPLE, row, TASKS } from "../testing/fixtures.js";
import { META_TABLE, sqliteAdapter, sqlTables } from "./index.js";

let folder: string;
let file: string;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "datastore-sqlite-"));
  file = join(folder, "store.db");
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

/** This function reads the file with a second connection, and closes it. */
function inspect<T>(read: (db: ReturnType<typeof openDatabase>) => T): T {
  const db = openDatabase(file, { wal: false });
  try {
    return read(db);
  } finally {
    db.close();
  }
}

const schemaVersion = (): number => inspect((db) => Number((db.prepare("PRAGMA schema_version").get() as { schema_version: number }).schema_version));
const foreignKeys = (table: string) => inspect((db) => db.prepare("SELECT \"from\", \"table\", on_delete FROM pragma_foreign_key_list(?) ORDER BY \"from\"").all(table));
const indexes = (table: string) => inspect((db) => db.prepare("SELECT name, \"unique\" FROM pragma_index_list(?) WHERE name LIKE 'ix:%' OR name LIKE 'ux:%' ORDER BY name").all(table));
const ids = { people: "tbl-people0000", name: "col-peopname00", owned: "lnk-owned00000" };

describe("the tables of a catalog", () => {
  it("are STRICT tables with a foreign key for each ref column, with the delete rule of its link", async () => {
    await sqliteAdapter({ catalog: CONTRACT_CATALOG, path: file }).close();
    expect(inspect((db) => db.prepare("SELECT sql FROM sqlite_schema WHERE name = 's-people'").get())).toEqual({ sql: expect.stringMatching(/\) STRICT$/) });
    expect(foreignKeys("s-tasks")).toEqual([
      { from: "s_helper", table: "s-people", on_delete: "SET NULL" },
      { from: "s_owner", table: "s-people", on_delete: "NO ACTION" },
    ]);
    expect(foreignKeys("s-notes")).toEqual([{ from: "s_person", table: "s-people", on_delete: "CASCADE" }]);
    // A delete with the rule clear removes the pair of a join table.
    expect(foreignKeys("s-members")).toEqual([
      { from: "s_left", table: "s-people", on_delete: "CASCADE" },
      { from: "s_right", table: "s-teams", on_delete: "CASCADE" },
    ]);
    expect(foreignKeys("catalog-columns")).toEqual([
      { from: "link", table: "catalog-links", on_delete: "NO ACTION" },
      { from: "table", table: "catalog-tables", on_delete: "NO ACTION" },
    ]);
  });

  it("have a unique index for a link from one to one and for the pairs of a join table, and an index for each ref column", async () => {
    await sqliteAdapter({ catalog: CONTRACT_CATALOG, path: file }).close();
    expect(indexes("s-badges")).toEqual([
      { name: "ix:s-badges:s_person", unique: 0 },
      { name: "ux:s-badges:s_person", unique: 1 },
    ]);
    expect(indexes("s-members")).toEqual([
      { name: "ix:s-members:s_left", unique: 0 },
      { name: "ix:s-members:s_right", unique: 0 },
      { name: "ux:s-members:s_left:s_right", unique: 1 },
    ]);
    expect(indexes("s-people")).toEqual([]);
  });

  it("name only stored names, so a catalog with other names gives the same SQL text", () => {
    const renamed = { ...CONTRACT_CATALOG, tables: CONTRACT_CATALOG.tables.map((table) => ({ ...table, name: `${table.name}2` })), columns: CONTRACT_CATALOG.columns.map((column) => ({ ...column, name: `${column.name}2` })) };
    const text = (catalog: typeof CONTRACT_CATALOG) => [...sqlTables(catalog).values()].map(({ create, indexes: list }) => [create, list]);
    expect(text(renamed)).toEqual(text(CONTRACT_CATALOG));
  });

  it("refuse a column whose stored name is a column of the adapter", () => {
    const catalog = { ...CONTRACT_CATALOG, columns: [...CONTRACT_CATALOG.columns, { id: "col-reserved00", table: ids.people, name: "id", stored: "_id", type: "text", order: 9 }] };
    expect(() => sqlTables(catalog)).toThrow(/reserved/);
  });
});

describe("a change of the catalog", () => {
  /** This function opens a datastore on the file, with the changes of a catalog and a record of the feed. */
  const open = () => {
    const adapter = sqliteAdapter({ catalog: CONTRACT_CATALOG, path: file });
    const changed: StoreChange[] = [];
    adapter.observe!((changes) => changed.push(...changes));
    return { store: openDatastore({ catalog: CONTRACT_CATALOG, adapter, changes: schemaAlgebra("contract") }), changed };
  };

  it("writes only the records of the catalog for a rename, and no table of SQLite", async () => {
    const { store, changed } = open();
    await store.collection("people").set("p1", PEOPLE[0]!);
    changed.length = 0;
    const before = schemaVersion();
    const tables = inspect((db) => db.prepare(`SELECT * FROM "${META_TABLE}" ORDER BY stored`).all());
    const renames: SchemaChange[] = [
      { op: "rename-table", table: ids.people, name: "folk" },
      { op: "rename-column", column: ids.name, name: "label" },
      { op: "rename-end", link: ids.owned, side: "left", name: "jobs" },
    ];
    const result = await store.change(renames);
    expect(result.ok).toBe(true);
    expect(schemaVersion()).toBe(before);
    expect(inspect((db) => db.prepare(`SELECT * FROM "${META_TABLE}" ORDER BY stored`).all())).toEqual(tables);
    expect(new Set(changed.map(({ collection }) => collection))).toEqual(new Set(["catalog-tables", "catalog-columns", "catalog-links"]));
    expect(await store.collection("folk").get("p1")).toEqual(PEOPLE[0]);
    await store.close();
  });

  it("changes the live file: a new column, a new delete rule and a new table keep the rows, and an open of the file again changes nothing", async () => {
    const { store } = open();
    for (const one of PEOPLE) await store.collection("people").set(one.id, one);
    for (const one of TASKS) await store.collection("tasks").set(one.id, one);
    const result = await store.change([
      { op: "add-column", id: "col-peopcolour", table: ids.people, name: "colour", type: "text" },
      { op: "set-link", link: ids.owned, onDelete: "cascade" },
      { op: "add-table", id: "tbl-plants0000", name: "plants", title: "Plants" },
    ]);
    if (!result.ok) throw new Error(result.problems.join(". "));
    expect(await store.collection("people").getAll()).toEqual(PEOPLE);
    expect(await store.collection("tasks").getAll()).toEqual(TASKS);
    expect(foreignKeys("s-tasks")).toContainEqual({ from: "s_owner", table: "s-people", on_delete: "CASCADE" });
    const stored = result.catalog.columns.find(({ id }) => id === "col-peopcolour")!.stored;
    const colour = { id: "p5", values: { s_name: "Eve", [stored]: "red" } };
    await store.collection("people").set("p5", colour);
    await store.collection("plants").set("f1", { id: "f1", values: {} });
    // The new rule deletes the tasks of a person.
    expect(await store.collection("people").delete("p1")).toBe(true);
    expect((await store.collection("tasks").getAll()).map(({ id }) => id)).toEqual(["t3", "t4"]);
    await store.close();

    const version = schemaVersion();
    const again = sqliteAdapter({ catalog: result.catalog, path: file });
    const reopened = openDatastore({ catalog: result.catalog, adapter: again });
    expect(schemaVersion()).toBe(version);
    expect(await reopened.collection("people").get("p5")).toEqual(colour);
    expect(await reopened.collection("plants").getAll()).toEqual([{ id: "f1", values: {} }]);
    await reopened.close();
  });

  it("refuses a change when a row breaks a new foreign key, and keeps the file as it was", async () => {
    const adapter = sqliteAdapter({ catalog: CONTRACT_CATALOG, path: file });
    // A row that the core did not check: a link to a missing person, with the foreign keys off.
    await adapter.close();
    inspect((db) => {
      db.exec("PRAGMA foreign_keys = OFF");
      db.prepare('INSERT INTO "s-notes" ("_id", "s_person") VALUES (?, ?)').run("n1", "nobody");
    });
    const before = schemaVersion();
    const catalog = { ...CONTRACT_CATALOG, links: CONTRACT_CATALOG.links.map((link) => (link.id === "lnk-notes00000" ? { ...link, onDelete: "refuse" as const } : link)) };
    expect(() => sqliteAdapter({ catalog, path: file })).toThrow(/foreign key/);
    expect(schemaVersion()).toBe(before);
    expect(foreignKeys("s-notes")).toEqual([{ from: "s_person", table: "s-people", on_delete: "CASCADE" }]);
  });
});

describe("the feed", () => {
  it("tells the rows that a delete rule changes, after the write", async () => {
    const adapter = sqliteAdapter({ catalog: CONTRACT_CATALOG });
    const store = openDatastore({ catalog: CONTRACT_CATALOG, adapter });
    await store.write([...PEOPLE.map((one) => ({ type: "set" as const, table: "people", id: one.id, row: one })), { type: "set", table: "notes", id: "n1", row: row("n1", { person: "p2" }) }, { type: "set", table: "tasks", id: "t2", row: TASKS[1]! }]);
    const batches: unknown[] = [];
    adapter.observe!((changes) => batches.push(changes));
    await store.write([{ type: "delete", table: "tasks", id: "t2" }, { type: "delete", table: "people", id: "p2" }]);
    expect(batches).toEqual([
      [
        { type: "delete", collection: "s-tasks", id: "t2" },
        { type: "delete", collection: "s-people", id: "p2" },
        { type: "delete", collection: "s-notes", id: "n1" },
      ],
    ]);
    await store.close();
  });
});
