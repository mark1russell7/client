/**
 * The tables of a store for a catalog, as data. This module has no store. It gives the SQL text of each table, index and
 * foreign key in a dialect. It also has the codec of the cells.
 *
 * - The key of each table is `_id`, and each column has its stored name. The column `_rest` keeps the cells that have no column.
 * - A live `ref` column is a foreign key with the delete rule of its link, and it has an index.
 * - A link from one to one, a join table and each key have a unique index.
 * - The text names only stored names, so a rename of a person gives the same text.
 * - A dialect with schemas keeps the tables of a namespace in a schema of their own. Each other dialect keeps the namespace only in the catalog.
 */

import { canonicalHash } from "@mark1russell7/rigor-generators";
import { utf8Size } from "@mark1russell7/text/unicode";
import { isLive, type Catalog, type DeleteRule } from "../catalog/records.js";
import { CATALOG_OF_CATALOG } from "../catalog/self.js";
import { recordsIn } from "../catalog/shapes.js";
import type { DatastoreRow } from "../contract/adapter.js";
import { DatastoreRefusal } from "../contract/refusal.js";
import { schemaOf, type TableView } from "../contract/schema.js";
import { firstName, kindOf, quotedName, tableName, type SqlDialect, type SqlKind, type SqlPlaces } from "./dialect.js";
import { clausesOfTable, featureUnits, type FeatureUnit } from "./features/units.js";
import type { SqlCell, SqlRecord } from "./program.js";

/** The column of the id of each row. */
export const ID_COLUMN = "_id";

/** The column of the cells that have no column in the catalog, as one JSON object. */
export const REST_COLUMN = "_rest";

/** The action of a foreign key for each delete rule. In a join table, `clear` removes the pair. */
const ACTIONS: Readonly<Record<DeleteRule, SqlAction>> = { refuse: "NO ACTION", cascade: "CASCADE", clear: "SET NULL" };

/** The action of a foreign key at a delete of the row that it points to. */
export type SqlAction = "NO ACTION" | "CASCADE" | "SET NULL";

/** One foreign key: a column that points to the ids of a table. */
export interface SqlReference {
  /** The stored name of the table of the column. */
  readonly from: string;
  readonly column: string;
  /** The stored name of the table that it points to. */
  readonly target: string;
  readonly action: SqlAction;
}

/** One column of a table: its stored name, its type in the catalog, and its SQL definition with no name. */
export interface SqlColumn {
  readonly stored: string;
  readonly type: string;
  readonly definition: string;
}

/** One index of a table. */
export interface SqlIndex {
  readonly name: string;
  readonly sql: string;
}

/** An index or a foreign key that can also be a part of the text of its table. */
export interface SqlPart extends SqlIndex {
  /** The text in `CREATE TABLE`. */
  readonly part: string;
  /** The stored name of the table that a foreign key points to. */
  readonly target?: string;
}

/** One table of a store for a table of a catalog. */
export interface SqlTable {
  /** The stored name of the table. */
  readonly stored: string;
  /** The data columns in the order of the catalog. The table also has `_id` first and `_rest`. */
  readonly columns: readonly SqlColumn[];
  readonly references: readonly SqlReference[];
  readonly indexes: readonly SqlPart[];
  /** The foreign keys and the triggers that a statement of their own makes. A dialect with keys in the columns has no keys here. */
  readonly keys: readonly SqlPart[];
  readonly triggers: readonly SqlIndex[];
  /** The checks and the generated columns in the text of the table. A dialect that adds them with a statement of their own has none here. */
  readonly clauses: readonly string[];
  /** The text of `CREATE TABLE`, with the stored name. */
  readonly create: string;
  /** This function gives the text of `CREATE TABLE` with a different name, for a rebuild. The texts of `parts` come after the columns. */
  readonly createAs: (name: string, parts?: readonly string[]) => string;
}

/** The tables of a store, and the foreign keys that point to each table. */
export interface SqlSchema {
  /** The dialect with the schemas of the namespaces of the catalog. Each statement about these tables uses it. */
  readonly dialect: SqlDialect;
  /** The tables by stored name. */
  readonly tables: ReadonlyMap<string, SqlTable>;
  /** The foreign keys by the stored name of the table that they point to. */
  readonly incoming: ReadonlyMap<string, readonly SqlReference[]>;
  /** The features that a statement of their own makes. */
  readonly features: readonly FeatureUnit[];
}

