/**
 * The reader of a SQLite file and the import of its definitions. Plain SQL makes each database, so no code of this package
 * makes the tables. Each case changes the file with SQL, as a different program does, and reads the drift.
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openDatabase } from "@mark1russell7/sqlite";
import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { catalogs } from "../../test/arbitraries.js";
import { checkCatalog, fieldsOf, recordsIn, type Catalog } from "../catalog/index.js";
import { openDatastore } from "../contract/index.js";
import { memoryAdapter } from "../memory/index.js";
import { sqliteAdapter } from "../sqlite/index.js";
import { CONTRACT_CATALOG } from "../testing/fixtures.js";
import { definitionsHash, driftOf, importCatalog, withDefinitions, type StoreDefinitions } from "./index.js";
import { sqliteDefinitions, sqliteReader } from "./sqlite.js";

const WORKSPACE = "shop";

/** A shop with each kind of a definition that a catalog can hold. */
const SHOP = `
  CREATE TABLE customers (id INTEGER PRIMARY KEY, email VARCHAR(80) NOT NULL UNIQUE, born DATE, active BOOLEAN NOT NULL, profile JSON);
  CREATE TABLE orders (
    id INTEGER PRIMARY KEY,
    customer INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    helper INTEGER REFERENCES customers ON DELETE SET NULL,
    total REAL,
    made TIMESTAMP
  );
  CREATE TABLE lines (orderId INTEGER REFERENCES orders(id), place INTEGER, words TEXT, PRIMARY KEY (orderId, place));
  CREATE TABLE cards (customer INTEGER UNIQUE REFERENCES customers(id), code BLOB, anything);
  CREATE INDEX orders_by_time ON orders (made, total);
`;

/** This function makes a database in memory with plain SQL, and gives its definitions. */
function read(...scripts: string[]): StoreDefinitions {
  const db = openDatabase(":memory:");
  try {
    for (const script of scripts) db.exec(script);
    return sqliteDefinitions(db);
  } finally {
    db.close();
  }
}

/** This function gives the parts of a container in the words of a person. */
function words(catalog: Catalog, name: string) {
  const table = catalog.tables.find((one) => one.name === name)!;
  const fields = fieldsOf(catalog, table.id);
  const nameOf = (id: string): string => fields.find((field) => field.id === id)!.name;
  const parts = <T extends { readonly container: string; readonly name: string; readonly fields: readonly string[] }>(records: readonly T[]) => Object.fromEntries(records.filter(({ container }) => container === table.id).map((part) => [part.name, part.fields.map(nameOf)]));
  return {
    fields: Object.fromEntries(catalog.columns.filter((column) => column.table === table.id).map(({ name: column, type, required }) => [column, required === true ? `${type}!` : type])),
    keys: parts(recordsIn(catalog, "keys")),
    indexes: parts(recordsIn(catalog, "indexes")),
  };
}

