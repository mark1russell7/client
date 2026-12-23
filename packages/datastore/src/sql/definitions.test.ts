/**
 * The changes of the definitions in a dialect that changes the type of a column with a second column: each cell gets its new form, a
 * change that stopped continues, and a second open does nothing. The engine is SQLite, and the dialect is in `test/`.
 */

import { describe, expect, it } from "vitest";
import { onePool, secondAdapter, secondDialect, type OnePool } from "../../test/second-dialect.js";
import { checkTypeChange, THINGS, TYPE_CHANGES, typedCatalog } from "../../test/type-changes.js";
import type { Catalog } from "../catalog/records.js";
import type { DatastoreRow } from "../contract/index.js";
import { CONTRACT_CATALOG, PEOPLE } from "../testing/fixtures.js";
import { definitionPlan, readState, runNow, sqlSchema, type SqlAnswer, type SqlStatement } from "./index.js";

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

  it("refuses a stored name that the store cuts, and a stored name of the adapter", async () => {
    const long = { ...typedCatalog("text"), tables: [{ ...typedCatalog("text").tables[0]!, stored: "é".repeat(30) }] };
    expect(() => sqlSchema(secondDialect("late"), long)).toThrow(expect.objectContaining({ code: "BAD_CATALOG" }) as Error);
    const reserved = { ...typedCatalog("text"), columns: [{ ...typedCatalog("text").columns[0]!, stored: "_seq" }] };
    expect(() => sqlSchema(secondDialect("late"), reserved)).toThrow(/reserved/);
  });
});
