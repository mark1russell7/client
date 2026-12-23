/** The import of the definitions of a system: the first one, a second one, and the edits of a person between them. */

import { rejects } from "@mark1russell7/rigor-testkit";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { EMPTY, fieldLines, imported } from "../../test/imports.js";
import { applyChanges, checkCatalog, isLive, recordsIn, undoChanges, type Catalog, type SchemaChange } from "../catalog/index.js";
import { DatastoreRefusal, openDatastore } from "../contract/index.js";
import { fieldsOfSchema, importChanges, sourceAdapter, sourceCapabilities, valueOfSchema, type ContainerDraft } from "./index.js";

const DRAFT: ContainerDraft = {
  shape: "graphql",
  name: "Library",
  title: "The library",
  types: [
    { name: "Book", fields: [{ name: "id", value: { type: "string" }, required: true }, { name: "author", value: { type: "object" }, of: "Author" }] },
    { name: "Author", fields: [{ name: "id", value: { type: "string" }, required: true }, { name: "books", value: { type: "array", items: { type: "object" } }, of: "Book", arguments: [{ name: "first", value: { type: "integer" } }] }] },
  ],
  operations: [{ name: "book", operation: "query", value: { type: "object" }, of: "Book", arguments: [{ name: "id", value: { type: "string" }, required: true }] }],
};

const change = (catalog: Catalog, ...changes: readonly SchemaChange[]): Catalog => {
  const result = applyChanges(catalog, changes);
  if (result.tag === "err") throw new Error(JSON.stringify(result.error));
  return result.value;
};
const fieldStoredAs = (catalog: Catalog, stored: string) => recordsIn(catalog, "fields").find((field) => field.stored === stored)!;

describe("importChanges", () => {
  it("makes a container with its types, its fields, its operations and their arguments", () => {
    const catalog = imported(EMPTY, DRAFT);
    expect(checkCatalog(catalog).problems).toEqual([]);
    expect(recordsIn(catalog, "containers")).toMatchObject([{ shape: "graphql", name: "Library", title: "The library", stored: "Library" }]);
    expect(fieldLines(catalog)).toEqual([
      "type Book",
      "field Book > id string required",
      "field Book > author object of Author",
      "type Author",
      "field Author > id string required",
      "field Author > books array of Book",
      "argument Author > books > first integer",
      "operation book object of Book query",
      "argument book > id string required",
    ]);
  });

  it("gives no change for an equal draft, and equal ids for an equal catalog", () => {
    const catalog = imported(EMPTY, DRAFT);
    expect(importChanges(catalog, DRAFT)).toEqual([]);
    expect(imported(EMPTY, DRAFT)).toEqual(catalog);
  });

  it("keeps the names of a person, and leaves a record that a person dropped", () => {
    const first = imported(EMPTY, DRAFT);
    const book = fieldStoredAs(first, "Book");
    const edited = change(first, { op: "rename-record", record: book.id, name: "Volume" }, { op: "drop-record", record: fieldStoredAs(first, "author").id }, { op: "drop-record", record: fieldStoredAs(first, "books").id }, { op: "drop-record", record: fieldStoredAs(first, "Author").id });
    const next = imported(edited, { ...DRAFT, types: [{ ...DRAFT.types[0]!, fields: [...DRAFT.types[0]!.fields, { name: "writer", value: { type: "object" }, of: "Author" }] }, DRAFT.types[1]!] });
    expect(fieldLines(next).filter((line) => !line.includes("book"))).toEqual(["type Volume", "field Volume > id string required", "field Volume > writer object"]);
    expect(checkCatalog(next).problems).toEqual([]);
  });

  it("gives a new field a free name when a person has its name on a different one", () => {
    const first = imported(EMPTY, DRAFT);
    const edited = change(first, { op: "rename-record", record: fieldStoredAs(first, "author").id, name: "writer" });
    const { operations: _none, ...draft } = DRAFT;
    const next = imported(edited, { ...draft, types: [{ ...DRAFT.types[0]!, fields: [...DRAFT.types[0]!.fields, { name: "writer", value: { type: "string" } }] }, DRAFT.types[1]!] });
    expect(fieldLines(next).filter((line) => line.startsWith("field Book"))).toEqual(["field Book > id string required", "field Book > writer object of Author", "field Book > writer 2 string"]);
    // A draft with no operations drops the ones of the catalog.
    expect(fieldLines(next).filter((line) => line.startsWith("operation"))).toEqual([]);
  });

  it("drops the records that the system does not have, and the undo gives them back", () => {
    const first = imported(EMPTY, DRAFT);
    const small: ContainerDraft = { ...DRAFT, types: [{ name: "Book", fields: [{ name: "id", value: { type: "string" } }] }], operations: [] };
    const changes = importChanges(first, small);
    const next = change(first, ...changes);
    expect(fieldLines(next)).toEqual(["type Book", "field Book > id string"]);
    const undo = undoChanges(first, changes);
    expect(undo.tag).toBe("ok");
    if (undo.tag === "ok") expect(change(next, ...undo.value)).toEqual(first);
  });

  it("changes the time limit, and takes the container by its id after a rename", () => {
    const series: ContainerDraft = { shape: "time", name: "Garden", title: "The garden", timeLimit: { seconds: 60 }, types: [] };
    const first = imported(EMPTY, series);
    const { id } = recordsIn(first, "containers")[0]!;
    const renamed = change(first, { op: "rename-record", record: id, name: "Beds" });
    const { timeLimit: _limit, ...open } = series;
    expect(recordsIn(imported(renamed, open, { container: id, stamp: { by: "ada", at: "2026-01-02T03:04:05.000Z" } }), "containers")).toMatchObject([{ id, name: "Beds" }]);
    expect(recordsIn(imported(renamed, open, { container: id }), "containers")[0]).not.toHaveProperty("timeLimit");
    // The name of the draft is free now, so an import with no id makes a second container.
    expect(recordsIn(imported(renamed, series), "containers")).toHaveLength(2);
    expect(() => importChanges(first, series, { container: "ctr-0000000000" })).toThrow(RangeError);
  });

  it("follows each draft: the live types and fields are the ones of the last draft", () => {
    const names = fc.uniqueArray(fc.constantFrom("a", "b", "A", "id", "x y", "$z", "é"), { maxLength: 4 });
    const drafts = fc.uniqueArray(fc.record({ name: fc.constantFrom("One", "one", "Two", "a.b"), fields: names }), { maxLength: 4, selector: ({ name }) => name });
    const draftOf = (types: readonly { name: string; fields: string[] }[]): ContainerDraft => ({ shape: "event", name: "log", title: "Log", types: types.map(({ name, fields }) => ({ name, fields: fields.map((field) => ({ name: field, value: { type: "string" } })) })) });
    fc.assert(
      fc.property(fc.array(drafts, { minLength: 1, maxLength: 4 }), (rounds) => {
        let catalog = EMPTY;
        for (const round of rounds) {
          catalog = imported(catalog, draftOf(round));
          expect(checkCatalog(catalog).problems).toEqual([]);
          const live = recordsIn(catalog, "fields").filter(isLive);
          const pairs = live.filter(({ kind }) => kind === "field").map(({ parent, stored }) => [live.find(({ id }) => id === parent)!.stored, stored]);
          // A field that an earlier draft dropped stays dropped, so the live fields are a part of the last draft.
          const wanted = round.flatMap(({ name, fields }) => fields.map((field) => JSON.stringify([name, field])));
          for (const pair of pairs) expect(wanted).toContain(JSON.stringify(pair));
        }
      }),
      { seed: 7, numRuns: 60 },
    );
  });
});

