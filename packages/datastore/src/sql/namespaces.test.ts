/** The schemas of the namespaces in the dialect of Postgres: the statements of a new namespace, of a move, and of the texts of a person. */

import { describe, expect, it } from "vitest";
import type { Catalog } from "../catalog/records.js";
import { postgresDialect } from "../postgres/dialect.js";
import { secondDialect } from "../../test/second-dialect.js";
import { CONTRACT_CATALOG } from "../testing/fixtures.js";
import { definitionPlan, followPlan, readState, type SqlState } from "./definitions.js";
import { kindOf, tableName, type SqlDialect } from "./dialect.js";
import { FEATURES_TABLE } from "./features/plan.js";
import { dropText, makeText } from "./features/write.js";
import { runNow, type SqlRecord } from "./program.js";
import { ID_COLUMN, REST_COLUMN, sqlSchema, type SqlSchema } from "./tables.js";

const base = postgresDialect({ schema: "garden", writer: "w" });
const [SHOP, STORE] = [{ id: "nsp-shop000000", name: "shop", stored: "s-shop" }, { id: "nsp-store00000", name: "store", stored: "s-store" }];

/** This function gives the catalog of the suite with two namespaces, and with some tables in them. */
const placed = (places: Readonly<Record<string, string>>, namespaces: Catalog["namespaces"] = [SHOP, STORE]): Catalog => ({
  ...CONTRACT_CATALOG,
  namespaces: namespaces!,
  tables: CONTRACT_CATALOG.tables.map((table) => (places[table.stored] === undefined ? table : { ...table, namespace: places[table.stored]! })),
});

/** This function gives the state of a store that follows a catalog. */
function stateOf({ dialect, tables }: SqlSchema): SqlState {
  return {
    tables: new Map([...tables].map(([stored, table]) => [stored, new Map([[ID_COLUMN, dialect.types.id.name!], [REST_COLUMN, dialect.types.json.name!], ...table.columns.map((column) => [column.stored, dialect.types[kindOf(column.type)].name!] as const)])])),
    objects: new Map<string, ReadonlySet<string>>([["", new Set(dialect.objects.map(({ name }) => name))], ...[...tables].map(([stored, table]) => [stored, new Set([...table.indexes, ...table.keys, ...table.triggers].map(({ name }) => name))] as const)]),
    places: new Map([...tables.keys()].map((stored) => [stored, dialect.schemas?.get(stored) ?? dialect.schema!])),
    known: new Map(),
  };
}

/** This function gives the statements that change a store from one catalog to a second one. */
function stepsOf(before: Catalog, after: Catalog, dialect: SqlDialect = base): string[] {
  const next = sqlSchema(dialect, after);
  return definitionPlan(next.dialect, next, stateOf(sqlSchema(dialect, before))).steps.map(({ text }) => text);
}

