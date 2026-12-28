/** The tests of the names in a document. */

import fc from "fast-check";
import { seedOf } from "@mark1russell7/rigor-generators";
import { describe, expect, it } from "vitest";
import { recordsIn, type Catalog, type FieldRecord } from "../catalog/index.js";
import { shapeId as id } from "../../test/shapes.js";
import { namedDocument, problemText, readablePart, storedDocument } from "./index.js";

const container = id("containers", 1);
const field = (n: number, name: string, stored: string, more: Partial<FieldRecord> = {}): FieldRecord => ({ id: id("fields", n), container, name, stored, order: n, ...more }) as FieldRecord;

const catalog = {
  workspace: "one",
  tables: [],
  columns: [],
  links: [],
  containers: [{ id: container, shape: "document", name: "Customers", stored: "customers", order: 1 }],
  fields: [
    field(1, "Full name", "name"),
    field(2, "Address", "address"),
    field(3, "Town", "city", { parent: id("fields", 2) }),
    field(4, "Pay", "salary"),
    field(5, "Fax", "fax", { dropped: true }),
    field(6, "Orders", "orders"),
    field(7, "Sum", "total", { parent: id("fields", 6) }),
    field(8, "Cost", "cost", { parent: id("fields", 6), dropped: true }),
    field(9, "Notes", "notes"),
  ],
} as unknown as Catalog;
const part = readablePart(catalog, (_container, one) => one?.id !== id("fields", 4));
const names = { catalog, part, container };
const document = { name: "Ada", address: { city: "Bern" }, salary: 9, fax: "1", orders: [{ total: 3, cost: 1 }], notes: { any: "key" }, extra: true };

describe("namedDocument", () => {
  it("gives the names of today, and no dropped or hidden field", () => {
    expect(namedDocument(names, document)).toEqual({ "Full name": "Ada", Address: { Town: "Bern" }, Orders: [{ Sum: 3 }], Notes: { any: "key" } });
  });

  it("gives each live field with no part", () => {
    expect(namedDocument({ catalog, container }, document)).toMatchObject({ Pay: 9, extra: true });
    expect(namedDocument({ catalog, container }, document)).not.toHaveProperty("Fax");
  });

  it("gives a value that is not a document as it is", () => {
    expect(namedDocument(names, "text")).toBe("text");
    expect(namedDocument(names, null)).toBeNull();
  });
});

