/**
 * The main entry of `@mark1russell7/sqlite`, loaded at its first use, with the trace of its entry `/otel`. The
 * procedures and the storage load them, and with them `node:sqlite`, only when they open a database. An import of this
 * package does not load them.
 */

import { basename } from "node:path";

/** The main entry of `@mark1russell7/sqlite`. */
export type Sqlite = typeof import("@mark1russell7/sqlite");

/** The trace of a connection, for the option `trace` of `openDatabase`. */
export type DatabaseTrace = ReturnType<typeof import("@mark1russell7/sqlite/otel").sqliteTrace>;

/** The path of a database that is only in memory. */
export const MEMORY_PATH = ":memory:";

let loading: Promise<Sqlite> | undefined;

/** This function loads the main entry of `@mark1russell7/sqlite` one time. */
export function loadSqlite(): Promise<Sqlite> {
  loading ??= import("@mark1russell7/sqlite");
  return loading;
}

/**
 * This function gives the name of a database in the spans: the file name with no folder, or `memory`. A folder can hold
 * the name of a person, so no span holds the path.
 */
export function databaseName(path: string): string {
  return path === MEMORY_PATH ? "memory" : basename(path);
}

/**
 * This function gives the trace of the connections of a path. Each statement and each transaction then gets a CLIENT
 * span under the active span, with the name of the database as `db.namespace`. No span holds the SQL text or a value.
 */
export async function databaseTrace(path: string): Promise<DatabaseTrace> {
  const { sqliteTrace } = await import("@mark1russell7/sqlite/otel");
  return sqliteTrace({ namespace: databaseName(path) });
}
