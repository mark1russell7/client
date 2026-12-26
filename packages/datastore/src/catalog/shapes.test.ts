/**
 * The tests of the records of a store of any shape: a catalog of each shape has no loss through its schema and JSON, a
 * catalog of tables stays the same, and the views give each shape in one form.
 */

import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import * as z from "zod";
import { catalogs, fullCatalogs } from "../../test/arbitraries.js";
import { fullShapeCatalogs, shapeCatalogs } from "../../test/shapes.js";
import { CONTRACT_CATALOG } from "../testing/fixtures.js";
import {
  applyChanges,
  changeText,
  containersOf,
  diffCatalogs,
  EDIT_FIELDS,
  fieldsOf,
  isLive,
  readCatalog,
  recordsIn,
  relationsOf,
  undoChanges,
  usersOf,
  valueOfColumn,
  type Catalog,
  type ChangeProblem,
  type SchemaChange,
} from "./index.js";
import { CatalogSchema, SchemaChangeSchema } from "./schema.js";

const apply = (catalog: Catalog, changes: readonly SchemaChange[]): Catalog => {
  const applied = applyChanges(catalog, changes);
  if (applied.tag === "err") throw new Error(`the changes do not fit: ${JSON.stringify(applied.error)}`);
  return applied.value;
};
const problemsOf = (catalog: Catalog, ...changes: SchemaChange[]): readonly ChangeProblem[] => {
  const applied = applyChanges(catalog, changes);
  return applied.tag === "err" ? applied.error : [];
};
const undoOf = (catalog: Catalog, change: SchemaChange): readonly SchemaChange[] => {
  const undo = undoChanges(catalog, [change]);
  return undo.tag === "ok" ? undo.value : [];
};

/** A small store with one container of each shape, made by typed changes only. */
const START: readonly SchemaChange[] = [
  { op: "add-record", collection: "namespaces", record: { id: "nsp-main000000", name: "main" } },
  { op: "add-record", collection: "containers", record: { id: "ctr-orders0000", shape: "document", name: "orders", title: "Orders", namespace: "nsp-main000000" } },
  { op: "add-record", collection: "containers", record: { id: "ctr-cache00000", shape: "key", name: "cache", title: "Cache", keyPattern: "^user:", valueType: { type: "object" } } },
  { op: "add-record", collection: "containers", record: { id: "ctr-photos0000", shape: "file", name: "photos", title: "Photos", types: ["image/*"], maxBytes: 1000 } },
  { op: "add-record", collection: "containers", record: { id: "ctr-friends000", shape: "graph", name: "friends", title: "Friends" } },
  { op: "add-record", collection: "containers", record: { id: "ctr-api0000000", shape: "graphql", name: "api", title: "API" } },
  { op: "add-record", collection: "fields", record: { id: "fld-lines00000", container: "ctr-orders0000", kind: "field", name: "lines", value: { type: "array", items: { type: "object" } } } },
  { op: "add-record", collection: "fields", record: { id: "fld-price00000", container: "ctr-orders0000", parent: "fld-lines00000", kind: "field", name: "price", value: { type: "number" }, required: true } },
  { op: "add-record", collection: "fields", record: { id: "fld-buyer00000", container: "ctr-orders0000", kind: "field", name: "buyer", value: { type: "string" } } },
  { op: "add-record", collection: "fields", record: { id: "fld-person0000", container: "ctr-friends000", kind: "node", name: "person" } },
  { op: "add-record", collection: "fields", record: { id: "fld-knows00000", container: "ctr-friends000", kind: "edge", name: "knows" } },
  { op: "add-record", collection: "fields", record: { id: "fld-user000000", container: "ctr-api0000000", kind: "type", name: "User" } },
  { op: "add-record", collection: "fields", record: { id: "fld-me00000000", container: "ctr-api0000000", kind: "operation", name: "me", operation: "query", of: "fld-user000000" } },
  { op: "add-record", collection: "keys", record: { id: "key-buyer00000", container: "ctr-orders0000", name: "one order", fields: ["fld-buyer00000"], primary: true } },
  { op: "add-record", collection: "keys", record: { id: "key-people0000", container: "tbl-people0000", name: "one name", fields: ["col-peopname00"] } },
  { op: "add-record", collection: "indexes", record: { id: "idx-words00000", container: "tbl-tasks00000", name: "words", fields: ["col-tasktitle0"], kind: "text" } },
  { op: "add-record", collection: "rules", record: { id: "rul-price00000", container: "ctr-orders0000", name: "a price", field: "fld-price00000", schema: { minimum: 0 } } },
  { op: "add-record", collection: "relations", record: { id: "rel-buyer00000", name: "buyer", left: { container: "tbl-people0000" }, right: { container: "ctr-orders0000" }, via: "fld-buyer00000", cardinality: "one-to-many" } },
  { op: "add-record", collection: "relations", record: { id: "rel-knows00000", name: "knows", left: { container: "ctr-friends000", part: "fld-person0000" }, right: { container: "ctr-friends000", part: "fld-person0000" }, via: "fld-knows00000", cardinality: "many-to-many" } },
  { op: "add-record", collection: "features", record: { id: "fea-adults0000", kind: "view", name: "adults", text: "AS SELECT 1", dialect: "sqlite" } },
];
const STORE = apply(CONTRACT_CATALOG, START);

