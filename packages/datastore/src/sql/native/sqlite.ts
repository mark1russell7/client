/**
 * The texts of a person on a connection of SQLite. SQLite asks the connection for each action of a text before the text starts.
 * So a text that reads can do no write, no setting, no new file and no transaction.
 */

import type { StoreNative } from "../../contract/native.js";
import type { SqlDriver } from "../adapter.js";
import type { SqlNative } from "../dialect.js";
import type { SqlAnswer, SqlCell, SqlRecord } from "../program.js";
import { sessionsOf } from "./sessions.js";

/** The actions of a text that reads. The numbers are the action codes of SQLite. */
const READ_ACTIONS: ReadonlySet<number> = new Set([/* SQLITE_READ */ 20, /* SQLITE_SELECT */ 21, /* SQLITE_FUNCTION */ 31, /* SQLITE_RECURSIVE */ 33]);

/** The answers of an authorizer. */
const [PERMIT, REFUSE] = [0, 1];

/** The session of SQLite for a text that reads. The authorizer of the connection holds it, so it needs no frame and no other statement. */
export const SQLITE_NATIVE: SqlNative = {
  how: "SQLite asks the adapter for each action of a text before it starts. The adapter permits only the reads, so SQLite refuses each other text.",
  reads: { begin: [], end: [], fail: [] },
  read: () => [],
  // SQLite gives the code 23 for each action that the authorizer refuses.
  isWrite: (error) => (error as { errcode?: unknown } | null)?.errcode === 23,
};

/** The part of a prepared statement that a text uses. */
interface TextStatement {
  setReadBigInts(enabled: boolean): void;
  get(): Readonly<Record<string, unknown>> | undefined;
  iterate(...values: SqlCell[]): Iterable<unknown>;
}

/** The part of a connection that a text uses. */
export interface TextConnection {
  prepare(text: string): TextStatement;
}

/** The part of a connection that Node.js has from 24.10. */
interface Authorized {
  setAuthorizer?(decide: ((action: number) => number) | null): void;
}

/** This function does one statement of a person. It gives `most` rows at most, and the count of the changed rows. */
export function sqliteAnswer(db: TextConnection, text: string, values: readonly SqlCell[], most: number = Infinity): SqlAnswer {
  const count = db.prepare("SELECT total_changes() AS changes");
  const changed = (): number => Number(count.get()!["changes"]);
  const [first, statement] = [changed(), db.prepare(text)];
  statement.setReadBigInts(true);
  const rows: SqlRecord[] = [];
  for (const row of statement.iterate(...values)) if (rows.push(row as SqlRecord) >= most) break;
  return { rows, changes: changed() - first };
}

/** This function gives the texts of a connection. A Node.js with no authorizer cannot hold a text to reads, so it gives nothing. */
export function sqliteTexts(db: TextConnection, transact: <T>(work: () => T) => T): Pick<SqlDriver, "text"> {
  const connection = db as TextConnection & Authorized;
  if (connection.setAuthorizer === undefined) return {};
  return {
    text: async (mode, sql, values, most) => {
      if (mode === "write") return transact(() => sqliteAnswer(db, sql, values, most));
      connection.setAuthorizer!((action) => (READ_ACTIONS.has(action) ? PERMIT : REFUSE));
      try {
        return sqliteAnswer(db, sql, values, most);
      } finally {
        connection.setAuthorizer!(null);
      }
    },
  };
}

/** This function gives the two sessions of a connection for a store that keeps no tables of a catalog, for example a graph. It gives nothing on a Node.js with no authorizer. */
export function sqliteSessions<Db extends TextConnection>(db: Db, transact: <T>(db: Db, work: () => T) => T): StoreNative | undefined {
  const { text } = sqliteTexts(db, (work) => transact(db, work));
  return text && sessionsOf(text, SQLITE_NATIVE.isWrite);
}
