/**
 * The entry `@procedures/datastore/sqlite`: an adapter that keeps the tables of a catalog in one SQLite file, through
 * `@mark1russell7/sqlite`. It operates in Node.js only.
 *
 * - Each table is a STRICT table with typed columns. A live `ref` column is a foreign key with the delete rule of its
 *   link. A link from one to one and a join table have a unique index.
 * - The store does the queries: `compileSqlite` of `@mark1russell7/coeval/query` writes the SQL text.
 * - A change of the catalog adds the new tables and columns. A change of a foreign key or of a type copies the table to a
 *   new table in one transaction. A rename writes no table, because the tables have stored names only.
 * - The feed tells each changed row, also the rows that a delete rule changes.
 */

import { compileSqlite, readSqliteRows, type QueryField } from "@mark1russell7/coeval/query";
import { canonicalHash } from "@mark1russell7/rigor-generators";
import { openDatabase, transaction, type OpenOptions } from "@mark1russell7/sqlite";
import * as filters from "@procedures/client/query";
import { StorageListeners } from "@procedures/collections";
import type { Catalog } from "../catalog/records.js";
import type { DatastoreRow, StoreAdapter, StoreChange, StoreCollection, StorePlan, StoreWrite } from "../contract/adapter.js";
import type { CapabilityLine, CapabilityList } from "../contract/capabilities.js";
import { DatastoreRefusal } from "../contract/refusal.js";
import { decodeRow, encodeRow, ID_COLUMN, literal, META_TABLE, quoted, REST_COLUMN, sqlTables, type SqlTable } from "./tables.js";

export { decodeRow, encodeRow, ID_COLUMN, META_TABLE, REST_COLUMN, sqlTables, type SqlColumn, type SqlIndex, type SqlTable } from "./tables.js";

/** This function makes a line that a contract test shows. */
const line = (level: CapabilityLine["level"], how: string): CapabilityLine => ({ level, how, evidence: "contract" });

/** The reason of a step that the query document does not have. */
const NO_STEP = "The query document has no such step.";

/** The words of a read that SQLite does. */
const COMPILED = "compileSqlite of coeval writes the SQL text, and SQLite does the query.";

/** The words of a compare or a sort in SQLite, with the two parts that differ from the core. */
const COMPARED = `${COMPILED} It compares texts by their code points, and the core compares UTF-16 units. Rows with equal values of the order have no fixed order.`;

/** The words of a total in SQLite, with the part that differs from the core. */
const TOTALLED = `${COMPILED} It adds fractions with compensation, so the last digits of a sum or a mean can differ from the core.`;

/** The capability list of the SQLite adapter. */
export const SQLITE_CAPABILITIES: CapabilityList = {
  "filter": line("store", COMPARED),
  "totals": line("store", TOTALLED),
  "link": line("store", COMPILED),
  "full-join": line("none", NO_STEP),
  "sets": line("none", NO_STEP),
  "path": line("none", NO_STEP),
  "nested": line("none", NO_STEP),
  "search": line("none", NO_STEP),
  "commit": line("store", "One transaction of SQLite does the writes of a batch."),
  "version": line("store", "The version is a hash of the row, and the transaction tests it before the writes."),
  "values": line("core", "The core reads the types of the catalog before the write. The STRICT tables refuse a value of a wrong kind."),
  "unique": line("store", "A unique index holds a link from one to one and each pair of a join table."),
  "keys": line("store", "A foreign key with the delete rule of the link. SQLite checks it at the commit."),
  "feed": line("store", "Temporary triggers note each changed row, and the adapter tells each commit to its listeners."),
  "kept": line("none", "No program keeps the result of a view."),
  "index": line("none", "The datastore has no call that indexes a column. The adapter indexes each ref column."),
  "explain": line("none", "The datastore does not give its plan."),
};

/** The options of `sqliteAdapter`. */
export interface SqliteAdapterOptions {
  /** The catalog of the store. The adapter makes or changes the tables of the file for it when it opens. */
  readonly catalog: Catalog;
  /** The path of the file. The default is `:memory:`, a database with no file. */
  readonly path?: string;
  /**
   * The options of `openDatabase`. The datastore gives a CLIENT span to each operation of the adapter. The option `trace` also gives
   * a span to each statement, and such a span names the stored tables. Thus give it only where a signal can hold them.
   */
  readonly open?: OpenOptions;
}

