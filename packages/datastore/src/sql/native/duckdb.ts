/**
 * The session of DuckDB for a text of a person that reads. DuckDB gets the text as the source of a query, and that place takes a
 * query only. Thus its parser refuses a write, a setting, `COPY` and `ATTACH`. The transaction is read only too, so a function in the
 * query changes nothing.
 *
 * A query of DuckDB can read each file that the process can read. Set `allowed_directories` and then `enable_external_access` on the
 * instance before a person gets the right to read.
 */

import type { SqlNative } from "../dialect.js";
import { define, read } from "../program.js";

/**
 * The messages of DuckDB for a refused write: a write in the transaction, or a statement in the place of a query. The words only give
 * the error its code. DuckDB refuses each such text also when no word is here.
 */
const REFUSED = /read-only|(?:near "|FROM \()\s*(?:INSERT|UPDATE|DELETE|MERGE|TRUNCATE|CREATE|ALTER|DROP|COPY|ATTACH|DETACH|SET|PRAGMA|INSTALL|LOAD|CALL|EXPORT|IMPORT|VACUUM|CHECKPOINT|BEGIN|COMMIT|ROLLBACK)\b/i;

/** The session of DuckDB for a text that reads. */
export const DUCKDB_NATIVE: SqlNative = {
  how: "DuckDB takes the text as the source of a query, which can only read, and the transaction is read only.",
  reads: { begin: [define("BEGIN TRANSACTION READ ONLY")], end: [define("ROLLBACK")], fail: [define("ROLLBACK")] },
  // The new line ends a comment of the text, so the comment does not hide the end of the source.
  read: (text, values, most) => [read(`SELECT * FROM (${withoutEnd(text)}\n) LIMIT ${most}`, values)],
  isWrite: (error) => error instanceof Error && REFUSED.test(error.message),
};

/** This function gives a text with no semicolon at its end. */
function withoutEnd(text: string): string {
  const trimmed = text.trimEnd();
  return trimmed.endsWith(";") ? trimmed.slice(0, -1) : trimmed;
}
