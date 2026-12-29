/** The tests of the part of a catalog that a reader sees. */

import fc from "fast-check";
import { seedOf } from "@mark1russell7/rigor-generators";
import { describe, expect, it } from "vitest";
import { checkCatalog, isLive, recordsIn, type Catalog } from "../catalog/index.js";
import { fullShapeCatalogs, shapeId } from "../../test/shapes.js";
import { fieldsUnder, liveContainers, plainContainers, readablePart, type CatalogReads } from "./index.js";

const id = shapeId;
const text = { type: "string" } as const;

/** A store with a container of documents: a customer with an address, and one secret field. */
const store = {
  workspace: "one",
  tables: [],
  columns: [],
  links: [],
  namespaces: [
    { id: id("namespaces", 1), name: "Sales", stored: "sales", order: 1 },
    { id: id("namespaces", 2), name: "Staff", stored: "staff", order: 2 },
    { id: id("namespaces", 3), name: "Empty", stored: "empty", order: 3 },
  ],
  containers: [
    { id: id("containers", 1), shape: "document", namespace: id("namespaces", 1), name: "Customers", stored: "customers", order: 1, timeField: id("fields", 4), timeLimit: { seconds: 60, field: id("fields", 4) } },
    { id: id("containers", 2), shape: "document", namespace: id("namespaces", 2), name: "Salaries", stored: "salaries", order: 2 },
    { id: id("containers", 3), shape: "document", name: "Old", stored: "old", order: 3, dropped: true },
  ],
  fields: [
    { id: id("fields", 1), container: id("containers", 1), name: "Name", stored: "name", order: 2, value: text },
    { id: id("fields", 2), container: id("containers", 1), name: "Address", stored: "address", order: 1, value: { type: "object" } },
    { id: id("fields", 3), container: id("containers", 1), parent: id("fields", 2), name: "City", stored: "city", order: 1, value: text },
    { id: id("fields", 4), container: id("containers", 1), name: "Seen", stored: "seen", order: 3, value: { type: "date-time" } },
    { id: id("fields", 5), container: id("containers", 1), name: "Age", stored: "age", order: 4, value: { type: "integer" } },
    { id: id("fields", 6), container: id("containers", 1), name: "Active", stored: "active", order: 5, value: { type: "boolean" } },
    { id: id("fields", 7), container: id("containers", 1), name: "Gone", stored: "gone", order: 6, dropped: true, value: text },
  ],
  keys: [{ id: id("keys", 1), container: id("containers", 1), kind: "unique", fields: [id("fields", 1), id("fields", 5)] }],
  rules: [
    { id: id("rules", 1), container: id("containers", 1), kind: "json-schema", schema: { type: "object" } },
  ],
} as unknown as Catalog;

const names = (records: readonly { readonly name?: string }[]): (string | undefined)[] => records.map(({ name }) => name);
const all: CatalogReads = () => true;

/** This function gives a test that hides some ids. */
const hides = (...hidden: string[]): CatalogReads => (container, field) => !hidden.includes((field ?? container).id);

