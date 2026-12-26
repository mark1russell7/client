/** The tests of the changes of a define form. */

import fc from "fast-check";
import { seedOf } from "@mark1russell7/rigor-generators";
import { describe, expect, it } from "vitest";
import { recordsIn, schemaAlgebra, type Catalog, type SchemaChange } from "../catalog/index.js";
import { fullShapeCatalogs, shapeId } from "../../test/shapes.js";
import { changedRecords, containersById, readChanges, withoutStamp } from "./index.js";

const table = (n: number, name: string, more: object = {}) => ({ id: shapeId("tables", n), name, stored: `t${n}`, order: n, ...more });
const catalog = (...tables: readonly object[]): Catalog => ({ workspace: "one", tables, columns: [], links: [] }) as unknown as Catalog;
const rename = { op: "rename-table", id: shapeId("tables", 1), name: "Trees" };

describe("changedRecords", () => {
  const before = catalog(table(1, "Plants"), table(2, "Pots"), table(3, "Tools"));

  it("gives the new and the changed records, and the dropped ones when the caller asks", () => {
    const after = catalog(table(1, "Trees"), table(2, "Pots"), table(3, "Tools", { dropped: true }), table(4, "Seeds"));
    expect(changedRecords(before, after, "tables").map(({ name }) => name)).toEqual(["Trees", "Seeds"]);
    expect(changedRecords(before, after, "tables", { dropped: true }).map(({ name }) => name)).toEqual(["Trees", "Tools", "Seeds"]);
    expect(changedRecords(before, after, "containers")).toEqual([]);
  });

  it("gives no record when only the order of the keys changes, for each catalog", () => {
    const turned = (value: unknown): unknown =>
      Array.isArray(value) ? value.map(turned) : typeof value === "object" && value !== null ? Object.fromEntries(Object.entries(value).reverse().map(([key, one]) => [key, turned(one)])) : value;
    fc.assert(
      fc.property(fullShapeCatalogs, (one) => {
        for (const collection of ["tables", "columns", "containers", "fields", "relations"] as const) expect(changedRecords(one, turned(one) as Catalog, collection, { dropped: true })).toEqual([]);
      }),
      { seed: seedOf("datastore: the changed records of a catalog"), numRuns: 100 },
    );
  });
});

describe("containersById", () => {
  it("gives the tables and the other containers, also the dropped ones", () => {
    fc.assert(
      fc.property(fullShapeCatalogs, (one) => {
        expect([...containersById(one).keys()]).toEqual([...one.tables, ...recordsIn(one, "containers")].map(({ id }) => id));
      }),
      { seed: seedOf("datastore: the containers of a catalog by id"), numRuns: 50 },
    );
  });
});

describe("readChanges", () => {
  const isChange = (value: unknown): boolean => schemaAlgebra("one").isChange!(value);

  it("gives the changes with no stamp of the caller", () => {
    const stamped = { ...rename, stamp: { by: "someone", at: "2026-01-01T00:00:00.000Z" } };
    expect(withoutStamp(stamped as unknown as SchemaChange)).toEqual(rename);
    expect(readChanges([stamped, rename], (value) => (value as { op: string }).op === "rename-table")).toEqual({ ok: true, changes: [rename, rename] });
    expect(readChanges([], isChange)).toEqual({ ok: true, changes: [] });
  });

  it("gives the place of the first value that is not a change", () => {
    expect(readChanges([{ op: "burn" }], isChange)).toMatchObject({ ok: false, index: 0 });
    expect(readChanges([rename, "text"], () => true)).toEqual({ ok: false, index: 1, problem: "The change 2 is not a change of a definition. Give its kind in the field op, and the fields of that kind." });
  });
});
