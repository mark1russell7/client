/**
 * The proofs of the group `define`: each one changes the catalog of an open datastore, and then uses the new definition.
 * A change that the rows of the store do not follow must leave the catalog as it was.
 */

import assert from "node:assert/strict";
import type { Catalog, CatalogRecord } from "../catalog/records.js";
import { recordsIn, type CatalogRecords, type CollectionName } from "../catalog/shapes.js";
import type { CapabilityId } from "../contract/capabilities.js";
import type { Datastore } from "../contract/datastore.js";
import { CONTRACT_CATALOG, NEXT_CATALOG, PEOPLE, row, TASKS } from "./fixtures.js";
import { fill, keepsRows, refused, set, type Proof, type Proofs } from "./proof.js";

const [PEOPLE_ID, TASKS_ID, TEAMS_ID, DOCUMENTS_ID] = ["tbl-people0000", "tbl-tasks00000", "tbl-teams00000", "tbl-documents0"] as const;

/** This function adds records to a catalog. */
const adding = (catalog: Catalog, records: Partial<{ readonly [K in CollectionName]: readonly CatalogRecords[K][] }>): Catalog =>
  ({ ...catalog, ...Object.fromEntries(Object.entries(records).map(([name, more]) => [name, [...recordsIn(catalog, name as CollectionName), ...more]])) });

/** This function changes the fields of one record. */
const editing = (catalog: Catalog, collection: CollectionName, id: string, fields: object): Catalog => ({ ...catalog, [collection]: (recordsIn(catalog, collection) as readonly CatalogRecord[]).map((record) => (record.id === id ? { ...record, ...fields } : record)) });

/** This function gives the id of a column of the catalog of the suite. */
const columnId = (table: string, name: string): string => CONTRACT_CATALOG.columns.find((column) => column.table === table && column.name === name)!.id;

/** This function changes the catalog of a store, and checks that the store took it. */
async function change(store: Datastore<Catalog>, next: Catalog): Promise<void> {
  const result = await store.change([next]);
  assert.ok(result.ok, `the change gave problems: ${JSON.stringify(result)}`);
}

/** This function checks that the rows of the store stop a change. The core gives the problems, and a store rejects. */
async function stopped(store: Datastore<Catalog>, what: string, next: Catalog): Promise<void> {
  const before = store.catalog;
  const taken = await store.change([next]).then(({ ok }) => ok, () => false);
  assert.equal(taken, false, `the change must stop: ${what}`);
  assert.equal(store.catalog, before, `the catalog after the change that stopped: ${what}`);
}

/** This function makes the proof of a capability from the next catalog and its use. */
const definition = (capability: CapabilityId, next: Catalog, has: NonNullable<Proof["has"]>): Proof => ({ has, lacks: (store) => refused(() => store.change([next]), capability) });

