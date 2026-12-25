/**
 * The catalog of the catalog. The catalog is a table too: a constant catalog describes each collection, in the
 * form of each other catalog. Thus a query can read the catalog as it reads each other table.
 *
 * The records have nested fields, and a table has flat cells. `catalogRows` gives each record as a row of these tables.
 * `catalogOfRows` of `algebra.ts` reads such rows back, through `dataOfRows`.
 */

import { CATALOG_PREFIX, REF_TYPE, type Catalog, type CatalogRecord, type ColumnRecord, type LinkRecord, type TableRecord } from "./records.js";
import { recordsIn, SHAPE_COLLECTION_NAMES, type CollectionName, type ShapeCollection, type ShapeRecords } from "./shapes.js";

/** The value of a cell of the catalog. A query, a program, a list and a type are JSON values. */
export type CatalogCell = string | number | boolean | readonly unknown[] | Readonly<Record<string, unknown>>;

/** One record of a catalog as a row. An empty cell has no key. */
export interface CatalogRow {
  /** The id of the record. */
  readonly id: string;
  readonly cells: Readonly<Record<string, CatalogCell>>;
}

/** The stored names of the tables of the catalog. */
export type CatalogTableName = `catalog-${CollectionName}`;

/** One column of a table of the catalog: its name, its type, and if each row has a value. */
type ColumnSpec = readonly [name: string, type: string, required: boolean, link?: { readonly to: string; readonly back: string }];

/** This function gives a `ref` column. The name `back` is the name that the other table gives to the rows that point to it. */
const ref = (name: string, required: boolean, to: string, back: string): ColumnSpec => [name, REF_TYPE, required, { to, back }];

/** The columns of the fields that each record has. The id of a record is the id of its row, so it has no column. */
const COMMON: readonly ColumnSpec[] = [
  ["dropped", "yes-no", false],
  ["by", "text", false],
  ["at", "text", false],
  ["changedBy", "text", false],
  ["changedAt", "text", false],
];

const NAMED: readonly ColumnSpec[] = [["name", "text", true]];
/** The columns of a part of a container. The container can be a table or a container, so the cell is a text and not a link. */
const PART: readonly ColumnSpec[] = [["container", "text", true], ...NAMED];

/** The columns of each table of the catalog. A new column is the last one, because some stores can only add a column at the end. */
const SPECS: Readonly<Record<CollectionName, readonly ColumnSpec[]>> = {
  tables: [["name", "text", true], ["title", "text", true], ["kind", "text", true], ["stored", "text", true], ref("link", false, "links", "joinTables"), ["query", "json", false], ...COMMON, ref("namespace", false, "namespaces", "tables")],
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
  namespaces: [...NAMED, ["stored", "text", true], ...COMMON],
  containers: [
    ref("namespace", false, "namespaces", "containers"),
    ["shape", "text", true],
    ...NAMED,
    ["title", "text", true],
    ["stored", "text", true],
    ["timeLimit", "json", false],
    ["sizeLimit", "json", false],
    ["timeField", "text", false],
    ["keyPattern", "text", false],
    ["valueType", "json", false],
    ["types", "json", false],
    ["maxBytes", "number", false],
    ["versions", "number", false],
    ["summarySteps", "json", false],
    ...COMMON,
  ],
  fields: [
    ref("container", true, "containers", "fields"),
    ref("parent", false, "fields", "fields"),
    ["kind", "text", true],
    ...NAMED,
    ["stored", "text", true],
    ["value", "json", false],
    ref("of", false, "fields", "usedBy"),
    ["operation", "text", false],
    ["order", "number", true],
    ["required", "yes-no", false],
    ...COMMON,
  ],
  keys: [...PART, ["fields", "json", true], ["primary", "yes-no", false], ...COMMON],
  indexes: [...PART, ["fields", "json", true], ["kind", "text", true], ["model", "json", false], ...COMMON],
  rules: [...PART, ["field", "text", false], ["schema", "json", true], ...COMMON],
  relations: [...NAMED, ["leftContainer", "text", true], ["leftPart", "text", false], ["rightContainer", "text", true], ["rightPart", "text", false], ["via", "text", true], ["cardinality", "text", true], ...COMMON],
  features: [
    ["kind", "text", true],
    ["container", "text", false],
    ...NAMED,
    ["stored", "text", true],
    ["dialect", "text", false],
    ["text", "text", false],
    ["head", "text", false],
    ["options", "text", false],
    ["type", "text", false],
    ["kept", "yes-no", false],
    ["unique", "yes-no", false],
    ["where", "text", false],
    ["event", "text", false],
    ["sequence", "json", false],
    ["routine", "text", false],
    ["arguments", "text", false],
    ["position", "number", false],
    ...COMMON,
  ],
};

/** The start of the ids of the columns of each table. It makes the id of a column different from the ids of the other tables. */
const ID_STARTS: Readonly<Record<CollectionName, string>> = { tables: "t", columns: "c", links: "l", namespaces: "ns", containers: "cn", fields: "fd", keys: "ky", indexes: "ix", rules: "ru", relations: "re", features: "ft" };

/** This function gives the constant id of a record of the catalog of the catalog: the prefix, and the first ten characters of the words. */
const idOf = (prefix: string, ...words: readonly string[]): string => `${prefix}-${words.join("").toLowerCase().slice(0, 10).padEnd(10, "0")}`;