/** The temporary table where the triggers note each changed row. */
const FEED_TABLE = "_datastore_feed";

/** The extended codes of SQLite for a broken foreign key and for a broken unique index. */
const FOREIGN_KEY_CODE = 787;
const UNIQUE_CODE = 2067;

/** The connection of the adapter: the part of `DatabaseSync` that it uses. */
type Connection = ReturnType<typeof openDatabase>;

/** This function gives the names of the columns of a table. */
const columnsOf = (db: Connection, table: string): string[] => (db.prepare("SELECT name FROM pragma_table_info(?)").all(table) as { name: string }[]).map(({ name }) => name);

/** One note of a trigger. */
interface FeedNote {
  readonly collection: string;
  readonly id: string;
  readonly kind: "set" | "delete";
}

/** This function gives the error of a broken rule of SQLite as a refusal, or the error itself. */
function refusalOf(error: unknown): unknown {
  const code = (error as { errcode?: unknown } | null)?.errcode;
  if (code === FOREIGN_KEY_CODE) return new DatastoreRefusal("BAD_ROWS", "A row breaks a rule of the catalog: a link points to a missing row, or a delete leaves a link to a missing row");
  if (code === UNIQUE_CODE) return new DatastoreRefusal("BAD_ROWS", "A row breaks a rule of the catalog: a value of a unique link or pair is in the table two times");
  return error;
}

/** The tables of the file and the work that makes the file follow a catalog. */
class SqliteTables {
  tables: ReadonlyMap<string, SqlTable> = new Map();
  private readonly db: Connection;
  private readonly statements = new Map<string, ReturnType<Connection["prepare"]>>();

  constructor(db: Connection) {
    this.db = db;
    db.exec(`CREATE TABLE IF NOT EXISTS ${quoted(META_TABLE)} (stored TEXT PRIMARY KEY NOT NULL, ddl TEXT NOT NULL, columns TEXT NOT NULL) STRICT`);
    db.exec(`CREATE TEMP TABLE IF NOT EXISTS ${quoted(FEED_TABLE)} (seq INTEGER PRIMARY KEY, collection TEXT NOT NULL, id TEXT NOT NULL, kind TEXT NOT NULL)`);
  }

  /** This function gives a prepared statement. A text keeps its statement. */
  statement(sql: string): ReturnType<Connection["prepare"]> {
    const known = this.statements.get(sql);
    if (known !== undefined) return known;
    const made = this.db.prepare(sql);
    this.statements.set(sql, made);
    return made;
  }

  /**
   * This function makes the file follow a catalog. It makes each new table, adds each new column at the end, and copies a
   * table with a different column to a new table. A second call with the same catalog changes nothing.
   */
  follow(catalog: Catalog): void {
    const { db } = this;
    const next = sqlTables(catalog);
    const known = new Map(
      (db.prepare(`SELECT stored, ddl, columns FROM ${quoted(META_TABLE)}`).all() as { stored: string; ddl: string; columns: string }[]).map(({ stored, ddl, columns }) => [stored, { ddl, columns: JSON.parse(columns) as string[] }]),
    );
    const existing = new Set((db.prepare("SELECT name FROM sqlite_schema WHERE type = 'table'").all() as { name: string }[]).map(({ name }) => name));
    const make: SqlTable[] = [];
    const grow: SqlTable[] = [];
    const rebuild: SqlTable[] = [];
    for (const table of next.values()) {
      const before = known.get(table.stored);
      const columns = table.columns.map(({ stored, definition }) => `${stored} ${definition}`);
      if (before === undefined) {
        if (existing.has(table.stored)) rebuild.push(table);
        else make.push(table);
      } else if (before.ddl !== table.create) {
        const isPrefix = before.columns.length <= columns.length && before.columns.every((column, index) => column === columns[index]);
        (isPrefix ? grow : rebuild).push(table);
      }
    }
    const indexes = [...next.values()].some((table) => !this.hasIndexes(table));
    if (make.length + grow.length + rebuild.length === 0 && !indexes) {
      this.useTables(next);
      return;
    }
    // A copy of a table needs the foreign keys off, and SQLite changes that setting only out of a transaction.
    const copies = rebuild.length > 0;
    if (copies) db.exec("PRAGMA foreign_keys = OFF");
    try {
      transaction(db, () => {
        for (const table of make) db.exec(table.create);
        // `addMissingColumns` of `@mark1russell7/sqlite` 0.9.0 refuses a name with a hyphen, and a stored name can have one.
        for (const table of grow) {
          const have = new Set(columnsOf(db, table.stored));
          for (const { stored, definition } of table.columns) if (!have.has(stored)) db.exec(`ALTER TABLE ${quoted(table.stored)} ADD COLUMN ${quoted(stored)} ${definition}`);
        }
        for (const table of rebuild) this.copy(table, existing.has(table.stored));
        for (const table of [...make, ...grow, ...rebuild]) this.remember(table);
        for (const table of next.values()) this.makeIndexes(table);
        if (copies && db.prepare("PRAGMA foreign_key_check").all().length > 0) throw new DatastoreRefusal("BAD_ROWS", "A row of the store breaks a foreign key of the new catalog");
      });
    } finally {
      if (copies) db.exec("PRAGMA foreign_keys = ON");
    }
    this.useTables(next);
  }

