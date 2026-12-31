/**
 * The generated procedures of `@mark1russell7/sqlite`. `sqlite.openDatabase` opens a
 * database as a handle in the scope of the caller, and the other procedures take the handle. The
 * tests use temporary folders.
 */

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRegistry, HandleScope, invokePath, outputValue, type ProcedureRegistry } from "@procedures/client";
import { confineToRoot, rootDecisionOf } from "@procedures/fs/module";
import { compareRows, tableKey, tableProblems, tableSql, tableText, type TableSpecs } from "@mark1russell7/sqlite/tables";
import { isSqliteWarning } from "@mark1russell7/sqlite/warning";
import { listRecoveries, openCheckedEventLog, openDatabase, sqliteFault } from "@mark1russell7/sqlite";
import { sqliteHomeProcedures, sqliteManifest, sqliteModule, sqliteTableSpecsManifest, sqliteWarningManifest } from "./module.js";

let base: string;
let file: string;

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), "sqlite-home-"));
  file = join(base, "a.db");
  const db = openDatabase(file, { wal: false });
  db.exec("CREATE TABLE t (x INTEGER)");
  db.close();
});

afterEach(() => {
  rmSync(base, { recursive: true, force: true });
});

async function call<T>(registry: ProcedureRegistry, handles: HandleScope, key: string, input: unknown): Promise<T> {
  return outputValue(await invokePath<T>(key.split("."), input, { registry, handles }));
}

