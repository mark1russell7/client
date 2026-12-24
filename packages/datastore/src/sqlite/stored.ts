/**
 * The content of a SQLite file: the tables that the adapter made, and the tables and the views of a different program. It also reads
 * the catalog that a datastore wrote in the file.
 *
 * - The adapter keeps the name of each table that it makes in `META_TABLE`, and each feature in the table of the features. Each
 *   other table or view is foreign.
 * - SQLite compares the names of the tables with no case, so the check of a foreign name does it too.
 */

import { openDatabase, type OpenOptions } from "@mark1russell7/sqlite";
import { catalogOfRows } from "../catalog/algebra.js";
import type { Catalog } from "../catalog/records.js";
import type { CatalogRow, StoredCatalogRows } from "../catalog/self.js";
import { DatastoreRefusal, isDatastoreRefusal } from "../contract/refusal.js";
import { META_TABLE } from "../sql/definitions.js";
import { quotedName } from "../sql/dialect.js";
import { FEATURES_TABLE, readUnits } from "../sql/features/plan.js";
import { runNow, type SqlRecord } from "../sql/program.js";
import { decodeRow, sqlSchema, type SqlSchema } from "../sql/tables.js";
import { DATASTORE_ATTRIBUTES, datastoreTelemetry } from "../telemetry.js";
import { SQLITE_DIALECT } from "./dialect.js";
import { KEYS_TABLE } from "./keys.js";

/** The time in milliseconds that a call waits for a second process with the same file. */
export const BUSY_MS = 5_000;

/** The columns of the tables of the adapter for its own records. A table with one of these names and other columns is foreign. */
const OWN_COLUMNS: ReadonlyMap<string, string> = new Map([
  [META_TABLE, "stored,ddl,columns"],
  [KEYS_TABLE, "seq,container,key,value,ends"],
  [FEATURES_TABLE, "id,unit"],
]);

/** The part of a connection that reads. */
type Reads = Pick<ReturnType<typeof openDatabase>, "prepare">;

/** The names of the tables and the views of a file. */
export interface SqliteParts {
  /** The names of the tables and the features that the adapter made, with the tables of its own records. */
  readonly made: ReadonlySet<string>;
  /** The names of the other tables and views, in the order of the names. */
  readonly foreign: readonly string[];
}

/** This function reads the names of the tables and the views of a file. It writes nothing. */
export function sqliteParts(db: Reads): SqliteParts {
  const all = (text: string, ...values: string[]): SqlRecord[] => db.prepare(text).all(...values);
  const names = all("SELECT name FROM sqlite_schema WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite~_%' ESCAPE '~' ORDER BY name").map(({ name }) => String(name));
  const columnsOf = (table: string): string => all("SELECT name FROM pragma_table_info(?)", table).map(({ name }) => name).join();
  const made = new Set(names.filter((name) => OWN_COLUMNS.has(name) && columnsOf(name) === OWN_COLUMNS.get(name)));
  if (made.has(META_TABLE)) for (const { stored } of all(`SELECT stored FROM "${META_TABLE}"`)) made.add(String(stored));
  const run = ({ text }: { readonly text: string }) => ({ rows: all(text), changes: 0 });
  for (const { feature, clauses } of runNow(readUnits(SQLITE_DIALECT, new Map([...made].map((name) => [name, true]))), run)) for (const { stored } of [feature, ...clauses]) made.add(stored);
  return { made, foreign: names.filter((name) => !made.has(name)) };
}

/**
 * This function refuses a file that has a foreign table or view with the name of a table that the adapter makes.
 *
 * @throws DatastoreRefusal with the code `FOREIGN_TABLE`
 */
export function refuseForeign(db: Reads, { tables }: SqlSchema): void {
  const foreign = new Set(sqliteParts(db).foreign.map((name) => name.toLowerCase()));
  const taken = [...OWN_COLUMNS.keys(), ...tables.keys()].find((name) => foreign.has(name.toLowerCase()));
  if (taken !== undefined) throw new DatastoreRefusal("FOREIGN_TABLE", `The file has a table or a view "${taken}" of a different program, and the adapter makes a table with this name. Use a different stored name or a different file`);
}

/** The options of `readSqliteCatalog`. */
export interface ReadSqliteCatalogOptions {
  /** The path of the file. */
  readonly path: string;
  /** The id of the workspace of the catalog. The file does not hold it. */
  readonly workspace: string;
  readonly open?: Pick<OpenOptions, "busyTimeoutMs" | "trace">;
}

/** What a SQLite file holds. */
export interface StoredSqliteCatalog {
  /** The catalog that a datastore wrote in the file. A file with no record of a catalog has none. */
  readonly catalog: Catalog | undefined;
  /** The names of the tables and the views that the adapter did not make. */
  readonly foreign: readonly string[];
}

/**
 * This function reads the catalog that a datastore wrote in a SQLite file, and the names of the foreign tables. It opens the file for
 * reads only, and it writes nothing. A file of an older version has fewer tables of the catalog, and the function reads the tables
 * that are there. It gives the operation `stored-catalog` in the telemetry.
 *
 * @throws DatastoreRefusal with the code `BAD_CATALOG` when the records in the file break a rule of a catalog
 */
export function readSqliteCatalog({ path, workspace, open }: ReadSqliteCatalogOptions): Promise<StoredSqliteCatalog> {
  return datastoreTelemetry(SQLITE_DIALECT.system, isDatastoreRefusal).operation(
    "stored-catalog",
    async () => {
      const db = openDatabase(path, { busyTimeoutMs: BUSY_MS, ...open, readOnly: true, wal: false });
      try {
        // One read transaction gives one state of the file to each statement.
        db.exec("BEGIN");
        const { made, foreign } = sqliteParts(db);
        const rows: Record<string, CatalogRow[]> = {};
        for (const table of sqlSchema(SQLITE_DIALECT, { workspace, tables: [], columns: [], links: [] }).tables.values()) {
          if (!made.has(table.stored)) continue;
          const found = db.prepare(`SELECT * FROM ${quotedName(SQLITE_DIALECT, table.stored)} ORDER BY rowid`).all() as SqlRecord[];
          rows[table.stored] = found.map((row) => decodeRow(table, row)).map(({ id, values }) => ({ id, cells: values as CatalogRow["cells"] }));
        }
        if (Object.values(rows).every(({ length }) => length === 0)) return { catalog: undefined, foreign };
        const read = catalogOfRows(workspace, rows as StoredCatalogRows);
        if (read.tag === "err") throw new DatastoreRefusal("BAD_CATALOG", `The catalog in the file has a problem. ${read.error[0]!.message}`);
        return { catalog: read.value, foreign };
      } finally {
        db.close();
      }
    },
    ({ catalog }) => ({ outcome: "ok", spanAttributes: { [DATASTORE_ATTRIBUTES.tables]: catalog?.tables.length ?? 0 } }),
  );
}
