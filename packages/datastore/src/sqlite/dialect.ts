/** The dialect of SQLite for the SQL layer. It has STRICT tables, and SQLite checks a foreign key at the commit. A new type copies the table. */

import { SQLITE_FEATURES } from "../sql/features/sqlite.js";
import type { SqlDialect, SqlFault, SqlFrame } from "../sql/dialect.js";

/** The extended codes of SQLite for a broken foreign key and for a broken unique index. */
const FAULTS: ReadonlyMap<unknown, SqlFault> = new Map([[787, "link"], [2067, "unique"]]);

/** The adapter makes the transactions with `transaction` of `@mark1russell7/sqlite`, so the frames are empty. */
const NO_FRAME: SqlFrame = { begin: [], end: [], fail: [] };

/** This function gives the text as it is. */
const same = (sql: string): string => sql;

/** The dialect of SQLite. */
export const SQLITE_DIALECT: SqlDialect = {
  system: "sqlite",
  quote: '"',
  mark: () => "?",
  types: { "id": { definition: "TEXT" }, "text": { definition: "TEXT" }, "number": { definition: "REAL" }, "yes-no": { definition: "INTEGER" }, "json": { definition: "TEXT" } },
  idDefinition: "TEXT PRIMARY KEY NOT NULL",
  place: { column: "rowid" },
  tableOptions: " STRICT",
  parameters: 500,
  references: { form: "inline", suffix: " DEFERRABLE INITIALLY DEFERRED", checkedAt: "commit" },
  uniquePart: same,
  upsert: "conflict",
  retype: "copy",
  dropIndex: (_table, index) => `DROP INDEX "${index.replaceAll('"', '""')}"`,
  dropKey: "CONSTRAINT",
  rollsBack: true,
  state:
    "SELECT 'column' AS kind, s.name AS owner, c.name AS name, c.type AS type FROM sqlite_schema AS s JOIN pragma_table_info(s.name) AS c WHERE s.type = 'table' " +
    "UNION ALL SELECT type, tbl_name, name, '' FROM sqlite_schema WHERE type = 'index'",
  objects: [],
  triggers: () => [],
  expressions: {
    yes: "1",
    no: "0",
    same: (left, right) => `(${left} IS ${right})`,
    typed: same,
    real: (sql) => `CAST(${sql} AS REAL)`,
    finite: (sql) => `(NULLIF(NULLIF(${sql}, 9e999), -9e999) + 0)`,
    divisor: same,
    concat: (parts) => `(${parts.join(" || ")})`,
    asc: "ASC",
    desc: "DESC",
    limit: "mark",
  },
  // A copy of a table keeps each cell, so SQLite has no conversion of a cell.
  conversions: { jsonText: same, toJson: same, ofJson: same, cast: same },
  lock: "",
  writes: NO_FRAME,
  definitions: NO_FRAME,
  features: SQLITE_FEATURES,
  // The authorizer of the connection holds a text to reads. SQLite gives the code 23 for each action that it refuses.
  native: { reads: NO_FRAME, read: () => [], isWrite: (error) => (error as { errcode?: unknown } | null)?.errcode === 23 },
  faultOf: (error) => FAULTS.get((error as { errcode?: unknown } | null)?.errcode),
};
