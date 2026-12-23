/**
 * The reader of a MongoDB database, the inferred fields and their drift, with no server. The tests of
 * `mongo.server.test.ts` run on a real server in CI.
 */

import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { Decimal128, Long, ObjectId, type Document } from "mongodb";
import { describe, expect, it } from "vitest";
import { documentsDatabase, PLANT_INDEXES, PLANTS, type FakeCollection } from "../../test/documents-database.js";
import { checkCatalog, fieldsOf, recordsIn, type Catalog, type ValueType } from "../catalog/index.js";
import { CONTRACT_CATALOG, PEOPLE } from "../testing/fixtures.js";
import { mongoIndexes } from "../mongo/index.js";
import { definitionsHash, DEPTH_LIMIT, driftOf, FIELD_LIMIT, importCatalog, inferFields, type StoreDefinitions } from "./index.js";
import { bsonType, mongoReader, type MongoReaderOptions } from "./mongo.js";

const WORKSPACE = "garden";
const read = (collections: Readonly<Record<string, FakeCollection>>, options: Omit<MongoReaderOptions, "database"> = {}): Promise<StoreDefinitions> => mongoReader({ database: documentsDatabase(collections), ...options })();
const GARDEN = { plants: { documents: PLANTS, indexes: PLANT_INDEXES } };

/** This function gives the path of each field of a container by the id of its record. */
function pathsOf(catalog: Catalog, container: string): Map<string, string> {
  const fields = new Map(fieldsOf(catalog, container).map((field) => [field.id, field]));
  const pathOf = (id: string): string => {
    const { parent, name } = fields.get(id)!;
    return parent === undefined ? name : `${pathOf(parent)}.${name}`;
  };
  return new Map([...fields.keys()].map((id) => [id, pathOf(id)]));
}