describe("readablePart", () => {
  it("gives each live record to a reader of each part", () => {
    const part = readablePart(store, all);
    for (const collection of ["namespaces", "containers", "fields", "keys", "rules"] as const) expect(recordsIn(part, collection)).toEqual(recordsIn(store, collection).filter(isLive));
    expect(part).not.toHaveProperty("relations");
  });

  it("removes a field with its nested fields, its keys, and the settings and full rules of its container", () => {
    expect(names(recordsIn(readablePart(store, hides(id("fields", 2))), "fields"))).toEqual(["Name", "Seen", "Age", "Active"]);
    const noTime = readablePart(store, hides(id("fields", 4)));
    expect(recordsIn(noTime, "containers")[0]).not.toHaveProperty("timeField");
    expect(recordsIn(noTime, "containers")[0]).not.toHaveProperty("timeLimit");
    expect(noTime).not.toHaveProperty("rules");
    expect(recordsIn(noTime, "keys")).toHaveLength(1);
    expect(readablePart(store, hides(id("fields", 1)))).not.toHaveProperty("keys");
  });

  it("removes the namespace of hidden containers only, and keeps an empty namespace", () => {
    expect(names(recordsIn(readablePart(store, hides(id("containers", 2))), "namespaces"))).toEqual(["Sales", "Empty"]);
    expect(names(recordsIn(readablePart(store, all), "namespaces"))).toEqual(["Sales", "Staff", "Empty"]);
  });

  it("removes a live record that names a dropped one, with the records that name it", () => {
    const [first] = recordsIn(store, "keys");
    const broken = { ...store, keys: [first, { ...first, id: id("keys", 2), fields: [id("fields", 7)] }] } as unknown as Catalog;
    expect(recordsIn(readablePart(broken, all), "keys")).toEqual([first]);
  });

  it("removes a view that reads a hidden column in a query of its sets", () => {
    const table = (order: number, own: string, more: object = {}) => ({ id: own, name: own, stored: `s_${own}`, order, ...more });
    const [notes, old, view] = ["tbl-notes", "tbl-old", "tbl-view"];
    const column = (name: string, owner: string) => ({ id: name, table: owner, name, stored: `s_${name}`, type: "text", order: 1 });
    const rows = (from: string, one: string) => ({ from: { table: from }, select: [{ column: `${from}.${one}`, as: "text" }] });
    const catalog = {
      workspace: "one",
      tables: [table(1, notes), table(2, old), table(3, view, { kind: "view", query: { format: "query/1", ...rows(notes, "col-a"), sets: [{ op: "union", query: rows(old, "col-b") }] } })],
      columns: [column("col-a", notes), column("col-b", old)],
      links: [],
    } as unknown as Catalog;
    const tablesOf = (reads: CatalogReads): string[] => readablePart(catalog, reads).tables.map((one) => one.id);
    expect(tablesOf(all)).toEqual([notes, old, view]);
    expect(tablesOf(hides("col-b"))).toEqual([notes, old]);
  });

  it("gives a correct catalog of live records that names no hidden record, for each catalog and each reader", () => {
    let views = 0;
    fc.assert(
      fc.property(fullShapeCatalogs, fc.array(fc.nat(), { maxLength: 6 }), (catalog, picks) => {
        const parts = [...catalog.tables, ...catalog.columns, ...recordsIn(catalog, "containers"), ...recordsIn(catalog, "fields").filter(({ parent }) => parent === undefined)];
        const hidden = parts.length === 0 ? [] : picks.map((n) => parts[n % parts.length]!.id);
        const part = readablePart(catalog, hides(...hidden));
        expect(checkCatalog(part)).toMatchObject({ ok: true });
        const written = JSON.stringify(part);
        for (const one of hidden) expect(written).not.toContain(one);
        if (catalog.tables.some((one) => isLive(one) && one.query !== undefined && !part.tables.includes(one))) views += 1;
        // With nothing hidden, no live table or column goes.
        const full = readablePart(catalog, all);
        expect(full.tables).toEqual(catalog.tables.filter(isLive));
        expect(full.columns).toEqual(catalog.columns.filter(isLive));
        expect(full.links).toEqual(catalog.links.filter(isLive));
        expect(recordsIn(full, "fields")).toEqual(recordsIn(catalog, "fields").filter(isLive));
      }),
      { seed: seedOf("datastore: the part of a catalog that a reader sees"), numRuns: 400 },
    );
    expect(views).toBeGreaterThan(0);
  });
});

describe("the fields of a container", () => {
  it("gives the live fields of one level in their order", () => {
    expect(names(fieldsUnder(store, id("containers", 1)))).toEqual(["Address", "Name", "Seen", "Age", "Active"]);
    expect(names(fieldsUnder(store, id("containers", 1), id("fields", 2)))).toEqual(["City"]);
    expect(names(liveContainers(store))).toEqual(["Customers", "Salaries"]);
  });

  it("gives each container in the form of a table", () => {
    const [customers, salaries] = plainContainers(store);
    expect(customers!.record.name).toBe("Customers");
    expect(customers!.fields.map(({ stored, type }) => [stored, type])).toEqual([["address", "text"], ["name", "text"], ["seen", "text"], ["age", "number"], ["active", "yes-no"]]);
    expect(salaries!.fields).toEqual([]);
  });
});
