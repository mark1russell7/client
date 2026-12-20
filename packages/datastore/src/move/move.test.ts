/**
 * The tests of the move: the documents come back with no lost field, a second run gives the same ids, and a document or
 * a catalog that the other side cannot hold stops the move.
 */

import { canonicalJson, seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import * as z from "zod";
import { catalogs } from "../../test/arbitraries.js";
import { editedCatalogs, LOSSES, lossyCatalogs } from "../../test/moved-catalogs.js";
import { FULL_DOCUMENTS, schemaDocuments, WORKSPACE } from "../../test/schema-documents.js";
import { checkCatalog, type Catalog } from "../catalog/index.js";
import { CatalogFromSchemasInputSchema, CatalogSchema } from "../types.js";
import { SchemaDocumentsSchema } from "./documents.js";
import { catalogOfSchemas, MOVE_CODES, schemasOfCatalog, type SchemaDocument, type SchemaField } from "./index.js";

const text = (value: unknown): string => canonicalJson(value, { form: "json" });
const codesOf = ({ refusals }: { refusals: readonly { code: string; pointer: string }[] }): string[][] => refusals.map(({ code, pointer }) => [code, pointer]);
const catalogFrom = (documents: readonly unknown[], workspace = WORKSPACE): Catalog => {
  const { catalog, refusals } = catalogOfSchemas(workspace, documents);
  if (catalog === undefined) throw new Error(JSON.stringify(refusals));
  return catalog;
};
const [BEDS, PLANTS] = FULL_DOCUMENTS as readonly [SchemaDocument, SchemaDocument];
/** One small document, with other values for some of its fields. */
const small = (fields: Readonly<Record<string, unknown>> = {}): Record<string, unknown> => ({ kind: "table-schema", table: "a", title: "A", workspace: WORKSPACE, fields: [{ name: "x", type: "text" }], by: "p", at: "t", ...fields });

describe("the move of the schema documents", () => {
  it("gives a valid catalog, and the same documents back", () => {
    fc.assert(
      fc.property(schemaDocuments, (documents) => {
        const before = text(documents);
        const moved = catalogOfSchemas(WORKSPACE, documents);
        expect(moved.refusals).toEqual([]);
        const catalog = moved.catalog as Catalog;
        expect(checkCatalog(catalog)).toEqual({ ok: true, problems: [] });
        expect(CatalogSchema.safeParse(catalog).error).toBeUndefined();
        const back = schemasOfCatalog(catalog);
        expect(text(back.documents)).toBe(before);
        expect(text(documents)).toBe(before);
        const fields = documents.flatMap((document) => document.fields);
        const counts = { documents: documents.length, tables: documents.length, columns: fields.length, links: fields.filter(({ type }) => type === "ref").length, refusals: 0 };
        expect([moved.ok, moved.counts, back.ok, back.counts]).toEqual([true, counts, true, counts]);
      }),
      { seed: seedOf("datastore: the move of the documents"), numRuns: 500 },
    );
  });

  it("gives the same records in a second run, also when the documents have a different order", () => {
    const records = (catalog: Catalog): string[] => [...catalog.tables, ...catalog.columns, ...catalog.links].map(text).sort();
    fc.assert(
      fc.property(schemaDocuments, (documents) => {
        expect(records(catalogFrom([...documents].reverse()))).toEqual(records(catalogFrom(documents)));
      }),
      { seed: seedOf("datastore: a second move"), numRuns: 200 },
    );
  });

  it("has a place for each field of the form of a document", () => {
    interface Form {
      readonly properties: Readonly<Record<string, Form>>;
      readonly items: Form & { readonly anyOf: readonly Form[] };
    }
    const form = (z.toJSONSchema(SchemaDocumentsSchema) as unknown as Form).items;
    const keysOf = (values: readonly object[]): string[] => [...new Set(values.flatMap(Object.keys))].sort();
    const back = schemasOfCatalog(catalogFrom(FULL_DOCUMENTS)).documents as readonly SchemaDocument[];
    expect(back).toEqual(FULL_DOCUMENTS);
    // A field of the form that FULL_DOCUMENTS does not have fails here, so each new field gets a test of its place.
    expect(keysOf(back)).toEqual(keysOf([form.properties]));
    expect(keysOf(back.flatMap(({ fields }) => fields))).toEqual(keysOf((form.properties["fields"] as Form).items.anyOf.map(({ properties }) => properties)));
    expect(keysOf(back.flatMap(({ changed }) => changed ?? []))).toEqual(keysOf([(form.properties["changed"] as Form).properties]));
  });

  it("keeps its ids, because a second run of the move must give them again", () => {
    const { tables, columns, links } = catalogFrom(FULL_DOCUMENTS);
    expect([...tables, ...columns, ...links].map(({ id }) => id)).toMatchInlineSnapshot(`
      [
        "tbl-t01dhqvlyw",
        "tbl-ouubesrz7l",
        "col-3mtisknprb",
        "col-4jex7tkdgg",
        "col-auz09cv2qd",
        "col-5mx0o23gsu",
        "col-xm94gfm7pg",
        "col-7qz85rvmdz",
        "col-xpfqq2noc1",
        "lnk-7qz85rvmdz",
        "lnk-xpfqq2noc1",
      ]
    `);
    // The workspace is a part of each id.
    const other = catalogFrom(FULL_DOCUMENTS.map((document) => ({ ...document, workspace: "other" })), "other");
    expect(new Set([...tables, ...other.tables].map(({ id }) => id)).size).toBe(4);
  });

  it("makes a link from one to many for a ref field, and ids in a program", () => {
    const { tables, columns, links } = catalogFrom(FULL_DOCUMENTS);
    const idOf = (name: string): string | undefined => [...tables, ...columns].find((record) => record.name === name)?.id;
    expect(links.map(({ id: _id, ...link }) => link)).toEqual([
      { cardinality: "one-to-many", left: { table: idOf("beds"), name: "plants" }, right: { table: idOf("plants") }, onDelete: "cascade" },
      { cardinality: "one-to-many", left: { table: idOf("plants"), name: "plants" }, right: { table: idOf("plants") }, onDelete: "clear" },
    ]);
    expect(columns.find(({ name }) => name === "bed")).toMatchObject({ link: links[0]?.id, side: "left", order: 1, stored: "bed" });
    expect(columns.find(({ name }) => name === "area")?.program).toEqual({ tag: "app", op: "multiply", args: [{ tag: "ref", path: [idOf("width")] }, { tag: "ref", path: [idOf("length")] }] });
  });

  it("refuses a formula that coeval cannot change between names and ids, in the two directions", () => {
    const nested = (levels: number, read: string): object => (levels === 0 ? { tag: "ref", path: [read] } : { tag: "app", op: "abs", args: [nested(levels - 1, read)] });
    const documentOf = (program: object) => small({ fields: [{ name: "x", type: "number" }, { name: "deep", type: "formula", result: "number", program }] });
    expect(codesOf(catalogOfSchemas(WORKSPACE, [documentOf(nested(300, "x"))]))).toEqual([["BAD_FORM", "/0/fields/1/program"]]);
    const catalog = catalogFrom([documentOf(nested(1, "x"))]);
    const [first, formula] = catalog.columns;
    const deep = { ...catalog, columns: [first!, { ...formula!, program: nested(300, first!.id) as Readonly<Record<string, unknown>> }] };
    expect(checkCatalog(deep).problems).toEqual([]);
    const back = schemasOfCatalog(deep);
    expect([back.ok, back.documents, codesOf(back)]).toEqual([false, undefined, [["BAD_FORM", "/columns/1/program"]]]);
  });

  it("gives each side of the links of one table a free name", () => {
    const ref = (name: string): SchemaField => ({ name, type: "ref", table: "beds", onDelete: "refuse" });
    const namesOf = (...documents: readonly (readonly [table: string, ...fields: SchemaField[]])[]) => {
      const { links } = catalogFrom(documents.map(([table, ...fields]) => small({ table, fields })));
      return links.map(({ id, left }) => (left.name === id ? "the id" : left.name));
    };
    const bedsWith = (name: string) => ["beds", { name, type: "text" }] as const;
    expect(namesOf(bedsWith("x"), ["plants", ref("bed")])).toEqual(["plants"]);
    expect(namesOf(bedsWith("Plants"), ["plants", ref("bed")])).toEqual(["plants-by-bed"]);
    expect(namesOf(bedsWith("x"), ["plants", ref("bed"), ref("old")])).toEqual(["plants-by-bed", "plants-by-old"]);
    expect(namesOf(bedsWith("x"), ["plants", ref("bed"), ref("old")], ["plants-by-bed", ref("in")])).toEqual(["the id", "plants-by-old", "plants-by-bed-by-in"]);
  });

  it("gives an empty catalog for a workspace with no table", () => {
    expect(catalogOfSchemas("w", [])).toEqual({ ok: true, counts: { documents: 0, tables: 0, columns: 0, links: 0, refusals: 0 }, refusals: [], catalog: { workspace: "w", tables: [], columns: [], links: [] } });
  });
});

describe("a document that stops the move", () => {
  it("is a document with an unknown field at any place", () => {
    const strange = fc.string({ minLength: 1, maxLength: 8 }).map((key) => `${key}?`);
    fc.assert(
      fc.property(schemaDocuments, strange, fc.jsonValue({ maxDepth: 1 }), fc.nat(99), (documents, key, value, at) => {
        fc.pre(documents.length > 0);
        // The document, its stamp and each of its columns can have the field.
        const places = documents.flatMap(({ fields, changed }, n) => [[n], ...(changed === undefined ? [] : [[n, "changed"]]), ...fields.map((_field, index) => [n, "fields", index])]);
        const place = places[at % places.length] as (string | number)[];
        const broken = structuredClone(documents);
        Object.assign(place.reduce<object>((node, step) => (node as Record<string | number, object>)[step] as object, broken), { [key]: value });
        const moved = catalogOfSchemas(WORKSPACE, broken);
        expect(moved.refusals.map(({ code, path }) => [code, path])).toEqual([["UNKNOWN_FIELD", [...place, key]]]);
        expect([moved.ok, moved.catalog, moved.counts.refusals, moved.counts.tables]).toEqual([false, undefined, 1, documents.length - 1]);
      }),
      { seed: seedOf("datastore: an unknown field"), numRuns: 300 },
    );
  });

  const field = (...fields: readonly unknown[]) => [small({ fields })];
  const ref = { name: "to", type: "ref", table: "a", onDelete: "refuse" };
  it.each<[string, readonly unknown[], readonly (readonly string[])[]]>([
    ["two unknown fields", [small({ colour: "red", icon: "leaf" })], [["UNKNOWN_FIELD", "/0/colour"], ["UNKNOWN_FIELD", "/0/icon"]]],
    ["the field __proto__", [JSON.parse('{"kind":"table-schema","table":"a","title":"A","workspace":"garden","fields":[],"by":"p","at":"t","__proto__":1}')], [["UNKNOWN_FIELD", "/0/__proto__"]]],
    ["a text field with a target table", field({ name: "x", type: "text", table: "a" }), [["UNKNOWN_FIELD", "/0/fields/0/table"]]],
    ["a text field with a program", field({ name: "x", type: "text", result: "text", program: {} }), [["UNKNOWN_FIELD", "/0/fields/0/result"], ["UNKNOWN_FIELD", "/0/fields/0/program"]]],
    ["a ref field with no target and no delete rule", field({ name: "x", type: "ref" }), [["BAD_FORM", "/0/fields/0/table"], ["BAD_FORM", "/0/fields/0/onDelete"]]],
    ["a formula with no program", field({ name: "x", type: "formula", result: "text" }), [["BAD_FORM", "/0/fields/0/program"]]],
    ["a field that is not an object", field(null, "x"), [["BAD_FORM", "/0/fields/0"], ["BAD_FORM", "/0/fields/1"]]],
    ["a document that is not an object", [null, "x"], [["BAD_FORM", "/0"], ["BAD_FORM", "/1"]]],
    ["a document of a different kind", [small({ kind: "row" })], [["BAD_FORM", "/0/kind"]]],
    ["a document with no list of fields", [small({ fields: {} })], [["BAD_FORM", "/0/fields"]]],
    ["a table of a different workspace", [small({ workspace: "other" })], [["OTHER_WORKSPACE", "/0/workspace"]]],
    ["a table with a name of the catalog", [small(), small({ table: "Catalog-x" })], [["RESERVED_NAME", "/1/table"]]],
    ["a ref to a table with no document", field({ ...ref, table: "none" }), [["MISSING_TABLE", "/0/fields/0/table"]]],
    ["a ref to a document with a bad form gives no second refusal", [small({ fields: [{ ...ref, table: "b" }] }), small({ table: "b", colour: "red" })], [["UNKNOWN_FIELD", "/1/colour"]]],
    ["a formula that reads no column of its table", field({ name: "x", type: "formula", result: "text", program: { tag: "app", args: [{ tag: "ref", path: ["none"] }] } }), [["MISSING_COLUMN", "/0/fields/0/program/args/0/path/0"]]],
    ["two columns with one name", field({ name: "x", type: "text" }, { name: "X", type: "text" }), [["BROKEN_RULE", "/0/fields/1"], ["BROKEN_RULE", "/0/fields/1"]]],
    ["a required ref that a delete clears", field({ name: "x", type: "text" }, { ...ref, required: true, onDelete: "clear" }), [["BROKEN_RULE", "/0/fields/1"]]],
  ])("is %s", (_name, documents, expected) => {
    const moved = catalogOfSchemas(WORKSPACE, documents);
    expect(codesOf(moved)).toEqual(expected);
    expect([moved.ok, moved.catalog, moved.counts.documents, moved.counts.refusals]).toEqual([false, undefined, documents.length, expected.length]);
    for (const { message } of moved.refusals) expect(message.length).toBeGreaterThan(5);
  });

  it("is one of two documents with one table, and the refusal names the rule", () => {
    const { refusals } = catalogOfSchemas(WORKSPACE, [small({ fields: [] }), small({ fields: [] })]);
    expect(refusals.map(({ rule, pointer }) => [rule, pointer])).toEqual([["C1", "/1"], ["C2", "/1"], ["C3", "/1"]]);
  });

  it("does not hide the records of the good documents from the counts", () => {
    const { counts } = catalogOfSchemas(WORKSPACE, [BEDS, small({ fields: [{ ...ref, table: "b" }] }), small({ table: "b", colour: "red" })]);
    expect(counts).toEqual({ documents: 3, tables: 2, columns: 5, links: 0, refusals: 1 });
  });
});

describe("a catalog that the documents cannot hold", () => {
  const full = catalogFrom([BEDS, PLANTS]);
  const edit = <K extends "tables" | "columns" | "links">(collection: K, at: number, fields: Readonly<Record<string, unknown>>): Catalog => ({
    ...full,
    [collection]: full[collection].map((record, index) => (index === at ? Object.fromEntries(Object.entries({ ...record, ...fields }).filter(([, value]) => value !== undefined)) : record)),
  });
  const STAMPS = { by: "ada", at: "2026-03-04T05:06:07Z", changed: { by: "grace", at: "2026-04-05T06:07:08Z" } };
  it.each<[string, Catalog, readonly (readonly string[])[]]>([
    ["a view", { ...full, tables: [...full.tables, { id: "tbl-view000000", name: "v", title: "V", kind: "view", stored: "v", by: "p", at: "t", query: { from: { table: full.tables[0]?.id } } }] }, [["NO_PLACE", "/tables/2/kind"]]],
    ["a table with a query", edit("tables", 0, { query: { from: { table: full.tables[0]?.id } } }), [["NO_PLACE", "/tables/0/query"]]],
    ["a table with a new name", edit("tables", 0, { name: "borders" }), [["NO_PLACE", "/tables/0/stored"]]],
    ["a table with no person and no time", edit("tables", 1, { by: undefined, at: undefined }), [["NO_PLACE", "/tables/1"], ["NO_PLACE", "/tables/1"]]],
    ["a column with a new name", edit("columns", 0, { name: "tag" }), [["NO_PLACE", "/columns/0/stored"]]],
    ["a formula with no result type", edit("columns", 3, { result: undefined }), [["NO_PLACE", "/columns/3"]]],
    ["a text with the fields of a formula", edit("columns", 0, { result: "text", program: {} }), [["NO_PLACE", "/columns/0/result"], ["NO_PLACE", "/columns/0/program"]]],
    ["a link from one to one", edit("links", 0, { cardinality: "one-to-one" }), [["NO_PLACE", "/links/0/cardinality"]]],
    ["a table with a name of the catalog", edit("tables", 0, { name: "Catalog-beds" }), [["RESERVED_NAME", "/tables/0/name"], ["NO_PLACE", "/tables/0/stored"]]],
    ["a column and a link with a person, a time and a change", { ...full, columns: edit("columns", 1, STAMPS).columns, links: edit("links", 1, STAMPS).links }, ["/columns/1", "/links/1"].flatMap((record) => ["by", "at", "changed"].map((key) => ["NO_PLACE", `${record}/${key}`]))],
    ["a link with a different name of its left side", edit("links", 0, { left: { table: full.tables[0]?.id, name: "guests" } }), [["NO_PLACE", "/links/0/left/name"]]],
    ["a dropped column", { ...full, columns: [...full.columns, { id: "col-gone000000", table: full.tables[0]?.id as string, name: "label", stored: "old", type: "text", order: 0, dropped: true }] }, [["NO_PLACE", "/columns/7/dropped"]]],
    ["a catalog that breaks a rule", edit("tables", 0, { dropped: true }), [0, 1, 2, 3].map((at) => ["BROKEN_RULE", `/columns/${at}/table`]).concat([["BROKEN_RULE", "/links/0/left/table"], ["NO_PLACE", "/tables/0/dropped"]])],
  ])("is %s", (_name, catalog, expected) => {
    const back = schemasOfCatalog(catalog);
    expect(codesOf(back)).toEqual(expected);
    expect([back.ok, back.documents, back.counts.documents, back.counts.refusals]).toEqual([false, undefined, 0, expected.length]);
  });

  /** The records of a catalog in the order of their ids. The place of a record in its list is not data. */
  const recordsOf = ({ workspace, ...collections }: Catalog): string => text({ workspace, ...Object.fromEntries(Object.entries(collections).map(([name, records]) => [name, [...records].sort((a, b) => (a.id < b.id ? -1 : 1))])) });

  it("is each catalog that does not come back from its documents", () => {
    const seen = { back: 0, refused: 0, noPlace: 0 };
    fc.assert(
      fc.property(fc.oneof({ weight: 5, arbitrary: editedCatalogs }, { weight: 1, arbitrary: catalogs.map((catalog) => ({ catalog, records: [] })) }), ({ catalog, records }) => {
        const { ok, documents, refusals } = schemasOfCatalog(catalog);
        expect(ok).toBe(refusals.length === 0);
        if (ok) {
          const again = catalogOfSchemas(catalog.workspace, documents as readonly SchemaDocument[]);
          expect(again.refusals).toEqual([]);
          expect(recordsOf(again.catalog as Catalog)).toBe(recordsOf(catalog));
          if (records.length > 0) seen.back += 1;
          return;
        }
        seen.refused += 1;
        // After one change, the refusal names the record of the change.
        if (records.length !== 1 || !refusals.every(({ code }) => code === "NO_PLACE")) return;
        seen.noPlace += 1;
        expect(refusals.some(({ pointer }) => `${pointer}/`.startsWith(`${records[0]}/`))).toBe(true);
      }),
      { seed: seedOf("datastore: a catalog comes back or is refused"), numRuns: 2000 },
    );
    for (const count of Object.values(seen)) expect(count).toBeGreaterThan(50);
  });

  it("gives one refusal with the path of each field that gets lost, and no other refusal", () => {
    const seen = new Set<string>();
    fc.assert(
      fc.property(lossyCatalogs, ({ catalog, lost, names }) => {
        expect(checkCatalog(catalog).problems).toEqual([]);
        for (const name of names) seen.add(name);
        expect(codesOf(schemasOfCatalog(catalog)).sort()).toEqual(lost.map((pointer) => ["NO_PLACE", pointer]).sort());
      }),
      { seed: seedOf("datastore: the lost fields of a catalog"), numRuns: 500 },
    );
    expect([...seen].sort()).toEqual(LOSSES.map(({ name }) => name).sort());
  });

  it("is not a catalog whose columns are in a different place of the list", () => {
    const { documents, refusals } = schemasOfCatalog({ ...full, columns: [...full.columns].reverse(), links: [...full.links].reverse() });
    expect([documents, refusals]).toEqual([FULL_DOCUMENTS, []]);
  });
});

describe("an empty workspace", () => {
  it("stops the move, also with no document", () => {
    expect(codesOf(catalogOfSchemas("", []))).toEqual([["BAD_FORM", ""]]);
    expect(codesOf(catalogOfSchemas("", [small({ workspace: "" })]))).toEqual([["BAD_FORM", ""], ["BAD_FORM", "/0/workspace"]]);
    expect(codesOf(catalogOfSchemas(WORKSPACE, [small({ workspace: "" })]))).toEqual([["BAD_FORM", "/0/workspace"]]);
  });

  it("stops the way back", () => {
    const back = schemasOfCatalog({ workspace: "", tables: [], columns: [], links: [] });
    expect([codesOf(back), back.documents]).toEqual([[["BAD_FORM", "/workspace"]], undefined]);
  });

  it("is an input error of the procedure", () => {
    expect(CatalogFromSchemasInputSchema.safeParse({ workspace: "", documents: [] }).error?.issues.map(({ path }) => path)).toEqual([["workspace"]]);
    expect(CatalogFromSchemasInputSchema.safeParse({ workspace: "w", documents: [] }).success).toBe(true);
  });
});

it("has a text for each code of a refusal", () => {
  for (const [code, words] of Object.entries(MOVE_CODES)) expect([code, words.endsWith(".")]).toEqual([code, true]);
});