  /** This function copies the rows of a table to a new table with the columns of the catalog. */
  private copy(table: SqlTable, exists: boolean): void {
    const { db } = this;
    const temporary = `${table.stored}:new`;
    db.exec(`DROP TABLE IF EXISTS ${quoted(temporary)}`);
    db.exec(table.createAs(temporary));
    if (exists) {
      const have = new Set(columnsOf(db, table.stored));
      const common = [ID_COLUMN, REST_COLUMN, ...table.columns.map(({ stored }) => stored)].filter((name) => have.has(name)).map(quoted).join(", ");
      db.exec(`INSERT INTO ${quoted(temporary)} (${common}) SELECT ${common} FROM ${quoted(table.stored)}`);
      db.exec(`DROP TABLE ${quoted(table.stored)}`);
    }
    db.exec(`ALTER TABLE ${quoted(temporary)} RENAME TO ${quoted(table.stored)}`);
  }

  /** This function keeps the SQL text of a table in the table of the adapter. */
  private remember(table: SqlTable): void {
    const columns = JSON.stringify(table.columns.map(({ stored, definition }) => `${stored} ${definition}`));
    this.db.prepare(`INSERT INTO ${quoted(META_TABLE)} (stored, ddl, columns) VALUES (?, ?, ?) ON CONFLICT(stored) DO UPDATE SET ddl = excluded.ddl, columns = excluded.columns`).run(table.stored, table.create, columns);
  }

  /** This function gives the names of the indexes of the adapter on a table. */
  private indexNames(table: SqlTable): Set<string> {
    const rows = this.db.prepare("SELECT name FROM sqlite_schema WHERE type = 'index' AND tbl_name = ? AND (name LIKE 'ix:%' OR name LIKE 'ux:%')").all(table.stored) as { name: string }[];
    return new Set(rows.map(({ name }) => name));
  }

  /** This function tells if a table has exactly the indexes of the catalog. */
  private hasIndexes(table: SqlTable): boolean {
    const names = this.indexNames(table);
    return names.size === table.indexes.length && table.indexes.every(({ name }) => names.has(name));
  }

  /** This function makes the indexes of the catalog on a table, and drops the other indexes of the adapter. */
  private makeIndexes(table: SqlTable): void {
    const names = this.indexNames(table);
    const wanted = new Set(table.indexes.map(({ name }) => name));
    for (const name of names) if (!wanted.has(name)) this.db.exec(`DROP INDEX ${quoted(name)}`);
    for (const { name, sql } of table.indexes) if (!names.has(name)) this.db.exec(sql);
  }

  /** This function uses the tables of a catalog, with the triggers of the feed on each one. */
  private useTables(next: ReadonlyMap<string, SqlTable>): void {
    for (const { stored } of next.values()) {
      for (const [event, row, kind] of [["INSERT", "NEW", "set"], ["UPDATE", "NEW", "set"], ["DELETE", "OLD", "delete"]] as const) {
        const name = quoted(`feed:${event.toLowerCase()}:${stored}`);
        this.db.exec(
          `CREATE TEMP TRIGGER IF NOT EXISTS ${name} AFTER ${event} ON main.${quoted(stored)} BEGIN INSERT INTO ${quoted(FEED_TABLE)} (collection, id, kind) VALUES (${literal(stored)}, ${row}.${quoted(ID_COLUMN)}, '${kind}'); END`,
        );
      }
    }
    this.db.exec(`DELETE FROM ${quoted(FEED_TABLE)}`);
    this.tables = next;
  }

