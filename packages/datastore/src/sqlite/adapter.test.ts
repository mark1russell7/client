/** The tests of the edges of the SQLite adapter: tables that it does not know, a file of a different program and a bad change. */

import { MAX_QUERY_ROWS } from "@mark1russell7/coeval/query";
import { openDatabase } from "@mark1russell7/sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Catalog } from "../catalog/index.js";
import { CONTRACT_CATALOG, PEOPLE, row } from "../testing/fixtures.js";
import { sqliteAdapter } from "./index.js";

let folder: string;
let file: string;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "datastore-sqlite-"));
  file = join(folder, "store.db");
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

/** The catalog with a different cardinality of the link of the badges. */
const withBadgeLink = (cardinality: "one-to-one" | "one-to-many"): Catalog => ({
  ...CONTRACT_CATALOG,
  links: CONTRACT_CATALOG.links.map((link) => (link.id === "lnk-badge00000" ? { ...link, cardinality } : link)),
});

describe("the SQLite adapter", () => {
  it("gives an empty collection for a table that the catalog does not have, and refuses a write to it", async () => {
    const adapter = sqliteAdapter({ catalog: CONTRACT_CATALOG });
    const missing = adapter.collection("s-nothing");
    expect([await missing.get("a"), await missing.getAll(), await missing.getIds!(), await missing.size(), await missing.has("a")]).toEqual([undefined, [], [], 0, false]);
    await expect(adapter.write([{ type: "set", collection: "s-nothing", id: "a", row: { id: "a", values: {} } }])).rejects.toMatchObject({ code: "NO_TABLE" });
    await adapter.close();
    await adapter.close();
  });

  it("keeps a cell with no column, and gives the entries, the ids and a batch of rows", async () => {
    const adapter = sqliteAdapter({ catalog: CONTRACT_CATALOG });
    const odd = { id: "p1", values: { s_name: "Ada", other: { deep: [1] } } };
    await adapter.write([{ type: "set", collection: "s-people", id: "p1", row: odd }]);
    const people = adapter.collection("s-people");
    expect(await people.get("p1")).toEqual(odd);
    expect(await people.getEntries!()).toEqual([["p1", odd]]);
    expect(await people.getIds!()).toEqual(["p1"]);
    expect([...(await people.getBatch(["p1", "p9"]))]).toEqual([["p1", odd]]);
    expect(await people.find((one) => one.id === "p1")).toEqual([odd]);
    await adapter.close();
  });

  it("keeps a cell with no column when a new delete rule copies the table", async () => {
    const adapter = sqliteAdapter({ catalog: CONTRACT_CATALOG, path: file });
    const odd = { id: "t1", values: { s_title: "Paint", s_points: 2, other: { deep: [1] } } };
    await adapter.write([{ type: "set", collection: "s-tasks", id: "t1", row: odd }]);
    const after: Catalog = { ...CONTRACT_CATALOG, links: CONTRACT_CATALOG.links.map((link) => (link.left.name === "owned" ? { ...link, onDelete: "clear" } : link)) };
    await adapter.reshape!({ before: CONTRACT_CATALOG, after });
    expect(await adapter.collection("s-tasks").getAll()).toEqual([odd]);
    await adapter.close();
  });

  it("copies the rows of a table of a different program into a STRICT table", async () => {
    const db = openDatabase(file);
    db.exec('CREATE TABLE "s-people" ("_id" TEXT PRIMARY KEY, "s_name" TEXT, "s_extra" TEXT)');
    db.prepare('INSERT INTO "s-people" ("_id", "s_name", "s_extra") VALUES (?, ?, ?)').run("p1", "Ada", "x");
    db.close();
    const adapter = sqliteAdapter({ catalog: CONTRACT_CATALOG, path: file });
    expect(await adapter.collection("s-people").getAll()).toEqual([row("p1", { name: "Ada" })]);
    await adapter.close();
  });

  it("drops the unique index of a link that is not one to one, and refuses a change to one to one over two equal values", async () => {
    const adapter = sqliteAdapter({ catalog: withBadgeLink("one-to-one"), path: file });
    await adapter.reshape!({ before: withBadgeLink("one-to-one"), after: withBadgeLink("one-to-many") });
    await adapter.write([{ type: "set", collection: "s-people", id: "p1", row: row("p1", { name: "Ada" }) }]);
    await adapter.write(["b1", "b2"].map((id) => ({ type: "set" as const, collection: "s-badges", id, row: row(id, { person: "p1" }) })));
    await expect(adapter.reshape!({ before: withBadgeLink("one-to-many"), after: withBadgeLink("one-to-one") })).rejects.toMatchObject({ code: "BAD_ROWS" });
    expect((await adapter.collection("s-badges").getAll()).map(({ id }) => id)).toEqual(["b1", "b2"]);
    await adapter.close();
  });

  it("reads the cell of a column that a change adds after the first read of the table", async () => {
    // On Node.js 22, a kept statement of the read before the change gave the row without the new cell
    const adapter = sqliteAdapter({ catalog: CONTRACT_CATALOG });
    const people = adapter.collection("s-people");
    const write = (values: Record<string, unknown>) => adapter.write([{ type: "set", collection: "s-people", id: "p1", row: { id: "p1", values } }]);
    await write({ s_name: "Ada" });
    expect([await people.get("p1"), await people.getAll()]).toEqual([{ id: "p1", values: { s_name: "Ada" } }, [{ id: "p1", values: { s_name: "Ada" } }]]);
    const after: Catalog = { ...CONTRACT_CATALOG, columns: [...CONTRACT_CATALOG.columns, { id: "col-nickname00", table: "tbl-people0000", name: "nickname", stored: "s_nickname", type: "text", order: 90 }] };
    await adapter.reshape!({ before: CONTRACT_CATALOG, after });
    const values = { s_name: "Ada", s_nickname: "A" };
    await write(values);
    expect([await people.get("p1"), await people.getAll()]).toEqual([{ id: "p1", values }, [{ id: "p1", values }]]);
    await adapter.close();
  });

  it("stops at one row more than the most rows of a plan, and keeps a smaller limit of the query", async () => {
    const adapter = sqliteAdapter({ catalog: CONTRACT_CATALOG });
    for (const row of PEOPLE) await adapter.write([{ type: "set", collection: "s-people", id: row.id, row }]);
    const query = { format: "query/1", from: { table: "people" }, order: [{ column: "people._id" }], select: [{ column: "people._id", as: "id" }] } as const;
    const tables = { people: { collection: "s-people", columns: {} } };
    const idsOf = async (plan: { limit?: number; maxRows?: number }) =>
      (await adapter.run!({ query: { ...query, ...(plan.limit === undefined ? {} : { limit: plan.limit }) }, tables, maxRows: plan.maxRows })).map(({ id }) => id);
    const all = PEOPLE.map(({ id }) => id);
    expect(all.length).toBeGreaterThan(3);
    expect(await idsOf({})).toEqual(all);
    expect(await idsOf({ maxRows: 2 })).toEqual(all.slice(0, 3));
    expect(await idsOf({ maxRows: 2, limit: 1 })).toEqual(all.slice(0, 1));
    expect(await idsOf({ maxRows: 1, limit: 3 })).toEqual(all.slice(0, 2));
    expect(await idsOf({ maxRows: MAX_QUERY_ROWS, limit: 1 })).toEqual(all.slice(0, 1));
    expect(await idsOf({ maxRows: MAX_QUERY_ROWS })).toEqual(all);
    await adapter.close();
  });

  it("refuses to run a plan whose tables have no stored names", async () => {
    const adapter = sqliteAdapter({ catalog: CONTRACT_CATALOG });
    await expect(adapter.run!({ query: { format: "query/1", from: { table: "people" } }, tables: {} })).rejects.toThrow(/no SQL text/);
    await adapter.close();
  });

  it("refuses a catalog with a reserved stored name before the first table", () => {
    const catalog = { ...CONTRACT_CATALOG, columns: [...CONTRACT_CATALOG.columns, { id: "col-reserved00", table: "tbl-people0000", name: "rest", stored: "_rest", type: "text", order: 9 }] };
    expect(() => sqliteAdapter({ catalog, path: file })).toThrow(/reserved/);
    const db = openDatabase(file);
    expect(db.prepare("SELECT name FROM sqlite_schema WHERE name = 's-people'").all()).toEqual([]);
    db.close();
  });
});
