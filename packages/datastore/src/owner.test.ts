/**
 * The procedures `datastore.store.*` and `datastore.migration.*`: their answers over a SQLite file that other programs use, the
 * rights of the caller, the faults of the connection, and their telemetry.
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { faultPlanOf } from "@mark1russell7/rigor-chaos";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { openDatabase } from "@mark1russell7/sqlite";
import { context, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { createRegistry, describeRegistry, invokePath, outputValue, type ProcedureContext } from "@procedures/client";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { faultyAdapter, STORE_SECRET } from "../test/faulty-adapter.js";
import { schemaAlgebra, type SchemaChange } from "./catalog/index.js";
import { openDatastore, type Datastore, type StoreAdapter } from "./contract/index.js";
import { withDefinitions } from "./import/index.js";
import { sqliteReader } from "./import/sqlite.js";
import * as root from "./index.js";
import { memoryAdapter } from "./memory/index.js";
import type { MigrationPlan } from "./migrate/index.js";
import { sqliteAdapter } from "./sqlite/index.js";
import { DATASTORE_ATTRIBUTES as A, DATASTORE_SCOPE } from "./telemetry.js";
import { CONTRACT_CATALOG, PEOPLE, TASKS } from "./testing/fixtures.js";

const folder = mkdtempSync(join(tmpdir(), "datastore-owner-"));
const path = (): string => join(folder, "store.db");
const algebra = schemaAlgebra(CONTRACT_CATALOG.workspace);
const AGE = CONTRACT_CATALOG.columns.find(({ table, name }) => table === "tbl-people0000" && name === "age")!.id;
const dropAge: SchemaChange = { op: "drop-column", column: AGE };
const rename: SchemaChange = { op: "rename-table", table: "tbl-people0000", name: "persons" };
/** A name that a different program gave. No signal has it. */
const FOREIGN = "secret_orders";

let adapter: StoreAdapter;
let store: Datastore<SchemaChange>;
const contexts: ProcedureContext[] = [];
const stores = new Map<string, Datastore<SchemaChange>>();
const registry = createRegistry(
  root.createDatastoreModule({
    ownerOf: async (id, own) => {
      contexts.push(own);
      return stores.get(id);
    },
  }),
);
const ask = async (name: string, input: object, from = registry): Promise<Record<string, unknown>> => (await outputValue(await invokePath(["datastore", ...name.split(".")], input, { registry: from }))) as Record<string, unknown>;

const capture = captureTelemetry();
let unregister: () => void = () => undefined;
beforeAll(() => {
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  unregister = capture.register();
});
beforeEach(async () => {
  adapter = sqliteAdapter({ catalog: CONTRACT_CATALOG, path: path() });
  store = openDatastore({ catalog: CONTRACT_CATALOG, adapter: withDefinitions(adapter, sqliteReader(path())), changes: algebra });
  await store.change([]);
  await store.write([...PEOPLE.map((one) => ({ type: "set" as const, table: "people", id: one.id, row: one })), ...TASKS.map((one) => ({ type: "set" as const, table: "tasks", id: one.id, row: one }))]);
  stores.clear();
  stores.set("garden", store);
  await capture.reset();
});
afterEach(async () => {
  await adapter.close();
  for (const end of ["", "-wal", "-shm"]) rmSync(`${path()}${end}`, { force: true });
  await capture.reset();
});
afterAll(async () => {
  rmSync(folder, { recursive: true, force: true });
  unregister();
  await capture.shutdown();
  context.disable();
});

/** This function changes the file as a different program does it. */
function outside(...statements: string[]): void {
  const db = openDatabase(path());
  for (const statement of statements) db.exec(statement);
  db.close();
}
/** The attributes of the spans of the procedures. */
const spans = async () => (await capture.spans()).filter(({ instrumentationScope, attributes }) => instrumentationScope.name === DATASTORE_SCOPE && attributes[A.method] !== undefined).map(({ attributes, status }): Record<string, unknown> => ({ ...attributes, status: status.code }));

