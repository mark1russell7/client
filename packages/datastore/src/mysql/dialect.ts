/**
 * The dialects of MySQL and MariaDB for the SQL layer. The two products have one record of the shared parts, and each one has a
 * record of its differences.
 */

import { literal, quotedName, type SqlDialect, type SqlFault, type SqlFrame, type SqlKind } from "../sql/dialect.js";
import { MARIADB_TEXTS, MYSQL_TEXTS } from "../sql/native/mysql.js";
import { define, read } from "../sql/program.js";

/** The faults of the numbers of the errors of MySQL and MariaDB. */
const FAULTS: ReadonlyMap<unknown, SqlFault> = new Map<unknown, SqlFault>([
  [1451, "link"],
  [1452, "link"],
  [1062, "unique"],
  // A time-out of a lock, a deadlock, and a row that a different transaction changed (MariaDB).
  [1205, "retry"],
  [1213, "retry"],
  [1020, "retry"],
  // A number out of the range of its column, a bad character, a text that is too long, and three faults of a JSON text.
  [1264, "value"],
  [1366, "value"],
  [1406, "value"],
  [3140, "value"],
  [3157, "value"],
  [4025, "value"],
  [1690, "range"],
]);

/** The parts that MySQL and MariaDB do not share. */
interface Product extends Pick<SqlDialect, "features" | "native"> {
  readonly system: "mysql" | "mariadb";
  /** The collation of each text: the order of the code points, where each space counts. */
  readonly collation: string;
  /** The definition of a JSON column. */
  readonly json: string;
  /** The SQL of the name of the type of a column in `information_schema.columns`. */
  readonly typeName: string;
  /** The part of a unique index for a long text. */
  readonly longPart: (sql: string) => string;
}

/** The lock of the definitions of a database. MySQL ends a transaction at each definition, so the lock is of the session. */
const LOCK = "SHA2(CONCAT('datastore:', DATABASE()), 224)";
const UNLOCK = [read(`SELECT RELEASE_LOCK(${LOCK}) AS done`)];
const DEFINITIONS: SqlFrame = { begin: [read(`SELECT GET_LOCK(${LOCK}, 60) AS locked`)], end: UNLOCK, fail: UNLOCK };

const WRITES: SqlFrame = { begin: [define("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ"), define("START TRANSACTION")], end: [define("COMMIT")], fail: [define("ROLLBACK")] };

/** This function gives a cell as a JSON value. A yes-no value is `1` or `0` in its column. */
function toJson(sql: string, from: SqlKind): string {
  if (from === "yes-no") return `IF(${sql}, 'true', 'false')`;
  return from === "number" ? `CAST(${sql} AS CHAR)` : `JSON_QUOTE(${sql})`;
}

/** This function gives a text as a cell of a kind. A yes-no value of JSON is the text `true` or `false`. */
function cast(sql: string, to: SqlKind): string {
  if (to === "yes-no") return `(${sql} = 'true')`;
  return to === "number" ? `CAST(${sql} AS DOUBLE)` : `CAST(${sql} AS CHAR)`;
}

/** This function gives the dialect of a product. */
function dialectOf({ system, collation, json, typeName, longPart, ...texts }: Product): SqlDialect {
  const quote = "`";
  const text = (name: string): string => `CAST(${name} AS CHAR)`;
  return {
    system,
    quote,
    mark: () => "?",
    types: {
      // An index of a text needs a length, so an id has at most 255 characters.
      "id": { definition: "VARCHAR(255)", name: "varchar" },
      "text": { definition: "LONGTEXT", name: "longtext" },
      "number": { definition: "DOUBLE", name: "double" },
      "yes-no": { definition: "TINYINT", name: "tinyint" },
      "json": { definition: json, name: "json" },
    },
    idDefinition: "VARCHAR(255) NOT NULL PRIMARY KEY",
    place: { column: "_seq", definition: "BIGINT NOT NULL AUTO_INCREMENT UNIQUE" },
    tableOptions: ` ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE ${collation}`,
    // Each definition commits, so a new table takes its indexes and its keys with it.
    wholeTables: true,
    // A name has at most 64 characters, and a change of a type adds `:new` to a name.
    nameBytes: 60,
    parameters: 1000,
    references: { form: "constraint", suffix: "", checkedAt: "write" },
    uniquePart: (sql, kind) => (kind === "text" || kind === "json" ? longPart(sql) : sql),
    upsert: "row-first",
    retype: "new-column",
    dropIndex: (table, index) => `DROP INDEX ${quotedName({ quote }, index)} ON ${table}`,
    dropKey: "FOREIGN KEY",
    rollsBack: false,
    state: [
      `SELECT 'column' AS kind, ${text("table_name")} AS owner, ${text("column_name")} AS name, ${text(typeName)} AS type FROM information_schema.columns WHERE table_schema = DATABASE()`,
      `SELECT DISTINCT 'index', ${text("table_name")}, ${text("index_name")}, '' FROM information_schema.statistics WHERE table_schema = DATABASE()`,
      `SELECT 'key', ${text("table_name")}, ${text("constraint_name")}, '' FROM information_schema.table_constraints WHERE table_schema = DATABASE() AND constraint_type = 'FOREIGN KEY'`,
    ].join(" UNION ALL "),
    objects: [],
    triggers: () => [],
    expressions: {
      yes: "TRUE",
      no: "FALSE",
      same: (left, right) => `(${left} <=> ${right})`,
      typed: (mark, kind) => (kind === "text" ? `(CAST(${mark} AS CHAR CHARACTER SET utf8mb4) COLLATE ${collation})` : `CAST(${mark} AS ${kind === "number" ? "DOUBLE" : "SIGNED"})`),
      real: (sql) => `CAST(${sql} AS DOUBLE)`,
      // The store stops an arithmetic that leaves the range, and a division by zero gives no value.
      finite: (sql) => `(${sql} + 0)`,
      divisor: (sql) => sql,
      concat: (parts) => `CONCAT(${parts.join(", ")})`,
      asc: "ASC",
      desc: "DESC",
      // A prepared statement of MySQL refuses a double as a limit, and some drivers send each number as a double.
      limit: "text",
    },
    conversions: { jsonText: (sql) => `CAST(${sql} AS CHAR)`, toJson, ofJson: (sql) => `IF(JSON_TYPE(${sql}) = 'NULL', NULL, JSON_UNQUOTE(${sql}))`, cast },
    lock: " FOR UPDATE",
    writes: WRITES,
    definitions: DEFINITIONS,
    ...texts,
    faultOf: (error) => FAULTS.get((error as { errno?: unknown } | null)?.errno),
  };
}

/** The dialect of MySQL 8.0.17 or later. */
export const MYSQL_DIALECT: SqlDialect = dialectOf({
  system: "mysql",
  collation: "utf8mb4_0900_bin",
  json: "JSON",
  typeName: "data_type",
  // MySQL has no unique index of a full long text, so the index has its hash.
  longPart: (sql) => `(SHA2(${sql}, 256))`,
  ...MYSQL_TEXTS,
});

/** The words that mark a JSON column of MariaDB, because its type is `LONGTEXT`. */
const JSON_COMMENT = literal("json");

/** The dialect of MariaDB 10.5.2 or later. */
export const MARIADB_DIALECT: SqlDialect = dialectOf({
  system: "mariadb",
  collation: "utf8mb4_nopad_bin",
  json: `JSON COMMENT ${JSON_COMMENT}`,
  typeName: `IF(column_comment = ${JSON_COMMENT}, ${JSON_COMMENT}, data_type)`,
  longPart: (sql) => sql,
  ...MARIADB_TEXTS,
});
