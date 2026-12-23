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
 * - One table has the keys of the containers of the shape `key`. Two processes can use one file at the same time.
 */

import { compileSqlite, readSqliteRows, type QueryField } from "@mark1russell7/coeval/query";
import { canonicalHash } from "@mark1russell7/rigor-generators";
import { openDatabase, transaction, type OpenOptions } from "@mark1russell7/sqlite";
import * as filters from "@procedures/client/query";
import { StorageListeners } from "@procedures/collections";
import type { Catalog } from "../catalog/records.js";
import type { DatastoreRow, StoreAdapter, StoreChange, StoreCollection, StorePlan, StoreWrite } from "../contract/adapter.js";
import type { CapabilityLine, CapabilityList } from "../contract/capabilities.js";
import { CORE_DEFINITIONS, NO_CALL, NO_FILE_LINES, ONE_NAMESPACE } from "../contract/definition-lines.js";
import { DatastoreRefusal } from "../contract/refusal.js";
import { keyFamily } from "../key/family.js";
import type { Clock } from "../key/memory.js";
import { sqliteKeys, type SqliteKeys } from "./keys.js";
import { refusalOf } from "./refusals.js";
import { decodeRow, encodeRow, ID_COLUMN, literal, META_TABLE, quoted, REST_COLUMN, sqlTables, type SqlTable } from "./tables.js";

export { KEYS_TABLE } from "./keys.js";
export { decodeRow, encodeRow, ID_COLUMN, META_TABLE, REST_COLUMN, sqlTables, type SqlColumn, type SqlIndex, type SqlTable } from "./tables.js";

/** This function makes a line that a contract test shows. */
const line = (level: CapabilityLine["level"], how: string): CapabilityLine => ({ level, how, evidence: "contract" });

/** The reason of a step that the query document does not have. */
const NO_STEP = "The query document has no such step.";

/** The words of a read that SQLite does. */
const COMPILED = "compileSqlite of coeval writes the SQL text, and SQLite does the query.";

/** The capability list of the SQLite adapter. */
export const SQLITE_CAPABILITIES: CapabilityList = {
  "filter": line("store", COMPILED),
  "totals": line("store", COMPILED),
  "link": line("store", COMPILED),
  "full-join": line("none", NO_STEP),
  "sets": line("none", NO_STEP),
  "path": line("none", NO_STEP),
  "nested": line("none", NO_STEP),
  "search": line("none", NO_STEP),
  "commit": line("store", "One transaction of SQLite does the writes of a batch."),
  "version": line("store", "The version is a hash of the row, and the transaction tests it before the writes."),
  "values": line("core", "The core reads the types of the catalog before the write. The STRICT tables refuse a value of a wrong kind."),
  "unique": line("store", "A unique index holds each key, each link from one to one and each pair of a join table."),
  "keys": line("store", "A foreign key with the delete rule of the link. SQLite checks it at the commit."),
  "feed": line("store", "Temporary triggers note each changed row, and the adapter tells each commit to its listeners."),
  "kept": line("none", "No program keeps the result of a view."),
  "index": line("none", "The datastore has no call that indexes a column. The adapter indexes each ref column."),
  "explain": line("none", "The datastore does not give its plan."),
  "one-record": line("store", "One statement of SQLite writes a row."),
  "one-container": line("store", "One transaction of SQLite does the writes of a batch."),
  "define-container": line("store", "The adapter makes a STRICT table in one transaction."),
  "define-field": line("store", "The adapter adds a column to the table."),
  "define-type": line("core", "The core reads the rows, and refuses a type that does not accept a cell. The adapter makes the table again with the new type."),
  "define-key": line("store", "The adapter makes a unique index. SQLite refuses it when two rows have one value."),
  "define-link": line("store", "The adapter makes a foreign key with the delete rule of the link."),
  ...CORE_DEFINITIONS,
  ...NO_CALL,
  "key-value": line("store", "One table has the keys of all containers, with the JSON text and the end time of each value."),
  "key-scan": line("store", "The index of the keys gives them in their order."),
  "key-expiry": line("store", "Each read compares the end time of a key with the clock, and each write removes the old keys."),
  "key-swap": line("store", "One transaction tests the version and writes. A second process waits for its end."),
  "key-count": line("store", "A write has the version of the number that it read, and it starts again after a different write."),
  "key-feed": line("store", "The adapter reads the new rows after each write, and looks for the writes of other processes at an interval. The end of a time has no change."),
  ...NO_FILE_LINES,
  ...ONE_NAMESPACE,
};