describe("datastore.store.import and datastore.store.drift", () => {
  it("give nothing for a store that no other program changed", async () => {
    expect(await ask("store.import", { store: "garden" })).toEqual({ ok: true, system: "sqlite", changes: [], inferred: [], notes: expect.any(Array) });
    expect(await ask("store.drift", { store: "garden" })).toEqual({ ok: true, system: "sqlite", drift: [] });
  });

  it("give the table of a different program with its fields, keys and indexes, and a changed table with the two values", async () => {
    outside(`CREATE TABLE ${FOREIGN} (id INTEGER PRIMARY KEY, code TEXT NOT NULL UNIQUE, total REAL)`, `CREATE INDEX by_total ON ${FOREIGN}(total)`, `ALTER TABLE "s-people" ADD COLUMN colour TEXT`);
    const answer = await ask("store.import", { store: "garden" });
    expect(answer).toMatchObject({
      ok: true,
      changes: [{ op: "set-records", tables: [{ stored: FOREIGN }], columns: [{ stored: "id" }, { stored: "code", type: "text", required: true }, { stored: "total", type: "number" }], keys: [{}, {}], indexes: [{}] }],
    });
    // The changes apply to the catalog of the store.
    expect(await ask("catalog.change", { catalog: CONTRACT_CATALOG, changes: answer["changes"] })).toMatchObject({ ok: true });
    const { drift } = await ask("store.drift", { store: "garden" });
    expect(drift).toEqual(expect.arrayContaining([expect.objectContaining({ kind: "extra", part: "container", name: FOREIGN, catalog: null, store: "table" }), expect.objectContaining({ kind: "extra", part: "field", container: "s-people", name: "colour", catalog: null, store: "TEXT" })]));
    expect(drift).toHaveLength(2);
    // The spans have the counts, and no name of the store.
    expect((await spans()).map((span) => [span[A.method], span[A.outcome], span[A.changes] ?? span[A.problems]])).toEqual([["datastore.store.import", "ok", 1], ["datastore.catalog.change", "ok", 1], ["datastore.store.drift", "ok", 2]]);
    for (const text of [FOREIGN, "colour", "by_total"]) expect(JSON.stringify([await spans(), await capture.metricPoints(), await capture.logRecords()])).not.toContain(text);
  });

  it("refuse a store whose adapter has no reader of definitions", async () => {
    stores.set("plain", openDatastore({ catalog: CONTRACT_CATALOG, adapter: memoryAdapter(), changes: algebra }));
    for (const name of ["store.import", "store.drift"]) expect(await ask(name, { store: "plain" })).toEqual({ ok: false, code: "NO_DEFINITIONS", message: expect.any(String), retryable: false });
    expect((await spans()).map((span) => [span[A.outcome], span[A.problemCodes]])).toEqual([["refused", ["NO_DEFINITIONS"]], ["refused", ["NO_DEFINITIONS"]]]);
  });
});

