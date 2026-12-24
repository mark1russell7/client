/**
 * The entry `@procedures/datastore/sqlite`: an adapter that keeps the tables of a catalog in one SQLite file, through
 * `@mark1russell7/sqlite`. It operates in Node.js only. The SQL layer of the entry `@procedures/datastore/sql` does the work,
 * and this adapter has the dialect of SQLite and its connection.
 *
 * - Each table is a STRICT table with typed columns. A live `ref` column is a foreign key with the delete rule of its
 *   link. A link from one to one and a join table have a unique index.
 * - A change of the catalog adds the new tables and columns. A change of a foreign key or of a type copies the table to a
 *   new table in one transaction. A rename writes no table, because the tables have stored names only.
 * - The feed tells each changed row, also the rows that a delete rule changes. It has only the writes of this adapter.
 * - One table has the keys of the containers of the shape `key`. Two processes can use one file at the same time.
 * - The option `foreign` refuses a file that has a table of a different program with the name of a table of the catalog.
 *   `readSqliteCatalog` reads the catalog of a file, and the names of such tables.
 */

import { openDatabase, transaction, type OpenOptions } from "@mark1russell7/sqlite";
import type { Catalog } from "../catalog/records.js";
import type { StoreAdapter } from "../contract/adapter.js";
import type { CapabilityList } from "../contract/capabilities.js";
import { DatastoreRefusal } from "../contract/refusal.js";
import { keyFamily } from "../key/family.js";
import type { Clock } from "../key/memory.js";
import { sqlAdapter, type SqlDriver } from "../sql/adapter.js";
import { contractLine, dialectWords, sqlCapabilities } from "../sql/capabilities.js";
import { sqliteAnswer, sqliteTexts } from "../sql/native/sqlite.js";
import { runNow, type SqlAnswer, type SqlRecord, type SqlStatement } from "../sql/program.js";
import { checkedPlan, checkMade, openStored, storedCatalog, tracedCatalog, type ForeignRule, type StoredCatalog, type StoredForm } from "../sql/stored.js";
import { sqlSchema, type SqlSchema, type SqlTable } from "../sql/tables.js";
import { SQLITE_DIALECT } from "./dialect.js";
import { KEY_LINES, KEYS_TABLE, sqliteKeys, type SqliteKeys } from "./keys.js";

export { META_TABLE } from "../sql/definitions.js";
export { decodeRow, encodeRow, ID_COLUMN, REST_COLUMN, type SqlColumn, type SqlIndex, type SqlTable } from "../sql/tables.js";
export { SQLITE_DIALECT } from "./dialect.js";
export { KEYS_TABLE } from "./keys.js";
export type { StoredCatalog } from "../sql/stored.js";

/** The time in milliseconds that a call waits for a second process with the same file. */
const BUSY_MS = 5_000;

/** The statement that names the tables and the views of a file, and the columns of the table of the keys. */
const FORM: StoredForm = {
  dialect: SQLITE_DIALECT,
  names: "SELECT name, (SELECT group_concat(name) FROM pragma_table_info(s.name)) AS columns FROM sqlite_schema AS s WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite~_%' ESCAPE '~' ORDER BY name",
  own: { [KEYS_TABLE]: "seq,container,key,value,ends" },
};

/** The capability list of the SQLite adapter. */
export const SQLITE_CAPABILITIES: CapabilityList = {
  ...sqlCapabilities({
    product: "SQLite",
    values: "The STRICT tables refuse a value of a wrong kind.",
    keys: "SQLite checks it at the commit.",
    container: "The adapter makes a STRICT table in one transaction.",
    type: "The adapter makes the table again with the new type.",
    feed: contractLine("store", "The adapter reads the rows that a delete rule changes, and tells each commit to its listeners."),
    totals: ["sum-rounding"],
    ...dialectWords(SQLITE_DIALECT),
  }),
  ...KEY_LINES,
};

/** The options of `sqliteAdapter`. */
export interface SqliteAdapterOptions {
  /** The catalog of the store. The adapter makes or changes the tables of the file for it when it opens. */
  readonly catalog: Catalog;
  /** The path of the file. The default is `:memory:`, a database with no file. */
  readonly path?: string;
  /**
   * The rule for a table or a view of a different program with the name of a table that the adapter makes.
   *
   * - `use` makes the table follow the catalog. A column that the catalog does not have goes. It is the default.
   * - `refuse` changes nothing, and gives the refusal `FOREIGN_TABLE` at the open and at each change of the catalog.
   */
  readonly foreign?: ForeignRule;
  /**
   * With `readOnly`, the adapter makes no table. A file that does not have the tables of the catalog gives the refusal `OLD_DEFINITIONS`.
   *
   * The options of `openDatabase`. The datastore gives a CLIENT span to each operation of the adapter. The option `trace` also gives
   * a span to each statement, and such a span names the stored tables. Thus give it only where a signal can hold them.
   */
  readonly open?: OpenOptions;
  /** The clock of the time limits of the keys, in milliseconds. The default is `Date.now`. A test gives its own clock. */
  readonly now?: Clock;
}

/**
 * This function gives the tables of SQLite of a good catalog, with the tables of the catalog of the catalog, by stored
 * name. A view has no table. A dropped table is not in the list, and the store keeps its rows.
 */