describe("the tables of a namespace", () => {
  it("are in a schema of their own, and a link goes from one schema to the other", () => {
    const { tables, dialect } = sqlSchema(base, placed({ "s-teams": SHOP.id }));
    expect(tables.get("s-teams")!.create).toMatch(/^CREATE TABLE "garden:s-shop"\."s-teams" /);
    expect(tables.get("s-people")!.create).toMatch(/^CREATE TABLE "garden"\."s-people" /);
    expect(tables.get("s-members")!.keys.some(({ sql }) => /^ALTER TABLE "garden"\."s-members" .* REFERENCES "garden:s-shop"\."s-teams"/.test(sql))).toBe(true);
    expect(tables.get("s-teams")!.triggers[0]!.sql).toMatch(/ ON "garden:s-shop"\."s-teams" FOR EACH ROW EXECUTE FUNCTION "garden"\."tell:/);
    // The catalog of the store is always in the first schema.
    expect(tableName(dialect, "catalog-tables")).toBe('"garden"."catalog-tables"');
  });

  it("stay in the first schema in a dialect with no schemas, because the namespace is only in the catalog", () => {
    const next = placed({ "s-teams": SHOP.id });
    expect([...sqlSchema(secondDialect("late"), next).tables.values()].map(({ create }) => create)).toEqual([...sqlSchema(secondDialect("late"), CONTRACT_CATALOG).tables.values()].map(({ create }) => create));
  });

  it("have a schema with a short name when the name of the namespace is too long", () => {
    const long = { ...SHOP, stored: `s-${"é".repeat(40)}` };
    const [name] = [...sqlSchema(base, placed({ "s-teams": SHOP.id }, [long])).dialect.schemas!.values()];
    expect(name).toMatch(/^namespace:[0-9a-f]{24}$/);
  });
});

describe("a change of a namespace", () => {
  it("makes the schema of a new namespace one time, and none for a dropped one", () => {
    expect(stepsOf(CONTRACT_CATALOG, placed({}))).toEqual(['CREATE SCHEMA "garden:s-shop"', 'CREATE SCHEMA "garden:s-store"']);
    expect(stepsOf(placed({}), placed({}))).toEqual([]);
    expect(stepsOf(CONTRACT_CATALOG, placed({}, [{ ...SHOP, dropped: true }]))).toEqual([]);
  });

  it("moves a table with one statement, and makes no index, key or trigger again", () => {
    expect(stepsOf(placed({}), placed({ "s-teams": SHOP.id }))).toEqual(['ALTER TABLE "garden"."s-teams" SET SCHEMA "garden:s-shop"']);
    expect(stepsOf(placed({ "s-teams": SHOP.id }), placed({ "s-teams": STORE.id }))).toEqual(['ALTER TABLE "garden:s-shop"."s-teams" SET SCHEMA "garden:s-store"']);
    expect(stepsOf(placed({ "s-teams": SHOP.id }), placed({}))).toEqual(['ALTER TABLE "garden:s-shop"."s-teams" SET SCHEMA "garden"']);
  });

  it("makes the schema and moves the table before it changes the table", () => {
    const next = placed({ "s-teams": SHOP.id }, [SHOP]);
    const teams = CONTRACT_CATALOG.tables.find(({ stored }) => stored === "s-teams")!;
    const steps = stepsOf(CONTRACT_CATALOG, { ...next, columns: [...next.columns, { id: "col-teamsize00", table: teams.id, name: "size", stored: "s_size", type: "number", order: 9 }] });
    expect(steps).toEqual(['CREATE SCHEMA "garden:s-shop"', 'ALTER TABLE "garden"."s-teams" SET SCHEMA "garden:s-shop"', 'ALTER TABLE "garden:s-shop"."s-teams" ADD COLUMN "s_size" double precision']);
  });

  it("drops an index in the schema of its table", () => {
    const withKey = (key: boolean): Catalog => ({ ...placed({ "s-teams": SHOP.id }), keys: key ? [{ id: "key-teamtitle0", container: "tbl-teams00000", name: "title", fields: [CONTRACT_CATALOG.columns.find(({ table }) => table === "tbl-teams00000")!.id] }] : [] });
    expect(stepsOf(withKey(true), withKey(false))).toEqual([expect.stringMatching(/^DROP INDEX "garden:s-shop"\."ux:[0-9a-f]{24}"$/)]);
  });
});

describe("the state of a store with namespaces", () => {
  /** This function gives the rows that a store gives for its state. The kind of an object is only a word, because the reader finds an object by its name. */
  const rowsOf = ({ tables, objects, places }: SqlState): SqlRecord[] => [
    ...[...tables].flatMap(([owner, columns]) => [...columns].map(([name, type]) => ({ kind: "column", owner, name, type }))),
    ...[...objects].flatMap(([owner, names]) => [...names].map((name) => ({ kind: "object", owner, name, type: "" }))),
    ...[...places!].map(([owner, name]) => ({ kind: "place", owner, name, type: "" })),
  ];
  /** This function plans the change of a store from the rows of its state. */
  const plannedFrom = (rows: readonly SqlRecord[], after: Catalog, dialect: SqlDialect = base): string[] => {
    const next = sqlSchema(dialect, after);
    return definitionPlan(next.dialect, next, runNow(readState(next.dialect), () => ({ rows, changes: 0 }))).steps.map(({ text }) => text);
  };

  it("has the schema of each table, so only a table in a different schema moves", () => {
    const rows = rowsOf(stateOf(sqlSchema(base, placed({ "s-teams": SHOP.id }))));
    expect(plannedFrom(rows, placed({ "s-teams": SHOP.id }))).toEqual([]);
    expect(plannedFrom(rows, placed({}))).toEqual(['ALTER TABLE "garden:s-shop"."s-teams" SET SCHEMA "garden"']);
    expect(plannedFrom(rows, placed({ "s-teams": SHOP.id, "s-notes": STORE.id }))).toEqual(['ALTER TABLE "garden"."s-notes" SET SCHEMA "garden:s-store"']);
  });

  it("moves a table back for an older catalog, which does not have the namespace, and makes no second table", () => {
    const rows = rowsOf(stateOf(sqlSchema(base, placed({ "s-teams": SHOP.id }))));
    expect(plannedFrom(rows, CONTRACT_CATALOG)).toEqual(['ALTER TABLE "garden:s-shop"."s-teams" SET SCHEMA "garden"']);
    // The statement of the state looks in the schemas of the catalog, and for each table whose trigger calls the function of this store.
    expect(base.state).toMatch(/^WITH own AS \(SELECT c\.oid .*? WHERE n\.nspname IN \('garden'\) UNION SELECT f\.tgrelid .*? WHERE n\.nspname = 'garden' AND p\.proname LIKE 'tell:%'\) SELECT 'column'/);
    // It looks one time, and each part about a table starts from that list. So the server does not read the columns of the other schemas.
    expect(base.state.match(/f\.tgrelid/g)).toHaveLength(1);
    expect(base.state.match(/ FROM own JOIN /g)).toHaveLength(5);
    expect(base.state.match(/ FROM pg_catalog\.pg_(?:attribute|index|constraint)/g)).toBeNull();
    expect(base.state).toContain("SELECT 'place'");
  });

  it("moves a table before the drop of its feature, because the drop names the new schema", () => {
    const teams = CONTRACT_CATALOG.tables.find(({ stored }) => stored === "s-teams")!;
    const withIndex = (catalog: Catalog): Catalog => ({ ...catalog, features: [{ id: "fea-teamtitle0", kind: "index", name: "by title", stored: "by title", dialect: "postgresql", container: teams.id, text: "(s_title)" }] });
    const before = sqlSchema(base, withIndex(CONTRACT_CATALOG));
    const next = placed({ "s-teams": SHOP.id }, [SHOP]);
    const after = sqlSchema(base, withIndex({ ...next, columns: [...next.columns, { id: "col-teamsize00", table: teams.id, name: "size", stored: "s_size", type: "number", order: 9 }] }));
    const rows = [...rowsOf(stateOf(before)), { kind: "column", owner: FEATURES_TABLE, name: "unit", type: "text" }];
    const units = before.features.map((unit) => ({ unit: JSON.stringify(unit) }));
    const { steps } = runNow(followPlan(after.dialect, after), ({ text }) => ({ rows: text === after.dialect.state ? rows : units, changes: 0 }));
    expect(steps.map(({ text }) => text).filter((text) => !/set_config|_datastore_features/.test(text))).toEqual([
      'CREATE SCHEMA "garden:s-shop"',
      'ALTER TABLE "garden"."s-teams" SET SCHEMA "garden:s-shop"',
      'DROP INDEX "garden:s-shop"."by title"',
      'ALTER TABLE "garden:s-shop"."s-teams" ADD COLUMN "s_size" double precision',
      'CREATE INDEX "by title" ON "garden:s-shop"."s-teams" (s_title)',
    ]);
  });

  it("does not take the schema of a table for an object of the table, also when its name starts as the name of a key", () => {
    const dialect = postgresDialect({ schema: "fk:garden", writer: "w" });
    const rows = rowsOf(stateOf(sqlSchema(dialect, placed({}))));
    expect(plannedFrom(rows, placed({}), dialect)).toEqual([]);
  });
});

describe("the names of the indexes, the keys and the triggers", () => {
  it("do not change with the schema of the table, and stay as they are in the stores of today", () => {
    const namesOf = (catalog: Catalog): string[] => [...sqlSchema(base, catalog).tables.values()].flatMap((table) => [...table.indexes, ...table.keys, ...table.triggers].map(({ name }) => name));
    expect(namesOf(placed({ "s-teams": SHOP.id, "s-members": STORE.id }))).toEqual(namesOf(placed({})));
    const members = sqlSchema(base, CONTRACT_CATALOG).tables.get("s-members")!;
    expect([...members.indexes, ...members.keys, ...members.triggers].map(({ name }) => name)).toMatchInlineSnapshot(`
      [
        "ix:4eedfdd4084dc8156667c909",
        "ix:e364aeaae209546437bf4986",
        "ux:ac09b59932246b1d0b36eb6a",
        "fk:bbaf5667f981d7bce3b550d9",
        "fk:1ac0864d5609cd1e5cb82ba1",
        "feed:725de4435bd478404d734c0d",
      ]
    `);
  });
});

describe("the texts of a person and the features", () => {
  it("find the tables of each namespace, and a dropped one too, with no schema in the text", () => {
    const { dialect } = sqlSchema(base, placed({}, [SHOP, { ...STORE, dropped: true }]));
    const search = `SELECT set_config('search_path', quote_ident('garden') || ', ' || quote_ident('garden:s-shop') || ', ' || quote_ident('garden:s-store'), true)`;
    expect(dialect.features!.place.map(({ text }) => text)).toEqual([search]);
    expect(dialect.native!.reads.begin.at(-1)!.text).toBe(search);
    expect(dialect.state).toContain(`n.nspname IN ('garden', 'garden:s-shop', 'garden:s-store')`);
  });

  it("use the schema of the table for the index of a feature", () => {
    const { dialect } = sqlSchema(base, placed({ "s-teams": SHOP.id }));
    const index = { kind: "index", stored: "by title", owner: "s-teams", text: "(s_title)" } as const;
    expect(makeText(dialect, index)).toBe('CREATE INDEX "by title" ON "garden:s-shop"."s-teams" (s_title)');
    expect(dropText(dialect, index)).toBe('DROP INDEX "garden:s-shop"."by title"');
  });
});