describe("datastore.migration.plan and datastore.migration.run", () => {
  it("give a plan with the count of the lost values, and do it", async () => {
    const { ok, plan } = await ask("migration.plan", { store: "garden", changes: [rename, dropAge] });
    expect([ok, (plan as MigrationPlan).steps.map(({ loses }) => loses.map(({ values }) => values))]).toEqual([true, [[], [3]]]);
    const answer = await ask("migration.run", { store: "garden", plan: JSON.parse(JSON.stringify(plan)) });
    expect(answer).toMatchObject({ ok: true, run: { outcome: "done", steps: ["done", "done"], rest: [], undo: [{ op: "restore" }, { op: "rename-table", name: "people" }] } });
    expect(store.catalog.tables.find(({ id }) => id === "tbl-people0000")?.name).toBe("persons");
    // The plan is for the first catalog, so a second run is refused.
    expect(await ask("migration.run", { store: "garden", plan: plan as object })).toEqual({ ok: false, code: "OLD_DEFINITIONS", message: expect.stringContaining("Make the plan again"), retryable: false });
    expect((await spans()).map((span) => [span[A.method], span[A.outcome], span[A.run], span[A.problemCodes]])).toEqual([
      ["datastore.migration.plan", "ok", undefined, undefined],
      ["datastore.migration.run", "ok", "done", []],
      ["datastore.migration.run", "refused", undefined, ["OLD_DEFINITIONS"]],
    ]);
  });

  it("refuse a plan after a change from outside", async () => {
    const { plan } = await ask("migration.plan", { store: "garden", changes: [dropAge] });
    outside(`CREATE TABLE ${FOREIGN} (a TEXT)`);
    expect(await ask("migration.run", { store: "garden", plan: plan as object })).toMatchObject({ ok: false, code: "OLD_DEFINITIONS" });
  });

  it("give the problems of the changes with their step", async () => {
    expect(await ask("migration.plan", { store: "garden", changes: [rename, { op: "drop-table", table: "tbl-none000000" }] })).toEqual({ ok: false, problems: [{ step: 1, code: "NO_RECORD", message: expect.any(String) }] });
    expect((await spans())[0]).toMatchObject({ [A.outcome]: "problems", [A.problemCodes]: ["NO_RECORD"], [A.changes]: 2 });
  });

  it("give the state of the store after a fault, with a reason and a retry", async () => {
    const { plan } = await ask("migration.plan", { store: "garden", changes: [rename, dropAge] });
    let writes = 0;
    stores.set("cut", openDatastore({ catalog: CONTRACT_CATALOG, adapter: withDefinitions({ ...adapter, write: async (...input) => { if (writes++ === 1) throw Object.assign(new Error(STORE_SECRET), { code: "ECONNRESET" }); return adapter.write(...input); } }, sqliteReader(path())), changes: algebra }));
    await capture.reset();
    const answer = await ask("migration.run", { store: "cut", plan: plan as object });
    expect(answer).toMatchObject({ ok: false, run: { outcome: "failed", steps: ["done", "unknown"], failure: { step: 1, code: "STORE_CUT", retryable: true }, rest: [dropAge] } });
    expect((await spans())[0]).toMatchObject({ [A.outcome]: "problems", [A.run]: "failed", [A.problemCodes]: ["STORE_CUT"], status: SpanStatusCode.UNSET });
    const signals = [(await capture.spans()).map(({ name, attributes, status, events }) => [name, attributes, status, events]), (await capture.logRecords()).map(({ body, attributes }) => [body, attributes])];
    expect(JSON.stringify([answer, signals])).not.toContain(STORE_SECRET);
  });

  it("goes back when the caller cancels the call and asks for it", async () => {
    const { plan } = await ask("migration.plan", { store: "garden", changes: [rename, dropAge] });
    const cancel = new AbortController();
    stores.set("slow", openDatastore({ catalog: CONTRACT_CATALOG, adapter: withDefinitions({ ...adapter, write: async (...input) => { cancel.abort(); return adapter.write(...input); } }, sqliteReader(path())), changes: algebra }));
    const answer = await outputValue(await invokePath(["datastore", "migration", "run"], { store: "slow", plan, atStop: "back" }, { registry, signal: cancel.signal }));
    expect(answer).toMatchObject({ ok: false, run: { outcome: "undone", steps: ["undone", "waiting"], undo: [] } });
  });
});

describe("the procedures of an owner", () => {
  const NAMES = ["store.import", "store.drift", "migration.plan", "migration.run"];
  const inputOf = (name: string, id: string): object => ({ store: id, ...(name === "migration.plan" && { changes: [rename] }), ...(name === "migration.run" && { plan: { format: "migration/1", system: "sqlite", catalog: "", steps: [] } }) });

  it("give NOT_FOUND to a caller who has no such store, and for a host with no owner", async () => {
    contexts.length = 0;
    for (const name of NAMES) {
      const missing = await ask(name, inputOf(name, "other"));
      expect(missing).toEqual({ ok: false, code: "NOT_FOUND", message: expect.any(String), retryable: false });
      // A host that gives a store for its reads does not give it for its definitions.
      expect(await ask(name, inputOf(name, "garden"), createRegistry(root.createDatastoreModule({ storeOf: () => store })))).toEqual(missing);
    }
    expect(contexts).toHaveLength(NAMES.length);
  });

  it("give a fault of the connection as an answer with a retry, and an unknown error as an error", async () => {
    const base = withDefinitions(adapter, sqliteReader(path()));
    for (const name of NAMES.slice(0, 3)) {
      stores.set("cut", openDatastore({ catalog: CONTRACT_CATALOG, adapter: faultyAdapter(base, faultPlanOf([{ connection: 0, direction: "up", at: { frame: 0 }, kind: "cut" }])), changes: algebra }));
      expect(await ask(name, inputOf(name, "cut"))).toEqual({ ok: false, code: "STORE_CUT", message: expect.stringContaining("Try again"), retryable: true });
    }
    stores.set("broken", openDatastore({ catalog: CONTRACT_CATALOG, adapter: { ...adapter, definitions: () => Promise.reject(new TypeError("broken")) }, changes: algebra }));
    await expect(ask("store.drift", { store: "broken" })).rejects.toBeDefined();
  });

  it("tell their effects: only the run writes, and it can destroy", () => {
    const own = new Map(describeRegistry(registry).procedures.map(({ path: at, effects }) => [at.join("."), effects]));
    for (const name of NAMES) expect(own.get(`datastore.${name}`)).toMatchObject(name === "migration.run" ? { writes: ["datastore"], idempotent: false, destructive: true } : { reads: ["datastore"], writes: [], idempotent: true, destructive: false });
  });
});
