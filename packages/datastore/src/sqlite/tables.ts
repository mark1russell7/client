/**
 * The tables of SQLite for a catalog, as data. This module has no store: it gives the SQL text of each table and index,
 * and the codec of the cells. The adapter of the entry `@procedures/datastore/sqlite` uses it.
 *
 * - Each table and join table is a STRICT table. Its key is `_id`, and each column has its stored name.
 * - A live `ref` column is a foreign key with the delete rule of its link. SQLite checks it at the commit.
 * - A link from one to one and a join table have a unique index. Each live `ref` column has an index.
 * - The text names only stored names, so a rename of a person gives the same text.
 */

import { FORMULA_TYPE, isLive, type Catalog, type ColumnRecord, type DeleteRule } from "../catalog/records.js";
import { CATALOG_OF_CATALOG } from "../catalog/self.js";
import type { DatastoreRow } from "../contract/adapter.js";
import { schemaOf, type TableView } from "../contract/schema.js";

/** The column of the id of each row. */
export const ID_COLUMN = "_id";

/** The column of the cells that have no column in the catalog, as one JSON object. */
export const REST_COLUMN = "_rest";

/** The table of the adapter that keeps the SQL text of each table that it made. */
export const META_TABLE = "_datastore_tables";

/** The type of SQLite of each type of a cell. A type that is not here is JSON text. */
const SQL_TYPES: Readonly<Record<string, "TEXT" | "REAL" | "INTEGER">> = { "text": "TEXT", "link": "TEXT", "date": "TEXT", "ref": "TEXT", "number": "REAL", "yes-no": "INTEGER" };

/** This function tells if the cells of a type are JSON text in the store. */
const isJson = (type: string): boolean => SQL_TYPES[type] === undefined || type === FORMULA_TYPE;

/** This function gives a name of SQL in double quotes. */
export const quoted = (name: string): string => `"${name.replaceAll('"', '""')}"`;

/** This function gives a text of SQL in single quotes. */
export const literal = (text: string): string => `'${text.replaceAll("'", "''")}'`;

/** The action of SQLite for each delete rule. In a join table, `clear` removes the pair. */
const ACTIONS: Readonly<Record<DeleteRule, string>> = { refuse: "NO ACTION", cascade: "CASCADE", clear: "SET NULL" };

/** One column of a table of SQLite: its stored name, its type of a cell, and its SQL definition with no name. */
export interface SqlColumn {
  readonly stored: string;
  readonly type: string;
  readonly definition: string;
}

/** One index of a table of SQLite. */
export interface SqlIndex {
  readonly name: string;
  readonly sql: string;
}

/** One table of SQLite for a table of a catalog. */
export interface SqlTable {
  /** The stored name of the table. */
  readonly stored: string;
  /** The data columns in the order of the catalog. The table also has `_id` first and `_rest` second. */
  readonly columns: readonly SqlColumn[];
  readonly indexes: readonly SqlIndex[];
  /** The text of `CREATE TABLE`, with the stored name. */
  readonly create: string;
  /** This function gives the text of `CREATE TABLE` with a different name, for a rebuild. */
  readonly createAs: (name: string) => string;
}

/** This function gives the SQL definition of one column. A dropped column has no foreign key. */
function definitionOf(view: TableView, column: ColumnRecord, tables: ReadonlyMap<string, TableView>): string {
  const type = SQL_TYPES[column.type] ?? "TEXT";
  const ref = isLive(column) ? view.refs.find((one) => one.column.id === column.id) : undefined;
  if (ref === undefined) return type;
  const target = tables.get(ref.target)!.record.stored;
  const action = view.record.kind === "join" && ref.link.onDelete === "clear" ? "CASCADE" : ACTIONS[ref.link.onDelete];
  return `${type} REFERENCES ${quoted(target)}(${quoted(ID_COLUMN)}) ON DELETE ${action} DEFERRABLE INITIALLY DEFERRED`;
}