describe("the fields of a JSON Schema", () => {
  it("gives the type of each property", () => {
    expect(
      fieldsOfSchema({ type: "object", required: ["id"], properties: { id: { type: "string", format: "uuid" }, size: { type: ["number", "null"] }, tags: { type: "array", items: { type: "string" } }, list: { type: "array" }, any: true, two: { type: ["string", "number"] } } }),
    ).toEqual([
      { name: "id", value: { type: "string", format: "uuid" }, required: true },
      { name: "size", value: { type: "number" }, required: false },
      { name: "tags", value: { type: "array", items: { type: "string" } }, required: false },
      { name: "list", value: { type: "array" }, required: false },
      { name: "any", value: {}, required: false },
      { name: "two", value: {}, required: false },
    ]);
  });

  it("gives no field for a schema with no property", () => {
    expect([fieldsOfSchema(true), fieldsOfSchema({ type: "object" }), valueOfSchema({ type: "null" })]).toEqual([[], [], {}]);
  });
});

describe("sourceAdapter", () => {
  it("refuses a write with the reason, when the source has no write", async () => {
    const capabilities = sourceCapabilities("The page is a report.", {});
    const adapter = sourceAdapter({ system: "report", capabilities, source: { pages: async function* () { yield [{ id: "a", values: {} }, { id: "b", values: {} }]; } } });
    const error = await rejects(() => adapter.write([]), "a write");
    expect(error).toBeInstanceOf(DatastoreRefusal);
    expect(error).toMatchObject({ code: "READ_ONLY", message: "The store takes no write. The page is a report." });
    const rows = adapter.collection("x");
    expect([await rows.size(), await rows.has("b"), await rows.has("c"), (await rows.getBatch(["b", "c"])).size]).toEqual([2, true, false, 1]);
    expect(await adapter.select!({ collection: "x", where: [], maxRows: 1 })).toHaveLength(2);
    expect(adapter.takes!("x", { column: "_id", type: "text", operator: "$eq", value: "a" })).toBe("The store gives each row.");
    const store = openDatastore({ catalog: EMPTY, adapter });
    await store.close();
  });
});
