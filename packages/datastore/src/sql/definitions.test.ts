/**
 * The changes of the definitions in a dialect that changes the type of a column with a second column: each cell gets its new form, a
 * change that stopped continues, and a second open does nothing. The engine is SQLite, and the dialect is in `test/`. The last cases
 * have the text of the statements of Postgres, MySQL and MariaDB.
 */

import { describe, expect, it } from "vitest";
import { onePool, secondAdapter, secondDialect, type OnePool } from "../../test/second-dialect.js";
import { checkTypeChange, THINGS, TYPE_CHANGES, typedCatalog } from "../../test/type-changes.js";
import type { Catalog } from "../catalog/records.js";
import type { DatastoreRow } from "../contract/index.js";
import { MARIADB_DIALECT, MYSQL_DIALECT } from "../mysql/index.js";
import { postgresDialect } from "../postgres/index.js";
import { SQLITE_DIALECT } from "../sqlite/dialect.js";
import { CONTRACT_CATALOG, PEOPLE } from "../testing/fixtures.js";
import { undoSteps } from "./definitions.js";
import { definitionPlan, ID_COLUMN, kindOf, readState, REST_COLUMN, runNow, sqlSchema, type SqlAnswer, type SqlDialect, type SqlState, type SqlStatement } from "./index.js";

/** This function gives the values of the column of each row. */
const valuesOf = (rows: readonly DatastoreRow[]): unknown[] => rows.map(({ values }) => values["s_value"]);

/** The statements of a pool that change a definition. */
const definitionsOf = ({ done }: OnePool): string[] => done.map(({ text }) => text).filter((text) => /^(?:CREATE|ALTER|DROP)/.test(text));

/** This function does a statement on the database of a pool at once. */
async function runOn(pool: OnePool, statements: readonly SqlStatement[]): Promise<void> {
  const connection = await pool.connect();
  for (const statement of statements) await connection.run(statement);
  connection.release(false);
}

/** This function gives the steps of a change of a catalog on the store of a pool. */
function stepsTo(pool: OnePool, catalog: Catalog): readonly SqlStatement[] {
  const dialect = secondDialect("late");
  const read = ({ text }: SqlStatement): SqlAnswer => ({ rows: pool.db.prepare(text).all() as SqlAnswer["rows"], changes: 0 });
  return definitionPlan(dialect, sqlSchema(dialect, catalog), runNow(readState(dialect), read)).steps;
}

describe("a change of the type of a column", () => {
  it.each(TYPE_CHANGES)("gives each cell its new form from %s to %s", async (from, to, values) => {
    const adapter = await secondAdapter(typedCatalog(from), "late");
    await checkTypeChange(adapter, from, to, values);
    await adapter.close();
  });

  it("continues after a stop at each step", async () => {
    const next = typedCatalog("json", ["other"]);
    let count = 1;
    for (let stop = 0; stop <= count; stop++) {
      const pool = onePool();
      const first = await secondAdapter(typedCatalog("number"), "late", pool, false);
      await first.write([1, 2.5].map((value) => ({ type: "set", collection: THINGS, id: `r${value}`, row: { id: `r${value}`, values: { s_value: value } } })));
      const steps = stepsTo(pool, next);
      count = steps.length;
      await runOn(pool, steps.slice(0, stop));
      const adapter = await secondAdapter(next, "late", pool);
      expect(valuesOf(await adapter.collection(THINGS).getAll()), `after ${stop} of ${count} steps`).toEqual([1, 2.5]);
      expect(stepsTo(pool, next)).toEqual([]);
      await adapter.close();
    }
    expect(count).toBeGreaterThan(4);
  });
});

