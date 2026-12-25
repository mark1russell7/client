/**
 * Three more dialects for the tests of the SQL layer, and a pool of one connection for them. SQLite is the engine, but each record
 * differs from the dialect of SQLite in the quotes, the marks, the types, the short names, the place of a row, the frames
 * and the way to change a type. The layer has no line for them.
 *
 * - `late`: the engine checks a foreign key at the commit, as Postgres does.
 * - `early`: the engine checks a foreign key at each write, and the rows of a batch come first, as in MySQL.
 * - `core`: the engine has no foreign key and no unique index, so the core holds the links and the unique values, as in DuckDB.
 */

import { openDatabase } from "@mark1russell7/sqlite";
import type { Catalog } from "../src/catalog/records.js";
import type { StoreAdapter } from "../src/contract/adapter.js";
import type { CapabilityList } from "../src/contract/capabilities.js";
import { contractLine, define, openSqlAdapter, serverDriver, sqlCapabilities, type SqlCell, type SqlConnection, type SqlDialect, type SqlFault, type SqlFrame, type SqlKind, type SqlRecord } from "../src/sql/index.js";

type Database = ReturnType<typeof openDatabase>;

const FAULTS: ReadonlyMap<unknown, SqlFault> = new Map([[787, "link"], [2067, "unique"]]);
const FRAME: SqlFrame = { begin: [define("BEGIN IMMEDIATE")], end: [define("COMMIT")], fail: [define("ROLLBACK")] };
const same = (sql: string): string => sql;

/** The ways to check the foreign keys. */
export type SecondKeys = "late" | "early" | "core";

/** This function gives the dialect of a way to check the foreign keys. */
export const secondDialect = (keys: SecondKeys): SqlDialect => ({
  system: `other_sql.${keys}`,
  quote: "`",
  mark: (index) => `?${index}`,
  types: {
    "id": { definition: "ID_TEXT", name: "id_text" },
    "text": { definition: "LONG_TEXT", name: "long_text" },
    "number": { definition: "DOUBLE", name: "double" },
    "yes-no": { definition: "TINY_INTEGER", name: "tiny_integer" },
    "json": { definition: "JSON_TEXT", name: "json_text" },
  },
  idDefinition: "ID_TEXT NOT NULL UNIQUE",
  place: { column: "_seq", definition: "INTEGER PRIMARY KEY" },
  tableOptions: "",
  nameBytes: 59,
  parameters: 3,
  references: { form: keys === "core" ? "none" : "constraint", suffix: keys === "late" ? " DEFERRABLE INITIALLY DEFERRED" : "", checkedAt: keys === "early" ? "write" : "commit" },
  uniquePart: same,
  upsert: keys === "early" ? "row-first" : "conflict",
  retype: "new-column",
  dropIndex: (_table, index) => `DROP INDEX \`${index}\``,
  dropKey: "CONSTRAINT",
  rollsBack: true,
  state:
    "SELECT 'column' AS kind, s.name AS owner, c.name AS name, c.type AS type FROM sqlite_schema AS s JOIN pragma_table_info(s.name) AS c WHERE s.type = 'table' " +
    "UNION ALL SELECT type, tbl_name, name, '' FROM sqlite_schema WHERE type = 'index' UNION ALL SELECT 'key', owner, name, '' FROM temp.keys",
  objects: [],
  triggers: () => [],
  expressions: {
    yes: "TRUE",
    no: "FALSE",
    same: (left, right) => `(${left} IS NOT DISTINCT FROM ${right})`,
    typed: (mark, kind) => `CAST(${mark} AS ${kind === "text" ? "TEXT" : kind === "number" ? "REAL" : "INTEGER"})`,
    real: (sql) => `CAST(${sql} AS REAL)`,
    finite: (sql) => `(NULLIF(NULLIF(${sql}, 9e999), -9e999) + 0)`,
    divisor: (sql) => `NULLIF(${sql}, 0)`,
    concat: (parts) => `(${parts.join(" || ")})`,
    asc: "ASC NULLS FIRST",
    desc: "DESC NULLS LAST",
    limit: "text",
  },
  conversions: {
    jsonText: (sql) => `CAST(${sql} AS TEXT)`,
    toJson: (sql, from: SqlKind) => (from === "yes-no" ? `CASE WHEN ${sql} THEN 'true' ELSE 'false' END` : `json_quote(${sql})`),
    ofJson: (sql) => `json_extract(${sql}, '$')`,
    cast: (sql, to) => `CAST(${sql} AS ${to === "number" ? "REAL" : to === "yes-no" ? "INTEGER" : "TEXT"})`,
  },
  lock: "",
  writes: FRAME,
  definitions: FRAME,
  faultOf: (error) => FAULTS.get((error as { errcode?: unknown } | null)?.errcode),
});