describe("a catalog of each shape", () => {
  it("has no loss through JSON and the schema", () => {
    fc.assert(
      fc.property(fc.oneof(shapeCatalogs, fullShapeCatalogs), (catalog) => {
        expect(readCatalog(catalog.workspace, JSON.parse(JSON.stringify(catalog)))).toEqual({ tag: "ok", value: catalog });
      }),
      { seed: seedOf("datastore shapes: JSON"), numRuns: 200 },
    );
  });

  it("is the same as before for a catalog of tables, with no new list and the same tables", () => {
    fc.assert(
      fc.property(fc.oneof(catalogs, fullCatalogs, fc.constant(CONTRACT_CATALOG)), (catalog) => {
        const read = readCatalog(catalog.workspace, JSON.parse(JSON.stringify(catalog)));
        expect(read).toEqual({ tag: "ok", value: catalog });
        expect(Object.keys(read.tag === "ok" ? read.value : {}).sort()).toEqual(["columns", "links", "tables", "workspace"]);
        expect(containersOf(catalog).map(({ record }) => record)).toEqual(catalog.tables.filter(isLive));
        expect(relationsOf(catalog).map(({ record }) => record)).toEqual(catalog.links.filter(isLive));
      }),
      { seed: seedOf("datastore shapes: tables"), numRuns: 100 },
    );
  });

  it("has schemas that become a JSON Schema, also with the recursive type of a value", () => {
    const { properties } = z.toJSONSchema(CatalogSchema, { unrepresentable: "throw" }) as { properties: Record<string, unknown> };
    expect(Object.keys(properties)).toEqual(expect.arrayContaining(["tables", "namespaces", "containers", "fields", "keys", "indexes", "rules", "relations"]));
    expect(JSON.stringify(z.toJSONSchema(SchemaChangeSchema))).toContain("edit-record");
  });

  it("refuses a field that its shape does not have, in the form and in the rules", () => {
    const container = STORE.containers!.find(({ shape }) => shape === "file")!;
    const withOne = (fields: object): unknown => ({ ...STORE, containers: STORE.containers!.map((one) => (one === container ? { ...one, ...fields } : one)) });
    expect(readCatalog(STORE.workspace, withOne({ color: "red" }))).toMatchObject({ tag: "err", error: [{ code: "BAD_CATALOG" }] });
    expect(readCatalog(STORE.workspace, withOne({ keyPattern: "^a" }))).toMatchObject({ tag: "err", error: [{ code: "BROKEN_RULE", record: container.id, problem: { rule: "S1", pointer: `/containers/${STORE.containers!.indexOf(container)}/keyPattern` } }] });
  });
});

