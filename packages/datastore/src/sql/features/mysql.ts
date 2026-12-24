/**
 * The features of MySQL and MariaDB. The stores give the statement of each object, so the reader of a statement gives its feature.
 *
 * The store needs a key for the first column of a link and for the counted column. Those keys stay in the text of their table.
 * These parts are not in the records: events, grants, the person who made a definition, and the `sql_mode` of a routine.
 */

import { isAdapterName, type StoreFeature } from "../../contract/features.js";
import { DatastoreRefusal } from "../../contract/refusal.js";
import { quotedName, type SqlFeatures } from "../dialect.js";
import { define, read, type SqlProgram } from "../program.js";
import { readCreate, readKey } from "./read.js";
import { tokensOf, type SqlMarks } from "./tokens.js";

/** The marks of the texts of MySQL and MariaDB. */
export const MYSQL_MARKS: SqlMarks = { names: "`", escapes: true };

/** This function gives a name of a list of the store with the character set of the session, so two lists fit in one answer. */
const text = (sql: string): string => `CAST(${sql} AS CHAR)`;

/** The objects of the database: the word of `SHOW CREATE`, and the name. */
const OBJECTS = `SELECT ${text("CASE table_type WHEN 'VIEW' THEN 'VIEW' WHEN 'SEQUENCE' THEN 'SEQUENCE' ELSE 'TABLE' END")} AS kind, ${text("table_name")} AS name FROM information_schema.tables WHERE table_schema = DATABASE()
UNION ALL SELECT 'TRIGGER', ${text("trigger_name")} FROM information_schema.triggers WHERE trigger_schema = DATABASE()
UNION ALL SELECT ${text("routine_type")}, ${text("routine_name")} FROM information_schema.routines WHERE routine_schema = DATABASE()`;

/** The columns whose key stays in the text of a table: the counted column, and the first column of each side of a link. */
const HELD = `SELECT ${text("table_name")} AS owner, ${text("column_name")} AS name FROM information_schema.columns WHERE table_schema = DATABASE() AND extra LIKE '%auto_increment%'
UNION SELECT ${text("table_name")}, ${text("column_name")} FROM information_schema.key_column_usage WHERE table_schema = DATABASE() AND referenced_table_name IS NOT NULL AND ordinal_position = 1
UNION SELECT ${text("referenced_table_name")}, ${text("referenced_column_name")} FROM information_schema.key_column_usage WHERE referenced_table_schema = DATABASE() AND ordinal_position = 1`;

/** The marks of a comment that a newer version reads as a part of the statement. */
const VERSION_MARKS = /\/\*M?!\d*|\*\//g;

/** This function gives the statement of a table with the parts for newer versions as usual text, and with no next number of its count. */
export function plainTable(sql: string): string {
  let at = 0;
  const opened = tokensOf(MYSQL_MARKS, sql).map((token) => {
    const part = sql.slice(at, token.at).replaceAll(VERSION_MARKS, " ") + sql.slice(token.at, token.end);
    at = token.end;
    return part;
  });
  const plain = opened.join("") + sql.slice(at).replaceAll(VERSION_MARKS, " ");
  const tokens = tokensOf(MYSQL_MARKS, plain);
  const count = tokens.findIndex(({ kind, value, depth }, index) => kind === "word" && value === "AUTO_INCREMENT" && depth === 0 && tokens[index + 1]?.value === "=");
  return count === -1 ? plain : `${plain.slice(0, tokens[count]!.at).trimEnd()} ${plain.slice(tokens[count + 2]!.end).trimStart()}`;
}

/** This function reads the features of the database. */
function* readAll(): SqlProgram<readonly StoreFeature[]> {
  const { rows: held } = yield read(HELD);
  const { rows: objects } = yield read(OBJECTS);
  const needed = new Set(held.map(({ owner, name }) => JSON.stringify([owner, name])));
  /** A key as an index, or nothing for a key that stays. */
  const take = (owner: string, item: string): StoreFeature | undefined => {
    const key = readKey(MYSQL_MARKS, owner, item);
    const first = tokensOf(MYSQL_MARKS, key?.text ?? "").find(({ kind }) => kind === "name");
    return key === undefined || needed.has(JSON.stringify([owner, first?.value])) ? undefined : key;
  };
  const found: StoreFeature[] = [];
  for (const { kind, name } of objects) {
    if (isAdapterName(String(name))) continue;
    const { rows } = yield read(`SHOW CREATE ${String(kind)} ${quotedName({ quote: "`" }, String(name))}`);
    const sql = Object.values(rows[0] ?? {}).find((value): value is string => typeof value === "string" && value.startsWith("CREATE"));
    if (sql === undefined) throw new DatastoreRefusal("NO_RIGHT", `The user of the database cannot read the definition of "${String(name)}"`);
    found.push(...readCreate(MYSQL_MARKS, kind === "TABLE" ? plainTable(sql) : sql, take));
  }
  return found.filter(({ stored, owner = "" }) => !isAdapterName(stored) && !isAdapterName(owner));
}

/** This function gives the features of a product. */
const mysqlFeatures = (dropCheck: SqlFeatures["dropCheck"], without: SqlFeatures["without"]): SqlFeatures => ({
  marks: MYSQL_MARKS,
  without,
  dropCheck,
  triggerOfTable: false,
  place: [],
  // A prepared statement refuses a trigger and a routine, so the text goes as it is.
  make: define,
  read: readAll,
});

/** The features of MySQL. */
export const MYSQL_FEATURES: SqlFeatures = mysqlFeatures("CHECK", {
  "feature-kept-view": "MySQL has no view that keeps its rows.",
  "feature-sequence": "MySQL has no sequence. A column with AUTO_INCREMENT counts the rows of its table.",
  "feature-partial-index": "MySQL has no index with a condition.",
  "feature-type": "MySQL keeps the values of an ENUM in each column, and it has no type of its own.",
});

/** The features of MariaDB. */
export const MARIADB_FEATURES: SqlFeatures = mysqlFeatures("CONSTRAINT", {
  "feature-kept-view": "MariaDB has no view that keeps its rows.",
  "feature-partial-index": "MariaDB has no index with a condition.",
  "feature-type": "MariaDB keeps the values of an ENUM in each column, and it has no type of its own.",
});
