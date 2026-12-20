/**
 * The `processed` helper of an idempotent consumer: a table of the ids of the events that a consumer did.
 *
 * `once` does the work and keeps the id in one transaction. Thus work in the same database happens one time, also when
 * the log gives an event again. Work outside the database uses a key from the event id, and `mark` after it.
 *
 * Keep an id longer than the retention of its type. This module has no browser and no Node import.
 */

import { migrate, transaction, type Nested, type SqlConnection } from "@mark1russell7/sqlite/portable";

/** The options of `openProcessed`. */
export interface ProcessedOptions {
  readonly now: () => number;
  /** The name of the table. The default is `processed`. */
  readonly table?: string | undefined;
  /** What a call in a transaction of the caller does. Refer to `transaction` of `@mark1russell7/sqlite`. */
  readonly nested?: Nested | undefined;
}

/** The ids of the events that the consumers did. */
export interface Processed {
  has(consumer: string, id: string): boolean;
  mark(consumer: string, id: string): void;
  /** This function does the work of an event one time. The work writes in the same database, and it does not await. */
  once<T>(consumer: string, id: string, work: () => T): { readonly kind: "done"; readonly value: T } | { readonly kind: "duplicate" };
  /** This function removes the ids of before a time, and gives their count. */
  prune(before: number): number;
}

/** This function opens the table of the processed events. */
export function openProcessed(db: SqlConnection, options: ProcessedOptions): Processed {
  const { now, table = "processed", nested = "refuse" } = options;
  if (!/^[a-z][a-z0-9_]{0,39}$/u.test(table)) throw new RangeError(`The table name ${table} is not valid.`);
  migrate(db, [(one) => one.exec(`CREATE TABLE ${table} (consumer TEXT NOT NULL, id TEXT NOT NULL, at TEXT NOT NULL, PRIMARY KEY (consumer, id)) STRICT`)], { part: `eventlog-processed:${table}`, name: `processed events ${table}` });

  const has = (consumer: string, id: string): boolean => db.prepare(`SELECT 1 AS one FROM ${table} WHERE consumer = ? AND id = ?`).get(consumer, id) !== undefined;
  const mark = (consumer: string, id: string): void => {
    db.prepare(`INSERT OR IGNORE INTO ${table} (consumer, id, at) VALUES (?, ?, ?)`).run(consumer, id, new Date(now()).toISOString());
  };

  return {
    has,
    mark,
    once: (consumer, id, work) =>
      transaction(
        db,
        () => {
          if (has(consumer, id)) return { kind: "duplicate" as const };
          const value = work();
          if (typeof (value as { then?: unknown } | undefined)?.then === "function") throw new TypeError("The work of `once` must not await: the transaction ends first.");
          mark(consumer, id);
          return { kind: "done" as const, value };
        },
        { nested },
      ),
    prune: (before) => Number((db.prepare(`DELETE FROM ${table} WHERE at < ?`).run(new Date(before).toISOString()) as { changes: number | bigint }).changes),
  };
}
