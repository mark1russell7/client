/** The features of SQLite. SQLite keeps each definition as its statement, so the reader of a statement gives each feature. */

import { isAdapterName, type StoreFeature } from "../../contract/features.js";
import type { SqlFeatures } from "../dialect.js";
import { native, read, type SqlProgram } from "../program.js";
import { readCreate } from "./read.js";
import type { SqlMarks } from "./tokens.js";

/** The reason for each kind that SQLite does not have. */
export const SQLITE_WITHOUT: SqlFeatures["without"] = {
  "feature-kept-view": "SQLite has no view that keeps its rows.",
  "feature-sequence": "SQLite has no sequence. A table with an integer key counts its rows.",
  "feature-partition": "SQLite keeps each table in one tree, with no partitions.",
  "feature-routine": "SQLite keeps no function and no procedure. A program registers a function for its own connection.",
  "feature-type": "SQLite has no type of its own. A check holds the values of a column.",
};

const MARKS: SqlMarks = { names: '"`[', escapes: false };

/** The statements of the definitions, in the order of their makes. An FTS or an R-tree table makes its shadow tables itself. */
const DEFINITIONS = "SELECT s.sql AS text FROM sqlite_schema AS s WHERE s.sql IS NOT NULL AND s.name NOT LIKE 'sqlite\\_%' ESCAPE '\\' AND NOT (s.type = 'table' AND s.name IN (SELECT name FROM pragma_table_list WHERE schema = 'main' AND type = 'shadow')) ORDER BY s.rowid";

/** This function reads the features of a file. */
function* readAll(): SqlProgram<readonly StoreFeature[]> {
  const { rows } = yield read(DEFINITIONS);
  return rows.flatMap(({ text }) => readCreate(MARKS, String(text))).filter(({ stored, owner }) => !isAdapterName(stored) && (owner === undefined || !isAdapterName(owner)));
}

/** The features of SQLite. */
export const SQLITE_FEATURES: SqlFeatures = { marks: MARKS, without: SQLITE_WITHOUT, dropCheck: "CONSTRAINT", triggerOfTable: false, place: [], make: native, read: readAll };
