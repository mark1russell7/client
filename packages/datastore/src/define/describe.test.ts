/** The tests of the tables of a catalog in words. */

import { describe, expect, it } from "vitest";
import type { Catalog } from "../catalog/index.js";
import { CONTRACT_CATALOG } from "../testing/fixtures.js";
import { describedTables, storedFields } from "./index.js";

describe("describedTables", () => {
  it("gives each live table with its live columns in their order, and the table of each link", () => {
    const tables = describedTables(CONTRACT_CATALOG);
    expect(tables.map(({ table }) => table)).toEqual(CONTRACT_CATALOG.tables.map(({ name }) => name));
    expect(tables[0]).toEqual({
      table: "people",
      title: "people",
      stored: "s-people",
      columns: [{ name: "name", type: "text", required: true }, { name: "age", type: "number" }, { name: "born", type: "date" }, { name: "active", type: "yes-no" }, { name: "page", type: "link" }],
    });
    expect(tables[1]!.columns).toContainEqual({ name: "owner", type: "ref", pointsTo: "people" });
    expect(tables.find(({ table }) => table === "members")!.columns).toEqual([{ name: "left", type: "ref", required: true, pointsTo: "people" }, { name: "right", type: "ref", required: true, pointsTo: "teams" }]);
  });

  it("follows the order of the columns, leaves a dropped table out, and gives a table with no column", () => {
    const [people, ...rest] = CONTRACT_CATALOG.tables;
    const catalog: Catalog = {
      ...CONTRACT_CATALOG,
      tables: [people!, ...rest.map((table) => (table.name === "tasks" ? { ...table, dropped: true as const } : table)), { ...people!, id: "tbl-empty00000", name: "empty", stored: "s-empty" }],
      columns: CONTRACT_CATALOG.columns.map((column) => ({ ...column, order: 9 - column.order })),
      links: [],
    };
    const tables = describedTables(catalog);
    expect(tables[0]!.columns.map(({ name }) => name)).toEqual(["page", "active", "born", "age", "name"]);
    expect(tables.map(({ table }) => table)).not.toContain("tasks");
    expect(tables.at(-1)).toMatchObject({ table: "empty", columns: [] });
    // A column whose link is not in the catalog has no target.
    expect(tables.find(({ table }) => table === "notes")!.columns).toContainEqual({ name: "person", type: "ref" });
  });
});

describe("storedFields", () => {
  it("gives the stored names of the first level of each live container", () => {
    const catalog = {
      workspace: "one",
      tables: [],
      columns: [],
      links: [],
      containers: [{ id: "ctr-log0000000", shape: "event", name: "Log", stored: "log", order: 1 }, { id: "ctr-old0000000", shape: "event", name: "Old", stored: "old", order: 2, dropped: true }],
      fields: [
        { id: "fld-one0000000", container: "ctr-log0000000", name: "Order placed", stored: "order.placed", order: 1, value: { type: "object" } },
        { id: "fld-two0000000", container: "ctr-log0000000", parent: "fld-one0000000", name: "Amount", stored: "amount", order: 1, value: { type: "number" } },
        { id: "fld-three00000", container: "ctr-old0000000", name: "Gone", stored: "gone", order: 1, value: { type: "object" } },
      ],
    } as unknown as Catalog;
    expect(storedFields(catalog)).toEqual(["order.placed"]);
    expect(storedFields(CONTRACT_CATALOG)).toEqual([]);
  });
});
