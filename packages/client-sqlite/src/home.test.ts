/**
 * The generated procedures of `@mark1russell7/sqlite`. `sqlite.openDatabase` opens a
 * database as a handle in the scope of the caller, and the other procedures take the handle. The
 * tests use temporary folders.
 */

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRegistry, HandleScope, invokePath, outputValue, type ProcedureRegistry } from "@procedures/client";
import { confineToRoot, rootDecisionOf } from "@procedures/fs/module";
import { openDatabase } from "@mark1russell7/sqlite";
import { sqliteHomeProcedures, sqliteManifest, sqliteModule } from "./module.js";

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
    expect(sqliteHomeProcedures.map((procedure) => procedure.path.join("."))).toEqual(sqliteManifest.procedures.map((procedure) => `sqlite.${procedure.name}`));
    // The option folder of quarantine can name any folder, so a root refuses the procedure
    const decisions = sqliteHomeProcedures.map((procedure) => [procedure.path[1], rootDecisionOf(procedure).kind]);
    expect(decisions.filter(([, kind]) => kind !== "confined")).toEqual([["quarantine", "refused"]]);
    const open = sqliteManifest.procedures.find((procedure) => procedure.name === "openDatabase")!;
    expect(open.output).toMatchObject({ "x-procedures-handle": "node:sqlite#DatabaseSync" });
    expect(open.effects).toMatchObject({ reads: ["fs"], writes: ["fs", "handles"] });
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
});