const PLANTS = NEXT_CATALOG.tables.at(-1)!;
const WITH_TABLE: Catalog = adding(CONTRACT_CATALOG, { tables: [PLANTS], columns: NEXT_CATALOG.columns.filter(({ table }) => table === PLANTS.id) });
const WITH_COLUMN: Catalog = { ...NEXT_CATALOG, tables: CONTRACT_CATALOG.tables, columns: NEXT_CATALOG.columns.filter(({ table }) => table !== PLANTS.id) };
const AS_DAY = editing(CONTRACT_CATALOG, "columns", columnId(TEAMS_ID, "title"), { type: "date" });
const RENAMED = editing(editing(CONTRACT_CATALOG, "tables", PEOPLE_ID, { name: "persons" }), "columns", columnId(PEOPLE_ID, "name"), { name: "full name" });
const NO_TITLE = editing(CONTRACT_CATALOG, "columns", columnId(TASKS_ID, "title"), { dropped: true });
const NO_DOCUMENTS = editing(editing(CONTRACT_CATALOG, "tables", DOCUMENTS_ID, { dropped: true }), "columns", columnId(DOCUMENTS_ID, "body"), { dropped: true });
const key = (id: string, container: string, ...names: readonly string[]): CatalogRecords["keys"] => ({ id: `key-${id}`, container, name: id, fields: names.map((name) => columnId(container, name)) });
const NAME_KEY = adding(CONTRACT_CATALOG, { keys: [key("name000000", PEOPLE_ID, "name")] });
const PAIR_KEY = adding(NAME_KEY, { keys: [key("titlepoint", TASKS_ID, "title", "points")] });
const AGE_RULE = adding(CONTRACT_CATALOG, { rules: [{ id: "rul-age0000000", container: PEOPLE_ID, name: "adults", field: columnId(PEOPLE_ID, "age"), schema: { minimum: 18 } }] });
const ROW_RULE = adding(AGE_RULE, { rules: [{ id: "rul-row0000000", container: TASKS_ID, name: "points need a title", schema: { dependentRequired: { [columnId(TASKS_ID, "points")]: [columnId(TASKS_ID, "title")] } } }] });
const LEAD = { id: "col-teamlead00", table: TEAMS_ID, name: "lead", stored: "s_lead", type: "ref", order: 1, link: "lnk-leads00000", side: "left" } as const;
const WITH_LINK = adding(CONTRACT_CATALOG, {
  columns: [LEAD],
  links: [{ id: LEAD.link, cardinality: "one-to-many", left: { table: PEOPLE_ID, name: "leads" }, right: { table: TEAMS_ID }, onDelete: "refuse" }],
});
const NO_LINK = editing(editing(WITH_LINK, "columns", LEAD.id, { dropped: true }), "links", LEAD.link, { dropped: true });
/** A store with namespaces shows them with its keys. A store with no keys shows them with its files, and a store with only tables shows them with its tables. */
type PlacedShape = "key" | "file" | "table";
const space = (shape: Exclude<PlacedShape, "table">, id: string, name: string, namespace?: string): CatalogRecords["containers"] => ({ id: `ctr-${id}`, shape, name, title: name, stored: `s-${id}`, ...(namespace === undefined ? {} : { namespace }) });
const SHOP = { id: "nsp-shop000000", name: "shop", stored: "s-shop" };
/** A table of a namespace. */
const PLOTS = { id: "tbl-plots00000", name: "plots", title: "Plots", kind: "table", stored: "s-plots", namespace: SHOP.id } as const;
const PLOT_OWNER = { id: "col-plotowner0", table: PLOTS.id, name: "owner", stored: "s_owner", type: "ref", order: 1, link: "lnk-plots00000", side: "left" } as const;
const WITH_PLOTS: Catalog = adding(CONTRACT_CATALOG, {
  namespaces: [SHOP],
  tables: [PLOTS],
  columns: [{ id: "col-plotname00", table: PLOTS.id, name: "name", stored: "s_name", type: "text", order: 0 }],
});
/** The same table with a link to a table that is not in the namespace. */
const WITH_LINKED_PLOTS: Catalog = adding(WITH_PLOTS, {
  columns: [PLOT_OWNER],
  links: [{ id: PLOT_OWNER.link, cardinality: "one-to-many", left: { table: PEOPLE_ID, name: "plots" }, right: { table: PLOTS.id }, onDelete: "refuse" }],
});
const withNamespace = (shape: Exclude<PlacedShape, "table">): Catalog => adding(CONTRACT_CATALOG, { namespaces: [SHOP], containers: [space(shape, "words00000", "words"), space(shape, "shopwords0", "words", SHOP.id), space(shape, "tools00000", "tools")] });
const BOTH = adding(withNamespace("key"), { containers: [space("file", "boxes00000", "boxes")] });
const MOVED = editing(editing(editing(BOTH, "containers", "ctr-tools00000", { namespace: SHOP.id }), "containers", "ctr-boxes00000", { namespace: SHOP.id }), "tables", TEAMS_ID, { namespace: SHOP.id });

/** This function gives the shape of the containers that the store can keep in a namespace. */
const placedShape = ({ capabilities }: Datastore): PlacedShape => (capabilities["key-value"].level !== "none" ? "key" : capabilities["file-value"].level !== "none" ? "file" : "table");

/** This function checks a table of a namespace: its rows, and its link to a table that is not in the namespace. A store that takes no new link gets the table with no link. */
async function usesPlots(store: Datastore<Catalog>): Promise<void> {
  const links = store.capabilities["define-link"].level !== "none";
  await fill(store, "people", PEOPLE.slice(0, 2));
  await change(store, links ? WITH_LINKED_PLOTS : WITH_PLOTS);
  const plot = row("l1", { name: "North", ...(links ? { owner: "p1" } : {}) });
  await fill(store, "plots", [plot]);
  assert.deepEqual(await store.collection("plots").getAll(), [plot], "the rows of a table in a namespace");
  if (!links) return;
  await keepsRows(store, "a link from a namespace to a missing row", [set("plots", row("l2", { owner: "nobody" }))]);
  await keepsRows(store, "a delete of a row with a link from a namespace", [{ type: "delete", table: "people", id: "p1" }]);
}