describe("the import of a collection with no schema", () => {
  it("gives the fields with their share, the keys and the indexes", async () => {
    const { catalog, inferred, notes } = importCatalog(await read(GARDEN), { workspace: WORKSPACE });
    expect(checkCatalog(catalog)).toEqual({ ok: true, problems: [] });
    expect(catalog.containers).toMatchObject([{ shape: "document", name: "plants", stored: "plants" }]);
    const paths = pathsOf(catalog, catalog.containers![0]!.id);
    expect(Object.fromEntries(inferred.map(({ name, share }) => [name, share]))).toEqual({
      "_id": 1, "name": 1, "height": 0.75, "place": 0.5, "place.bed": 0.5, "place.row": 0.25, "care": 0.5, "care.day": 0.25, "care.water": 0.25, "planted": 0.5, "gone": 0.25, "tags": 0.25,
    });
    expect(inferred.find(({ name }) => name === "height")).toMatchObject({ seen: 3, documents: 4, types: { number: 2, string: 1 } });
    const values = Object.fromEntries(recordsIn(catalog, "fields").map(({ id, value }) => [paths.get(id), value]));
    expect(values).toMatchObject({ height: {}, place: { type: "object" }, care: { type: "array", items: { type: "object" } }, planted: { type: "string", format: "date-time" }, tags: { type: "array", items: { type: "string" } } });
    expect(catalog.keys!.map(({ name, fields, primary }) => [name, fields.map((id) => paths.get(id)), primary])).toEqual([["primary", ["_id"], true], ["name_1", ["name"], undefined]]);
    expect(catalog.indexes!.map(({ name, fields, kind }) => [name, fields.map((id) => paths.get(id)), kind])).toEqual([["place.bed_1_height_-1", ["place.bed", "height"], "value"], ["words", ["name"], "text"]]);
    // No field is required: the next document can be without it.
    expect(recordsIn(catalog, "fields").some(({ required }) => required)).toBe(false);
    expect(notes).toEqual([]);
  });

  it("reads the newest documents first, and tells that the read is not complete", async () => {
    const [plants] = (await read(GARDEN, { documents: 2 })).containers;
    expect(plants).toMatchObject({ documents: 2, complete: false });
    expect(plants!.fields.map(({ path }) => path.join("."))).toContain("tags");
    expect(plants!.fields.map(({ path }) => path.join("."))).not.toContain("care");
  });

  it("keeps the field of an index that no document has, and names each index that a catalog cannot hold", async () => {
    const indexes = [
      { name: "far", key: { "a.b": 1 } },
      { name: "near", key: { spot: "2dsphere" } },
      { name: "all", key: { "$**": 1 } },
      { name: "some", key: { a: 1 }, partialFilterExpression: { a: { $gt: 3 } } },
      { name: "given", key: { code: 1 }, unique: true, partialFilterExpression: { code: { $exists: true } } },
      { name: "under", key: { "name.first": 1 } },
    ];
    const { catalog, notes } = importCatalog(await read({ things: { documents: [{ _id: 1, name: "x" }], indexes } }), { workspace: WORKSPACE });
    expect(checkCatalog(catalog).problems).toEqual([]);
    expect([...pathsOf(catalog, catalog.containers![0]!.id).values()]).toEqual(["_id", "name", "code", "a", "a.b"]);
    expect(catalog.keys!.map(({ name }) => name)).toEqual(["primary", "given"]);
    expect(catalog.indexes!.map(({ name }) => name)).toEqual(["far"]);
    expect(notes.map(({ note }) => note)).toEqual([
      "The field name.first is in a field that is not an object in each document. The catalog does not have it",
      "The index under reads a field that the catalog does not have",
      ...["near", "all", "some"].map((name) => `The index ${name} has a filter or a kind that a catalog cannot hold`),
    ]);
  });

  it("adds only the new collections to a catalog, and gives a new one a free name", async () => {
    const base = importCatalog(await read(GARDEN), { workspace: WORKSPACE }).catalog;
    const named = { ...base, containers: base.containers!.map((container) => ({ ...container, name: "Pots" })) };
    const both = await read({ ...GARDEN, pots: { documents: [{ _id: 1 }] } });
    const next = importCatalog(both, { workspace: WORKSPACE, base: named });
    expect(checkCatalog(next.catalog).problems).toEqual([]);
    expect(next.catalog.containers!.map(({ name, stored }) => [name, stored])).toEqual([["Pots", "plants"], ["pots 2", "pots"]]);
    expect(importCatalog(both, { workspace: WORKSPACE, base: next.catalog })).toEqual({ catalog: next.catalog, changes: [], inferred: [], notes: [] });
    // A person dropped the records of a collection. The next import does not bring them back, and the collection is no difference.
    const dropped = { ...base, containers: base.containers!.map((container) => ({ ...container, dropped: true as const })) };
    expect(importCatalog(await read(GARDEN), { workspace: WORKSPACE, base: dropped }).changes).toEqual([]);
    expect(driftOf(dropped, await read(GARDEN))).toEqual([]);
  });

  it("names a collection whose name is different only in its capital letters", async () => {
    const both = await read({ ...GARDEN, Plants: { documents: [{ _id: 1 }] } });
    const { catalog, notes } = importCatalog(both, { workspace: WORKSPACE });
    expect(checkCatalog(catalog).problems).toEqual([]);
    expect(catalog.containers).toHaveLength(1);
    expect(notes).toEqual([{ container: expect.stringMatching(/^plants$/i), note: expect.stringContaining("a capital letter makes no difference") }]);
    // A table and a collection are in one place too.
    const table = importCatalog({ system: "sqlite", declared: true, containers: [{ shape: "table", stored: "plants", declared: true, fields: [], keys: [], indexes: [], links: [] }] }, { workspace: WORKSPACE }).catalog;
    const mixed = importCatalog(await read({ ...GARDEN, pots: {} }), { workspace: WORKSPACE, base: table });
    expect(checkCatalog(mixed.catalog).problems).toEqual([]);
    expect([mixed.catalog.containers!.map(({ stored }) => stored), mixed.notes.map(({ container }) => container)]).toEqual([["pots"], ["plants"]]);
    // The next import tells it again, and adds nothing.
    expect(importCatalog(both, { workspace: WORKSPACE, base: catalog })).toMatchObject({ changes: [], notes });
  });

  it("names a key with a field that the catalog does not have, and an index in a list with no items", async () => {
    const indexes = [{ name: "first", key: { "name.first": 1 }, unique: true }, { name: "deep", key: { "list.a": 1 } }];
    const { catalog, notes } = importCatalog(await read({ things: { documents: [{ _id: 1, name: "x", list: [] }], indexes } }), { workspace: WORKSPACE });
    expect(checkCatalog(catalog).problems).toEqual([]);
    expect(notes.map(({ note }) => note)).toEqual(expect.arrayContaining(["The key first reads a field that the catalog does not have", "The index deep reads a field that the catalog does not have"]));
    expect([catalog.keys!.map(({ name }) => name), catalog.indexes ?? []]).toEqual([["primary"], []]);
  });

  it("does not read the collections of the server and of the catalog, and names a view", async () => {
    const found = await read({ "x-a": {}, "x-catalog-tables": {}, "system.views": {}, other: {}, "x-seen": { type: "view" } }, { prefix: "x-" });
    expect(found.containers.map(({ stored }) => stored)).toEqual(["a"]);
    expect(found.notes).toEqual(["The view seen is not in the definitions"]);
  });

  it("gives a good catalog and no drift for random documents, and counts the documents of each field", async () => {
    const documents = fc.array(fc.dictionary(fc.constantFrom("a", "b", "A", "a b", "x.y"), fc.jsonValue({ maxDepth: 3 }), { maxKeys: 4 }), { maxLength: 8 });
    await fc.assert(
      fc.asyncProperty(documents, async (list) => {
        const definitions = await read({ things: { documents: list as Document[] } });
        const { catalog, inferred } = importCatalog(definitions, { workspace: WORKSPACE });
        expect(checkCatalog(catalog).problems).toEqual([]);
        expect(driftOf(catalog, definitions).filter(({ store }) => store === null || !definitions.containers[0]!.fields.some(({ path }) => path.length > 1))).toEqual([]);
        for (const { name, seen, documents: all } of inferred.filter(({ field }) => fieldsOf(catalog, catalog.containers![0]!.id).some(({ id, parent }) => id === field && parent === undefined))) {
          expect([seen, all]).toEqual([name === "_id" ? 0 : list.filter((document) => Object.hasOwn(document, name)).length, list.length]);
        }
      }),
      { seed: seedOf("datastore: the import of documents"), numRuns: 200 },
    );
  });
});