/** This function makes the catalog of the catalog from the columns of its tables. */
function makeCatalog(): Catalog {
  const tables: TableRecord[] = [];
  const columns: ColumnRecord[] = [];
  const links: LinkRecord[] = [];
  for (const [collection, specs] of Object.entries(SPECS) as [CollectionName, readonly ColumnSpec[]][]) {
    const table = idOf("tbl", collection);
    const name = `${CATALOG_PREFIX}${collection}`;
    tables.push({ id: table, name, title: `The ${collection} of the catalog`, kind: "table", stored: name });
    for (const [order, [column, type, required, target]] of specs.entries()) {
      const own = [ID_STARTS[collection], column];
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

/** The catalog of the catalog: one table for each collection, for example `catalog-tables`, with its columns and links. */
export const CATALOG_OF_CATALOG: Catalog = /* @__PURE__ */ makeCatalog();

/** This function gives the cells of the fields with a value, with the cells of the fields that each record has. */
function rowOf(record: CatalogRecord, fields: Readonly<Record<string, CatalogCell | undefined>>): CatalogRow {
  const { id, dropped, by, at, changed } = record;
  const cells = Object.entries<CatalogCell | undefined>({ ...fields, dropped, by, at, changedBy: changed?.by, changedAt: changed?.at });
  return { id, cells: Object.fromEntries(cells.filter((cell): cell is [string, CatalogCell] => cell[1] !== undefined)) };
}

/** This function gives the records of one collection of the shapes as rows. The cells have the names of the fields. */
function shapeRows<K extends ShapeCollection>(catalog: Catalog, collection: K): CatalogRow[] {
  return recordsIn(catalog, collection).map((record) => {
    const { id: _id, dropped: _dropped, by: _by, at: _at, changed: _changed, ...fields } = record as ShapeRecords[ShapeCollection];
    if (!("left" in fields)) return rowOf(record, fields as Readonly<Record<string, CatalogCell | undefined>>);
    const { left, right, ...rest } = fields;
    return rowOf(record, { ...rest, leftContainer: left.container, leftPart: left.part, rightContainer: right.container, rightPart: right.part });
  });
}

/**
 * This function gives the records of a catalog as rows of the tables of `CATALOG_OF_CATALOG`, by the stored name of each
 * table. The keys of the cells are the stored names of the columns. A dropped record is a row with the cell `dropped`.
 */
export function catalogRows(catalog: Catalog): Readonly<Record<CatalogTableName, readonly CatalogRow[]>> {
  return {
    "catalog-tables": catalog.tables.map((record) => {
      const { name, title, kind, stored, link, query, namespace } = record;
      return rowOf(record, { name, title, kind, stored, link, query, namespace });
    }),
    "catalog-columns": catalog.columns.map((record) => {
      const { table, name, stored, type, order, required, link, side, result, program } = record;
      return rowOf(record, { table, name, stored, type, order, required, link, side, result, program });
    }),
    "catalog-links": catalog.links.map((record) => {
      const { cardinality, left, right, onDelete } = record;
      return rowOf(record, { cardinality, left: left.table, leftName: left.name, right: right.table, rightName: right.name, onDelete });
    }),
    ...(Object.fromEntries(SHAPE_COLLECTION_NAMES.map((collection) => [`${CATALOG_PREFIX}${collection}`, shapeRows(catalog, collection)])) as unknown as Record<`catalog-${ShapeCollection}`, readonly CatalogRow[]>),
  };
}

/** The rows of the tables of a catalog, as a store has them. A store of an older version does not have each table. */
export type StoredCatalogRows = Readonly<Partial<Record<CatalogTableName, readonly CatalogRow[]>>>;

/** This function gives the fields of a record from its row. A field with no cell has no key. */
function dataOfRow({ id, cells }: CatalogRow): Readonly<Record<string, unknown>> {
  const { changedBy, changedAt, ...fields } = cells;
  return { ...fields, id, ...(changedBy === undefined && changedAt === undefined ? {} : { changed: { by: changedBy, at: changedAt } }) };
}

/** This function gives one end of a link or a relation. An end with no second cell has only the first field. */
const endOf = (first: string, value: unknown, second: string, more: unknown): Readonly<Record<string, unknown>> => ({ [first]: value, ...(more === undefined ? {} : { [second]: more }) });

/** This function gives the data of a catalog from its rows. It is the inverse of `catalogRows`, and it checks nothing. */
export function dataOfRows(workspace: string, rows: StoredCatalogRows): Readonly<Record<string, unknown>> {
  const listOf = (collection: CollectionName): Readonly<Record<string, unknown>>[] => (rows[`${CATALOG_PREFIX}${collection}`] ?? []).map(dataOfRow);
  const shapes = SHAPE_COLLECTION_NAMES.map((collection) => {
    const records = listOf(collection);
    if (collection !== "relations") return [collection, records] as const;
    return [collection, records.map(({ leftContainer, leftPart, rightContainer, rightPart, ...rest }) => ({ ...rest, left: endOf("container", leftContainer, "part", leftPart), right: endOf("container", rightContainer, "part", rightPart) }))] as const;
  });
  return {
    workspace,
    tables: listOf("tables"),
    columns: listOf("columns"),
    links: listOf("links").map(({ left, leftName, right, rightName, ...rest }) => ({ ...rest, left: endOf("table", left, "name", leftName), right: endOf("table", right, "name", rightName) })),
    // A catalog of tables has no list of the other shapes, so an empty collection has no key.
    ...Object.fromEntries(shapes.filter(([, records]) => records.length > 0)),
  };
}