/** This function writes a number to a container, and gives a function that reads it. */
async function putNumber(store: Datastore, shape: Exclude<PlacedShape, "table">, id: string, n: number): Promise<() => Promise<unknown>> {
  if (shape === "key") {
    await store.keySpace(id).set("a", n);
    return async () => (await store.keySpace(id).get("a"))?.value;
  }
  await store.bucket(id).put("a", Uint8Array.of(n), { type: "text/plain" });
  return async () => (await store.bucket(id).get("a"))?.bytes[0];
}
const WITH_INDEX = adding(CONTRACT_CATALOG, { indexes: [{ id: "idx-title00000", container: TEAMS_ID, name: "by title", fields: [columnId(TEAMS_ID, "title")], kind: "text" }] });

/** The proofs of the changes of the definitions. */
export const DEFINE_PROOFS: Proofs = {
  "define-namespace": definition("define-namespace", withNamespace("key"), async (store) => {
    const shape = placedShape(store);
    if (shape === "table") return usesPlots(store);
    await change(store, withNamespace(shape));
    const [first, second] = [await putNumber(store, shape, "ctr-words00000", 1), await putNumber(store, shape, "ctr-shopwords0", 2)];
    assert.deepEqual([await first(), await second()], [1, 2], "the values of two containers with one name in two namespaces");
  }),
  "define-container": definition("define-container", WITH_TABLE, async (store) => {
    await fill(store, "teams", [row("g1", { title: "Garden" })]);
    await change(store, WITH_TABLE);
    await fill(store, "plants", [row("f1", { title: "Fern" })]);
    assert.deepEqual(await store.collection("plants").getAll(), [row("f1", { title: "Fern" })], "the rows of the new table");
    assert.deepEqual(await store.collection("teams").getAll(), [row("g1", { title: "Garden" })], "the rows of an old table");
  }),
  "define-field": definition("define-field", WITH_COLUMN, async (store) => {
    await fill(store, "people", PEOPLE.slice(0, 1));
    await change(store, WITH_COLUMN);
    const red = row("p2", { name: "Ben", colour: "red" });
    await fill(store, "people", [red]);
    assert.deepEqual([await store.collection("people").get("p1"), await store.collection("people").get("p2")], [PEOPLE[0], red], "the rows of a table with a new column");
  }),
  "define-type": definition("define-type", AS_DAY, async (store) => {
    const day = row("g1", { title: "2026-02-28" });
    await fill(store, "teams", [day, row("g2", { title: "Garden" })]);
    await stopped(store, "a type that does not accept a cell", AS_DAY);
    await store.collection("teams").delete("g2");
    await change(store, AS_DAY);
    assert.deepEqual(await store.collection("teams").getAll(), [day], "the rows after a change of a type");
  }),
  "define-rename": definition("define-rename", RENAMED, async (store) => {
    await fill(store, "people", PEOPLE.slice(0, 2));
    await fill(store, "tasks", TASKS.slice(0, 1));
    await change(store, RENAMED);
    await fill(store, "persons", PEOPLE.slice(2, 3));
    for (const one of PEOPLE.slice(0, 3)) assert.deepEqual(await store.collection("persons").get(one.id), one, "a row of a table with a new name");
    assert.deepEqual(await store.collection("tasks").getAll(), TASKS.slice(0, 1), "the rows of a table that links to it");
  }),
  "define-move": {
    // The store has the containers of keys and of files at the start, so the change is a move only.
    catalog: BOTH,
    ...definition("define-move", MOVED, async (store) => {
      const shape = placedShape(store);
      const read = shape === "table" ? async () => 1 : await putNumber(store, shape, shape === "key" ? "ctr-tools00000" : "ctr-boxes00000", 1);
      const [garden, kitchen, member] = [row("g1", { title: "Garden" }), row("g2", { title: "Kitchen" }), row("m1", { left: "p1", right: "g1" })];
      await fill(store, "people", PEOPLE.slice(0, 1));
      await fill(store, "teams", [garden]);
      await fill(store, "members", [member]);
      await change(store, MOVED);
      assert.equal(await read(), 1, "the value of a container after a move");
      assert.deepEqual(await store.collection("teams").getAll(), [garden], "the rows of a table after a move");
      await fill(store, "teams", [kitchen]);
      await fill(store, "members", [member, row("m2", { left: "p1", right: "g2" })]);
      if (store.capabilities.keys.level !== "none") await keepsRows(store, "a link to a missing row of a table that moved", [set("members", row("m3", { left: "p1", right: "nobody" }))]);
      await change(store, BOTH);
      assert.deepEqual(await store.collection("teams").getAll(), [garden, kitchen], "the rows of a table after a move back");
    }),
  },
  "define-drop": definition("define-drop", NO_TITLE, async (store) => {
    await fill(store, "tasks", TASKS.slice(3));
    await fill(store, "documents", [row("d1", { body: { list: [1] } })]);
    await change(store, NO_TITLE);
    await fill(store, "tasks", [row("t5", { points: 1 })]);
    await change(store, CONTRACT_CATALOG);
    assert.deepEqual(await store.collection("tasks").get("t4"), TASKS[3], "a row after a drop of a column and a restore");
    await change(store, NO_DOCUMENTS);
    assert.throws(() => store.collection("documents"), { code: "NO_TABLE" }, "a dropped table has no collection");
    await change(store, CONTRACT_CATALOG);
    assert.deepEqual(await store.collection("documents").getAll(), [row("d1", { body: { list: [1] } })], "the rows of a table after a drop and a restore");
  }),
  "define-key": definition("define-key", NAME_KEY, async (store) => {
    const ada = row("p5", { name: "Ada" });
    await fill(store, "people", [...PEOPLE, ada]);
    await stopped(store, "a key that two rows break", NAME_KEY);
    await store.collection("people").delete(ada.id);
    await change(store, NAME_KEY);
    await keepsRows(store, "a second row with the value of a key", [set("people", ada)]);
    await fill(store, "people", [PEOPLE[0]!, row("p5", { name: "Eve" })]);
    await fill(store, "tasks", TASKS);
    await change(store, PAIR_KEY);
    await keepsRows(store, "a second row with the two values of a key", [set("tasks", row("t5", { title: "Dig", points: 5 }))]);
    await fill(store, "tasks", [row("t5", { title: "Dig", points: 6 }), row("t6", { title: "Rest" })]);
  }),
  "define-rule": definition("define-rule", AGE_RULE, async (store) => {
    const child = row("p5", { name: "Eve", age: 7 });
    await fill(store, "people", [...PEOPLE, child]);
    await stopped(store, "a rule that a row breaks", AGE_RULE);
    await store.collection("people").delete(child.id);
    await change(store, AGE_RULE);
    await keepsRows(store, "a value that breaks a rule", [set("people", child)]);
    await fill(store, "people", [row("p5", { name: "Eve" })]);
    await change(store, ROW_RULE);
    await keepsRows(store, "a row that breaks a rule of the full row", [set("tasks", row("t1", { points: 1 }))]);
    await fill(store, "tasks", [row("t1", { points: 1, title: "Dig" }), row("t2", {})]);
  }),
  "define-link": definition("define-link", WITH_LINK, async (store) => {
    await fill(store, "people", PEOPLE.slice(0, 1));
    await fill(store, "teams", [row("g1", { title: "Garden" })]);
    await change(store, WITH_LINK);
    assert.deepEqual(await store.collection("teams").getAll(), [row("g1", { title: "Garden" })], "the rows of a table with a new link");
    await fill(store, "teams", [row("g1", { title: "Garden", lead: "p1" })]);
    await keepsRows(store, "a new link to a missing row", [set("teams", row("g2", { lead: "nobody" }))]);
    await keepsRows(store, "a delete of a row with a new link", [{ type: "delete", table: "people", id: "p1" }]);
    if (store.capabilities["define-drop"].level === "none") return;
    await change(store, NO_LINK);
    await store.collection("people").delete("p1");
    await stopped(store, "a link that comes back when its row is gone", WITH_LINK);
  }),
  "define-index": definition("define-index", WITH_INDEX, async (store) => {
    await fill(store, "teams", [row("g1", { title: "Garden tools" }), row("g2", { title: "Kitchen" })]);
    await change(store, WITH_INDEX);
    await fill(store, "teams", [row("g3", { title: "Garden" })]);
    const found = async (words: string) => (await store.search({ table: "teams", index: "by title", words })).rows.map(({ id }) => id);
    assert.deepEqual([await found("garden"), await found("kitchen")], [["g3", "g1"], ["g2"]], "the rows of a search with a new index");
  }),
};
