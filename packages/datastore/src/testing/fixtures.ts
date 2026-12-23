/** The catalog and the rows of the contract tests. The catalog has each delete rule, each cardinality and each type of a cell. */

import { ok } from "@mark1russell7/optional";
import type { Catalog, ColumnRecord, DeleteRule, LinkRecord, TableRecord } from "../catalog/records.js";
import type { DatastoreRow } from "../contract/adapter.js";
import type { CatalogChanges } from "../contract/datastore.js";

const tail = (word: string): string => word.toLowerCase().slice(0, 10).padEnd(10, "0");

/** This function makes a table. Its stored name is not its name, so a store that reads a name of a person fails. */
const table = (name: string, fields: Partial<TableRecord> = {}): TableRecord => ({ id: `tbl-${tail(name)}`, name, title: name, kind: "table", stored: `s-${name}`, ...fields });

/** This function makes the columns of a table from their names and types. */
const columns = (owner: string, specs: Readonly<Record<string, Partial<ColumnRecord>>>): ColumnRecord[] =>
  Object.entries(specs).map(([name, fields], order) => ({ id: `col-${tail(`${owner.slice(0, 4)}${name}`)}`, table: `tbl-${tail(owner)}`, name, stored: `s_${name}`, type: "text", order, ...fields }));

const ref = (link: string, side: "left" | "right" = "left", required = false): Partial<ColumnRecord> => ({ type: "ref", link: `lnk-${tail(link)}`, side, ...(required ? { required } : {}) });

const link = (name: string, right: string, onDelete: DeleteRule, cardinality: LinkRecord["cardinality"] = "one-to-many"): LinkRecord => ({
  id: `lnk-${tail(name)}`,
  cardinality,
  left: { table: `tbl-${tail("people")}`, name },
  right: { table: `tbl-${tail(right)}`, ...(cardinality === "many-to-many" ? { name: "members" } : {}) },
  onDelete,
});

/** The catalog of the contract tests. A factory of an adapter gets it before the store opens. */
export const CONTRACT_CATALOG: Catalog = {
  workspace: "contract",
  tables: [table("people"), table("tasks"), table("notes"), table("badges"), table("teams"), table("members", { kind: "join", link: `lnk-${tail("teams")}` }), table("documents")],
  columns: [
    ...columns("people", { name: { required: true }, age: { type: "number" }, born: { type: "date" }, active: { type: "yes-no" }, page: { type: "link" }, old: { dropped: true } }),
    ...columns("tasks", { title: {}, points: { type: "number" }, owner: ref("owned"), helper: ref("helped") }),
    ...columns("notes", { text: {}, person: ref("notes") }),
    ...columns("badges", { code: {}, person: ref("badge") }),
    ...columns("teams", { title: {} }),
    ...columns("members", { left: ref("teams", "left", true), right: ref("teams", "right", true) }),
    ...columns("documents", { body: { type: "json" } }),
  ],
  links: [link("owned", "tasks", "refuse"), link("helped", "tasks", "clear"), link("notes", "notes", "cascade"), link("badge", "badges", "refuse", "one-to-one"), link("teams", "teams", "clear", "many-to-many")],
};

/** The catalog after the change of the suite: one new column and one new table. */
export const NEXT_CATALOG: Catalog = {
  ...CONTRACT_CATALOG,
  tables: [...CONTRACT_CATALOG.tables, table("plants")],
  columns: [...CONTRACT_CATALOG.columns, ...columns("people", { colour: {} }).map((column) => ({ ...column, order: 6 })), ...columns("plants", { title: {} })],
};

/** This function makes a row from its cells. */
export const row = (id: string, cells: Readonly<Record<string, unknown>>): DatastoreRow => ({ id, values: Object.fromEntries(Object.entries(cells).map(([name, value]) => [`s_${name}`, value])) });

/** The people of the read tests. Some cells are empty. */
export const PEOPLE: readonly DatastoreRow[] = [
  row("p1", { name: "Ada", age: 36, born: "1990-12-10", active: true, page: "https://example.com/ada" }),
  row("p2", { name: "Ben", age: 24, active: false }),
  row("p3", { name: "Cleo", born: "2000-02-29", active: true }),
  row("p4", { name: "Dan", age: 24, active: true }),
];

/** The tasks of the read tests. One task has no owner. */
export const TASKS: readonly DatastoreRow[] = [
  row("t1", { title: "Dig", points: 5, owner: "p1" }),
  row("t2", { title: "Water", points: 2, owner: "p1", helper: "p2" }),
  row("t3", { title: "Plant", points: 3, owner: "p4" }),
  row("t4", { title: "Rest" }),
];

/** The language of changes of the tests: one change is the full next catalog. */
export const TO_CATALOG: CatalogChanges<Catalog, never> = { apply: (_catalog, [next]) => ok(next!), problemText: String };