describe("the import of a database made by plain SQL", () => {
  const { catalog, notes, inferred, changes } = importCatalog(read(SHOP), { workspace: WORKSPACE });

  it("gives a good catalog with each table, field, key and index", () => {
    expect(checkCatalog(catalog)).toEqual({ ok: true, problems: [] });
    expect(catalog.tables.map(({ name, stored, kind }) => [name, stored, kind])).toEqual(["cards", "customers", "lines", "orders"].map((name) => [name, name, "table"]));
    expect(words(catalog, "customers")).toEqual({ fields: { id: "number!", email: "text!", born: "date", active: "yes-no!", profile: "json" }, keys: { primary: ["id"], email: ["email"] }, indexes: {} });
    expect(words(catalog, "orders")).toEqual({ fields: { id: "number!", customer: "ref!", helper: "ref", total: "number", made: "text" }, keys: { primary: ["id"] }, indexes: { orders_by_time: ["made", "total"] } });
    expect(words(catalog, "lines").keys).toEqual({ primary: ["orderId", "place"] });
    expect(words(catalog, "cards").fields).toEqual({ customer: "ref", code: "binary", anything: "any" });
    expect([notes, inferred]).toEqual([[], []]);
  });

  it("gives a link for each foreign key, with its delete rule", () => {
    const nameOf = (id: string): string => catalog.tables.find((table) => table.id === id)!.name;
    expect(catalog.links.map(({ cardinality, left, right, onDelete }) => [nameOf(right.table), nameOf(left.table), left.name, cardinality, onDelete])).toEqual([
      ["cards", "customers", "cards", "one-to-one", "refuse"],
      ["lines", "orders", "lines", "one-to-many", "refuse"],
      ["orders", "customers", "orders", "one-to-many", "cascade"],
      ["orders", "customers", "orders 2", "one-to-many", "clear"],
    ]);
  });

  it("gives the same ids each time, and the change makes the same catalog", () => {
    expect(importCatalog(read(SHOP), { workspace: WORKSPACE }).catalog).toEqual(catalog);
    expect(changes).toEqual([{ op: "set-records", tables: catalog.tables, columns: catalog.columns, links: catalog.links, keys: catalog.keys, indexes: catalog.indexes }]);
    expect(importCatalog(read(SHOP), { workspace: WORKSPACE, base: catalog })).toEqual({ catalog, changes: [], inferred: [], notes: [] });
  });

  it("adds a new table to a catalog, and gives it a free name", () => {
    const [first, ...others] = catalog.tables;
    const base = { ...catalog, tables: [{ ...first!, name: "Plants" }, ...others] };
    const next = importCatalog(read(SHOP, "CREATE TABLE plants (name TEXT)"), { workspace: WORKSPACE, base });
    expect(checkCatalog(next.catalog).problems).toEqual([]);
    expect(next.catalog.tables.at(-1)).toMatchObject({ name: "plants 2", stored: "plants" });
  });

  it("names each part that a catalog cannot hold", () => {
    const { catalog: made, notes: found } = importCatalog(
      read(`
        CREATE TABLE pairs (a INTEGER, b INTEGER, twice INTEGER AS (a * 2), PRIMARY KEY (a, b));
        CREATE TABLE users (a INTEGER, b INTEGER, code TEXT UNIQUE, other TEXT REFERENCES users(code), gone INTEGER REFERENCES absent(id), FOREIGN KEY (a, b) REFERENCES pairs(a, b));
        CREATE TABLE notes (id INTEGER PRIMARY KEY, up INTEGER REFERENCES notes ON DELETE SET DEFAULT, must INTEGER NOT NULL REFERENCES notes(id) ON DELETE SET NULL);
        CREATE INDEX some ON users (code) WHERE a > 1;
        CREATE UNIQUE INDEX small ON users (lower(code));
        CREATE VIEW people AS SELECT * FROM users;
        CREATE VIRTUAL TABLE words USING fts5(body);
      `),
      { workspace: WORKSPACE },
    );
    expect(checkCatalog(made).problems).toEqual([]);
    expect(found.map(({ container = "", note }) => `${container}: ${note}`)).toEqual([
      ": The view people is not in the definitions",
      ": The virtual table words is not in the definitions",
      "notes: The foreign key of up to notes has the action SET DEFAULT. The catalog has the rule refuse",
      "pairs: SQLite calculates the column twice. The catalog has it as a column with values",
      "users: The index some has a filter or an expression, so it is a feature of the store",
      "users: The index small has a filter or an expression, so it is a feature of the store",
      "users: The foreign key of other to users does not point to the primary key of a table, and a link does",
      "users: The foreign key of gone to absent does not point to the primary key of a table, and a link does",
      "users: The foreign key of a, b to pairs has many columns, and a link has one",
    ]);
    expect(made.links.map(({ onDelete }) => onDelete)).toEqual(["refuse", "refuse"]);
  });

  it("tells when a column points to a table that the catalog has already", () => {
    const base = importCatalog(read("CREATE TABLE a (id INTEGER PRIMARY KEY)"), { workspace: WORKSPACE }).catalog;
    const next = importCatalog(read("CREATE TABLE a (id INTEGER PRIMARY KEY)", "CREATE TABLE b (a INTEGER REFERENCES a)"), { workspace: WORKSPACE, base });
    expect(next.notes).toEqual([{ container: "b", note: "The column a points to the table a, and the import has no such table. The column is not a link" }]);
    expect(checkCatalog(next.catalog).problems).toEqual([]);
  });
});