describe("the generated procedures of @mark1russell7/sqlite", () => {
  it("give one procedure for each function of the manifest, and each is confined under a root", () => {
    expect(sqliteHomeProcedures.map((procedure) => procedure.path.join("."))).toEqual([...sqliteManifest.procedures, ...sqliteTableSpecsManifest.procedures, ...sqliteWarningManifest.procedures].map((procedure) => procedure.path.join(".")));
    // The name of databaseFacts can leave its folder, the option folder of listRecoveries and of quarantine can name any folder, and the SQL text of
    // ensureProjection can attach any file. Thus a root refuses the four procedures
    const decisions = sqliteHomeProcedures.filter(({ path }) => path.length === 2).map((procedure) => [procedure.path[1], rootDecisionOf(procedure).kind]);
    expect(decisions.filter(([, kind]) => kind !== "confined")).toEqual([["databaseFacts", "refused"], ["ensureProjection", "refused"], ["listRecoveries", "refused"], ["quarantine", "refused"]]);
    const open = sqliteManifest.procedures.find((procedure) => procedure.name === "openDatabase")!;
    expect(open.output).toMatchObject({ "x-procedures-handle": "node:sqlite#DatabaseSync" });
    expect(open.effects).toMatchObject({ reads: ["fs"], writes: ["fs", "handles"] });
  });

  it("tell the experimental warning of node:sqlite from each other warning, for a text and for an error", async () => {
    const registry = createRegistry(sqliteModule);
    const scope = new HandleScope();
    const text = "SQLite is an experimental feature and might change at any time";
    const cases: [input: { warning: unknown; rest?: unknown[] }, value: boolean][] = [
      [{ warning: text, rest: ["ExperimentalWarning"] }, isSqliteWarning(text, "ExperimentalWarning")],
      [{ warning: text, rest: [{ type: "ExperimentalWarning" }] }, true],
      [{ warning: { name: "ExperimentalWarning", message: text } }, true],
      [{ warning: text, rest: ["DeprecationWarning"] }, isSqliteWarning(text, "DeprecationWarning")],
      [{ warning: "secret-warning", rest: ["ExperimentalWarning"] }, false],
    ];
    for (const [input, value] of cases) expect(await call(registry, scope, "sqlite.warning.isSqliteWarning", input), JSON.stringify(input)).toBe(value);
    expect(cases.map(([, value]) => value)).toEqual([true, true, true, false, false]);
    expect(sqliteWarningManifest.procedures.map(({ effects }) => effects)).toEqual([{ reads: [], writes: [] }]);
    expect(sqliteWarningManifest.exempt.map(({ name }) => name)).toEqual(["quietSqliteWarning"]);
  });

  it("check the rows of tables as data, and give the SQL of tables that hold the same rows", async () => {
    const registry = createRegistry(sqliteModule);
    const scope = new HandleScope();
    const specs: TableSpecs = {
      person: { key: ["id"], required: { id: "text", role: ["owner", "guest"] } },
      note: { key: ["person", "order"], required: { person: "text", order: "order", text: "text" }, references: { person: { table: "person", field: "id" } } },
    };
    const rows = { person: [{ id: "b", role: "owner" }, { id: "a", role: "guest" }], note: [{ person: "a", order: 1, text: "one" }] };
    const [note, person] = [specs["note"]!, specs["person"]!];
    const [first, second] = [rows.person[0]!, rows.person[1]!];
    expect(await call(registry, scope, "sqlite.tableSpecs.specProblems", { specs })).toEqual([]);
    expect(await call(registry, scope, "sqlite.tableSpecs.tableProblems", { specs, rows })).toEqual([]);
    const bad = { ...rows, note: [{ person: "nobody", order: 1, text: "one" }] };
    expect(tableProblems(specs, bad)).toHaveLength(1);
    expect(await call(registry, scope, "sqlite.tableSpecs.tableProblems", { specs, rows: bad })).toEqual(tableProblems(specs, bad));
    expect(await call(registry, scope, "sqlite.tableSpecs.tableKey", { spec: note, row: rows.note[0] })).toBe(tableKey(note, rows.note[0]!));
    expect(await call(registry, scope, "sqlite.tableSpecs.compareRows", { spec: person, a: first, b: second })).toBe(compareRows(person, first, second));
    expect(compareRows(person, first, second)).toBeGreaterThan(0);
    const text = await call(registry, scope, "sqlite.tableSpecs.tableText", { spec: person, rows: rows.person });
    expect(text).toBe(tableText(person, rows.person));
    const sql = await call(registry, scope, "sqlite.tableSpecs.tableSql", { specs });
    expect(sql).toBe(tableSql(specs));
    const db = openDatabase(":memory:");
    db.exec(sql as string);
    db.exec("INSERT INTO person (id, role) VALUES ('a', 'guest')");
    expect(() => db.exec("INSERT INTO person (id, role) VALUES ('c', 'nobody')")).toThrow(/CHECK/);
    db.close();
    for (const { effects, name } of sqliteTableSpecsManifest.procedures) expect(effects, name).toEqual({ reads: [], writes: [] });
  });

  it("moves a file into quarantine, with the time of the folder as an ISO 8601 text", async () => {
    const registry = createRegistry(sqliteModule);
    const scope = new HandleScope();
    const quarantine = sqliteManifest.procedures.find((procedure) => procedure.name === "quarantine")!;
    expect(quarantine.effects).toEqual({ reads: ["fs"], writes: ["fs"], destructive: true, idempotent: false });
    expect(sqliteManifest.$defs["QuarantineOptions"]).toMatchObject({ properties: { now: { type: "string", format: "date-time", "x-procedures-codec": "date" } } });
    // An offset gives the instant in UTC: the folder name has 10:00:00 UTC
    const moved = await call<{ folder: string; database?: string; files: string[] }>(registry, scope, "sqlite.quarantine", {
      path: file,
      options: { now: "2026-12-21T11:00:00.000+01:00" },
    });
    expect(moved.folder).toBe(`${file}.broken-20261221T100000Z`);
    expect(moved.database).toBe(join(moved.folder, "a.db"));
    expect(existsSync(file)).toBe(false);
    expect(existsSync(moved.database!)).toBe(true);
    // The path has no file now, so a second call fails
    await expect(call(registry, scope, "sqlite.quarantine", { path: file, options: { now: "2026-12-21T10:00:00Z" } })).rejects.toThrow();
    // A text that is not a date and time fails the check of the input
    await expect(call(registry, scope, "sqlite.quarantine", { path: file, options: { now: "yesterday" } })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("open a database as a handle, and the other procedures take the handle", async () => {
    const registry = createRegistry(sqliteModule);
    const scope = new HandleScope();
    const db = await call<{ handle: string }>(registry, scope, "sqlite.openDatabase", { path: file, options: { wal: false } });
    expect(await call(registry, scope, "sqlite.tableColumns", { db, table: "t" })).toEqual(["x"]);
    expect(await call(registry, scope, "sqlite.addMissingColumns", { db, table: "t", columns: { y: "TEXT" } })).toEqual(["y"]);
    expect(await call(registry, scope, "sqlite.tableColumns", { db, table: "t" })).toEqual(["x", "y"]);
    expect(await call(registry, scope, "sqlite.checkIntegrity", { db })).toEqual({ ok: true, problems: [] });
    expect(await call(registry, scope, "sqlite.userVersion", { db })).toBe(0);
    const copy = join(base, "copy.db");
    expect(await call(registry, scope, "sqlite.snapshot", { db, path: copy })).toMatchObject({ bytes: expect.any(Number) });
    expect(existsSync(copy)).toBe(true);
    expect(await call(registry, scope, "handle.list", {})).toMatchObject({ count: 1, handles: [{ handle: db.handle, kind: "node:sqlite#DatabaseSync" }] });
    expect(await call(registry, scope, "sqlite.clearDatabase", { db })).toEqual(["t"]);
    // The end of the scope closes the database
    expect(await scope.end()).toEqual({ closed: 1, failed: [] });
  });

  it("tell the fault and the action of an error that comes as a record", async () => {
    const registry = createRegistry(sqliteModule);
    const scope = new HandleScope();
    const db = openDatabase(file, { wal: false });
    let thrown: unknown;
    try {
      db.exec("SELECT x FROM missing");
    } catch (error) {
      thrown = error;
    } finally {
      db.close();
    }
    const { name, message, code, errcode } = thrown as Error & { code: string; errcode: number };
    const { error: _error, ...fault } = sqliteFault(thrown)!;
    const record = { name, message, code, errcode };
    // The output has the error of SQLite as the same record, with no stack
    expect(await call(registry, scope, "sqlite.sqliteFault", { error: record })).toEqual({ ...fault, error: record });
    // The error of SQLite can be the cause of the error of the caller
    expect(await call(registry, scope, "sqlite.sqliteFault", { error: { name: "Error", message: "the write failed", cause: record } })).toEqual({ ...fault, error: record });
    expect(await call(registry, scope, "sqlite.sqliteFault", { error: { name: "Error", message: "no database" } })).toBeNull();
  });

  it("list the recoveries of a broken log, with the error of a cause as a record", async () => {
    const registry = createRegistry(sqliteModule);
    const scope = new HandleScope();
    const log = join(base, "log.db");
    writeFileSync(log, "this file is not a database, and it is longer than the header of SQLite. ".repeat(20));
    const opened = openCheckedEventLog(log, (value) => value as { id: string; type: string; at: string });
    opened.log.close();
    expect(opened.kind).toBe("recovered");
    const [entry, ...more] = listRecoveries(log);
    expect(more).toEqual([]);
    const listed = await call<{ kind: string; id: string; cause: unknown }[]>(registry, scope, "sqlite.listRecoveries", { path: log });
    expect(listed.map(({ kind, id }) => ({ kind, id }))).toEqual([{ kind: "recovered", id: entry!.id }]);
    expect(JSON.stringify(listed)).not.toContain("\"stack\"");
    if (entry?.kind !== "recovered") throw new Error("The home gives no recovery");
    if (entry.cause.kind === "fault") expect(listed[0]!.cause).toMatchObject({ kind: "fault", fault: { error: { name: "Error", message: entry.cause.fault.error.message } } });
    expect(await call(registry, scope, "sqlite.listRecoveries", { path: file })).toEqual([]);
  });

  it("make a projection from an SQL text, and make it again only for a new version", async () => {
    const registry = createRegistry(sqliteModule);
    const scope = new HandleScope();
    const db = await call<{ handle: string }>(registry, scope, "sqlite.openDatabase", { path: join(base, "projection.db"), options: { wal: false } });
    const project = (version: number, column: string) => call(registry, scope, "sqlite.ensureProjection", { db, schema: `CREATE TABLE p (${column} TEXT)`, options: { version } });
    expect(await project(1, "a")).toMatchObject({ rebuilt: true });
    expect(await project(1, "b")).toEqual({ rebuilt: false, from: 1 });
    expect(await call(registry, scope, "sqlite.tableColumns", { db, table: "p" })).toEqual(["a"]);
    expect(await project(2, "b")).toEqual({ rebuilt: true, from: 1 });
    expect(await call(registry, scope, "sqlite.tableColumns", { db, table: "p" })).toEqual(["b"]);
    // The option check is a function of the database. The procedure does not take it, so it cannot pass with no word
    await expect(call(registry, scope, "sqlite.ensureProjection", { db, schema: "", options: { version: 2, check: true } })).rejects.toThrow(/check/);
    await scope.end();
  });

  it("have each hand-written procedure that the list of the unwrapped functions names", () => {
    const { homes } = JSON.parse(readFileSync(new URL("../wraps.unwrapped.json", import.meta.url), "utf8")) as { homes: Record<string, Record<string, { kind?: string; procedure?: string }>> };
    const named = Object.values(homes).flatMap((entries) => Object.values(entries).flatMap(({ procedure }) => procedure ?? []));
    expect(named.sort()).toEqual(["sqlite.migrate", "sqlite.startCheckpointWorker", "sqlite.transaction"]);
    const generated = new Set(sqliteHomeProcedures.map((procedure) => procedure.path.join(".")));
    const written = sqliteModule.procedures.map((procedure) => procedure.path.join(".")).filter((path) => !generated.has(path));
    for (const path of named) expect(written).toContain(path);
  });

  it("set and tell the checkpoints of a handle", async () => {
    const registry = createRegistry(sqliteModule);
    const scope = new HandleScope();
    const db = await call<{ handle: string }>(registry, scope, "sqlite.openDatabase", { path: file });
    expect(await call(registry, scope, "sqlite.hasNoopCheckpoint", { db })).toEqual(expect.any(Boolean));
    await call(registry, scope, "sqlite.setAutocheckpoint", { db, pages: 0 });
    await call(registry, scope, "sqlite.addMissingColumns", { db, table: "t", columns: { z: "TEXT" } });
    // The full checkpoint copies each page of the log
    expect(await call(registry, scope, "sqlite.checkpoint", { db, mode: "TRUNCATE" })).toMatchObject({ busy: false });
    await scope.end();
  });

  it("tell the operation and the table of a statement, with no database", async () => {
    const registry = createRegistry(sqliteModule);
    const facts = await call(registry, new HandleScope(), "sqlite.statementFacts", { sql: "SELECT x FROM t WHERE x = 'a value'" });
    expect(facts).toEqual({ operation: "SELECT", collection: "t", summary: "SELECT t" });
    expect(sqliteManifest.procedures.find((procedure) => procedure.name === "statementFacts")!.effects).toEqual({ reads: [], writes: [], idempotent: true });
  });

  it("check a file in the background, and only a file in the root of a host", async () => {
    const root = join(base, "root");
    mkdirSync(root);
    const registry = createRegistry(sqliteModule);
    confineToRoot(registry, root);
    const scope = new HandleScope();
    const db = await call<{ handle: string }>(registry, scope, "sqlite.openDatabase", { path: "r.db", options: { wal: false } });
    await call(registry, scope, "sqlite.snapshot", { db, path: "copy.db" });
    await scope.end();
    expect(await call(registry, new HandleScope(), "sqlite.checkIntegrityInBackground", { path: "copy.db" })).toEqual({ ok: true, problems: [] });
    await expect(call(registry, new HandleScope(), "sqlite.checkIntegrityInBackground", { path: file })).rejects.toMatchObject({ code: "FORBIDDEN", reason: "outside-root" });
  });

  it("refuse the handle of another caller", async () => {
    const registry = createRegistry(sqliteModule);
    const scope = new HandleScope();
    const db = await call<{ handle: string }>(registry, scope, "sqlite.openDatabase", { path: ":memory:" });
    await expect(call(registry, new HandleScope(), "sqlite.userVersion", { db })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await scope.end();
  });

  it("start relative paths at the root of a host, and refuse a path outside the root", async () => {
    const root = join(base, "root");
    const outside = join(base, "outside");
    mkdirSync(root);
    mkdirSync(outside);
    const registry = createRegistry(sqliteModule);
    confineToRoot(registry, root);
    const scope = new HandleScope();
    const db = await call<{ handle: string }>(registry, scope, "sqlite.openDatabase", { path: "r.db", options: { wal: false } });
    expect(existsSync(join(root, "r.db"))).toBe(true);
    expect(await call(registry, scope, "sqlite.userVersion", { db })).toBe(0);
    await expect(call(registry, scope, "sqlite.openDatabase", { path: ":memory:" })).resolves.toMatchObject({ handle: expect.any(String) });
    const refused = { code: "FORBIDDEN", reason: "outside-root" };
    await expect(call(registry, scope, "sqlite.openDatabase", { path: join(outside, "b.db") })).rejects.toMatchObject(refused);
    await expect(call(registry, scope, "sqlite.snapshot", { db, path: join(outside, "c.db") })).rejects.toMatchObject(refused);
    await scope.end();
  });

  it("copy the databases of a folder and check the copies, and refuse a folder outside the root", async () => {
    const root = join(base, "copies");
    const outside = join(base, "copies-outside");
    mkdirSync(join(root, "from"), { recursive: true });
    mkdirSync(outside);
    const registry = createRegistry(sqliteModule);
    confineToRoot(registry, root);
    const scope = new HandleScope();
    const db = openDatabase(join(root, "from", "a.db"), { wal: false });
    db.exec("CREATE TABLE t (x INTEGER); INSERT INTO t VALUES (1)");
    db.close();
    expect(await call(registry, scope, "sqlite.databaseNames", { folder: "from" })).toEqual(["a.db"]);
    const facts = await call<unknown[]>(registry, scope, "sqlite.copyDatabases", { from: "from", to: "to" });
    expect(facts).toMatchObject([{ name: "a.db", problem: null, rows: { t: 1 } }]);
    expect(existsSync(join(root, "to", "a.db"))).toBe(true);
    expect(await call(registry, scope, "sqlite.checkDatabases", { folder: "to" })).toEqual(facts);
    const refused = { code: "FORBIDDEN", reason: "outside-root" };
    await expect(call(registry, scope, "sqlite.copyDatabases", { from: "from", to: outside })).rejects.toMatchObject(refused);
    await expect(call(registry, scope, "sqlite.databaseNames", { folder: outside })).rejects.toMatchObject(refused);
    await scope.end();
  });
});
