/**
 * The dialect of DuckDB for the SQL layer. DuckDB has no delete rule of a link, and an upsert cannot change an indexed column. Thus
 * the core holds the links and the unique values.
 */

import { DUCKDB_NATIVE } from "../sql/native/duckdb.js";
import type { SqlDialect, SqlFault, SqlFrame, SqlKind } from "../sql/dialect.js";
import { define } from "../sql/program.js";

/** The faults of the messages of DuckDB. An error of its client has no code, and each message starts with its kind. */
const FAULTS: readonly (readonly [start: string, fault: SqlFault])[] = [
  ["TransactionContext Error", "retry"],
  ["Conversion Error", "value"],
  ["Invalid Input Error", "value"],
  ["Out of Range Error", "range"],
];

/** The sequence of the places of the rows. */
const PLACES = "_datastore_places";

const FRAME: SqlFrame = { begin: [define("BEGIN TRANSACTION")], end: [define("COMMIT")], fail: [define("ROLLBACK")] };

const NAMES: Readonly<Record<SqlKind, string>> = { "id": "VARCHAR", "text": "VARCHAR", "number": "DOUBLE", "yes-no": "BOOLEAN", "json": "JSON" };
const typeOf = (kind: SqlKind): { definition: string; name: string } => ({ definition: NAMES[kind], name: NAMES[kind].toLowerCase() });
const cast = (sql: string, to: SqlKind): string => `CAST(${sql} AS ${NAMES[to]})`;
const same = (sql: string): string => sql;

/** The dialect of DuckDB. */
export const DUCKDB_DIALECT: SqlDialect = {
  system: "duckdb",
  quote: '"',
  mark: (index) => `$${index}`,
  types: { "id": typeOf("id"), "text": typeOf("text"), "number": typeOf("number"), "yes-no": typeOf("yes-no"), "json": typeOf("json") },
  idDefinition: "VARCHAR PRIMARY KEY",
  place: { column: "_seq", definition: `BIGINT DEFAULT nextval('${PLACES}')` },
  tableOptions: "",
  parameters: 1000,
  references: { form: "none", suffix: "", checkedAt: "commit" },
  uniquePart: same,
  upsert: "conflict",
  retype: "in-place",
  dropIndex: (_table, index) => `DROP INDEX "${index.replaceAll('"', '""')}"`,
  dropKey: "CONSTRAINT",
  rollsBack: true,
  state:
    "SELECT 'column' AS kind, table_name AS owner, column_name AS name, data_type AS type FROM duckdb_columns() WHERE database_name = current_database() AND schema_name = current_schema() AND table_oid IN (SELECT table_oid FROM duckdb_tables()) " +
    "UNION ALL SELECT 'sequence', '', sequence_name, '' FROM duckdb_sequences() WHERE database_name = current_database() AND schema_name = current_schema()",
  objects: [{ kind: "sequence", name: PLACES, sql: `CREATE SEQUENCE "${PLACES}"` }],
  triggers: () => [],
  expressions: {
    yes: "TRUE",
    no: "FALSE",
    same: (left, right) => `(${left} IS NOT DISTINCT FROM ${right})`,
    typed: cast,
    real: (sql) => cast(sql, "number"),
    // A division by zero gives no finite number, so it needs no divisor of its own.
    finite: (sql) => `(CASE WHEN isfinite(${sql}) THEN ${sql} + 0 END)`,
    divisor: same,
    concat: (parts) => `(${parts.join(" || ")})`,
    asc: "ASC NULLS FIRST",
    desc: "DESC NULLS LAST",
    limit: "text",
  },
  // The JSON value of an empty cell is `null`, and an empty cell stays empty.
  conversions: { jsonText: (sql) => cast(sql, "text"), toJson: (sql) => `(CASE WHEN ${sql} IS NOT NULL THEN to_json(${sql}) END)`, ofJson: (sql) => `(${sql} ->> '$')`, cast },
  lock: "",
  writes: FRAME,
  definitions: FRAME,
  native: DUCKDB_NATIVE,
  faultOf: (error) => (error instanceof Error ? FAULTS.find(([start]) => error.message.startsWith(start))?.[1] : undefined),
};
