/**
 * Module (no side effects): the procedures of this package as data, for `createRegistry()`.
 *
 * Procedure Registration for SQLite
 *
 * The module has the database and logging procedures: sqlite.query, sqlite.execute,
 * sqlite.tables, sqlite.schema, sqlite.transaction, sqlite.migrate, sqlite.backup, logs.store
 * and logs.query. sqlite.startCheckpointWorker gives a worker of checkpoints as a handle, and
 * sqlite.checkpointWorker.* take it. Version 0.4.0 renamed the namespace db to sqlite, and 0.6.0 removed the old names.
 * This file is referenced by package.json's client.procedures field.
 *
 * The module also has the generated procedures of the functions of `@mark1russell7/sqlite`, for
 * example `sqlite.openDatabase`. They come from the types of the home: `node scripts/wraps.ts
 * generate` writes `src/manifest.ts`, so no generated procedure can drift from its function.
 */

import { definePackage, createProcedure, type AnyProcedure, type FsRootRules, type ProcedureModule, type PackageDefinition } from "@procedures/client";
import { exportsModule } from "@procedures/compiler";
import * as z from "zod";
import type { DatabaseSync } from "node:sqlite";
import {
  LOG_LEVELS,
  type DbQueryInput,
  type DbQueryOutput,
  type DbExecuteInput,
  type DbExecuteOutput,
  type LogsStoreInput,
  type LogsStoreOutput,
  type LogsQueryInput,
  type LogsQueryOutput,
  type LogEntry,
  type LogLevel,
} from "./types.js";
import { dbTables, dbSchema, dbTransaction, dbMigrate, dbBackup } from "./procedures/db/index.js";
import { checkpointWorkerProcedures } from "./procedures/db/checkpoint-worker.js";
import {
  countStatements,
  databasePath,
  rowsOf,
  runStatement,
  runStatements,
  toSqlParams,
  totalChanges,
  withDatabase,
  type OpenMode,
  type SqlParam,
} from "./procedures/db/shared.js";
import { loadSqlite, type Sqlite } from "./load.js";
import { manifest } from "./manifest.js";
import { manifest as tableSpecsManifest } from "./manifests/tables.js";
import { manifest as warningManifest } from "./manifests/warning.js";
import {
  DbTablesInputSchema,
  DbTablesOutputSchema,
  DbSchemaInputSchema,
  DbSchemaOutputSchema,
  DbTransactionInputSchema,
  DbTransactionOutputSchema,
  DbMigrateInputSchema,
  DbMigrateOutputSchema,
  DbBackupInputSchema,
  DbBackupOutputSchema,
  type DbTablesInput,
  type DbTablesOutput,
  type DbSchemaInput,
  type DbSchemaOutput,
  type DbTransactionInput,
  type DbTransactionOutput,
  type DbMigrateInput,
  type DbMigrateOutput,
  type DbBackupInput,
  type DbBackupOutput,
} from "./types.js";

// =============================================================================
// The rules under a root of the files (roadmap R33)
// =============================================================================

// Each procedure opens the file through the engine of @mark1russell7/sqlite. The procedures that run
// the SQL of a caller (sqlite.query, sqlite.execute, sqlite.transaction and sqlite.migrate) keep that
// SQL on its file with confineToFile. So the paths of the input are all the paths that a call reaches.
// The default database (the CLI log database in the home folder) is outside a root, so under a root
// a call must give dbPath.

/** A procedure of one database file. `:memory:` is a database in memory, not a path. */
const DATABASE_IN_A_ROOT: FsRootRules = { paths: ["dbPath"], required: ["dbPath"], values: [":memory:"] };

/** `sqlite.migrate`: the database file and the folder of the migrations. */
const MIGRATE_IN_A_ROOT: FsRootRules = { paths: ["dbPath", "folder"], required: ["dbPath"], values: [":memory:"] };

/** `sqlite.backup`: the database file and the new file. The copy of a database in memory has no use. */
const BACKUP_IN_A_ROOT: FsRootRules = { paths: ["dbPath", "to"], required: ["dbPath"] };

// =============================================================================
// Schemas
// =============================================================================

// Real schemas (roadmap 2.1): the input is validated before the handler, and the MCP tool list
// and the help of mark describe each field. The annotation `z.ZodType<T>` checks each schema against its type.

// The description is the same on each computer: it does not show the home folder of this one
const dbPathField = z
  .string()
  .optional()
  .describe("The SQLite database file (default: the CLI log database, ~/logs/cli/cli.db). A query does not make a missing file, and a write makes it.");
