/**
 * The catalog of the catalog. The catalog is a table too: a constant catalog describes the three collections, in the
 * form of each other catalog. Thus a query can read the catalog as it reads each other table.
 *
 * The records have nested fields, and a table has flat cells. `catalogRows` gives each record as a row of these tables.
 */

import { CATALOG_PREFIX, REF_TYPE, type Catalog, type CatalogRecord, type ColumnRecord, type LinkRecord, type TableRecord } from "./records.js";

/** The value of a cell of the catalog. A query and a program are JSON documents. */
export type CatalogCell = string | number | boolean | Readonly<Record<string, unknown>>;

/** One record of a catalog as a row. An empty cell has no key. */
export interface CatalogRow {
  /** The id of the record. */
  readonly id: string;
  readonly cells: Readonly<Record<string, CatalogCell>>;
}

/** The stored names of the tables of the catalog. */
export type CatalogTableName = "catalog-tables" | "catalog-columns" | "catalog-links";

/** One column of a table of the catalog: its name, its type, and if each row has a value. */
type ColumnSpec = readonly [name: string, type: string, required: boolean, link?: { readonly to: string; readonly back: string }];

/** This function gives the column of a reference: the table that it points to, and the name that this table gives to the rows that point to it. */
const ref = (name: string, required: boolean, to: string, back: string): ColumnSpec => [name, REF_TYPE, required, { to, back }];

/** The columns of the fields that each record has. The id of a record is the id of its row, so it has no column. */
const COMMON: readonly ColumnSpec[] = [
  ["dropped", "yes-no", false],
  ["by", "text", false],
  ["at", "text", false],
  ["changedBy", "text", false],
  ["changedAt", "text", false],
];

/** The columns of each table of the catalog. */
const SPECS: Readonly<Record<string, readonly ColumnSpec[]>> = {
  tables: [["name", "text", true], ["title", "text", true], ["kind", "text", true], ["stored", "text", true], ref("link", false, "links", "joinTables"), ["query", "json", false], ...COMMON],
  columns: [
    ref("table", true, "tables", "columns"),
    ["name", "text", true],
    ["stored", "text", true],
    ["type", "text", true],
    ["order", "number", true],
    ["required", "yes-no", false],
    ref("link", false, "links", "refColumns"),
    ["side", "text", false],
    ["result", "text", false],
    ["program", "json", false],
    ...COMMON,
  ],
  links: [["cardinality", "text", true], ref("left", true, "tables", "leftLinks"), ["leftName", "text", false], ref("right", true, "tables", "rightLinks"), ["rightName", "text", false], ["onDelete", "text", true], ...COMMON],
};

/** This function gives the constant id of a record of the catalog of the catalog: the prefix, and the first ten characters of the words. */
const idOf = (prefix: string, ...words: readonly string[]): string => `${prefix}-${words.join("").toLowerCase().slice(0, 10).padEnd(10, "0")}`;

/** This function makes the catalog of the catalog from the columns of its tables. */
function makeCatalog(): Catalog {
  const tables: TableRecord[] = [];
  const columns: ColumnRecord[] = [];
  const links: LinkRecord[] = [];
  for (const [collection, specs] of Object.entries(SPECS)) {
    const table = idOf("tbl", collection);
    const name = `${CATALOG_PREFIX}${collection}`;
    tables.push({ id: table, name, title: `The ${collection} of the catalog`, kind: "table", stored: name });
    for (const [order, [column, type, required, target]] of specs.entries()) {
      // The first letter of the collection makes the id of a column different from the ids of the other tables.
      const own = [collection.slice(0, 1), column];
      const plain: ColumnRecord = { id: idOf("col", ...own), table, name: column, stored: column, type, order, ...(required ? { required } : {}) };
      if (target === undefined) {
        columns.push(plain);
        continue;
      }
      const link = idOf("lnk", ...own);
      columns.push({ ...plain, link, side: "left" });
      links.push({ id: link, cardinality: "one-to-many", left: { table: idOf("tbl", target.to), name: target.back }, right: { table }, onDelete: "refuse" });
    }
  }
  return { workspace: "catalog", tables, columns, links };
}

/** The catalog of the catalog: the tables `catalog-tables`, `catalog-columns` and `catalog-links`, with their columns and links. */
export const CATALOG_OF_CATALOG: Catalog = /* @__PURE__ */ makeCatalog();

/** This function gives the cells of the fields with a value, with the cells of the fields that each record has. */
function rowOf(record: CatalogRecord, fields: Readonly<Record<string, CatalogCell | undefined>>): CatalogRow {
  const { id, dropped, by, at, changed } = record;
  const cells = Object.entries<CatalogCell | undefined>({ ...fields, dropped, by, at, changedBy: changed?.by, changedAt: changed?.at });
  return { id, cells: Object.fromEntries(cells.filter((cell): cell is [string, CatalogCell] => cell[1] !== undefined)) };
}

/**
 * This function gives the records of a catalog as rows of the tables of `CATALOG_OF_CATALOG`, by the stored name of each
 * table. The keys of the cells are the stored names of the columns. A dropped record is a row with the cell `dropped`.
 */
export function catalogRows(catalog: Catalog): Readonly<Record<CatalogTableName, readonly CatalogRow[]>> {
  return {
    "catalog-tables": catalog.tables.map((record) => {
      const { name, title, kind, stored, link, query } = record;
      return rowOf(record, { name, title, kind, stored, link, query });
    }),
    "catalog-columns": catalog.columns.map((record) => {
      const { table, name, stored, type, order, required, link, side, result, program } = record;
      return rowOf(record, { table, name, stored, type, order, required, link, side, result, program });
    }),
    "catalog-links": catalog.links.map((record) => {
      const { cardinality, left, right, onDelete } = record;
      return rowOf(record, { cardinality, left: left.table, leftName: left.name, right: right.table, rightName: right.name, onDelete });
    }),
  };
}