describe("storedDocument", () => {
  it("gives the stored names, and keeps the dropped and hidden values of the current document", () => {
    const given = { "Full name": "Eva", Address: { Town: "Basel" }, Orders: [{ Sum: 4 }], Notes: { free: 1 } };
    expect(storedDocument(names, given, document)).toEqual({ ok: true, value: { name: "Eva", address: { city: "Basel" }, salary: 9, fax: "1", orders: [{ total: 4, cost: 1 }], notes: { free: 1 }, extra: true } });
  });

  it("keeps the dropped values of a level with no live field", () => {
    const only = { catalog: { ...catalog, fields: recordsIn(catalog, "fields").map((one) => (one.name === "Town" ? { ...one, dropped: true } : one)) } as unknown as Catalog, container };
    expect(namedDocument(only, { address: { city: "Bern", street: "x" } })).toEqual({ Address: { street: "x" } });
    expect(storedDocument(only, { Address: { street: "y" } }, { address: { city: "Bern", street: "x" } })).toEqual({ ok: true, value: { address: { city: "Bern", street: "y" } } });
    // A new value under the stored name of a dropped field goes before the dropped value
    expect(storedDocument(only, { Address: { city: "Basel" } }, { address: { city: "Bern" } })).toEqual({ ok: true, value: { address: { city: "Basel" } } });
  });

  it("reads and writes the live field when a dropped field has the same stored name", () => {
    for (const place of [0, 99]) {
      const fields = recordsIn(catalog, "fields").toSpliced(place, 0, field(20, "Old name", "name", { dropped: true }));
      const same = { catalog: { ...catalog, fields } as unknown as Catalog, container };
      expect(namedDocument(same, { name: "Ada" })).toEqual({ "Full name": "Ada" });
      expect(storedDocument(same, { "Full name": "Eva" }, { name: "Ada" })).toEqual({ ok: true, value: { name: "Eva" } });
      expect(storedDocument(same, {}, { name: "Ada" })).toEqual({ ok: true, value: {} });
    }
  });

  it("takes a value with no field back only from a person who sees it", () => {
    const all = { catalog, container };
    expect(storedDocument(all, { extra: 2 }, document)).toMatchObject({ ok: true, value: { extra: 2 } });
    expect(storedDocument(all, {}, { extra: true })).toEqual({ ok: true, value: {} });
    expect(storedDocument(all, { extra: 2 }, {})).toMatchObject({ ok: false, unknown: ["extra"] });
    expect(storedDocument(names, { extra: 2 }, document)).toMatchObject({ ok: false, unknown: ["extra"] });
    // The name of a field goes before the same stored name with no field, and the save keeps the second value
    const twice = { name: "Ada", "Full name": "old" };
    expect(namedDocument(all, twice)).toEqual({ "Full name": "Ada" });
    expect(storedDocument(all, { "Full name": "Eva" }, twice)).toEqual({ ok: true, value: { name: "Eva", "Full name": "old" } });
  });

  it("does not keep the hidden values of a list with a new length", () => {
    expect(storedDocument(names, { Orders: [{ Sum: 4 }, { Sum: 5 }] }, document)).toMatchObject({ value: { orders: [{ total: 4 }, { total: 5 }] } });
    expect(storedDocument(names, { Orders: [{ Sum: 4 }] })).toEqual({ ok: true, value: { orders: [{ total: 4 }] } });
  });

  it("gives the path of each name with no field, also of a dropped and a hidden field", () => {
    expect(storedDocument(names, { Fax: 1, Pay: 2, Address: { street: "x" }, Orders: [{ Sum: 1 }, { Cost: 1 }] }, document)).toEqual({
      ok: false,
      unknown: ["Fax", "Pay", "Address.street", "Orders.2.Cost"],
      problem: 'The definition has no field "Fax", "Pay", "Address.street", "Orders.2.Cost". Add the field to the definition first.',
    });
  });

  it("gives the same document after a read and a save with no change", () => {
    const documents = fc.record(
      { name: fc.string(), address: fc.record({ city: fc.string() }), salary: fc.integer(), fax: fc.string(), orders: fc.array(fc.record({ total: fc.integer(), cost: fc.integer() }, { requiredKeys: ["total"] })), notes: fc.dictionary(fc.string(), fc.integer()), extra: fc.integer(), "Full name": fc.integer() },
      { requiredKeys: [] },
    );
    fc.assert(
      fc.property(documents, fc.subarray(recordsIn(catalog, "fields").map((one) => one.id)), fc.subarray(recordsIn(catalog, "fields").map((one) => one.id)), (value, hidden, dropped) => {
        const own = { ...catalog, fields: recordsIn(catalog, "fields").map((one) => ({ ...one, dropped: dropped.includes(one.id) })) } as unknown as Catalog;
        const seen = { catalog: own, container, part: readablePart(own, (_container, one) => one === undefined || !hidden.includes(one.id)) };
        expect(storedDocument(seen, namedDocument(seen, value), value)).toEqual({ ok: true, value });
      }),
      { seed: seedOf("datastore: the names in a document"), numRuns: 300 },
    );
  });
});

describe("problemText", () => {
  it("gives the path of a field, and no name of a hidden field", () => {
    expect(
      problemText(part, [
        { column: id("fields", 3), problem: "it is not a text" },
        { column: id("fields", 4), problem: "Pay is not a number" },
        { column: id("fields", 4), problem: "Pay is too large" },
        { problem: "the document is too large" },
      ]),
    ).toBe('the field "Address.Town": it is not a text. the document breaks a rule of the store. the document is too large');
  });
});