const paramsField = z
  .array(z.unknown())
  .optional()
  .describe("The values of the ? placeholders of the SQL, in order");
const logLevel = z.enum(LOG_LEVELS as [LogLevel, ...LogLevel[]], { error: (issue) => `Invalid log level: ${JSON.stringify(issue.input)}` });
/** A non-negative integer: it goes into the SQL text, so the schema is strict. */
const nonNegativeInteger = (field: string) =>
  z
    .number({ error: (issue) => `Invalid ${field}: expected a non-negative integer, got ${JSON.stringify(issue.input)}` })
    .int({ error: `Invalid ${field}: expected a non-negative integer` })
    .min(0, { error: `Invalid ${field}: expected a non-negative integer` });

const dbQueryInputSchema: z.ZodType<DbQueryInput> = z.object({
    sql: z.string().describe("The SQL query (SELECT)"),
    params: paramsField,
    dbPath: dbPathField,
  });
const dbQueryOutputSchema: z.ZodType<DbQueryOutput> = z.looseObject({
    columns: z.array(z.string()).describe("The column names"),
    rows: z.array(z.record(z.string(), z.unknown())).describe("The rows, one object for each row"),
  });
const dbExecuteInputSchema: z.ZodType<DbExecuteInput> = z.object({
    sql: z.string().describe("The SQL statement or script (INSERT, UPDATE, DELETE, CREATE TABLE, ...)"),
    params: paramsField,
    dbPath: dbPathField,
  });
const dbExecuteOutputSchema: z.ZodType<DbExecuteOutput> = z.looseObject({ changes: z.number().describe("The number of rows that the statements changed") });
const logsStoreInputSchema: z.ZodType<LogsStoreInput> = z.object({
    level: logLevel.describe("The level: trace, debug, info, warn or error"),
    message: z.string().describe("The log message"),
    sessionId: z.string().optional().describe("The session that the entry belongs to (to group entries)"),
    command: z.string().optional().describe("The command that made the entry"),
    context: z.string().optional().describe("More context, for example a package name"),
    data: z.record(z.string(), z.unknown()).optional().describe("Structured data of the entry"),
    errorStack: z.string().optional().describe("The stack trace of an error"),
    dbPath: dbPathField,
  });
const logsStoreOutputSchema: z.ZodType<LogsStoreOutput> = z.looseObject({ id: z.number().describe("The id of the new log row") });
const logsQueryInputSchema: z.ZodType<LogsQueryInput> = z.object({
    sessionId: z.string().optional().describe("Only the entries of this session"),
    command: z.string().optional().describe("Only the entries of this command"),
    level: z.union([logLevel, z.array(logLevel)]).optional().describe("Only the entries of this level, or of these levels"),
    limit: nonNegativeInteger("limit").optional().describe("The most entries to give"),
    offset: nonNegativeInteger("offset").optional().describe("The number of entries to skip (for pages)"),
    orderBy: z.enum(["asc", "desc"]).optional().describe("The order by time: desc (the default, newest first) or asc"),
    dbPath: dbPathField,
  });
const logsQueryOutputSchema: z.ZodType<LogsQueryOutput> = z.looseObject({
    logs: z
      .array(
        z.looseObject({
          id: z.number().describe("The id of the log row"),
          timestamp: z.string().describe("The time of the entry (SQLite datetime text, UTC)"),
          level: logLevel.describe("The level of the entry"),
          message: z.string().describe("The log message"),
          data: z.record(z.string(), z.unknown()).nullable().describe("The structured data of the entry, or null"),
          sessionId: z.string().nullable().describe("The session of the entry, or null"),
          command: z.string().nullable().describe("The command that made the entry, or null"),
          context: z.string().nullable().describe("More context, or null"),
          errorStack: z.string().nullable().describe("The stack trace of an error, or null"),
        })
      )
      .describe("The entries that match the filters, in the order of orderBy"),
    total: z.number().optional().describe("The number of entries that match the filters, without limit and offset"),
  });

// =============================================================================
// Log Table Migrations
// =============================================================================