describe("the drift check of a collection with no schema", () => {
  it("shows each change from outside with the two values", async () => {
    const { catalog } = importCatalog(await read(GARDEN), { workspace: WORKSPACE });
    const strict = { ...catalog, fields: catalog.fields!.map((field) => (field.name === "name" ? { ...field, required: true } : field)) };
    expect(driftOf(strict, await read(GARDEN))).toEqual([]);
    const documents = [...PLANTS, { _id: 5, name: 7, colour: "red", place: { bed: "C", sun: true } }, { _id: 6 }];
    const after = await read({ plants: { documents, indexes: [PLANT_INDEXES[1]!, { name: "tags_1", key: { tags: 1 } }] }, pots: {} });
    expect(driftOf(strict, after).map(({ kind, part, name, property = "", catalog: ours, store }) => [kind, part, name, property, ours, store])).toEqual([
      ["different", "field", "name", "type", "string", "number (1), string (4)"],
      ["different", "field", "name", "required", "required", "in 5 of 6 documents"],
      ["extra", "field", "colour", "", null, "string, in 1 of 6 documents"],
      ["extra", "field", "place.sun", "", null, "boolean, in 1 of 6 documents"],
      ["missing", "key", "name", "", "a key", null],
      ["missing", "index", "name", "", "an index of the words", null],
      ["extra", "index", "tags", "", null, "the index tags_1"],
      ["extra", "container", "pots", "", null, "document"],
    ]);
  });

  it("does not show an absent field, but shows a required field that no document has", async () => {
    const { catalog } = importCatalog(await read(GARDEN), { workspace: WORKSPACE });
    const strict = { ...catalog, fields: catalog.fields!.map((field) => (field.name === "tags" ? { ...field, required: true } : field)) };
    const drift = driftOf(strict, await read({ plants: { documents: [{ _id: 1, name: "Ivy" }], indexes: PLANT_INDEXES } }));
    expect(drift).toMatchObject([{ kind: "different", name: "tags", property: "required", store: "in 0 of 1 documents" }]);
    // A collection comes with its first document, so an absent collection is not a difference.
    expect(driftOf(catalog, await read({}))).toEqual([]);
  });

  it("compares the items of a list, and takes an integer as a number", async () => {
    const { catalog } = importCatalog(await read({ things: { documents: [{ _id: 1, tags: ["a"], size: 1 }] } }), { workspace: WORKSPACE });
    const withValue = (name: string, value: ValueType): Catalog => ({ ...catalog, fields: catalog.fields!.map((field) => (field.name === name ? { ...field, value } : field)) });
    const seen = async (from: Catalog, document: Document) => driftOf(from, await read({ things: { documents: [{ _id: 1, ...document }] } })).map(({ name, catalog: ours, store }) => [name, ours, store]);
    expect(await seen(catalog, { tags: [1] })).toEqual([["tags", "array of string", "array of number"]]);
    expect(await seen(catalog, { tags: [] })).toEqual([]);
    expect(await seen(catalog, { tags: "a" })).toEqual([["tags", "array of string", "string"]]);
    expect(await seen(withValue("tags", { type: "array" }), { tags: [1] })).toEqual([]);
    expect(await seen(withValue("size", { type: "integer" }), { size: 2 })).toEqual([]);
    expect(await seen(withValue("size", {}), { size: "large" })).toEqual([]);
  });

  it("does not change the hash of the definitions for a new field", async () => {
    const hash = definitionsHash(await read(GARDEN));
    expect(definitionsHash(await read({ plants: { documents: [{ colour: 1 }], indexes: PLANT_INDEXES } }))).toBe(hash);
    expect(definitionsHash(await read({ plants: { documents: PLANTS } }))).not.toBe(hash);
    // The first document of a collection makes it, and no person changed a definition.
    expect(definitionsHash(await read({ ...GARDEN, pots: { documents: [{ size: 1 }] } }))).toBe(hash);
    expect(definitionsHash(await read({ ...GARDEN, pots: { documents: [{ size: 1 }], indexes: [{ name: "size_1", key: { size: 1 }, unique: true }] } }))).not.toBe(hash);
  });
});