describe("the plan of the definitions", () => {
  it("is empty for a store that follows the catalog, and for a rename", async () => {
    const pool = onePool();
    const first = await secondAdapter(CONTRACT_CATALOG, "late", pool, false);
    await first.write(PEOPLE.map((row) => ({ type: "set", collection: "s-people", id: row.id, row })));
    pool.done.length = 0;
    const renamed = { ...CONTRACT_CATALOG, tables: CONTRACT_CATALOG.tables.map((table) => ({ ...table, name: `${table.name}2`, title: "New" })) };
    const second = await secondAdapter(renamed, "late", pool);
    expect(definitionsOf(pool)).toEqual([]);
    expect(await second.collection("s-people").getAll()).toEqual(PEOPLE);
    await second.close();
  });

  it("makes each new object before it drops an old one", async () => {
    const pool = onePool();
    await secondAdapter(CONTRACT_CATALOG, "late", pool, false);
    // The link of the tasks to their owner has a new delete rule, thus a new key.
    const changed = { ...CONTRACT_CATALOG, links: CONTRACT_CATALOG.links.map((link) => (link.id === "lnk-owned00000" ? { ...link, onDelete: "clear" as const } : link)) };
    pool.done.length = 0;
    const adapter = await secondAdapter(changed, "late", pool);
    expect(definitionsOf(pool).map((text) => text.replace(/fk:\w+/, "fk"))).toEqual([
      "ALTER TABLE `s-tasks` ADD CONSTRAINT `fk` FOREIGN KEY (`s_owner`) REFERENCES `s-people`(`_id`) ON DELETE SET NULL DEFERRABLE INITIALLY DEFERRED",
      "ALTER TABLE `s-tasks` DROP CONSTRAINT `fk`",
    ]);
    await adapter.close();
  });

  it.each([MYSQL_DIALECT, MARIADB_DIALECT])("makes each index and each key of a new table with the table in $system, and a key to a later table after it", (dialect) => {
    const schema = sqlSchema(dialect, CONTRACT_CATALOG);
    const empty: SqlState = { tables: new Map(), objects: new Map(), known: new Map() };
    const texts = definitionPlan(dialect, schema, empty).steps.map(({ text }) => text);
    const tables = [...schema.tables.values()];
    const later = texts.filter((text) => !text.startsWith("CREATE TABLE"));
    // The store commits each statement, so the count of the statements is the time of an open.
    expect(texts).toHaveLength(tables.length + later.length);
    expect(later.length).toBeLessThan(4);
    const made: string[] = [];
    for (const table of tables) {
      const [create, alter] = [texts.find((text) => text.startsWith(`CREATE TABLE \`${table.stored}\` `))!, later.find((text) => text.startsWith(`ALTER TABLE \`${table.stored}\` ADD `))];
      made.push(table.stored);
      for (const { part, target } of [...table.indexes, ...table.keys]) {
        const isReady = target === undefined || made.includes(target);
        expect([create.includes(`, ${part}`), alter?.includes(`ADD ${part}`) ?? false], part).toEqual([isReady, !isReady]);
      }
    }
    // Each table is there before the first statement that points to a later one.
    expect(texts.slice(0, tables.length).every((text) => text.startsWith("CREATE TABLE"))).toBe(true);
  });

  it("gives an index with no text for the table a statement of its own", () => {
    const schema = sqlSchema(MYSQL_DIALECT, CONTRACT_CATALOG);
    const table = [...schema.tables.values()].find(({ indexes }) => indexes.length > 0)!;
    const [first, ...others] = table.indexes;
    const tables = new Map([[table.stored, { ...table, indexes: [{ name: first!.name, sql: first!.sql }, ...others] }]]);
    const texts = definitionPlan(MYSQL_DIALECT, { ...schema, tables }, { tables: new Map(), objects: new Map(), known: new Map() }).steps.map(({ text }) => text);
    expect(texts[0]).not.toContain(first!.name);
    expect(texts.slice(1)).toContain(first!.sql);
  });

  it("still keeps the text of each new table in a dialect that copies a table", () => {
    const planOf = (dialect: SqlDialect): string[] => definitionPlan(dialect, sqlSchema(dialect, CONTRACT_CATALOG), { tables: new Map(), objects: new Map(), known: new Map() }).steps.map(({ text }) => text);
    expect(planOf({ ...SQLITE_DIALECT, wholeTables: true })).toEqual(planOf(SQLITE_DIALECT));
  });

  it("puts a key to an old table and to its own table in the new table, and changes the old table on its own", () => {
    const before = sqlSchema(MYSQL_DIALECT, { ...CONTRACT_CATALOG, tables: CONTRACT_CATALOG.tables.filter(({ stored }) => stored === "s-people"), links: [] });
    const all = sqlSchema(MYSQL_DIALECT, CONTRACT_CATALOG);
    const people = before.tables.get("s-people")!;
    const { types } = MYSQL_DIALECT;
    const state: SqlState = {
      tables: new Map([["s-people", new Map([[ID_COLUMN, types.id.name!], [REST_COLUMN, types.json.name!], ...all.tables.get("s-people")!.columns.map((column) => [column.stored, types[kindOf(column.type)].name!] as const)])]]),
      objects: new Map([["s-people", new Set(people.indexes.map(({ name }) => name))]]),
      known: new Map(),
    };
    const texts = definitionPlan(MYSQL_DIALECT, all, state).steps.map(({ text }) => text);
    const pointing = [...all.tables.values()].filter(({ stored, keys }) => stored !== "s-people" && keys.some(({ target }) => target === "s-people"));
    expect(pointing.length).toBeGreaterThan(0);
    for (const { stored } of pointing) expect(texts.find((text) => text.startsWith(`CREATE TABLE \`${stored}\``))).toContain("REFERENCES `s-people`");
    expect(texts.join("\n")).not.toContain("CREATE TABLE `s-people`");
  });

  it("refuses a stored name that the store cuts, and a stored name of the adapter", async () => {
    const long = { ...typedCatalog("text"), tables: [{ ...typedCatalog("text").tables[0]!, stored: "é".repeat(30) }] };
    expect(() => sqlSchema(secondDialect("late"), long)).toThrow(expect.objectContaining({ code: "BAD_CATALOG" }) as Error);
    const reserved = { ...typedCatalog("text"), columns: [{ ...typedCatalog("text").columns[0]!, stored: "_seq" }] };
    expect(() => sqlSchema(secondDialect("late"), reserved)).toThrow(/reserved/);
  });
});