/** The SQL of the logs table: the version 1 of the log migrations. The file format is the format of earlier versions. */
const LOG_TABLE_SQL = `
      CREATE TABLE IF NOT EXISTS logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        timestamp TEXT NOT NULL DEFAULT (datetime('now')),
        level TEXT NOT NULL CHECK (level IN ('trace', 'debug', 'info', 'warn', 'error')),
        message TEXT NOT NULL,
        data TEXT,
        session_id TEXT,
        command TEXT,
        context TEXT,
        error_stack TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX IF NOT EXISTS idx_logs_session ON logs(session_id);
      CREATE INDEX IF NOT EXISTS idx_logs_level ON logs(level);
      CREATE INDEX IF NOT EXISTS idx_logs_timestamp ON logs(timestamp);
      CREATE INDEX IF NOT EXISTS idx_logs_command ON logs(command);
    `;

/**
 * This function makes the logs table when the file does not have it, in the transaction of the caller. The table
 * `_migrations` records the version 1, as in earlier versions of this package, so a file of an earlier version
 * opens with its logs.
 */
function ensureLogsTable(db: DatabaseSync): void {
  db.exec(
    "CREATE TABLE IF NOT EXISTS _migrations (version INTEGER PRIMARY KEY, description TEXT NOT NULL, applied_at TEXT NOT NULL DEFAULT (datetime('now')))",
  );
  if (rowsOf(db, "SELECT 1 FROM _migrations WHERE version = 1").length > 0) return;
  db.exec(LOG_TABLE_SQL);
  db.prepare("INSERT INTO _migrations (version, description) VALUES (?, ?)").run(1, "Create logs table");
}

/** True when the database has a table of the name. */
function tableExists(db: DatabaseSync, name: string): boolean {
  return rowsOf(db, "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?", [name]).length > 0;
}

/** `sqlite.query`: a missing file reads as an empty database, the connection only reads, and the guard is on. */
const QUERY_MODE: OpenMode = { procedure: "sqlite.query", missing: "empty", queryOnly: true, callerSql: true };
/** `sqlite.execute`: a missing file is made, and the guard is on. */
const EXECUTE_MODE: OpenMode = { procedure: "sqlite.execute", missing: "make", queryOnly: false, callerSql: true };
/** `logs.store`: a missing file is made. The procedure runs only its own SQL. */
const LOGS_STORE_MODE: OpenMode = { procedure: "logs.store", missing: "make", queryOnly: false, callerSql: false };
/** `logs.query`: the connection only reads. The procedure runs only its own SQL. */
const LOGS_QUERY_MODE: OpenMode = { procedure: "logs.query", missing: "empty", queryOnly: true, callerSql: false };

/**
 * This function runs the SQL text of `sqlite.execute`, and gives the number of rows that it changed.
 *
 * - One statement runs alone with its params. Thus a `VACUUM` or a pragma works.
 * - A script of several statements takes no params. It runs in one transaction: all its statements take effect, or none
 *   does.
 * - A script that starts with `BEGIN` (or another statement that controls a transaction) runs as written. It controls
 *   its own transactions. After an error, the procedure rolls back the open transaction.
 * - A text that leaves a transaction open fails, also one `BEGIN` alone. The procedure rolls the transaction back, so
 *   the file keeps none of its changes. Without this check, the close of the connection rolls it back with no error.
 */
function executeSql(sqlite: Sqlite, db: DatabaseSync, sql: string, params: readonly SqlParam[]): number {
  const label = "sqlite.execute";
  const changes = runExecuteSql(sqlite, db, sql, params, label);
  if (db.isTransaction) {
    db.exec("ROLLBACK");
    throw new Error(`${label}: the SQL left a transaction open, so the procedure rolled it back. End each transaction with COMMIT or ROLLBACK.`);
  }
  return changes;
}

/** This function runs the SQL text of `sqlite.execute` in the ways that `executeSql` tells. */
function runExecuteSql(sqlite: Sqlite, db: DatabaseSync, sql: string, params: readonly SqlParam[], label: string): number {
  const { count, firstControls } = countStatements(sqlite, db, sql);
  if (count === 0) throw new Error(`${label}: the SQL has no statement`);
  if (count === 1) {
    const before = totalChanges(db);
    runStatement(db.prepare(sql), params);
    return totalChanges(db) - before;
  }
  if (params.length > 0) {
    throw new Error(`${label}: the params bind to one statement, and the SQL has several. Send one statement for each call.`);
  }
  if (!firstControls) return sqlite.transaction(db, () => runStatements(sqlite, db, sql, [], label).changes);
  try {
    return runStatements(sqlite, db, sql, [], label, "allow").changes;
  } catch (error) {
    try {
      if (db.isTransaction) db.exec("ROLLBACK");
    } catch {
      // SQLite ended the transaction already
    }
    throw error;
  }
}

