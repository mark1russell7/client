/** The catalogs of the tests of the graph adapter. */

import type { Catalog } from "../src/catalog/records.js";
import { CONTRACT_CATALOG } from "../src/testing/fixtures.js";

/** A catalog with one table, and a link from each row to a row of the same table. */
export const TREE_CATALOG: Catalog = {
  workspace: "tree",
  tables: [{ id: "tbl-nodes00000", name: "nodes", title: "Nodes", kind: "table", stored: "nodes" }],
  columns: [{ id: "col-parent0000", table: "tbl-nodes00000", name: "parent", stored: "parent", type: "ref", link: "lnk-parent0000", side: "left", order: 0 }],
  links: [{ id: "lnk-parent0000", cardinality: "one-to-many", left: { table: "tbl-nodes00000", name: "children" }, right: { table: "tbl-nodes00000" }, onDelete: "clear" }],
};

const TEAMS_LINK = "lnk-teams00000";

/** The catalog of the contract tests, with a column for the data of the link between the people and the teams. */
export const ROLE_CATALOG: Catalog = {
  ...CONTRACT_CATALOG,
  columns: [...CONTRACT_CATALOG.columns, { id: "col-memberole", table: "tbl-members000", name: "role", stored: "s_role", type: "text", order: 2 }],
};

/** The same catalog after a drop of the link between the people and the teams, with its join table. */
export const NO_TEAMS_CATALOG: Catalog = {
  ...ROLE_CATALOG,
  tables: ROLE_CATALOG.tables.map((table) => (table.link === TEAMS_LINK ? { ...table, dropped: true } : table)),
  columns: ROLE_CATALOG.columns.map((column) => (column.table === "tbl-members000" ? { ...column, dropped: true } : column)),
  links: ROLE_CATALOG.links.map((link) => (link.id === TEAMS_LINK ? { ...link, dropped: true } : link)),
};

/** The same catalog after a drop of the link between a task and its owner. */
export const NO_OWNER_CATALOG: Catalog = {
  ...ROLE_CATALOG,
  columns: ROLE_CATALOG.columns.map((column) => (column.link === "lnk-owned00000" ? { ...column, dropped: true } : column)),
  links: ROLE_CATALOG.links.map((link) => (link.id === "lnk-owned00000" ? { ...link, dropped: true } : link)),
};
