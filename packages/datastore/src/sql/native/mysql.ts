/**
 * The session of MySQL and MariaDB for a text of a person that reads. The session and its transaction are read only, so the store
 * refuses each write, also a write in a function.
 *
 * A procedure and a block can end the transaction and start a new one that writes. The store cannot hold them to reads, so this session
 * does not send them. The right to write a file of the server is a right of the database user. Give the pool a user without it.
 */

import { DatastoreRefusal } from "../../contract/refusal.js";
import type { SqlDialect, SqlNative } from "../dialect.js";
import { MARIADB_FEATURES, MYSQL_FEATURES, MYSQL_MARKS } from "../features/mysql.js";
import { tokensOf } from "../features/tokens.js";
import { define, native } from "../program.js";

/** The first words of the texts that the store holds to reads: the texts that read, and the writes that it refuses. */
const HELD: ReadonlySet<string> = new Set(
  "SELECT WITH TABLE VALUES SHOW EXPLAIN DESCRIBE DESC INSERT UPDATE DELETE REPLACE CREATE ALTER DROP TRUNCATE RENAME LOAD GRANT REVOKE".split(" "),
);

/** The number of a write in a transaction that is read only. */
const READ_ONLY_TRANSACTION = 1792;

/** The sessions of MySQL and MariaDB. */
const MYSQL_NATIVE: SqlNative = {
  how: "The transaction of the text is read only, and the session has a limit of the rows.",
  reads: { begin: [define("SET SESSION TRANSACTION READ ONLY"), define("START TRANSACTION READ ONLY")], end: [define("ROLLBACK")], fail: [define("ROLLBACK")] },
  read: (text, values, most) => {
    const first = tokensOf(MYSQL_MARKS, text).find(({ kind }) => kind !== "mark");
    // The store reads a comment with an exclamation mark as a part of the text, so such a comment can hide the first word.
    if (first?.kind !== "word" || !HELD.has(first.value) || text.slice(0, first.at).includes("!")) {
      throw new DatastoreRefusal("READ_ONLY", "The store cannot hold this text to reads. Start the text with SELECT, WITH, TABLE, VALUES, SHOW, EXPLAIN or DESCRIBE", { capability: "native-read" });
    }
    return [define(`SET SESSION sql_select_limit = ${most}`), native(text, values)];
  },
  isWrite: (error) => (error as { errno?: unknown } | null)?.errno === READ_ONLY_TRANSACTION,
};

/** The texts of the two products: their features and their sessions. */
export const MYSQL_TEXTS: Pick<SqlDialect, "features" | "native"> = { features: MYSQL_FEATURES, native: MYSQL_NATIVE };
export const MARIADB_TEXTS: Pick<SqlDialect, "features" | "native"> = { features: MARIADB_FEATURES, native: MYSQL_NATIVE };