// =============================================================================
// sqlite.query Procedure
// =============================================================================

const sqliteQueryProcedure = createProcedure()
  .path(["sqlite", "query"])
  .input(dbQueryInputSchema)
  .output(dbQueryOutputSchema)
  .meta({
    description: "Execute a SQL SELECT query (read only: a statement that changes data fails)",
    // PRAGMA query_only refuses each statement that changes the database, so the procedure only
    // reads (CAP-1). Before, any statement ran, and the file kept its changes.
    effects: { reads: ["fs"], writes: [] },
    fsRoot: DATABASE_IN_A_ROOT,
  })
  .handler(async (input: DbQueryInput): Promise<DbQueryOutput> => {
    const params = toSqlParams(input.params, "sqlite.query");
    return withDatabase(databasePath(input.dbPath), QUERY_MODE, (db) => {
      // Only the first statement of the text runs
      const statement = db.prepare(input.sql);
      const columns = statement.columns().map((column) => column.name);
      return { columns, rows: statement.all(...params) as Record<string, unknown>[] };
    });
  })
  .build();

// =============================================================================
// sqlite.execute Procedure
// =============================================================================

const sqliteExecuteProcedure = createProcedure()
  .path(["sqlite", "execute"])
  .input(dbExecuteInputSchema)
  .output(dbExecuteOutputSchema)
  .meta({
    description: "Execute a SQL statement (INSERT, UPDATE, DELETE)",
    effects: { reads: ["fs"], writes: ["fs"] },
    fsRoot: DATABASE_IN_A_ROOT,
  })
  .handler(async (input: DbExecuteInput): Promise<DbExecuteOutput> => {
    const params = toSqlParams(input.params, "sqlite.execute");
    return withDatabase(databasePath(input.dbPath), EXECUTE_MODE, (db, sqlite) => ({ changes: executeSql(sqlite, db, input.sql, params) }));
  })
  .build();

// =============================================================================
// logs.store Procedure
// =============================================================================

