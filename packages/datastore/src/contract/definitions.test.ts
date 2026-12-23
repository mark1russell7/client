/** The tests of the capabilities that a change of a catalog needs. */

import { describe, expect, it } from "vitest";
import { recordsIn, type Catalog, type CollectionName } from "../catalog/index.js";
import { CONTRACT_CATALOG } from "../testing/fixtures.js";
import { CONTAINER_SHAPES } from "../catalog/shapes.js";
import { SHAPES_CATALOG } from "../testing/shape-proofs.js";
import { memoryAdapter } from "../memory/index.js";
import { schemaAlgebra } from "../catalog/index.js";
import { catalogHash, DATA, definitionNeeds } from "./definitions.js";
import { openDatastore } from "./index.js";

const [people, tasks] = CONTRACT_CATALOG.tables;
const age = CONTRACT_CATALOG.columns.find(({ name }) => name === "age")!;
const [cache] = SHAPES_CATALOG.containers!;
const EMPTY: Catalog = { workspace: "main", tables: [], columns: [], links: [] };

/** This function adds a record to a collection. */
const adding = (collection: CollectionName, record: object, catalog = SHAPES_CATALOG): Catalog => ({ ...catalog, [collection]: [...(recordsIn(catalog, collection) as readonly object[]), record] });
/** This function changes fields of one record. */
const editing = (collection: CollectionName, id: string, fields: object, catalog = SHAPES_CATALOG): Catalog => ({ ...catalog, [collection]: recordsIn(catalog, collection).map((record) => (record.id === id ? { ...record, ...fields } : record)) });

describe("the needs of a change", () => {
  it.each<[string, Catalog, readonly string[]]>([
    ["no change", SHAPES_CATALOG, []],
    ["a title, a description and an order", editing("columns", age.id, { title: "Age", description: "In years.", order: 9 }), []],
    ["a new table with a column", adding("columns", { ...age, id: "col-new0000000", table: "tbl-new0000000" }, adding("tables", { ...people!, id: "tbl-new0000000", name: "new", stored: "new" })), ["define-container"]],
    ["a new view", adding("tables", { id: "tbl-view000000", name: "view", title: "View", kind: "view", stored: "view", query: {} }), []],
    ["a new record that is already dropped", adding("columns", { ...age, id: "col-gone000000", dropped: true }), []],
    ["a new column", adding("columns", { ...age, id: "col-new0000000", name: "height", stored: "height" }), ["define-field"]],
    ["a new field of an old container", adding("fields", { id: "fld-new0000000", container: cache!.id, kind: "field", name: "a", stored: "a", order: 0 }), ["define-field"]],
    ["a new name", editing("tables", tasks!.id, { name: "jobs" }), ["define-rename"]],
    ["a new type", editing("columns", age.id, { type: "text" }), ["define-type"]],
    ["a required column", editing("columns", age.id, { required: true }), ["define-type"]],
    ["a drop", editing("columns", age.id, { dropped: true }), ["define-drop"]],
    ["a new key", adding("keys", { id: "key-new0000000", container: people!.id, name: "k", fields: [age.id] }), ["define-key"]],
    ["a new index", adding("indexes", { id: "idx-new0000000", container: people!.id, name: "i", fields: [{ field: age.id }] }), ["define-index"]],
    ["a new rule", adding("rules", { id: "rul-new0000000", container: people!.id, name: "r", schema: {} }), ["define-rule"]],
    ["a new schema of an old rule", editing("rules", "rul-new0000000", { schema: { type: "number" } }, adding("rules", { id: "rul-new0000000", container: people!.id, name: "r", schema: {} })), ["define-rule"]],
    ["a new namespace", adding("namespaces", { id: "nsp-new0000000", name: "n", stored: "n" }), ["define-namespace"]],
    ["a move", editing("containers", cache!.id, { namespace: "nsp-new0000000" }), ["define-move"]],
    ["a time limit", editing("containers", cache!.id, { timeLimit: { seconds: 5 } }), ["define-container", "key-expiry"]],
    ["a new container of files with versions", adding("containers", { ...cache!, id: "ctr-new0000000", name: "new", stored: "new", shape: "file", versions: 2 }), ["define-container", "file-value", "file-versions"]],
  ])("%s", (name, after, needs) => {
    const before = name === "a new schema of an old rule" ? editing("rules", "rul-new0000000", { schema: {} }, after) : SHAPES_CATALOG;
    expect(definitionNeeds(before, after)).toEqual(needs);
  });

  it("have each setting one time, and not again for a container that has it", () => {
    const sessions = SHAPES_CATALOG.containers!.find(({ name }) => name === "sessions")!;
    expect(definitionNeeds(CONTRACT_CATALOG, SHAPES_CATALOG)).toEqual(["define-container", "key-value", "key-expiry", "file-value", "file-versions", "file-expiry"]);
    expect(definitionNeeds(SHAPES_CATALOG, editing("containers", sessions.id, { name: "logins" }))).toEqual(["define-rename"]);
  });

  it("name a record of a link as a link", () => {
    expect(definitionNeeds(EMPTY, CONTRACT_CATALOG)).toEqual(["define-container", "define-link"]);
  });
});

describe("the hash of a catalog", () => {
  it("is the same for a different order of the records, and for an empty list", () => {
    const hash = catalogHash(CONTRACT_CATALOG);
    expect(catalogHash({ ...CONTRACT_CATALOG, keys: [], tables: [...CONTRACT_CATALOG.tables].reverse(), columns: [...CONTRACT_CATALOG.columns].reverse() })).toBe(hash);
    expect(catalogHash(editing("columns", age.id, { order: 9 }, CONTRACT_CATALOG))).not.toBe(hash);
  });

  it("holds a change to the catalog that it is for, and a dry run changes nothing", async () => {
    const store = openDatastore({ catalog: CONTRACT_CATALOG, adapter: memoryAdapter(), changes: schemaAlgebra(CONTRACT_CATALOG.workspace) });
    const base = catalogHash(store.catalog);
    const rename = { op: "rename-table", table: tasks!.id, name: "jobs" } as const;
    const dry = await store.change([rename], { base, dryRun: true });
    expect(dry).toMatchObject({ ok: true, records: expect.any(Number) });
    expect(store.catalog).toEqual(CONTRACT_CATALOG);
    expect(await store.change([rename], { base })).toEqual(dry);
    await expect(store.change([rename], { base })).rejects.toMatchObject({ code: "OLD_DEFINITIONS" });
    await store.close();
  });
});

describe("the shapes of the containers", () => {
  it("have each a line for their data, and a new live container needs it", () => {
    expect(Object.keys(DATA).sort()).toEqual([...CONTAINER_SHAPES].sort());
    const api = { ...cache!, id: "ctr-api0000000", name: "api", stored: "api", shape: "graphql" as const };
    const next = adding("containers", api);
    expect(definitionNeeds(SHAPES_CATALOG, next)).toEqual(["define-container", "type-rows"]);
    expect(definitionNeeds(next, next)).toEqual([]);
    expect(definitionNeeds(SHAPES_CATALOG, adding("containers", { ...api, dropped: true }))).toEqual([]);
  });
});
