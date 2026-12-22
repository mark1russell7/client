/**
 * A store of the results of keyed calls in SQLite.
 *
 * A `ProcedureServer` keeps the result of a call with an idempotency key, so a retry does not do a
 * write two times. The results are in memory. With this store they are also in one table of a
 * database, so a retry to a host after a restart gets the first result too.
 *
 * The caller opens and closes the database. The module imports no module of Node.js.
 */

import type { IdempotencyStore } from "@procedures/client";
import { migrate, transaction, type SqlConnection } from "@mark1russell7/sqlite/portable";
import { checkTableName } from "./storage.js";

/** The options of `sqliteIdempotencyStore`. */
export interface SqliteIdempotencyStoreOptions {
  /**
   * The table of the results. The rules of its name are the rules of `checkTableName`.
   * @default "idempotency_keys"
   */
  readonly table?: string | undefined;
  /**
   * The most results that the table keeps. The result that expires first goes first.
   * @default 1000
   */
  readonly maxEntries?: number | undefined;
}

/**
 * This function makes the store of keyed calls. Give `durableResults(store)` to the option
 * `idempotency.store` of a `ProcedureServer`. The function makes the table when the database does not have it.
 *
 * - Each write is one transaction. It keeps the result, and it removes the expired results and the
 *   results above the limit.
 * - The table has the output of each keyed call as text, for the time to live of the cache. Give
 *   the file the protection of that data.
 *
 * @param db - An open database of `@mark1russell7/sqlite`. The caller closes it after the stop of the server.
 * @param options - The table and its limit.
 */
export function sqliteIdempotencyStore(db: SqlConnection, options: SqliteIdempotencyStoreOptions = {}): IdempotencyStore {
  const table = checkTableName(options.table ?? "idempotency_keys");
  const maxEntries = options.maxEntries ?? 1000;
  if (!Number.isSafeInteger(maxEntries) || maxEntries < 1) throw new RangeError(`The option maxEntries is ${String(maxEntries)}. It must be an integer of 1 or more.`);
  migrate(
    db,
    [
      `CREATE TABLE "${table}" (key TEXT PRIMARY KEY, result TEXT NOT NULL, settled_at REAL NOT NULL, expires_at REAL NOT NULL) STRICT;
       CREATE INDEX "${table}_expires_at" ON "${table}" (expires_at)`,
    ],
    { part: `idempotency:${table}`, name: `idempotency store ${table}` },
  );

  const read = db.prepare(`SELECT result, settled_at FROM "${table}" WHERE key = ?`);
  const write = db.prepare(
    `INSERT INTO "${table}" (key, result, settled_at, expires_at) VALUES (?, ?, ?, ?)
     ON CONFLICT (key) DO UPDATE SET result = excluded.result, settled_at = excluded.settled_at, expires_at = excluded.expires_at`,
  );
  const expire = db.prepare(`DELETE FROM "${table}" WHERE expires_at <= ?`);
  const limit = db.prepare(`DELETE FROM "${table}" WHERE rowid IN (SELECT rowid FROM "${table}" ORDER BY expires_at DESC, rowid DESC LIMIT -1 OFFSET ?)`);
  const remove = db.prepare(`DELETE FROM "${table}" WHERE key = ?`);

  return {
    get: (key) => {
      const row = read.get(key) as { result: string; settled_at: number } | undefined;
      return row && { text: row.result, settledAt: row.settled_at };
    },
    set: (key, result, expiresAt) => {
      transaction(
        db,
        () => {
          write.run(key, result.text, result.settledAt, expiresAt);
          expire.run(result.settledAt);
          limit.run(maxEntries);
        },
        // A handler of the host can have an open transaction on the same connection
        { nested: "savepoint" },
      );
    },
    delete: (key) => {
      remove.run(key);
    },
  };
}