describe("the views of a store", () => {
  it("give each container with its shape, and a table as the first shape", () => {
    expect(containersOf(STORE).map(({ shape, name, namespace }) => [shape, name, namespace])).toEqual([
      ...CONTRACT_CATALOG.tables.filter(isLive).map(({ name }) => ["table", name, undefined]),
      ["document", "orders", "nsp-main000000"],
      ["key", "cache", undefined],
      ["file", "photos", undefined],
      ["graph", "friends", undefined],
      ["graphql", "api", undefined],
    ]);
  });

  it("give the fields of a container in their order, with the type of each value", () => {
    expect(fieldsOf(STORE, "ctr-orders0000").map(({ name, parent, value, required }) => [name, parent, value, required])).toEqual([
      ["lines", undefined, { type: "array", items: { type: "object" } }, false],
      ["price", "fld-lines00000", { type: "number" }, true],
      ["buyer", undefined, { type: "string" }, false],
    ]);
    expect(fieldsOf(STORE, "ctr-friends000").map(({ kind, value }) => [kind, value])).toEqual([["node", {}], ["edge", {}]]);
    const people = fieldsOf(STORE, "tbl-people0000");
    expect(people.map(({ id }) => id)).toEqual(CONTRACT_CATALOG.columns.filter((column) => isLive(column) && column.table === "tbl-people0000").toSorted((a, b) => a.order - b.order).map(({ id }) => id));
    expect(people.find(({ id }) => id === "col-peopname00")).toMatchObject({ kind: "field", value: { type: "string" }, container: "tbl-people0000" });
  });

  it("give the links and the relations in one form", () => {
    expect(relationsOf(STORE).map(({ name, left, right }) => [name, left.container, right.container])).toEqual([
      ...CONTRACT_CATALOG.links.filter(isLive).map(({ left, right }) => [left.name, left.table, right.table]),
      ["buyer", "tbl-people0000", "ctr-orders0000"],
      ["knows", "ctr-friends000", "ctr-friends000"],
    ]);
    const nameless = { ...CONTRACT_CATALOG, links: [{ ...CONTRACT_CATALOG.links[0]!, left: { table: "tbl-people0000" } }] };
    expect(relationsOf(nameless)[0]?.name).toBe(CONTRACT_CATALOG.links[0]!.id);
  });

  it("give the type of a formula from its result, and each JSON value for a type that the core does not know", () => {
    expect(valueOfColumn({ type: "formula", result: "number" })).toEqual({ type: "number" });
    expect([valueOfColumn({ type: "formula" }), valueOfColumn({ type: "json" }), valueOfColumn({ type: "constructor" })]).toEqual([{}, {}, {}]);
  });
});

