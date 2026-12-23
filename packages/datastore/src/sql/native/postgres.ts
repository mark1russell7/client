/**
 * The session of Postgres for a text of a person that reads. The transaction is read only, and its first query comes before the text, so
 * the text cannot make the transaction write again. Postgres refuses each write in it, also a write in a function.
 *
 * The right to read a file of the server or to start a program of it is a right of the database user. Give the pool a user without it.
 */

import type { SqlNative } from "../dialect.js";
import { POSTGRES_MARKS } from "../features/postgres.js";
import { tokensOf } from "../features/tokens.js";
import { define, native, read, type SqlStatement } from "../program.js";

/** The first words of a text that a cursor takes. */
const QUERIES: ReadonlySet<string> = new Set(["SELECT", "WITH", "VALUES", "TABLE"]);

/** The code of a write in a transaction that is read only. */
const READ_ONLY_TRANSACTION = "25006";

/** This function gives the native sessions of Postgres. `place` has the statements that give a text its schema. */
export const postgresNative = (place: readonly SqlStatement[]): SqlNative => ({
  how: "The transaction of the text is read only, and a cursor stops a long answer.",
  reads: { begin: [define("BEGIN READ ONLY"), ...place], end: [define("ROLLBACK")], fail: [define("ROLLBACK")] },
  read: (text, values, most) => {
    const first = tokensOf(POSTGRES_MARKS, text).find(({ kind }) => kind !== "mark");
    // A cursor stops a query with many rows. The other texts have short answers, for example the plan of a query.
    if (first?.kind !== "word" || !QUERIES.has(first.value)) return [native(text, values)];
    return [native(`DECLARE "datastore" NO SCROLL CURSOR FOR ${text}`, values), read(`FETCH FORWARD ${most} FROM "datastore"`)];
  },
  isWrite: (error) => (error as { code?: unknown } | null)?.code === READ_ONLY_TRANSACTION,
});
