/**
 * The entry `@procedures/datastore/mysql`: an adapter that keeps the tables of a catalog in one database. The server is
 * MySQL 8.0.17 or later, or MariaDB 10.5.2 or later. The SQL layer of the entry `@procedures/datastore/sql` does the work, and this adapter has the two
 * dialects and the pool.
 *
 * ```ts
 * import mysql from "mysql2/promise";
 *
 * const pool = mysql.createPool({ uri });
 * const adapter = await mysqlAdapter({ catalog, pool });
 * ```
 *
 * - The caller makes the pool of the package `mysql2`, and closes it after the adapter. The adapter does not import `mysql2`.
 * - Each table has typed columns: `VARCHAR(255)` for an id and a link, `LONGTEXT`, `DOUBLE`, `TINYINT` and `JSON`.
 * - A definition change commits at once, and it has no rollback. After a failure, the adapter puts the old definitions back as far as
 *   the store lets it. A change that stops in the middle continues at the next open.
 * - InnoDB checks a link at each write, not at the commit. The adapter makes the rows of a batch first, and tries a delete that a link stops again
 *   after the other writes. Two kinds of batches stay refused. In the first, a row links to a missing row that a later write deletes.
 *   In the second, the batch deletes a row with a link to it and makes the row again.
 * - The adapter does not know the writes of other programs, so it has no feed.
 * - An id has at most 255 characters. The session must have a strict `sql_mode`.
 * - An order of texts reads the first `max_sort_length` bytes of each text. The default of the server is 1024 bytes.
 */

import type { Catalog } from "../catalog/records.js";
import type { StoreAdapter } from "../contract/adapter.js";
import type { CapabilityList } from "../contract/capabilities.js";
import { DatastoreRefusal } from "../contract/refusal.js";
import { openSqlAdapter } from "../sql/adapter.js";
import { contractLine, dialectWords, sqlCapabilities } from "../sql/capabilities.js";
import { read, type SqlAnswer, type SqlProgram, type SqlRecord } from "../sql/program.js";
import { serverDriver, type SqlConnection } from "../sql/server.js";
import { MARIADB_DIALECT, MYSQL_DIALECT } from "./dialect.js";

export { MARIADB_DIALECT, MYSQL_DIALECT } from "./dialect.js";

/** This function gives the capability list of a product. */
const capabilitiesOf = (product: string, dialect: typeof MYSQL_DIALECT): CapabilityList =>
  sqlCapabilities({
    product,
    values: "The typed columns refuse a value of a wrong kind, because the session has a strict mode.",
    keys: "InnoDB checks it at each write, so the adapter makes the rows of a batch first.",
    container: "The adapter makes a table.",
    type: "The adapter fills a second column and gives it the name of the first one.",
    feed: contractLine("none", `${product} has no message for a write of a different program.`),
    ...dialectWords(dialect),
    definitions: "The change commits at once, and it has no rollback.",
  });

/** The capability list of the adapter on MySQL. */
export const MYSQL_CAPABILITIES: CapabilityList = capabilitiesOf("MySQL", MYSQL_DIALECT);

/** The capability list of the adapter on MariaDB. */
export const MARIADB_CAPABILITIES: CapabilityList = capabilitiesOf("MariaDB", MARIADB_DIALECT);

/** A connection of a pool of `mysql2/promise`. */
export interface MysqlConnection {
  query(sql: string): Promise<readonly [result: unknown, fields: unknown]>;
  /** This function does a prepared statement. */
  execute(sql: string, values: (string | number | null)[]): Promise<readonly [result: unknown, fields: unknown]>;
  release(): void;
  /** This function closes the connection. The pool does not use it again. */
  destroy(): void;
}

/** A pool of the package `mysql2/promise`. The caller makes it and closes it. */
export interface MysqlPool {
  getConnection(): Promise<MysqlConnection>;
}

/** The options of `mysqlAdapter`. */
export interface MysqlAdapterOptions {
  /** The catalog of the store. The adapter makes or changes the tables of the database for it when it opens. */
  readonly catalog: Catalog;
  /** A pool of the package `mysql2/promise`. Its connections use one database. */
  readonly pool: MysqlPool;
}

/** This function takes a connection of a pool for the SQL layer. */
async function connectionOf(pool: MysqlPool): Promise<SqlConnection> {
  const connection = await pool.getConnection();
  return {
    run: async ({ kind, text, parameters }) => {
      // A prepared statement refuses some definitions, and a definition has no parameters. It takes one statement only, so the text of a person is one.
      const [result] = await (parameters.length === 0 && kind !== "native" ? connection.query(text) : connection.execute(text, [...parameters]));
      return Array.isArray(result) ? { rows: result as SqlRecord[], changes: 0 } : { rows: [], changes: Number((result as { affectedRows?: unknown }).affectedRows ?? 0) };
    },
    release: (isBroken) => (isBroken ? connection.destroy() : connection.release()),
  };
}

/** This function tells if a server is MariaDB, and refuses a session that takes a bad value with only a warning. */
async function isMariaDb(pool: MysqlPool): Promise<boolean> {
  const { rows } = await serverDriver(MYSQL_DIALECT, () => connectionOf(pool)).read(function* (): SqlProgram<SqlAnswer> {
    return yield read("SELECT VERSION() AS version, @@SESSION.sql_mode AS mode");
  });
  const { version, mode } = rows[0]!;
  if (!/STRICT_(?:TRANS|ALL)_TABLES|TRADITIONAL/.test(String(mode))) throw new DatastoreRefusal("BAD_ADAPTER", "The session has no strict sql_mode, so the store can change a value and give only a warning. Set STRICT_TRANS_TABLES");
  return /mariadb/i.test(String(version));
}

/** This function makes an adapter of a database of MySQL or MariaDB with the tables of a catalog. It finds the product from the version of the server. */
export async function mysqlAdapter({ catalog, pool }: MysqlAdapterOptions): Promise<StoreAdapter> {
  const isMaria = await isMariaDb(pool);
  const dialect = isMaria ? MARIADB_DIALECT : MYSQL_DIALECT;
  return openSqlAdapter({ dialect, catalog, capabilities: isMaria ? MARIADB_CAPABILITIES : MYSQL_CAPABILITIES, driver: { ...serverDriver(dialect, () => connectionOf(pool)), close: async () => undefined } });
}
