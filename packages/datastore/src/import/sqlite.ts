/**
 * The entry `@procedures/datastore/import/sqlite`: the reader of the definitions of a SQLite file. It reads the pragmas of
 * SQLite on a connection that cannot write, so it operates on a file of a different program. It operates in Node.js only.
 */

import { openDatabase, type OpenOptions } from "@mark1russell7/sqlite";
import { CATALOG_PREFIX, type DeleteRule } from "../catalog/records.js";
import { groupsOf } from "../catalog/placed.js";
import { META_TABLE } from "../sql/definitions.js";
import { ID_COLUMN, REST_COLUMN } from "../sql/tables.js";
import { KEYS_TABLE } from "../sqlite/keys.js";
import type { DefinitionsReader } from "./attach.js";
import { pathsKey, type FieldPath, type StoreContainerDefinition, type StoreDefinitions, type StoreField, type StoreIndex, type StoreKey, type StoreLink } from "./definitions.js";
import { columnTypeOfSql } from "./sql-types.js";

/** The part of a connection that the reader uses. */
export type SqliteReads = Pick<ReturnType<typeof openDatabase>, "prepare">;

/** One row of `PRAGMA table_xinfo`. */
interface ColumnRow {
  readonly name: string;
  readonly type: string;
  readonly notnull: number;
  /** The place in the primary key, from 1. The value 0 is a column that is not in it. */
  readonly pk: number;
  /** 1 is a hidden column of a virtual table, and 2 and 3 are calculated columns. */
  readonly hidden: number;
}

/** One row of `PRAGMA foreign_key_list`. */
interface ForeignKeyRow {
  readonly id: number;
  readonly seq: number;
  readonly table: string;
  readonly from: string;
  readonly to: string | null;
  readonly on_delete: string;
}

/** One row of `PRAGMA index_list`. */
interface IndexRow {
  readonly name: string;
  readonly unique: number;
  /** `c` is an index of a person, `u` is a unique constraint and `pk` is a primary key. */
  readonly origin: string;
  readonly partial: number;
}

/** The tables of the adapter for its own records: the plan of each table, and the keys. */
const OWN_TABLES: ReadonlySet<string> = new Set([META_TABLE, KEYS_TABLE]);

/** The delete rule of each action of SQLite. */
const RULES: ReadonlyMap<string, DeleteRule> = new Map<string, DeleteRule>([
  ["NO ACTION", "refuse"],
  ["RESTRICT", "refuse"],
  ["CASCADE", "cascade"],
  ["SET NULL", "clear"],
]);

/** This function reads one table. */
function readTable(db: SqliteReads, stored: string): StoreContainerDefinition {
  const rows = <T>(pragma: string, name: string): T[] => db.prepare(`SELECT * FROM pragma_${pragma}(?)`).all(name) as unknown as T[];
  const notes: string[] = [];
  const all = rows<ColumnRow>("table_xinfo", stored);
  // A table of the adapter has two columns of its own, and the core holds the rule of an empty cell.
  const own = all.some(({ name }) => name === ID_COLUMN) && all.some(({ name }) => name === REST_COLUMN);
  const hidden = new Set(own ? [ID_COLUMN, REST_COLUMN] : []);
  const columns = all.filter(({ name }) => !hidden.has(name));

  const fields = columns.map(({ name, type, notnull, pk, hidden: kind }): StoreField => {
    if (kind > 1) notes.push(`SQLite calculates the column ${name}. The catalog has it as a column with values`);
    const required = notnull === 1 || (pk > 0 && /^INTEGER$/i.test(type.trim()));
    return { path: [name], ...columnTypeOfSql(type), ...(own ? {} : { required }) };
  });

  const primary = columns.filter(({ pk }) => pk > 0).sort((a, b) => a.pk - b.pk);
  const keys: StoreKey[] = primary.length === 0 ? [] : [{ name: "primary", fields: primary.map(({ name }) => [name]), primary: true }];
  const indexes: StoreIndex[] = [];
  for (const { name, unique, origin, partial } of rows<IndexRow>("index_list", stored).reverse()) {
    if (origin === "pk") continue;
    const parts = rows<{ readonly name: string | null; readonly key: number }>("index_xinfo", name).filter(({ key }) => key === 1);
    if (partial === 1 || parts.some((part) => part.name === null)) {
      notes.push(`The index ${name} has a filter or an expression, so it is a feature of the store`);
      continue;
    }
    const paths = parts.map((part): FieldPath => [part.name!]);
    if (unique === 0) indexes.push({ name, fields: paths, kind: "value" });
    else if (!keys.some((key) => pathsKey(key.fields) === pathsKey(paths))) keys.push({ name: origin === "u" ? paths.map(([column]) => column).join(", ") : name, fields: paths });
  }

  const links: StoreLink[] = [];
  const foreign = groupsOf(rows<ForeignKeyRow>("foreign_key_list", stored), ({ id }) => String(id));
  for (const parts of [...foreign.values()].reverse()) {
    const [{ table, from, to, on_delete: action }] = parts as [ForeignKeyRow];
    const words = `The foreign key of ${parts.map((part) => part.from).join(", ")} to ${table}`;
    if (parts.length > 1) {
      notes.push(`${words} has many columns, and a link has one`);
      continue;
    }
    const target = rows<ColumnRow>("table_xinfo", table).filter(({ pk }) => pk > 0);
    if (target.length !== 1 || (to !== null && to.toLowerCase() !== target[0]!.name.toLowerCase())) {
      notes.push(`${words} does not point to the primary key of a table, and a link does`);
      continue;
    }
    const rule = RULES.get(action);
    if (rule === undefined) notes.push(`${words} has the action ${action}. The catalog has the rule refuse`);
    // A column that refuses an empty value also refuses the delete that empties it.
    const required = columns.some(({ name, notnull }) => name === from && notnull === 1);
    links.push({ field: from, table, onDelete: rule === undefined || (rule === "clear" && required) ? "refuse" : rule });
  }
  return { shape: "table", stored, declared: true, fields, keys, indexes, links, ...(notes.length > 0 ? { notes } : {}) };
}

/**
 * This function gives the definitions of an open SQLite database. The tables of the catalog and of the adapter are not in
 * them.
 */
export function sqliteDefinitions(db: SqliteReads): StoreDefinitions {
  const list = db.prepare("SELECT name, type FROM pragma_table_list WHERE schema = 'main' ORDER BY name").all() as unknown as { readonly name: string; readonly type: string }[];
  const open = list.filter(({ name }) => !name.startsWith("sqlite_") && !name.startsWith(CATALOG_PREFIX) && !OWN_TABLES.has(name));
  // A shadow table is a part of a virtual table, so it needs no words.
  const notes = open.filter(({ type }) => type === "view" || type === "virtual").map(({ name, type }) => `The ${type === "view" ? "view" : "virtual table"} ${name} is not in the definitions`);
  return { system: "sqlite", declared: true, containers: open.filter(({ type }) => type === "table").map(({ name }) => readTable(db, name)), ...(notes.length > 0 ? { notes } : {}) };
}

/**
 * This function gives the reader of a SQLite file. Each read opens a connection that cannot write, and closes it. A
 * database in memory has no file, so use `sqliteDefinitions` with its connection.
 */
export function sqliteReader(path: string, open: Pick<OpenOptions, "busyTimeoutMs" | "trace"> = {}): DefinitionsReader {
  return async () => {
    const db = openDatabase(path, { ...open, readOnly: true, wal: false });
    try {
      // One read transaction gives one state of the file to each pragma.
      db.exec("BEGIN");
      return sqliteDefinitions(db);
    } finally {
      db.close();
    }
  };
}