describe("the undo of a change that failed", () => {
  it("drops the keys of the new tables before the first new table, and keeps each old table", () => {
    const names = (...entries: readonly string[]): ReadonlySet<string> => new Set(entries);
    const state = (tables: readonly string[], objects: Readonly<Record<string, ReadonlySet<string>>>): SqlState => ({
      tables: new Map(tables.map((stored) => [stored, new Map<string, string>()])),
      objects: new Map(Object.entries(objects)),
      known: new Map(),
    });
    const next = sqlSchema(MYSQL_DIALECT, CONTRACT_CATALOG);
    const before = sqlSchema(MYSQL_DIALECT, { ...CONTRACT_CATALOG, tables: [], columns: [], links: [] });
    // The change made three tables, and the table of the notes was there. The change stopped before it made the table of the teams.
    const first = state(["s-notes"], {});
    const now = state(["s-notes", "s-people", "s-tasks", "s-badges"], { "s-notes": names("fk:old"), "s-people": names("fk:a", "ix:a"), "s-tasks": names("fk:b") });
    const steps = undoSteps(MYSQL_DIALECT, { next, before, first, now }).map(({ text }) => text);
    expect(steps.slice(-5)).toEqual([
      "ALTER TABLE `s-people` DROP FOREIGN KEY `fk:a`",
      "ALTER TABLE `s-tasks` DROP FOREIGN KEY `fk:b`",
      "DROP TABLE `s-people`",
      "DROP TABLE `s-tasks`",
      "DROP TABLE `s-badges`",
    ]);
    expect(steps.join("\n")).not.toContain("s-notes");
  });
});