/** The options of `sqliteAdapter`. */
export interface SqliteAdapterOptions {
  /** The catalog of the store. The adapter makes or changes the tables of the file for it when it opens. */
  readonly catalog: Catalog;
  /** The path of the file. The default is `:memory:`, a database with no file. */
  readonly path?: string;
  /**
   * The options of `openDatabase`. The default of `busyTimeoutMs` is 5000 here, so two processes can use one file. The datastore gives a CLIENT span to each operation of the adapter. The option `trace` also gives
   * a span to each statement, and such a span names the stored tables. Thus give it only where a signal can hold them.
   */
  readonly open?: OpenOptions;
  /** The clock of the time limits of the keys, in milliseconds. The default is `Date.now`. A test gives its own clock. */
  readonly now?: Clock;
}

/** The time in milliseconds that a call waits for a second process with the same file. */
const BUSY_MS = 5_000;

/** The temporary table where the triggers note each changed row. */
const FEED_TABLE = "_datastore_feed";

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
    const next = sqlTables(catalog);
    if (!this.workOf(next).isDone) this.make(next);
    this.useTables(next);
  }

  /** This function gives the work that makes the file follow the tables of a catalog. */
  private workOf(next: ReadonlyMap<string, SqlTable>): { readonly make: SqlTable[]; readonly grow: SqlTable[]; readonly rebuild: SqlTable[]; readonly existing: ReadonlySet<string>; readonly isDone: boolean } {
    const { db } = this;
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
    return { make, grow, rebuild, existing, isDone: make.length + grow.length + rebuild.length === 0 && [...next.values()].every((table) => this.hasIndexes(table)) };
  }

  /** This function does the work in one transaction. It reads the tables again there, because a second process can change them before the lock. */
  private make(next: ReadonlyMap<string, SqlTable>): void {
    const { db } = this;
    // A copy of a table needs the foreign keys off, and SQLite changes that setting only out of a transaction.
    db.exec("PRAGMA foreign_keys = OFF");
    try {
      transaction(db, () => {
        const { make, grow, rebuild, existing } = this.workOf(next);
        for (const table of make) db.exec(table.create);
        // `addMissingColumns` of `@mark1russell7/sqlite` 0.9.0 refuses a name with a hyphen, and a stored name can have one.
        for (const table of grow) {
          const have = new Set(columnsOf(db, table.stored));
          for (const { stored, definition } of table.columns) if (!have.has(stored)) db.exec(`ALTER TABLE ${quoted(table.stored)} ADD COLUMN ${quoted(stored)} ${definition}`);
        }
        for (const table of rebuild) this.copy(table, existing.has(table.stored));
        for (const table of [...make, ...grow, ...rebuild]) this.remember(table);
        for (const table of next.values()) this.makeIndexes(table);
        if (rebuild.length > 0 && db.prepare("PRAGMA foreign_key_check").all().length > 0) throw new DatastoreRefusal("BAD_ROWS", "A row of the store breaks a foreign key of the new catalog");
      });
    } finally {
      db.exec("PRAGMA foreign_keys = ON");
    }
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
export function sqliteAdapter({ catalog, path = ":memory:", open = {}, now = Date.now }: SqliteAdapterOptions): StoreAdapter {
  const db = openDatabase(path, { busyTimeoutMs: BUSY_MS, ...open });
  const listeners = new StorageListeners<readonly StoreChange[]>();
  let tables: SqliteTables;
  let keys: SqliteKeys;
  try {
    tables = new SqliteTables(db);
    tables.follow(catalog);
    keys = sqliteKeys(db, { now });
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

  /** This function gives the rows of a query from SQLite. */
  const run = async ({ query, tables: plan }: StorePlan) => {
    const fields = new Map(Object.entries(plan).map(([name, { columns }]) => [name, Object.entries(columns).map(([field, { type, table }]): QueryField => ({ name: field, type, ...(table === undefined ? {} : { table }) }))]));
    const names = new Map(Object.entries(plan).map(([name, { collection: stored, columns }]) => [name, { table: stored, id: ID_COLUMN, fields: Object.fromEntries(Object.entries(columns).map(([field, { stored: column }]) => [field, column])) }]));
    const compiled = compileSqlite(query, fields, names, filters);
    if (!compiled.ok) throw new Error(`The query has no SQL text: ${compiled.problems.map(({ problem }) => problem).join(". ")}`);
    const statement = tables.statement(compiled.sql.text);
    statement.setReturnArrays(true);
    const rows = statement.all(...compiled.sql.parameters) as unknown as unknown[][];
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
    keySpace: ({ id }) => keyFamily(keys.records(id)),
    close: async () => {
      if (isClosed) return;
      isClosed = true;
      keys.close();
      listeners.clear();
      db.close();
    },
  };
}