/** This function gives the foreign keys of one table. A dropped column is not in `refs`, so it has no foreign key. */
function referencesOf({ record, refs }: TableView, tables: ReadonlyMap<string, TableView>): SqlReference[] {
  return refs.map(({ column, link, target }) => ({
    from: record.stored,
    column: column.stored,
    target: tables.get(target)!.record.stored,
    action: record.kind === "join" && link.onDelete === "clear" ? "CASCADE" : ACTIONS[link.onDelete],
  }));
}

/** This function checks a stored name of a catalog. A store that cuts a long name can mix two tables. */
function checkName({ nameBytes }: SqlDialect, name: string): void {
  if (nameBytes !== undefined && utf8Size(name) > nameBytes) throw new DatastoreRefusal("BAD_CATALOG", `A stored name has more than ${nameBytes} bytes, and the store cannot hold it`);
}

/** This function gives the table of a store of one table of a catalog. */
function tableOf(dialect: SqlDialect, view: TableView, catalog: Catalog, tables: ReadonlyMap<string, TableView>): SqlTable {
  const { stored } = view.record;
  const { place, references: rules, types } = dialect;
  const quoted = (name: string): string => quotedName(dialect, name);
  const [full, first] = [tableName(dialect, stored), firstName(dialect, stored)];
  // The order of the records stays when a column moves, so a move of a column changes no table.
  const own = catalog.columns.filter((column) => column.table === view.record.id);
  checkName(dialect, stored);
  for (const { stored: name } of own) {
    checkName(dialect, name);
    if (name === ID_COLUMN || name === REST_COLUMN || (place.definition !== undefined && name === place.column)) throw new RangeError(`The stored name ${name} of a column of ${stored} is reserved by the adapter`);
  }
  const { references, unique } = rules.form === "none" ? { references: [], unique: [] } : { references: referencesOf(view, tables), unique: view.unique };
  const pointsTo = ({ target, action }: SqlReference, nameIn = tableName): string => `REFERENCES ${nameIn(dialect, target)}(${quoted(ID_COLUMN)}) ON DELETE ${action}${rules.suffix}`;
  const columns = own.map((column): SqlColumn => {
    const { definition } = types[kindOf(column.type)];
    const reference = rules.form === "inline" ? references.find((one) => one.column === column.stored) : undefined;
    return { stored: column.stored, type: column.type, definition: reference === undefined ? definition : `${definition} ${pointsTo(reference)}` };
  });
  const clauses = clausesOfTable(dialect, catalog, view.record.id);
  const createAs = (name: string, parts: readonly string[] = []): string =>
    `CREATE TABLE ${tableName(dialect, name)} (${[
      `${quoted(ID_COLUMN)} ${dialect.idDefinition}`,
      ...(place.definition === undefined ? [] : [`${quoted(place.column)} ${place.definition}`]),
      `${quoted(REST_COLUMN)} ${types.json.definition}`,
      ...columns.map(({ stored: column, definition }) => `${quoted(column)} ${definition}`),
      ...clauses,
      ...parts,
    ].join(", ")})${dialect.tableOptions}`;
  // A name with a hash of its text is short, and it changes when the object changes. The text has the first schema, so a move changes no name.
  const nameOf = (prefix: string, readable: string, text: string): string => `${prefix}:${dialect.nameBytes === undefined ? readable : canonicalHash(text).slice(0, 24)}`;
  const index = (prefix: "ix" | "ux", list: readonly string[], parts: readonly string[]): SqlPart => {
    const on = `(${parts.join(", ")})`;
    const name = nameOf(prefix, `${stored}:${list.join(":")}`, `ON ${first}${on}`);
    const words = `${prefix === "ux" ? "UNIQUE " : ""}INDEX ${quoted(name)}`;
    return { name, sql: `CREATE ${words} ON ${full}${on}`, part: `${words} ${on}` };
  };
  return {
    stored,
    columns,
    references,
    indexes: [
      ...references.map(({ column }) => index("ix", [column], [quoted(column)])),
      ...unique.map((set) => index("ux", set.map((column) => column.stored), set.map((column) => dialect.uniquePart(quoted(column.stored), kindOf(column.type))))),
    ],
    keys:
      rules.form === "inline"
        ? []
        : references.map((reference) => {
            const text = `FOREIGN KEY (${quoted(reference.column)})`;
            const name = nameOf("fk", "", `${first} ${text} ${pointsTo(reference, firstName)}`);
            const part = `CONSTRAINT ${quoted(name)} ${text} ${pointsTo(reference)}`;
            return { name, sql: `ALTER TABLE ${full} ADD ${part}`, part, target: reference.target };
          }),
    triggers: dialect.triggers(full, stored).map(({ name, sql }) => ({ name, sql })),
    clauses,
    create: createAs(stored),
    createAs,
  };
}