export const sqlTables = (catalog: Catalog): ReadonlyMap<string, SqlTable> => sqlSchema(SQLITE_DIALECT, catalog).tables;

/** The connection of the adapter: the part of `DatabaseSync` that it uses. */
type Connection = ReturnType<typeof openDatabase>;

/** This function makes the function that does a statement on a connection. A text keeps its prepared statement. */
function runnerOf(db: Connection): (statement: SqlStatement) => SqlAnswer {
  const statements = new Map<string, ReturnType<Connection["prepare"]>>();
  return ({ kind, text, parameters }) => {
    if (kind === "define") {
      db.exec(text);
      // On Node.js 22, a statement of `SELECT *` from before a new column gives its rows without that column
      statements.clear();
      return { rows: [], changes: 0 };
    }
    if (kind === "native") return sqliteAnswer(db, text, parameters);
    const statement = statements.get(text) ?? db.prepare(text);
    statements.set(text, statement);
    if (kind === "read") return { rows: statement.all(...parameters) as SqlRecord[], changes: 0 };
    return { rows: [], changes: Number(statement.run(...parameters).changes) };
  };
}

/**
 * This function makes the file follow the tables of a catalog, in one transaction. A second call with the same tables changes nothing.
 * It makes the plan again in the transaction, because a second process can change the tables before the lock.
 */
function follow(db: Connection, run: (statement: SqlStatement) => SqlAnswer, schema: SqlSchema, foreign: ForeignRule): void {
  const planOf = () => runNow(checkedPlan(FORM, foreign, schema), run);
  if (planOf().steps.length === 0) return;
  // A copy of a table needs the foreign keys off, and SQLite changes that setting only out of a transaction.
  db.exec("PRAGMA foreign_keys = OFF");
  try {
    transaction(db, () => {
      const { steps, copies } = planOf();
      steps.forEach((step) => run(step));
      if (copies && db.prepare("PRAGMA foreign_key_check").all().length > 0) throw new DatastoreRefusal("BAD_ROWS", "A row of the store breaks a foreign key of the new catalog");
    });
  } finally {
    db.exec("PRAGMA foreign_keys = ON");
  }
}

/**
 * This function makes an adapter of a SQLite file with the tables of a catalog.
 *
 * @throws DatastoreRefusal with the code `FOREIGN_TABLE`, when the option `foreign` refuses a table of a different program.
 *   An open for reads only of a file with old tables gives the code `OLD_DEFINITIONS`.
 */
export function sqliteAdapter({ catalog, path = ":memory:", foreign = "use", open = {}, now = Date.now }: SqliteAdapterOptions): StoreAdapter {
  const db = openDatabase(path, { busyTimeoutMs: BUSY_MS, ...open });
  const run = runnerOf(db);
  let schema: SqlSchema;
  let keys: SqliteKeys | undefined;
  try {
    schema = sqlSchema(SQLITE_DIALECT, catalog);
    runNow(openStored(FORM, foreign, schema, open.readOnly === true), run);
    if (open.readOnly !== true) {
      follow(db, run, schema, foreign);
      keys = sqliteKeys(db, { now });
    }
  } catch (error) {
    db.close();
    throw error;
  }
  /** This function gives the keys of the file. A file open for reads only can have no table for them. */
  const keysOf = (): SqliteKeys => {
    if (keys === undefined) runNow(checkMade(FORM, KEYS_TABLE, "the table of the keys"), run);
    return (keys ??= sqliteKeys(db, { now }));
  };
  const driver: SqlDriver = {
    read: async (program) => runNow(program(), run),
    write: async (program) => transaction(db, () => runNow(program(), run)),
    follow: async (next) => follow(db, run, next, foreign),
    ...sqliteTexts(db, (work) => transaction(db, work)),
    close: async () => {
      keys?.close();
      db.close();
    },
  };
  return {
    ...sqlAdapter({ dialect: SQLITE_DIALECT, driver, schema, capabilities: SQLITE_CAPABILITIES }),
    keySpace: ({ id }) => keyFamily(keysOf().records(id)),
  };
}

/** The options of `readSqliteCatalog`. */
export interface ReadSqliteCatalogOptions {
  /** The path of the file. */
  readonly path: string;
  /** The id of the workspace of the catalog. The file does not hold it. */
  readonly workspace: string;
  readonly open?: Pick<OpenOptions, "busyTimeoutMs" | "trace">;
}

/**
 * This function reads the catalog that a datastore wrote in a SQLite file, and the names of the foreign tables. It opens the file for
 * reads only, and it writes nothing. A file of an older version has fewer tables of the catalog, and the function reads the tables
 * that are there. It gives the operation `stored-catalog` in the telemetry.
 *
 * @throws DatastoreRefusal with the code `BAD_CATALOG` when the records in the file break a rule of a catalog
 */
export function readSqliteCatalog({ path, workspace, open }: ReadSqliteCatalogOptions): Promise<StoredCatalog> {
  return tracedCatalog(FORM, () => {
    const db = openDatabase(path, { busyTimeoutMs: BUSY_MS, ...open, readOnly: true, wal: false });
    try {
      // One read transaction gives one state of the file to each statement.
      db.exec("BEGIN");
      return runNow(storedCatalog(FORM, workspace), runnerOf(db));
    } finally {
      db.close();
    }
  });
}