const logsStoreProcedure = createProcedure()
  .path(["logs", "store"])
  .input(logsStoreInputSchema)
  .output(logsStoreOutputSchema)
  .meta({
    description: "Store a log entry in the database",
    // It adds a row, and the logs table when it is missing
    effects: { reads: ["fs"], writes: ["fs"], destructive: false },
    fsRoot: DATABASE_IN_A_ROOT,
  })
  .handler(async (input: LogsStoreInput): Promise<LogsStoreOutput> => {
    const dbPath = databasePath(input.dbPath);

    // Validate log level
    if (!LOG_LEVELS.includes(input.level)) {
      throw new Error(`Invalid log level: ${input.level}`);
    }

    return withDatabase(dbPath, LOGS_STORE_MODE, (db, sqlite) =>
      sqlite.transaction(db, () => {
        ensureLogsTable(db);
        const result = db
          .prepare(
            `INSERT INTO logs (level, message, data, session_id, command, context, error_stack)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
          )
          .run(
            input.level,
            input.message,
            input.data ? JSON.stringify(input.data) : null,
            input.sessionId ?? null,
            input.command ?? null,
            input.context ?? null,
            input.errorStack ?? null,
          );
        return { id: Number(result.lastInsertRowid) };
      }),
    );
  })
  .build();

// =============================================================================
// logs.query Procedure
// =============================================================================

/**
 * Validate a value as a non-negative integer before it is interpolated into
 * SQL. The input schema is a pass-through, so `limit`/`offset` can arrive as
 * arbitrary values; interpolating them directly is a SQL injection / syntax
 * hazard. Throws on anything that is not a finite, non-negative integer.
 */
function toNonNegativeInt(value: unknown, field: string): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    throw new Error(
      `Invalid ${field}: expected a non-negative integer, got ${JSON.stringify(value)}`
    );
  }
  return value;
}

const logsQueryProcedure = createProcedure()
  .path(["logs", "query"])
  .input(logsQueryInputSchema)
  .output(logsQueryOutputSchema)
  .meta({
    description: "Query log entries from the database",
    // A missing file or table gives no entries, and the query makes neither (CAP-3). Before, the
    // first query made the database file and its table.
    effects: { reads: ["fs"], writes: [] },
    fsRoot: DATABASE_IN_A_ROOT,
  })
  .handler(async (input: LogsQueryInput): Promise<LogsQueryOutput> => {
    return withDatabase(databasePath(input.dbPath), LOGS_QUERY_MODE, (db) => {
      if (!tableExists(db, "logs")) {
        return { logs: [] };
      }
      const conditions: string[] = [];
      const params: SqlParam[] = [];

      if (input.sessionId !== undefined) {
        conditions.push("session_id = ?");
        params.push(input.sessionId);
      }

      if (input.command !== undefined) {
        conditions.push("command = ?");
        params.push(input.command);
      }

      if (input.level !== undefined) {
        const levels = Array.isArray(input.level) ? input.level : [input.level];
        const placeholders = levels.map(() => "?").join(", ");
        conditions.push(`level IN (${placeholders})`);
        params.push(...levels);
      }

      const whereClause =
        conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
      const orderDir = input.orderBy === "asc" ? "ASC" : "DESC";
      let limitClause =
        input.limit !== undefined
          ? `LIMIT ${toNonNegativeInt(input.limit, "limit")}`
          : "";
      let offsetClause = "";
      if (input.offset !== undefined) {
        offsetClause = `OFFSET ${toNonNegativeInt(input.offset, "offset")}`;
        // SQLite's grammar only allows OFFSET as part of a LIMIT clause; an
        // OFFSET with no LIMIT is a syntax error. Use "LIMIT -1" (unbounded)
        // so an offset-only query remains valid.
        if (input.limit === undefined) {
          limitClause = "LIMIT -1";
        }
      }

      const sql = `
        SELECT id, timestamp, level, message, data, session_id, command, context, error_stack
        FROM logs
        ${whereClause}
        ORDER BY timestamp ${orderDir}
        ${limitClause}
        ${offsetClause}
      `;

      const rows = rowsOf<{
        id: number;
        timestamp: string;
        level: string;
        message: string;
        data: string | null;
        session_id: string | null;
        command: string | null;
        context: string | null;
        error_stack: string | null;
      }>(db, sql, params);

      const logs: LogEntry[] = rows.map((row) => ({
        id: Number(row.id),
        timestamp: row.timestamp,
        level: row.level as LogLevel,
        message: row.message,
        data: row.data ? (JSON.parse(row.data) as Record<string, unknown>) : null,
        sessionId: row.session_id,
        command: row.command,
        context: row.context,
        errorStack: row.error_stack,
      }));

      // Total number of rows matching the filters, ignoring LIMIT/OFFSET, so
      // callers can paginate. `params` holds only the WHERE-clause bindings.
      const counted = rowsOf<{ total: number }>(db, `SELECT COUNT(*) AS total FROM logs ${whereClause}`, params);
      const total = Number(counted[0]?.total ?? 0);

      return { logs, total };
    });
  })
  .build();

// =============================================================================
// sqlite.tables, sqlite.schema, sqlite.transaction, sqlite.migrate and sqlite.backup (roadmap R44)
// =============================================================================

const sqliteTablesProcedure = createProcedure()
  .path(["sqlite", "tables"])
  .input(DbTablesInputSchema)
  .output(DbTablesOutputSchema)
  .meta({
    description: "The tables and views of a database (read only: a missing file is an error)",
    effects: { reads: ["fs"], writes: [] },
    fsRoot: DATABASE_IN_A_ROOT,
    args: [],
    shorts: {},
    output: "json",
  })
  .handler(async (input: DbTablesInput): Promise<DbTablesOutput> => dbTables(input))
  .build();

const sqliteSchemaProcedure = createProcedure()
  .path(["sqlite", "schema"])
  .input(DbSchemaInputSchema)
  .output(DbSchemaOutputSchema)
  .meta({
    description: "The columns, indexes and foreign keys of a table (read only)",
    effects: { reads: ["fs"], writes: [] },
    fsRoot: DATABASE_IN_A_ROOT,
    args: ["table"],
    shorts: {},
    output: "json",
  })
  .handler(async (input: DbSchemaInput): Promise<DbSchemaOutput> => dbSchema(input))
  .build();

const sqliteTransactionProcedure = createProcedure()
  .path(["sqlite", "transaction"])
  .input(DbTransactionInputSchema)
  .output(DbTransactionOutputSchema)
  .meta({
    description: "Run statements in one transaction: they all take effect, or none does",
    // The statements of the caller can change or delete any row
    effects: { reads: ["fs"], writes: ["fs"] },
    fsRoot: DATABASE_IN_A_ROOT,
    args: [],
    shorts: {},
    output: "json",
  })
  .handler(async (input: DbTransactionInput): Promise<DbTransactionOutput> => dbTransaction(input))
  .build();

const sqliteMigrateProcedure = createProcedure()
  .path(["sqlite", "migrate"])
  .input(DbMigrateInputSchema)
  .output(DbMigrateOutputSchema)
  .meta({
    description: "Apply the numbered migrations (a folder or a list) that a database does not have, in one transaction",
    // A migration can drop a table: destructive. A second call applies nothing.
    effects: { reads: ["fs"], writes: ["fs"], idempotent: true },
    fsRoot: MIGRATE_IN_A_ROOT,
    args: [],
    shorts: {},
    output: "json",
  })
  .handler(async (input: DbMigrateInput): Promise<DbMigrateOutput> => dbMigrate(input))
  .build();

const sqliteBackupProcedure = createProcedure()
  .path(["sqlite", "backup"])
  .input(DbBackupInputSchema)
  .output(DbBackupOutputSchema)
  .meta({
    description: "Copy a database to a new file (it does not replace a file)",
    // It makes a new file, and never replaces one. A second call finds the file and fails.
    effects: { reads: ["fs"], writes: ["fs"], destructive: false, idempotent: false },
    fsRoot: BACKUP_IN_A_ROOT,
    args: ["to"],
    shorts: {},
    output: "json",
  })
  .handler(async (input: DbBackupInput): Promise<DbBackupOutput> => dbBackup(input))
  .build();

// =============================================================================
// The deprecated db.* aliases (one release)
// =============================================================================

/** The procedures of the `sqlite` namespace. Each one has a deprecated alias in `db`. */
const sqliteProcedures: readonly AnyProcedure[] = [
  sqliteQueryProcedure,
  sqliteExecuteProcedure,
  sqliteTablesProcedure,
  sqliteSchemaProcedure,
  sqliteTransactionProcedure,
  sqliteMigrateProcedure,
  sqliteBackupProcedure,
];

// =============================================================================
// Registration
// =============================================================================

/** The manifests of the generated procedures, one for each entry: the names, the schemas, the effects and each exemption with its reason. */
export { manifest as sqliteManifest, tableSpecsManifest as sqliteTableSpecsManifest, warningManifest as sqliteWarningManifest };

/**
 * The generated module of the functions of `@mark1russell7/sqlite`. The database of
 * `sqlite.openDatabase` is a handle in the scope of the caller, and the other procedures take the
 * handle. The first call loads the package, as the other procedures do.
 */
const sqliteHomeModule: ProcedureModule = exportsModule(manifest, loadSqlite, { name: "@procedures/sqlite" });

/** The generated module of the entry `/tables`. It loads no `node:sqlite`. The name `sqlite.tables` is the list of the tables of a file. */
const sqliteTableSpecsModule: ProcedureModule = exportsModule(tableSpecsManifest, () => import("@mark1russell7/sqlite/tables"), { name: "@procedures/sqlite" });

/** The generated module of the entry `/warning`. It loads no `node:sqlite`. */
const sqliteWarningModule: ProcedureModule = exportsModule(warningManifest, () => import("@mark1russell7/sqlite/warning"), { name: "@procedures/sqlite" });

/**
 * The generated procedures `sqlite.*`: one for each function of the home with JSON inputs and a JSON output. The test
 * of the experimental warning of Node.js is `sqlite.warning.isSqliteWarning`. The checks of tables as data are
 * `sqlite.tableSpecs.*`.
 */
export const sqliteHomeProcedures: readonly AnyProcedure[] = [...sqliteHomeModule.procedures, ...sqliteTableSpecsModule.procedures, ...sqliteWarningModule.procedures];

// The generated procedures use handles, so the package requires the module of handle.list and handle.close
const sqlitePackage: PackageDefinition = definePackage(
  "@procedures/sqlite",
  [...sqliteProcedures, ...checkpointWorkerProcedures, logsStoreProcedure, logsQueryProcedure, ...sqliteHomeProcedures],
  sqliteHomeModule.requires,
);

/**
 * The module of this package, for `createRegistry()`: its procedures as data. Importing this
 * file registers nothing. (`register.ts` registers the same procedures in the global registry.)
 */
export const sqliteModule: ProcedureModule = sqlitePackage.module;

export default sqliteModule;

/**
 * This function registers the procedures of @procedures/sqlite, and of the modules that it requires, in
 * a registry. The default is the global registry. Importing this file registers nothing: the
 * `./register` entry starts this function (ARCHITECTURE-PROPOSALS-2026-10, P9).
 */
export const registerSqliteProcedures: PackageDefinition["register"] = sqlitePackage.register;