describe("the typed changes of the shapes", () => {
  it("give a new record its stored name and its place", () => {
    const field = (n: number, name: string, more: object = {}): SchemaChange => ({ op: "add-record", collection: "fields", record: { id: `fld-new000000${n}`, container: "ctr-orders0000", kind: "field", name, ...more } });
    const after = apply(STORE, [field(1, "note"), { op: "drop-record", record: "fld-new0000001" }, field(2, "note"), field(3, "note", { parent: "fld-lines00000" }), field(4, "first", { order: -1 })]);
    expect(after.fields!.slice(-4).map(({ stored, order }) => [stored, order])).toEqual([["note", 2], ["fld-new0000002", 3], ["note", 1], ["first", -1]]);
  });

  it("give a table and a container of the first namespace different stored names", () => {
    const container = (id: string, name: string, namespace?: string): SchemaChange => ({ op: "add-record", collection: "containers", record: { id, shape: "key", name, title: "X", ...(namespace === undefined ? {} : { namespace }) } });
    const freed = apply(STORE, [
      { op: "add-table", id: "tbl-plants0000", name: "plants", title: "Plants" },
      { op: "rename-table", table: "tbl-plants0000", name: "trees" },
      container("ctr-plants0000", "plants"),
      container("ctr-plants0001", "plants", "nsp-main000000"),
    ]);
    expect(freed.containers!.slice(-2).map(({ stored }) => stored)).toEqual(["ctr-plants0000", "plants"]);
    const table = apply(STORE, [{ op: "rename-record", record: "ctr-cache00000", name: "old" }, { op: "add-table", id: "tbl-cache00000", name: "cache", title: "Cache" }]);
    expect(table.tables.at(-1)?.stored).toBe("tbl-cache00000");
    // A table with a namespace keeps away from the containers of the first level and of its namespace.
    const beside = apply(STORE, [
      { op: "rename-record", record: "ctr-cache00000", name: "old" },
      { op: "rename-record", record: "ctr-orders0000", name: "older" },
      { op: "add-table", id: "tbl-cache00000", name: "cache", title: "Cache", namespace: "nsp-main000000" },
      { op: "add-table", id: "tbl-orders0000", name: "orders", title: "Orders", namespace: "nsp-main000000" },
    ]);
    expect(beside.tables.slice(-2).map(({ stored }) => stored)).toEqual(["tbl-cache00000", "tbl-orders0000"]);
  });

  it("keep a table in its namespace, from its addition to the end of the namespace", () => {
    const add: SchemaChange = { op: "add-table", id: "tbl-tools00000", name: "tools", title: "Tools", namespace: "nsp-main000000" };
    const after = apply(STORE, [add]);
    expect(after.tables.at(-1)).toEqual({ id: "tbl-tools00000", name: "tools", title: "Tools", kind: "table", stored: "tools", namespace: "nsp-main000000" });
    expect(containersOf(after).find(({ id }) => id === "tbl-tools00000")).toMatchObject({ shape: "table", namespace: "nsp-main000000" });
    expect(diffCatalogs(STORE, after)).toEqual([add]);
    expect(undoOf(STORE, add)).toEqual([{ op: "drop-table", table: "tbl-tools00000" }]);
    const free = apply(after, [{ op: "move-record", record: "ctr-orders0000", to: null }]);
    expect(problemsOf(free, { op: "drop-record", record: "nsp-main000000" })).toMatchObject([{ code: "IN_USE", users: [{ id: "tbl-tools00000", words: 'the table "tools"' }] }]);
    const gone = apply(free, [{ op: "drop-table", table: "tbl-tools00000" }, { op: "drop-record", record: "nsp-main000000" }]);
    // A restore of the table needs its namespace.
    expect(problemsOf(gone, { op: "restore", record: "tbl-tools00000", parts: [] })).toMatchObject([{ code: "BROKEN_RULE", problem: { rule: "S4" } }]);
  });

  it("put the join table of a link in a namespace, and give it back in a diff", () => {
    const join = STORE.tables.find(({ kind }) => kind === "join")!;
    const move: SchemaChange = { op: "move-record", record: join.id, to: "nsp-main000000" };
    expect(diffCatalogs(STORE, apply(STORE, [move]))).toEqual([move]);
  });

  it("refuse a drop of a record that a live record names, and name each user", () => {
    expect(problemsOf(STORE, { op: "drop-record", record: "fld-buyer00000" })).toEqual([
      {
        code: "IN_USE",
        message: 'Change or drop the key "one order" and the relation "buyer" first, because the drop takes a record that it names.',
        change: 0,
        record: "fld-buyer00000",
        users: [{ id: "key-buyer00000", words: 'the key "one order"' }, { id: "rel-buyer00000", words: 'the relation "buyer"' }],
      },
    ]);
    expect(problemsOf(STORE, { op: "drop-record", record: "nsp-main000000" })).toMatchObject([{ code: "IN_USE", users: [{ id: "ctr-orders0000" }] }]);
    expect(problemsOf(STORE, { op: "drop-column", column: "col-peopname00" })).toMatchObject([{ code: "IN_USE", users: [{ id: "key-people0000" }] }]);
    expect(usersOf(STORE, new Set(["fld-user000000"]))).toEqual([{ id: "fld-me00000000", words: 'the field "me"' }]);
  });

  it("drop a container with its parts, and give them back in one undo", () => {
    const change: SchemaChange = { op: "drop-record", record: "ctr-orders0000" };
    const free = apply(STORE, [{ op: "drop-record", record: "rel-buyer00000" }]);
    const after = apply(free, [change]);
    expect(recordsIn(after, "fields").filter(({ container }) => container === "ctr-orders0000").every(({ dropped }) => dropped === true)).toBe(true);
    const undo = undoOf(free, change);
    expect(undo).toEqual([{ op: "restore", record: "ctr-orders0000", parts: ["fld-lines00000", "fld-price00000", "fld-buyer00000", "key-buyer00000", "rul-price00000"] }]);
    expect(apply(after, undo)).toEqual(free);
    expect(diffCatalogs(after, free)).toEqual([{ op: "restore", record: "ctr-orders0000", parts: expect.arrayContaining(["fld-lines00000", "fld-price00000", "fld-buyer00000", "key-buyer00000", "rul-price00000"]) as never }]);
  });

  it("drop a field with its nested fields, and a table with its keys and its indexes", () => {
    const lines = apply(STORE, [{ op: "drop-record", record: "rul-price00000" }, { op: "drop-record", record: "fld-lines00000" }]);
    expect(recordsIn(lines, "fields").filter(({ dropped }) => dropped).map(({ id }) => id)).toEqual(["fld-lines00000", "fld-price00000"]);
    const own = apply(STORE, [
      { op: "add-table", id: "tbl-own0000000", name: "own", title: "Own" },
      { op: "add-column", id: "col-own0000000", table: "tbl-own0000000", name: "a", type: "text" },
      { op: "add-record", collection: "keys", record: { id: "key-own0000000", container: "tbl-own0000000", name: "a", fields: ["col-own0000000"] } },
    ]);
    expect(undoOf(own, { op: "drop-table", table: "tbl-own0000000" })).toEqual([{ op: "restore", record: "tbl-own0000000", parts: ["col-own0000000", "key-own0000000"] }]);
  });

  it.each<[string, SchemaChange, SchemaChange]>([
    ["a new name", { op: "rename-record", record: "key-buyer00000", name: "x" }, { op: "rename-record", record: "key-buyer00000", name: "one order" }],
    ["a field that goes and a field that comes", { op: "edit-record", collection: "containers", record: "ctr-cache00000", set: { keyPattern: null, timeLimit: { seconds: 5 } } }, { op: "edit-record", collection: "containers", record: "ctr-cache00000", set: { keyPattern: "^user:", timeLimit: null } }],
    ["a namespace", { op: "move-record", record: "ctr-orders0000", to: null }, { op: "move-record", record: "ctr-orders0000", to: "nsp-main000000" }],
    ["a namespace of a table", { op: "move-record", record: "tbl-notes00000", to: "nsp-main000000" }, { op: "move-record", record: "tbl-notes00000", to: null }],
    ["a parent and a place", { op: "move-record", record: "fld-buyer00000", to: "fld-lines00000", order: 7 }, { op: "move-record", record: "fld-buyer00000", to: null, order: 1 }],
    ["a place only", { op: "move-record", record: "fld-buyer00000", order: 7 }, { op: "move-record", record: "fld-buyer00000", order: 1 }],
  ])("have a typed undo for %s, and the diff gives the change back", (_name, change, undo) => {
    const after = apply(STORE, [change]);
    expect(undoOf(STORE, change)).toEqual([undo]);
    expect(apply(after, [undo])).toEqual(STORE);
    expect(diffCatalogs(STORE, after)).toEqual([change]);
    const stamp = { by: "ada", at: "2026-05-01T00:00:00Z" };
    expect(diffCatalogs(STORE, apply(STORE, [{ ...change, stamp } as SchemaChange]))).toEqual([{ ...change, stamp }]);
  });

  it("give back each addition from the empty catalog, with its stamp", () => {
    const stamp = { by: "ada", at: "2026-05-01T00:00:00Z" };
    const stamped = START.map((change) => ({ ...change, stamp }) as SchemaChange);
    const after = apply(CONTRACT_CATALOG, stamped);
    const diff = diffCatalogs(CONTRACT_CATALOG, after);
    expect(diff.every((change) => change.op === "add-record" && change.stamp?.by === "ada")).toBe(true);
    expect(apply(CONTRACT_CATALOG, diff)).toEqual(after);
  });

  const CONTAINER = STORE.containers![0]!;
  it.each<[string, SchemaChange, Partial<ChangeProblem>]>([
    ["a reserved name of a container", { op: "add-record", collection: "containers", record: { id: "ctr-x000000000", shape: "key", name: "Catalog-x", title: "X" } }, { code: "RESERVED_NAME" }],
    ["a reserved new name of a container", { op: "rename-record", record: "ctr-cache00000", name: "catalog-x" }, { code: "RESERVED_NAME" }],
    ["a reserved name of a whole container", { op: "set-records", containers: [{ ...CONTAINER, name: "catalog-x" }] }, { code: "RESERVED_NAME" }],
    ["a record that is not there to rename", { op: "rename-record", record: "key-none000000", name: "x" }, { code: "NO_RECORD" }],
    ["a record that is not there to edit", { op: "edit-record", collection: "keys", record: "key-none000000", set: {} }, { code: "NO_RECORD", message: 'No live key has the id "key-none000000".' }],
    ["a record that is not there to move", { op: "move-record", record: "fld-none000000", order: 1 }, { code: "NO_RECORD" }],
    ["a record that is not there to drop", { op: "drop-record", record: "idx-none000000" }, { code: "NO_RECORD" }],
    ["a record of a table catalog to rename", { op: "rename-record", record: "tbl-people0000", name: "x" } as never, { code: "BAD_CHANGE" }],
    ["a place of a container", { op: "move-record", record: "ctr-cache00000", order: 1 }, { code: "BAD_CHANGE" }],
    ["a table that is not there to move", { op: "move-record", record: "tbl-none000000", to: null }, { code: "NO_RECORD", message: 'No live table, container or field has the id "tbl-none000000".' }],
    ["a place of a table", { op: "move-record", record: "tbl-notes00000", order: 1 }, { code: "BAD_CHANGE" }],
    ["a namespace of a table that is not live", { op: "move-record", record: "tbl-notes00000", to: "nsp-none000000" }, { code: "BROKEN_RULE", problem: expect.objectContaining({ rule: "S4" }) as never }],
    ["a field as the namespace of a table", { op: "move-record", record: "tbl-notes00000", to: "fld-lines00000" }, { code: "BROKEN_RULE" }],
    ["a move of a field into itself", { op: "move-record", record: "fld-lines00000", to: "fld-lines00000" }, { code: "BROKEN_RULE", problem: expect.objectContaining({ rule: "S5" }) as never }],
    ["a stored name in an addition", { op: "add-record", collection: "namespaces", record: { id: "nsp-x000000000", name: "x", stored: "y" } } as never, { code: "BAD_CHANGE" }],
    ["a required field that goes", { op: "edit-record", collection: "indexes", record: "idx-words00000", set: { kind: null } } as never, { code: "BAD_CHANGE" }],
    ["a new shape", { op: "set-records", containers: [{ ...CONTAINER, shape: "key" }] }, { code: "KEPT_FIELD" }],
    ["a new stored name of a namespace", { op: "set-records", namespaces: [{ ...STORE.namespaces![0]!, stored: "x" }] }, { code: "KEPT_FIELD" }],
    ["a new kind of a field", { op: "set-records", fields: [{ ...STORE.fields![0]!, kind: "node" }] }, { code: "KEPT_FIELD", message: "The kind of a record does not change." }],
    ["a new container of a key", { op: "set-records", keys: [{ ...STORE.keys![0]!, container: "tbl-tasks00000" }] }, { code: "KEPT_FIELD" }],
    ["a new container of an index", { op: "set-records", indexes: [{ ...STORE.indexes![0]!, container: "tbl-people0000" }] }, { code: "KEPT_FIELD" }],
    ["a new container of a rule", { op: "set-records", rules: [{ ...STORE.rules![0]!, container: "tbl-people0000" }] }, { code: "KEPT_FIELD" }],
    ["a new side of a relation", { op: "set-records", relations: [{ ...STORE.relations![0]!, left: { container: "tbl-tasks00000" } }] }, { code: "KEPT_FIELD" }],
  ])("have a code for %s", (_name, change, problem) => {
    expect(problemsOf(STORE, change)[0]).toMatchObject(problem);
  });

  it("refuse each change of a dropped record, and permit its restore", () => {
    const after = apply(STORE, [{ op: "drop-record", record: "idx-words00000" }]);
    expect(problemsOf(after, { op: "rename-record", record: "idx-words00000", name: "x" })).toMatchObject([{ code: "NO_RECORD" }]);
    expect(problemsOf(after, { op: "drop-record", record: "idx-words00000" })).toMatchObject([{ code: "NO_RECORD" }]);
    expect(apply(after, [{ op: "restore", record: "idx-words00000", parts: [] }])).toEqual(STORE);
  });

  it("have a word for each field that a person edits", () => {
    for (const [collection, fields] of Object.entries(EDIT_FIELDS)) {
      const text = changeText({ op: "edit-record", collection, record: recordsIn(STORE, collection as keyof typeof EDIT_FIELDS)[0]!.id, set: Object.fromEntries(fields.map((field) => [field, null])) } as SchemaChange, STORE);
      expect(text).not.toContain("undefined");
    }
  });

  it("have words with the names of the catalog", () => {
    const words = (change: SchemaChange): string => changeText(change, STORE);
    expect([...START.slice(0, 2), START[6]!, START[17]!].map(words)).toEqual(['Add the namespace "main"', 'Add the container "orders" of the shape document', 'Add the field "lines" to "orders"', 'Add the relation "buyer"']);
    expect(
      [
        { op: "rename-record", record: "key-people0000", name: "x" },
        { op: "edit-record", collection: "containers", record: "ctr-cache00000", set: { keyPattern: null, title: "C" } },
        { op: "edit-record", collection: "keys", record: "key-people0000", set: {} },
        { op: "move-record", record: "ctr-cache00000", to: "nsp-main000000" },
        { op: "move-record", record: "tbl-notes00000", to: "nsp-main000000" },
        { op: "move-record", record: "fld-price00000", to: null, order: 4 },
        { op: "move-record", record: "fld-price00000" },
        { op: "drop-record", record: "ctr-photos0000" },
        { op: "restore", record: "rel-knows00000", parts: [] },
        { op: "drop-record", record: "rel-none000000" },
        { op: "add-record", collection: "rules", record: { id: "rul-x000000000", container: "ctr-none000000", name: "r", schema: {} } },
        { op: "set-records", keys: STORE.keys!, rules: STORE.rules! },
      ].map((change) => words(change as SchemaChange)),
    ).toEqual([
      'Rename the key "one name" of "people" to "x"',
      'Change the container "cache": the pattern of the keys, the title',
      'Change the key "one name" of "people": nothing',
      'Move the container "cache" to the namespace "main"',
      'Move the table "notes" to the namespace "main"',
      'Move the field "price" of "orders" to the first level, the place 4',
      'Move the field "price" of "orders" to the same place',
      'Drop the container "photos"',
      'Restore the relation "knows"',
      'Drop the record "rel-none000000"',
      'Add the rule "r" to "ctr-none000000"',
      "Write 3 whole records",
    ]);
  });
});