/** This function gives the namespaces of a catalog as stored names. */
function placesOf(catalog: Catalog): SqlPlaces {
  const namespaces = recordsIn(catalog, "namespaces");
  const storedOf = new Map(namespaces.map(({ id, stored }) => [id, stored]));
  return {
    all: [...storedOf.values()],
    live: namespaces.filter(isLive).map(({ stored }) => stored),
    tables: new Map(catalog.tables.flatMap(({ stored, namespace = "" }) => (storedOf.has(namespace) ? [[stored, storedOf.get(namespace)!] as const] : []))),
  };
}

/**
 * This function gives the tables of a store for a good catalog, with the tables of the catalog of the catalog. A view has
 * no table. A dropped table is not in the list, and the store keeps its rows.
 *
 * @throws RangeError when a column has a stored name of the adapter
 * @throws DatastoreRefusal with the code `BAD_CATALOG` for a stored name that is too long for the store, or a feature that the store
 *   does not have
 */
export function sqlSchema(base: SqlDialect, catalog: Catalog): SqlSchema {
  const places = placesOf(catalog);
  const dialect = places.all.length === 0 ? base : (base.placed?.(places) ?? base);
  const tables = new Map<string, SqlTable>();
  const incoming = new Map<string, SqlReference[]>();
  for (const one of [CATALOG_OF_CATALOG, catalog]) {
    const { byId } = schemaOf(one);
    for (const view of byId.values()) {
      const table = tableOf(dialect, view, one, byId);
      tables.set(table.stored, table);
      for (const reference of table.references) incoming.set(reference.target, [...(incoming.get(reference.target) ?? []), reference]);
    }
  }
  return { dialect, tables, incoming, features: featureUnits(dialect, catalog) };
}

/** This function gives the names of the columns of the cells of a row, in the order of `encodeRow`. */
export const cellColumns = (table: SqlTable): string[] => [ID_COLUMN, REST_COLUMN, ...table.columns.map(({ stored }) => stored)];

/** This function gives the cells of a row in the order of the columns of a table: `_id`, `_rest` and each data column. */
export function encodeRow(table: Pick<SqlTable, "columns">, row: DatastoreRow): SqlCell[] {
  const known = new Set(table.columns.map(({ stored }) => stored));
  const rest = Object.entries(row.values).filter(([key, value]) => !known.has(key) && value !== undefined && value !== null);
  const cells = table.columns.map(({ stored, type }): SqlCell => {
    const value = row.values[stored];
    const isJson = kindOf(type) === "json";
    // A JSON cell keeps the value `null`. A typed cell has no such value, so `null` is an empty cell.
    if (value === undefined || (value === null && !isJson)) return null;
    if (isJson) return JSON.stringify(value);
    if (typeof value === "boolean") return Number(value);
    // A value of a wrong type goes to the store as it is, and the store refuses it.
    return typeof value === "string" || typeof value === "number" ? value : JSON.stringify(value);
  });
  return [row.id, rest.length === 0 ? null : JSON.stringify(Object.fromEntries(rest)), ...cells];
}

/** This function gives the value of a cell of a store that is not JSON. A driver can give a number as a text or as a bigint. */
export function readCell(kind: Exclude<SqlKind, "json">, cell: unknown): string | number | boolean {
  if (kind === "yes-no") return cell === true || Number(cell) !== 0;
  return kind === "number" ? Number(cell) : String(cell);
}

/** This function gives a row from a row of the store. An empty cell has no key. The cells of JSON are texts. */
export function decodeRow(table: Pick<SqlTable, "columns">, stored: SqlRecord): DatastoreRow {
  const values: Record<string, unknown> = {};
  const rest = stored[REST_COLUMN];
  if (rest !== null && rest !== undefined) Object.assign(values, JSON.parse(String(rest)) as object);
  for (const { stored: column, type } of table.columns) {
    const cell = stored[column];
    if (cell === null || cell === undefined) continue;
    const kind = kindOf(type);
    values[column] = kind === "json" ? (JSON.parse(String(cell)) as unknown) : readCell(kind, cell);
  }
  return { id: String(stored[ID_COLUMN]), values };
}