describe("the statements of a product for a new type", () => {
  /** This function gives the statements that change a store with the tables of one catalog to the tables of a second one. */
  function stepsOf(dialect: SqlDialect, before: Catalog, after: Catalog, extra: readonly string[] = []): string[] {
    const { tables } = sqlSchema(dialect, before);
    const state: SqlState = {
      tables: new Map([...tables].map(([stored, table]) => [stored, new Map([[ID_COLUMN, dialect.types.id.name!], [REST_COLUMN, dialect.types.json.name!], ...table.columns.map((column) => [column.stored, dialect.types[kindOf(column.type)].name!] as const)])])),
      objects: new Map<string, ReadonlySet<string>>([["", new Set(dialect.objects.map(({ name }) => name))], ...[...tables].map(([stored, table]) => [stored, new Set([...table.indexes, ...table.keys, ...table.triggers].map(({ name }) => name).concat(stored === THINGS ? extra : []))] as const)]),
      known: new Map(),
    };
    return definitionPlan(dialect, sqlSchema(dialect, after), state).steps.map(({ text }) => text);
  }
  const postgres = postgresDialect({ schema: "garden", writer: "w" });

  it.each([
    ["text", "json", `to_jsonb("s_value")`, "JSON_QUOTE(`s_value`)"],
    ["number", "json", `to_jsonb("s_value")`, "CAST(`s_value` AS CHAR)"],
    ["json", "number", `CAST(("s_value" #>> '{}') AS double precision)`, "CAST(IF(JSON_TYPE(`s_value`) = 'NULL', NULL, JSON_UNQUOTE(`s_value`)) AS DOUBLE)"],
    ["json", "yes-no", `CAST(("s_value" #>> '{}') AS boolean)`, "(IF(JSON_TYPE(`s_value`) = 'NULL', NULL, JSON_UNQUOTE(`s_value`)) = 'true')"],
    ["json", "text", `CAST(("s_value" #>> '{}') AS text)`, "CAST(IF(JSON_TYPE(`s_value`) = 'NULL', NULL, JSON_UNQUOTE(`s_value`)) AS CHAR)"],
  ])("changes %s to %s in one step in Postgres, and through a second column in MySQL", (from, to, inPlace, second) => {
    // Postgres makes the trigger of the feed again, because the change of a type takes each object of the table away.
    const altered = stepsOf(postgres, typedCatalog(from), typedCatalog(to));
    expect(altered.map((text) => text.split(" ").slice(0, 2).join(" "))).toEqual(["DROP TRIGGER", "ALTER TABLE", "CREATE TRIGGER"]);
    expect(altered[1]).toBe(`ALTER TABLE "garden"."${THINGS}" ALTER COLUMN "s_value" TYPE ${postgres.types[kindOf(to)].definition} USING ${inPlace}`);
    expect(stepsOf(MYSQL_DIALECT, typedCatalog(from), typedCatalog(to))).toEqual([
      `ALTER TABLE \`${THINGS}\` ADD COLUMN \`s_value:new\` ${MYSQL_DIALECT.types[kindOf(to)].definition}`,
      `UPDATE \`${THINGS}\` SET \`s_value:new\` = ${second} WHERE \`s_value\` IS NOT NULL`,
      `ALTER TABLE \`${THINGS}\` DROP COLUMN \`s_value\``,
      `ALTER TABLE \`${THINGS}\` RENAME COLUMN \`s_value:new\` TO \`s_value\``,
    ]);
  });

  it("drops an index with the words of each product, and has no step for the same catalog", () => {
    const catalog = typedCatalog("text");
    expect(stepsOf(postgres, catalog, catalog, ["ix:old"])).toEqual(['DROP INDEX "garden"."ix:old"']);
    expect(stepsOf(MYSQL_DIALECT, catalog, catalog, ["ix:old", "fk:old"])).toEqual([`ALTER TABLE \`${THINGS}\` DROP FOREIGN KEY \`fk:old\``, `DROP INDEX \`ix:old\` ON \`${THINGS}\``]);
    expect(stepsOf(MARIADB_DIALECT, catalog, catalog)).toEqual([]);
  });

  it("makes a unique index for a long text with its hash in MySQL, and with the text in MariaDB", () => {
    const catalog: Catalog = { ...typedCatalog("text"), keys: [{ id: "key-value00000", name: "value", container: "tbl-things0000", fields: ["col-value00000"] }] };
    const indexOf = (dialect: SqlDialect): string | undefined => sqlSchema(dialect, catalog).tables.get(THINGS)!.indexes.find(({ name }) => name.startsWith("ux:"))?.sql;
    expect(indexOf(MYSQL_DIALECT)).toContain("((SHA2(`s_value`, 256)))");
    expect(indexOf(MARIADB_DIALECT)).toContain("(`s_value`)");
  });
});
