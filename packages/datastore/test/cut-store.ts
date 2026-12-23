/** The store of the cut test: people, and the badges that link to them, in one file. */

import { REF_TYPE, type Catalog } from "../src/catalog/records.js";
import { openDatastore, type Datastore } from "../src/contract/index.js";
import { graphAdapter, sqliteGraph } from "../src/graph/index.js";
import { sqliteAdapter } from "../src/sqlite/index.js";

/** The stores that keep their rows in a file of this computer. */
export const CUT_KINDS = ["sqlite", "graph"] as const;
export type CutKind = (typeof CUT_KINDS)[number];

/** The badges of one batch. With this number a write takes most of the time of the process, so a cut stops a write. */
export const CUT_BADGES = 400;

const catalog: Catalog = {
  workspace: "w",
  tables: [
    { id: "tbl-people0000", name: "people", title: "People", kind: "table", stored: "people" },
    { id: "tbl-badges0000", name: "badges", title: "Badges", kind: "table", stored: "badges" },
  ],
  columns: [
    { id: "col-name000000", table: "tbl-people0000", name: "name", stored: "name", type: "text", order: 0 },
    { id: "col-person0000", table: "tbl-badges0000", name: "person", stored: "person", type: REF_TYPE, order: 0, link: "lnk-person0000", side: "left", required: true },
  ],
  links: [{ id: "lnk-person0000", cardinality: "one-to-many", left: { table: "tbl-people0000", name: "badges" }, right: { table: "tbl-badges0000" }, onDelete: "refuse" }],
};

/** This function opens the store of a kind on a file. */
export async function openCutStore(kind: CutKind, path: string): Promise<Datastore> {
  return openDatastore({ catalog, adapter: kind === "sqlite" ? sqliteAdapter({ catalog, path }) : await graphAdapter({ catalog, store: sqliteGraph({ path }) }) });
}
