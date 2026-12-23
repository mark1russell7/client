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
 */

import { openDatabase, transaction, type OpenOptions } from "@mark1russell7/sqlite";
import type { Catalog } from "../catalog/records.js";
import type { StoreAdapter } from "../contract/adapter.js";
import type { CapabilityList } from "../contract/capabilities.js";
import { DatastoreRefusal } from "../contract/refusal.js";
import { keyFamily } from "../key/family.js";
import type { Clock } from "../key/memory.js";
import { sqlAdapter, type SqlDriver } from "../sql/adapter.js";
import { contractLine, sqlCapabilities } from "../sql/capabilities.js";
import { definitionPlan, metaTable, readState } from "../sql/definitions.js";
import { runNow, type SqlAnswer, type SqlRecord, type SqlStatement } from "../sql/program.js";
import { sqlSchema, type SqlSchema, type SqlTable } from "../sql/tables.js";
import { SQLITE_DIALECT } from "./dialect.js";
import { sqliteKeys, type SqliteKeys } from "./keys.js";

export { META_TABLE } from "../sql/definitions.js";
export { decodeRow, encodeRow, ID_COLUMN, REST_COLUMN, type SqlColumn, type SqlIndex, type SqlTable } from "../sql/tables.js";
export { SQLITE_DIALECT } from "./dialect.js";
export { KEYS_TABLE } from "./keys.js";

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
  }),
  "key-value": contractLine("store", "One table has the keys of all containers, with the JSON text and the end time of each value."),
  "key-scan": contractLine("store", "The index of the keys gives them in their order."),
  "key-expiry": contractLine("store", "Each read compares the end time of a key with the clock, and each write removes the old keys."),
  "key-swap": contractLine("store", "One transaction tests the version and writes. A second process waits for its end."),
  "key-count": contractLine("store", "A write has the version of the number that it read, and it starts again after a different write."),
  "key-feed": contractLine("store", "The adapter reads the new rows after each write, and looks for the writes of other processes at an interval. The end of a time has no change."),
};

/** The options of `sqliteAdapter`. */
export interface SqliteAdapterOptions {
  /** The catalog of the store. The adapter makes or changes the tables of the file for it when it opens. */
  readonly catalog: Catalog;
  /** The path of the file. The default is `:memory:`, a database with no file. */
  readonly path?: string;
  /**
   * The options of `openDatabase`. The datastore gives a CLIENT span to each operation of the adapter. The option `trace` also gives
   * a span to each statement, and such a span names the stored tables. Thus give it only where a signal can hold them.
   */
  readonly open?: OpenOptions;
  /** The clock of the time limits of the keys, in milliseconds. The default is `Date.now`. A test gives its own clock. */
  readonly now?: Clock;
}

/** The time in milliseconds that a call waits for a second process with the same file. */
const BUSY_MS = 5_000;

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
function follow(db: Connection, run: (statement: SqlStatement) => SqlAnswer, schema: SqlSchema): void {
  const planOf = () => definitionPlan(SQLITE_DIALECT, schema, runNow(readState(SQLITE_DIALECT), run));
  if (planOf().steps.length === 0) return;
  // A copy of a table needs the foreign keys off, and SQLite changes that setting only out of a transaction.
  db.exec("PRAGMA foreign_keys = OFF");
  try {
    transaction(db, () => {
      const { steps, copies } = planOf();
      steps.forEach(run);
      if (copies && db.prepare("PRAGMA foreign_key_check").all().length > 0) throw new DatastoreRefusal("BAD_ROWS", "A row of the store breaks a foreign key of the new catalog");
    });
  } finally {
    db.exec("PRAGMA foreign_keys = ON");
  }
}

/** This function makes an adapter of a SQLite file with the tables of a catalog. */
export function sqliteAdapter({ catalog, path = ":memory:", open = {}, now = Date.now }: SqliteAdapterOptions): StoreAdapter {
  const db = openDatabase(path, { busyTimeoutMs: BUSY_MS, ...open });
  const run = runnerOf(db);
  let schema: SqlSchema;
  let keys: SqliteKeys;
  try {
    run(metaTable(SQLITE_DIALECT));
    schema = sqlSchema(SQLITE_DIALECT, catalog);
    follow(db, run, schema);
    keys = sqliteKeys(db, { now });
  } catch (error) {
    db.close();
    throw error;
  }
  const driver: SqlDriver = {
    read: async (program) => runNow(program(), run),
    write: async (program) => transaction(db, () => runNow(program(), run)),
    follow: async (next) => follow(db, run, next),
    close: async () => {
      keys.close();
      db.close();
    },
  };
  return {
    ...sqlAdapter({ dialect: SQLITE_DIALECT, driver, schema, capabilities: SQLITE_CAPABILITIES }),
    keySpace: ({ id }) => keyFamily(keys.records(id)),
  };
}