/** This function gives the table of SQLite of one table of a catalog. */
function tableOf(view: TableView, catalog: Catalog, tables: ReadonlyMap<string, TableView>): SqlTable {
  const { stored } = view.record;
  // The order of the records stays when a column moves, so a move of a column changes no table.
  const own = catalog.columns.filter((column) => column.table === view.record.id);
  for (const { stored: name } of own) {
    if (name === ID_COLUMN || name === REST_COLUMN) throw new RangeError(`The stored name ${name} of a column of ${stored} is reserved by the adapter of SQLite`);
  }
  const columns = own.map((column): SqlColumn => ({ stored: column.stored, type: column.type, definition: definitionOf(view, column, tables) }));
  const createAs = (name: string): string =>
    `CREATE TABLE ${quoted(name)} (${[`${quoted(ID_COLUMN)} TEXT PRIMARY KEY NOT NULL`, `${quoted(REST_COLUMN)} TEXT`, ...columns.map(({ stored: column, definition }) => `${quoted(column)} ${definition}`)].join(", ")}) STRICT`;
  const indexes: SqlIndex[] = [
    ...view.refs.map(({ column }) => ({ name: `ix:${stored}:${column.stored}`, sql: `ON ${quoted(stored)}(${quoted(column.stored)})` })),
    ...view.unique.map((set) => ({ name: `ux:${stored}:${set.map((column) => column.stored).join(":")}`, sql: `ON ${quoted(stored)}(${set.map((column) => quoted(column.stored)).join(", ")})`, unique: true })),
  ].map(({ name, sql, ...rest }) => ({ name, sql: `CREATE ${"unique" in rest ? "UNIQUE " : ""}INDEX ${quoted(name)} ${sql}` }));
  return { stored, columns, indexes, create: createAs(stored), createAs };
}

/**
 * This function gives the tables of SQLite of a good catalog, with the tables of the catalog of the catalog, by stored
 * name. A view has no table. A dropped table is not in the list, and the store keeps its rows.
 */
export function sqlTables(catalog: Catalog): ReadonlyMap<string, SqlTable> {
  const result = new Map<string, SqlTable>();
  for (const one of [CATALOG_OF_CATALOG, catalog]) {
    const { byId } = schemaOf(one);
    for (const view of byId.values()) result.set(view.record.stored, tableOf(view, one, byId));
  }
  return result;
}

/** One cell as a value of SQLite. */
type SqlCell = string | number | null;

/** This function gives the cells of a row in the order of the columns of a table: `_id`, `_rest` and each data column. */
export function encodeRow(table: SqlTable, row: DatastoreRow): SqlCell[] {
  const known = new Set(table.columns.map(({ stored }) => stored));
  const rest = Object.entries(row.values).filter(([key, value]) => !known.has(key) && value !== undefined && value !== null);
  const cells = table.columns.map(({ stored, type }): SqlCell => {
    const value = row.values[stored];
    // A JSON cell keeps the value `null`. A typed cell has no such value, so `null` is an empty cell.
    if (value === undefined || (value === null && !isJson(type))) return null;
    if (isJson(type)) return JSON.stringify(value);
    if (typeof value === "boolean") return Number(value);
    // A value of a wrong type goes to SQLite as it is, and the STRICT table refuses it.
    return typeof value === "string" || typeof value === "number" ? value : JSON.stringify(value);
  });
  return [row.id, rest.length === 0 ? null : JSON.stringify(Object.fromEntries(rest)), ...cells];
}

/** This function gives a row from a row of SQLite. An empty cell has no key. */
export function decodeRow(table: SqlTable, stored: Readonly<Record<string, unknown>>): DatastoreRow {
  const values: Record<string, unknown> = {};
  const rest = stored[REST_COLUMN];
  if (typeof rest === "string") Object.assign(values, JSON.parse(rest) as object);
  for (const { stored: column, type } of table.columns) {
    const cell = stored[column];
    if (cell === null || cell === undefined) continue;
    if (type === "yes-no") values[column] = cell !== 0;
    else values[column] = isJson(type) ? (JSON.parse(String(cell)) as unknown) : cell;
  }
  return { id: String(stored[ID_COLUMN]), values };
}