describe("the drift check of a SQLite database", () => {
  const { catalog } = importCatalog(read(SHOP), { workspace: WORKSPACE });
  const drift = (...sql: string[]) => driftOf(catalog, read(SHOP, ...sql)).map(({ kind, part, container, name, property, catalog: ours, store }) => [`${kind} ${part} ${container}.${name}${property === undefined ? "" : ` ${property}`}`, ours, store]);

  it("finds nothing when the two agree", () => {
    expect(drift()).toEqual([]);
  });

  it.each<[string, string, unknown[][]]>([
    ["a new column", "ALTER TABLE customers ADD COLUMN colour TEXT", [["extra field customers.colour", null, "TEXT"]]],
    ["a column that went", "DROP INDEX orders_by_time; ALTER TABLE orders DROP COLUMN total", [["missing field orders.total", "number", null], ["missing index orders.made, total", "an index of the values", null]]],
    ["a new name of a column", "ALTER TABLE customers RENAME COLUMN born TO birthday", [["missing field customers.born", "date", null], ["extra field customers.birthday", null, "DATE"]]],
    ["a new table", "CREATE TABLE extra (a)", [["extra container extra.extra", null, "table"]]],
    ["a table that went", "DROP TABLE cards", [["missing container cards.cards", "table", null]]],
    ["a new index", "CREATE INDEX by_total ON orders (total)", [["extra index orders.total", null, "the index by_total"]]],
    ["an index that went", "DROP INDEX orders_by_time", [["missing index orders.made, total", "an index of the values", null]]],
    ["a new key", "CREATE UNIQUE INDEX one ON orders (total)", [["extra key orders.total", null, "the key one"]]],
    [
      "a table with other definitions",
      "DROP TABLE cards; CREATE TABLE cards (customer INTEGER REFERENCES orders(id) ON DELETE CASCADE, code INTEGER NOT NULL REFERENCES customers, anything)",
      [
        ["different field cards.code type", "binary", "INTEGER"],
        ["different field cards.code required", "optional", "required"],
        ["different link cards.customer target", "customers", "orders"],
        ["different link cards.customer delete rule", "refuse", "cascade"],
        ["extra link cards.code", null, "to customers, refuse"],
        ["missing key cards.customer", "a key", null],
      ],
    ],
    [
      "an optional column, a column with no type and a second index of a key",
      "DROP TABLE cards; CREATE TABLE cards (customer INTEGER UNIQUE REFERENCES customers(id), code BLOB, anything, loose); CREATE UNIQUE INDEX again ON cards (customer); DROP TABLE orders; CREATE TABLE orders (id INTEGER PRIMARY KEY, customer INTEGER REFERENCES customers(id) ON DELETE CASCADE, helper INTEGER REFERENCES customers ON DELETE SET NULL, total REAL, made TIMESTAMP); CREATE INDEX orders_by_time ON orders (made, total)",
      [["extra field cards.loose", null, "no type"], ["different field orders.customer required", "required", "optional"]],
    ],
    ["a link that went", "DROP TABLE cards; CREATE TABLE cards (customer INTEGER UNIQUE, code BLOB, anything)", [["missing link cards.customer", "to customers, refuse", null]]],
  ])("shows %s with the two values", (_name, sql, expected) => {
    expect(drift(sql)).toEqual(expected);
  });

  it("does not ask a store for the keys and the links that the core holds", () => {
    const bare = read(SHOP, "DROP TABLE cards; CREATE TABLE cards (customer INTEGER, code BLOB, anything)");
    const { capabilities } = memoryAdapter();
    const inCore = { ...capabilities, unique: { ...capabilities.unique, level: "core" as const }, keys: { ...capabilities.keys, level: "core" as const } };
    expect(driftOf(catalog, bare).map(({ kind, part, name }) => [kind, part, name])).toEqual([["missing", "link", "customer"], ["missing", "key", "customer"]]);
    expect(driftOf(catalog, bare, { capabilities: inCore })).toEqual([]);
  });

  it("does not show the parts that a person dropped from the catalog", () => {
    const gone = { ...catalog, tables: catalog.tables.map((table) => (table.stored === "lines" ? { ...table, dropped: true as const } : table)), columns: catalog.columns.map((column) => (column.stored === "born" ? { ...column, dropped: true as const } : column)) };
    expect(driftOf(gone, read(SHOP))).toEqual([]);
  });

  it("changes the hash for a change of a definition only", () => {
    const hash = definitionsHash(read(SHOP));
    expect(definitionsHash(read(SHOP, "INSERT INTO customers VALUES (1, 'a', NULL, 1, NULL)"))).toBe(hash);
    expect(definitionsHash(read(SHOP, "ALTER TABLE customers ADD COLUMN colour TEXT"))).not.toBe(hash);
  });
});

describe("the reader with the adapter of SQLite", () => {
  let folder: string;
  beforeAll(() => {
    folder = mkdtempSync(join(tmpdir(), "ds-import-"));
  });
  afterAll(() => rmSync(folder, { recursive: true, force: true }));

  it("finds no drift in a file that the adapter made, for random catalogs", async () => {
    let run = 0;
    await fc.assert(
      fc.asyncProperty(fc.oneof(catalogs, fc.constant(CONTRACT_CATALOG)), async (catalog) => {
        const path = join(folder, `${run++}.db`);
        const store = openDatastore({ catalog, adapter: withDefinitions(sqliteAdapter({ path, catalog }), sqliteReader(path)) });
        try {
          const definitions = await store.definitions();
          expect(driftOf(catalog, definitions, { capabilities: store.capabilities })).toEqual([]);
        } finally {
          await store.close();
        }
      }),
      { seed: seedOf("datastore: the drift of the adapter of SQLite"), numRuns: 40 },
    );
  });

  it("shows a change that a different program made in the file", async () => {
    const path = join(folder, "outside.db");
    const store = openDatastore({ catalog: CONTRACT_CATALOG, adapter: withDefinitions(sqliteAdapter({ path, catalog: CONTRACT_CATALOG }), sqliteReader(path)) });
    const other = openDatabase(path, { busyTimeoutMs: 1000 });
    other.exec('ALTER TABLE "s-people" ADD COLUMN outside TEXT; DROP INDEX "ux:s-badges:s_person"');
    other.close();
    expect(driftOf(CONTRACT_CATALOG, await store.definitions(), { capabilities: store.capabilities }).map(({ kind, part, name, catalog, store: found }) => [kind, part, name, catalog, found])).toEqual([
      ["extra", "field", "outside", null, "TEXT"],
      ["missing", "key", "s_person", "a link from one to one", null],
    ]);
    await store.close();
  });
});