/** One statement that the pool did. */
export interface DoneStatement {
  readonly text: string;
  readonly parameters: readonly SqlCell[];
}

/** A pool of one connection. A second user waits for the release. */
export interface OnePool {
  readonly db: Database;
  /** Each statement in its order. */
  readonly done: DoneStatement[];
  readonly connect: () => Promise<SqlConnection>;
}

/** The statements of a foreign key with a name. SQLite has a key only in the text of its table. */
const ADD_KEY = /^ALTER TABLE `([^`]+)` ADD CONSTRAINT `([^`]+)` (FOREIGN KEY .+)$/;
const DROP_KEY = /^ALTER TABLE `([^`]+)` DROP CONSTRAINT `([^`]+)`$/;

/** This function changes the text of a table, because SQLite has no statement for a key. */
function editTable(db: Database, table: string, edit: (sql: string) => string): void {
  const { sql } = db.prepare("SELECT sql FROM sqlite_schema WHERE type = 'table' AND name = ?").get(table) as { sql: string };
  db.exec("PRAGMA writable_schema = ON");
  db.prepare("UPDATE sqlite_schema SET sql = ? WHERE type = 'table' AND name = ?").run(edit(sql), table);
  db.exec("PRAGMA writable_schema = RESET");
}

/** This function does a definition. A new key looks at the rows, as each store with a server does. */
function defineOn(db: Database, text: string): void {
  const [, to = "", added = "", key = ""] = ADD_KEY.exec(text) ?? [];
  const [, from = "", dropped = ""] = DROP_KEY.exec(text) ?? [];
  if (added !== "") {
    editTable(db, to, (sql) => `${sql.slice(0, -1)}, CONSTRAINT \`${added}\` ${key})`);
    db.prepare("INSERT INTO temp.keys (owner, name) VALUES (?, ?)").run(to, added);
    if (db.prepare(`PRAGMA foreign_key_check(\`${to}\`)`).all().length > 0) throw Object.assign(new Error("a row breaks the new key"), { errcode: 787 });
  } else if (dropped !== "") {
    editTable(db, from, (sql) => sql.replace(new RegExp(`, CONSTRAINT .${dropped}. FOREIGN KEY \\(.+?\\) REFERENCES .+?\\(.+?\\) ON DELETE (?:NO ACTION|CASCADE|SET NULL)(?: DEFERRABLE INITIALLY DEFERRED)?`), ""));
    db.prepare("DELETE FROM temp.keys WHERE name = ?").run(dropped);
  } else db.exec(text);
}

/** This function makes a pool of one connection to a new database in memory. */
export function onePool(): OnePool {
  const db = openDatabase(":memory:");
  // Some versions of Node.js have the defensive mode on, and it refuses a change of the text of a table.
  (db as { enableDefensive?: (isOn: boolean) => void }).enableDefensive?.(false);
  db.exec("CREATE TEMP TABLE keys (owner TEXT, name TEXT)");
  const done: DoneStatement[] = [];
  let free: Promise<void> = Promise.resolve();
  return {
    db,
    done,
    connect: async () => {
      const before = free;
      let release = (): void => undefined;
      free = new Promise((resolve) => (release = resolve));
      await before;
      return {
        run: async ({ kind, text, parameters }) => {
          done.push({ text, parameters });
          // The engine has a different word for a row that is there already.
          const sql = text.replace(/ ON DUPLICATE KEY UPDATE .*$/, " ON CONFLICT DO NOTHING");
          if (kind === "define") {
            defineOn(db, sql);
            return { rows: [], changes: 0 };
          }
          const statement = db.prepare(sql);
          if (kind === "read") return { rows: statement.all(...parameters) as SqlRecord[], changes: 0 };
          return { rows: [], changes: Number(statement.run(...parameters).changes) };
        },
        release,
      };
    },
  };
}

const WORDS = {
  product: "The other store",
  values: "The core checks each value.",
  container: "The adapter makes a table.",
  type: "The adapter fills a second column.",
  feed: contractLine("store", "The adapter tells each commit of its process."),
};

/** The capability list of an adapter of the dialects with a foreign key. */
export const SECOND_CAPABILITIES: CapabilityList = sqlCapabilities({ ...WORDS, keys: "The engine checks it." });

/** The capability list of an adapter of the dialect with no foreign key. */
const CORE_CAPABILITIES: CapabilityList = sqlCapabilities(WORDS);

/** This function makes an adapter of a dialect of this file. */
export function secondAdapter(catalog: Catalog, keys: SecondKeys, pool: OnePool = onePool(), isOwner = true): Promise<StoreAdapter> {
  const dialect = secondDialect(keys);
  return openSqlAdapter({ dialect, catalog, capabilities: keys === "core" ? CORE_CAPABILITIES : SECOND_CAPABILITIES, driver: { ...serverDriver(dialect, pool.connect), close: async () => void (isOwner && pool.db.close()) } });
}