describe("the collections of the adapter of MongoDB", () => {
  const rows = (documents: readonly Document[], indexes = mongoIndexes(CONTRACT_CATALOG)) =>
    read({ "s-people": { documents }, "s-badges": { documents: [{ _id: "b1", id: "b1", values: { s_code: "x", s_person: "p1" } }], indexes: indexes.filter(({ collection }) => collection === "s-badges").map((index) => ({ ...index, unique: true })) }, __storage_counters: { documents: [{ _id: "s-people", seq: 3 }] } }, { form: "rows" });

  it("are tables with the cells of the rows, and they agree with the catalog", async () => {
    const found = await rows(PEOPLE.map((person) => ({ _id: person.id, ...person })));
    expect(found.containers.map(({ shape, stored }) => [shape, stored])).toEqual([["table", "s-badges"], ["table", "s-people"]]);
    expect(driftOf(CONTRACT_CATALOG, found)).toEqual([]);
  });

  it("have the indexes of their cells, and no index of a part that is not a cell", async () => {
    const found = await read({ "s-people": { documents: [{ _id: "p1", id: "p1", values: { s_age: 3 } }], indexes: [{ name: "ages", key: { "values.s_age": 1 } }, { name: "ids", key: { id: 1 } }] } }, { form: "rows" });
    expect(found.containers[0]!.indexes).toEqual([{ name: "ages", fields: [["s_age"]], kind: "value" }]);
    expect(driftOf(CONTRACT_CATALOG, found)).toMatchObject([{ kind: "extra", part: "index", name: "s_age", store: "the index ages" }]);
  });

  it("show a cell of a wrong type, a new cell and an index that went", async () => {
    const found = await rows([{ _id: "p1", id: "p1", values: { s_name: "Ada", s_age: "old", s_new: 1, s_born: null, s_old: "gone" } }], []);
    expect(driftOf(CONTRACT_CATALOG, found).map(({ kind, part, name, catalog, store }) => [kind, part, name, catalog, store])).toEqual([
      ["different", "field", "s_age", "number", "string"],
      ["extra", "field", "s_new", null, "number, in 1 of 1 documents"],
      ["missing", "key", "s_person", "a link from one to one", null],
    ]);
  });
});

describe("inferFields", () => {
  it("stops at the limits, and tells it", () => {
    const wide = Object.fromEntries(Array.from({ length: FIELD_LIMIT + 5 }, (_value, index) => [`day ${index}`, index]));
    expect(inferFields([wide])).toMatchObject({ notes: [`The reader stops after ${FIELD_LIMIT} fields`] });
    expect(inferFields([wide]).fields).toHaveLength(FIELD_LIMIT);
    let deep: Document = { end: 1 };
    for (let level = 0; level < DEPTH_LIMIT + 3; level++) deep = { down: deep };
    expect(inferFields([deep])).toMatchObject({ notes: [`The reader stops after ${DEPTH_LIMIT} levels of nested fields`] });
    expect(inferFields([{ "": 1, a: [] }, { a: [1, "x"] }, { a: [["b"]] }])).toMatchObject({ notes: ["A field with an empty name is not in the catalog"], fields: [{ path: ["a"], seen: 3, types: { "array": 1, "array of any": 1, "array of array of string": 1 } }] });
  });

  it("gives the type of each value of MongoDB", () => {
    expect([new ObjectId(), Long.fromNumber(1), Decimal128.fromString("1.5"), new Date(0), /a/, { _bsontype: "MinKey" }, { a: 1 }, null, "x"].map(bsonType)).toEqual([
      { type: "string", format: "objectid" },
      { type: "number" },
      { type: "number" },
      { type: "string", format: "date-time" },
      { type: "string", format: "regex" },
      { type: "string", format: "minkey" },
      undefined,
      undefined,
      undefined,
    ]);
  });
});