  /** This function gives the notes of the triggers since the last call, and removes them. */
  notes(): FeedNote[] {
    const rows = this.statement(`SELECT collection, id, kind FROM ${quoted(FEED_TABLE)} ORDER BY seq`).all() as unknown as FeedNote[];
    if (rows.length > 0) this.statement(`DELETE FROM ${quoted(FEED_TABLE)}`).run();
    return rows;
  }
}

/** This function gives the SQL of a full set of a row: a new row, or each cell of the row before it. */
function upsertOf(table: SqlTable): string {
  const names = [ID_COLUMN, REST_COLUMN, ...table.columns.map(({ stored }) => stored)].map(quoted);
  const sets = names.slice(1).map((name) => `${name} = excluded.${name}`);
  return `INSERT INTO ${quoted(table.stored)} (${names.join(", ")}) VALUES (${names.map(() => "?").join(", ")}) ON CONFLICT(${quoted(ID_COLUMN)}) DO UPDATE SET ${sets.join(", ")}`;
}

/** This function makes an adapter of a SQLite file with the tables of a catalog. */
export function sqliteAdapter({ catalog, path = ":memory:", open = {} }: SqliteAdapterOptions): StoreAdapter {
  const db = openDatabase(path, open);
  const listeners = new StorageListeners<readonly StoreChange[]>();
  let tables: SqliteTables;
  try {
    tables = new SqliteTables(db);
    tables.follow(catalog);
  } catch (error) {
    db.close();
    throw error;
  }
  let isClosed = false;
  const versionOf = (row: DatastoreRow): string => canonicalHash(row);

  /** This function gives the row of an id, or nothing. A table that the catalog does not have is empty. */
  const rowOf = (stored: string, id: string): DatastoreRow | undefined => {
    const table = tables.tables.get(stored);
    if (table === undefined) return undefined;
    const found = tables.statement(`SELECT * FROM ${quoted(stored)} WHERE ${quoted(ID_COLUMN)} = ?`).get(id) as Record<string, unknown> | undefined;
    return found === undefined ? undefined : decodeRow(table, found);
  };

  /** This function gives each row of a table in the order of their first write. */
  const rowsOf = (stored: string): DatastoreRow[] => {
    const table = tables.tables.get(stored);
    if (table === undefined) return [];
    return (tables.statement(`SELECT * FROM ${quoted(stored)} ORDER BY rowid`).all() as Record<string, unknown>[]).map((found) => decodeRow(table, found));
  };

  const collection = (stored: string): StoreCollection => ({
    get: async (id) => rowOf(stored, id),
    getAll: async () => rowsOf(stored),
    getBatch: async (ids) => new Map(ids.flatMap((id) => {
      const found = rowOf(stored, id);
      return found === undefined ? [] : [[id, found] as const];
    })),
    getEntries: async () => rowsOf(stored).map((one): [string, DatastoreRow] => [one.id, one]),
    getIds: async () => (tables.tables.has(stored) ? (tables.statement(`SELECT ${quoted(ID_COLUMN)} AS id FROM ${quoted(stored)} ORDER BY rowid`).all() as { id: string }[]).map(({ id }) => id) : []),
    find: async (predicate) => rowsOf(stored).filter(predicate),
    has: async (id) => rowOf(stored, id) !== undefined,
    size: async () => (tables.tables.has(stored) ? Number((tables.statement(`SELECT count(*) AS n FROM ${quoted(stored)}`).get() as { n: number }).n) : 0),
  });

  /** This function gives the changes of one write from the notes of the triggers. The changes of a delete rule come after the write. */
  const changesOf = (write: StoreWrite, changed: boolean, notes: readonly FeedNote[], tag: { origin?: string }): StoreChange[] => {
    const { collection: own } = write;
    const isOwn = (note: FeedNote): boolean => note.collection === own && (write.type === "clear" ? note.kind === "delete" : note.id === write.id);
    const result: StoreChange[] = [];
    if (changed && write.type === "set") result.push({ type: "set", collection: own, id: write.id, value: rowOf(own, write.id)!, ...tag });
    if (changed && write.type === "delete") result.push({ type: "delete", collection: own, id: write.id, ...tag });
    if (changed && write.type === "clear") result.push({ type: "clear", collection: own, ...tag });
    const others = new Map<string, FeedNote>();
    for (const note of notes) if (!isOwn(note)) others.set(JSON.stringify([note.collection, note.id]), note);
    for (const { collection: name, id, kind } of others.values()) {
      const value = kind === "set" ? rowOf(name, id) : undefined;
      result.push(value === undefined ? { type: "delete", collection: name, id, ...tag } : { type: "set", collection: name, id, value, ...tag });
    }
    return result;
  };

  /** This function does a batch in one transaction, and gives the result of each write with the changes. */
  const writeNow = (batch: readonly StoreWrite[], origin: string | undefined): { done: boolean[]; changes: StoreChange[] } =>
    transaction(db, () => {
      const conflicts: filters.VersionConflict[] = [];
      for (const write of batch) {
        if (write.type === "clear" || write.expectedVersion === undefined) continue;
        const found = rowOf(write.collection, write.id);
        conflicts.push(...filters.versionConflicts([[write.id, write.expectedVersion]], () => (found === undefined ? { found: false } : { found: true, value: found }), versionOf));
      }
      if (conflicts.length > 0) throw new filters.VersionConflictError(conflicts);
      tables.notes();
      const tag = origin === undefined ? {} : { origin };
      const done: boolean[] = [];
      const changes: StoreChange[] = [];
      for (const write of batch) {
        const table = tables.tables.get(write.collection);
        if (table === undefined) throw new DatastoreRefusal("NO_TABLE", `The store has no table ${write.collection}`);
        const result =
          write.type === "set"
            ? tables.statement(upsertOf(table)).run(...encodeRow(table, write.row))
            : write.type === "delete"
              ? tables.statement(`DELETE FROM ${quoted(table.stored)} WHERE ${quoted(ID_COLUMN)} = ?`).run(write.id)
              : tables.statement(`DELETE FROM ${quoted(table.stored)}`).run();
        const changed = write.type === "set" || Number(result.changes) > 0;
        done.push(changed);
        changes.push(...changesOf(write, changed, tables.notes(), tag));
      }
      return { done, changes };
    });

  /** This function gives the rows of a query from SQLite. It stops at one row more than `maxRows`, so the core sees that there are more. */
  const run = async ({ query, tables: plan, maxRows }: StorePlan) => {
    const fields = new Map(Object.entries(plan).map(([name, { columns }]) => [name, Object.entries(columns).map(([field, { type, table }]): QueryField => ({ name: field, type, ...(table === undefined ? {} : { table }) }))]));
    const names = new Map(Object.entries(plan).map(([name, { collection: stored, columns }]) => [name, { table: stored, id: ID_COLUMN, fields: Object.fromEntries(Object.entries(columns).map(([field, { stored: column }]) => [field, column])) }]));
    const compiled = compileSqlite(query, fields, names, filters);
    if (!compiled.ok) throw new Error(`The query has no SQL text: ${compiled.problems.map(({ problem }) => problem).join(". ")}`);
    const statement = tables.statement(compiled.sql.text);
    statement.setReturnArrays(true);
    const rows = (maxRows === undefined ? statement.all(...compiled.sql.parameters) : Array.from(statement.iterate(...compiled.sql.parameters).take(maxRows + 1))) as unknown as unknown[][];
    return readSqliteRows(compiled.sql.columns, rows);
  };

  return {
    system: "sqlite",
    capabilities: SQLITE_CAPABILITIES,
    versionOf,
    collection,
    write: async (batch, { origin } = {}) => {
      let result: { done: boolean[]; changes: StoreChange[] };
      try {
        result = writeNow(batch, origin);
      } catch (error) {
        throw refusalOf(error);
      }
      if (result.changes.length > 0) listeners.emit(result.changes);
      return result.done;
    },
    run,
    reshape: async ({ after }) => {
      try {
        tables.follow(after);
      } catch (error) {
        throw refusalOf(error);
      }
    },
    observe: (listener) => listeners.add(listener),
    close: async () => {
      if (isClosed) return;
      isClosed = true;
      listeners.clear();
      db.close();
    },
  };
}
