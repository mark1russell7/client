/**
 * The tests of the texts in the language of a store: the session of reads, the right to write, the confirm step and the records.
 * They also test the procedures of the special parts of a store.
 */

import { context } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { describeRegistry, createRegistry } from "@procedures/client";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { rejects } from "@mark1russell7/rigor-testkit";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { schemaAlgebra, type SchemaChange } from "../catalog/index.js";
import { NATIVE_ROWS_LIMIT, openDatastore, type Datastore, type NativeOptions, type NativeRun } from "../contract/index.js";
import type { OpenStoreUse } from "../document/procedures.js";
import { memoryAdapter } from "../memory/index.js";
import { createDatastoreModule } from "../module.js";
import { sqliteAdapter } from "../sqlite/index.js";
import { DATASTORE_ATTRIBUTES, DATASTORE_SCOPE } from "../telemetry.js";
import { CONTRACT_CATALOG } from "../testing/fixtures.js";
import { HAS_AUTHORIZER } from "../../test/authorizer.js";
import { faultyAdapter, STORE_SECRET } from "../../test/faulty-adapter.js";
import { callIn, openStoreHost } from "../../test/open-store.js";
import type { NativeWriteOutput } from "./procedure-schemas.js";

const SECRET = "Ada-of-the-garden";
const INSERT = `INSERT INTO "s-people" (_id, s_name) VALUES (?, ?)`;

/** This function opens a SQLite store in memory that keeps the records of its runs in `runs`. */
function garden(options: Partial<NativeOptions> = {}): { readonly store: Datastore<SchemaChange>; readonly runs: NativeRun[] } {
  const runs: NativeRun[] = [];
  const store = openDatastore({ catalog: CONTRACT_CATALOG, adapter: sqliteAdapter({ catalog: CONTRACT_CATALOG }), changes: schemaAlgebra("contract"), features: true, native: { record: (run) => void runs.push(run), ...options } });
  return { store, runs };
}

/** The parts of a record that a clock does not change. */
const partsOf = ({ at, ms, ...run }: NativeRun): object => (expect(at).toBeGreaterThan(0), expect(ms).toBeGreaterThanOrEqual(0), run);

// The tests on SQLite need its authorizer. The test of a Node.js with none is in `src/sqlite/features.test.ts`.
describe.runIf(HAS_AUTHORIZER)("a text in the language of a store", () => {
  it("runs in a session of reads, and the store refuses a write in it", async () => {
    const { store, runs } = garden({ writes: true });
    expect(await store.native.read("SELECT ? AS n, ? AS word", { values: [1, "a"], by: "ada" })).toEqual({ rows: [{ n: 1, word: "a" }], more: false });
    // The words of a write are only data here, so a check of the words is not the thing that refuses.
    expect(await store.native.read("SELECT 'DELETE FROM x; INSERT' AS words")).toMatchObject({ rows: [{ words: "DELETE FROM x; INSERT" }] });
    const writes = [`DELETE FROM "s-people"`, `WITH a AS (SELECT 1) INSERT INTO "s-people" (_id) SELECT 1 FROM a`, "/* SELECT */ CREATE TABLE x (a)", "PRAGMA query_only = 0"];
    for (const text of writes) expect(await rejects(() => store.native.read(text), text), text).toMatchObject({ code: "READ_ONLY" });
    expect(await store.collection("people").size()).toBe(0);
    expect(runs.map(partsOf)).toEqual([
      { system: "sqlite", mode: "read", text: "SELECT ? AS n, ? AS word", values: [1, "a"], by: "ada", outcome: "ok", rows: 1 },
      { system: "sqlite", mode: "read", text: "SELECT 'DELETE FROM x; INSERT' AS words", values: [], outcome: "ok", rows: 1 },
      ...writes.map((text) => ({ system: "sqlite", mode: "read", text, values: [], outcome: "refused", error: "READ_ONLY", rows: 0 })),
    ]);
    await store.close();
  });

  it("writes only with the right of the host and with the confirm text of the same text and values", async () => {
    const { store, runs } = garden({ writes: true });
    const values = ["p1", "Ada"];
    const first = await store.native.write(INSERT, { values });
    expect(first).toEqual({ done: false, confirm: expect.any(String) });
    const { confirm } = first as { confirm: string };
    // A confirm text of a different text or value gives a new confirm step.
    for (const [text, other] of [[INSERT, ["p2", "Ada"]], [`${INSERT} `, values]] as const) expect(await store.native.write(text, { values: other, confirm })).toMatchObject({ done: false });
    expect([await store.collection("people").size(), runs]).toEqual([0, []]);

    expect(await store.native.write(INSERT, { values, confirm, by: "ada" })).toEqual({ done: true, rows: [], more: false, changes: 1 });
    expect(await store.collection("people").get("p1")).toMatchObject({ values: { s_name: "Ada" } });
    expect(runs.map(partsOf)).toEqual((["started", "ok"] as const).map((outcome) => ({ system: "sqlite", mode: "write", text: INSERT, values, by: "ada", outcome, rows: outcome === "ok" ? 1 : 0 })));
    await store.close();
  });

  it("is refused with no right, and the right to read is not the right to write", async () => {
    const reader = garden();
    expect(await rejects(() => reader.store.native.write(INSERT, { values: ["p1", "Ada"] }), "a write")).toMatchObject({ code: "NO_RIGHT", capability: "native-write" });
    expect(reader.runs).toEqual([]);
    await reader.store.close();
    const none = openDatastore({ catalog: CONTRACT_CATALOG, adapter: sqliteAdapter({ catalog: CONTRACT_CATALOG }) });
    expect(await rejects(() => none.native.read("SELECT 1"), "a read")).toMatchObject({ code: "NO_RIGHT", capability: "native-read" });
    await none.close();
    const memory = openDatastore({ catalog: CONTRACT_CATALOG, adapter: memoryAdapter(), native: { record: () => undefined } });
    expect(await rejects(() => memory.native.read("SELECT 1"), "a store with no language")).toMatchObject({ code: "NO_CAPABILITY", capability: "native-read" });
    await memory.close();
  });

  it("does no write when its record fails, and tells a failed run", async () => {
    const { store, runs } = garden({ writes: true });
    const { confirm } = (await store.native.write("INSERT INTO nothing VALUES (1)")) as { confirm: string };
    expect(await rejects(() => store.native.write("INSERT INTO nothing VALUES (1)", { confirm }), "a bad text")).toMatchObject({ message: expect.stringContaining("nothing") });
    expect(runs.map(({ outcome, error }) => [outcome, error])).toEqual([["started", undefined], ["error", expect.any(String)]]);
    await store.close();

    const broken = garden({ writes: true, record: () => Promise.reject(new Error("the log is full")) }).store;
    const second = (await broken.native.write(INSERT, { values: ["p1", "Ada"] })) as { confirm: string };
    expect(await rejects(() => broken.native.write(INSERT, { values: ["p1", "Ada"], confirm: second.confirm }), "no record")).toMatchObject({ message: "the log is full" });
    expect(await broken.collection("people").size()).toBe(0);
    await broken.close();
  });

  it("gives the rows up to the limit, and tells that there are more", async () => {
    const { store } = garden();
    const count = (most: number) => `WITH RECURSIVE a (n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM a WHERE n < ${most}) SELECT n FROM a`;
    expect(await store.native.read(count(3), { limit: 3 })).toMatchObject({ rows: [{ n: 1 }, { n: 2 }, { n: 3 }], more: false });
    expect(await store.native.read(count(4), { limit: 3 })).toMatchObject({ rows: { length: 3 }, more: true });
    expect(await store.native.read(count(4), { limit: 0.5 })).toMatchObject({ rows: [{ n: 1 }], more: true });
    const all = await store.native.read(count(NATIVE_ROWS_LIMIT + 5), { limit: Infinity });
    expect([all.rows.length, all.more]).toEqual([NATIVE_ROWS_LIMIT, true]);
    await store.close();
  });
});

describe("the procedures of the special parts of a store", () => {
  const INPUTS = { "datastore.feature.list": {}, "datastore.native.read": { text: "SELECT 1 AS n" }, "datastore.native.write": { text: "DELETE FROM x" } };

  it("ask the host for each use, and the write has the effects of a write", async () => {
    const uses: OpenStoreUse[] = [];
    const host = openStoreHost((use) => void uses.push(use) as undefined);
    for (const [path, input] of Object.entries(INPUTS)) expect(await callIn(host, path, { store: "garden", ...input })).toMatchObject({ ok: false, code: "NOT_FOUND" });
    expect(uses).toEqual(["features", "native-read", "native-write"].map((use) => ({ store: "garden", use })));
    const own = describeRegistry(host).procedures.filter(({ path }) => path.join(".") in INPUTS);
    expect(own.map(({ path, effects }) => [path.join("."), effects?.writes, effects?.destructive])).toEqual([["datastore.feature.list", [], false], ["datastore.native.read", [], false], ["datastore.native.write", ["datastore"], true]]);
  });

  it.runIf(HAS_AUTHORIZER)("give the features, the rows, the confirm step and the errors of the store as answers", async () => {
    const { store, runs } = garden({ writes: true });
    const host = createRegistry(createDatastoreModule({ openStoreOf: () => store, callerOf: () => "ada" }));
    const call = <T = unknown>(name: string, input: object = {}): Promise<T> => callIn<T>(host, `datastore.${name}`, { store: "garden", ...input });
    const view = { id: "fea-names00000", kind: "view", name: "names", stored: "names", dialect: "sqlite", text: 'AS SELECT s_name AS name FROM "s-people"' };
    expect(await call("store.change", { changes: [{ op: "add-record", collection: "features", record: Object.fromEntries(Object.entries(view).filter(([field]) => field !== "stored")) }] })).toMatchObject({ ok: true });
    expect(await call("feature.list")).toEqual({ ok: true, features: [{ ...view, stored: expect.any(String) }] });

    const { features } = await call<{ features: { stored: string }[] }>("feature.list");
    const name = features[0]!.stored;
    const write = { text: INSERT, values: ["p1", "Ada"] };
    const first = await call<NativeWriteOutput>("native.write", write);
    expect(first).toEqual({ ok: true, done: false, confirm: expect.any(String) });
    expect(await call("native.write", { ...write, confirm: (first as { confirm: string }).confirm })).toEqual({ ok: true, done: true, rows: [], more: false, changes: 1 });
    expect(await call("native.read", { text: `SELECT name FROM "${name}"` })).toEqual({ ok: true, rows: [{ name: "Ada" }], more: false });
    expect(await call("native.read", { text: `DELETE FROM "s-people"` })).toMatchObject({ ok: false, code: "READ_ONLY" });
    expect(await call("native.read", { text: "SELEC 1" })).toMatchObject({ ok: false, code: "STORE_ERROR", message: expect.stringContaining("SELEC") });
    // The host names the caller. An input with a caller is refused.
    expect(new Set(runs.map(({ by }) => by))).toEqual(new Set(["ada"]));
    await expect(call("native.read", { text: "SELECT 1", by: "bob" })).rejects.toBeDefined();
    await store.close();

    const { store: reader } = garden();
    expect(await callIn(openStoreHost(() => reader), "datastore.native.write", { store: "garden", ...write })).toMatchObject({ ok: false, code: "NO_RIGHT", capability: "native-write" });
    await reader.close();
    // An error with no code is a fault of the program, so the caller gets no answer with its words.
    const broken = garden({ record: () => Promise.reject(new Error("the log is full")) }).store;
    await expect(callIn(openStoreHost(() => broken), "datastore.native.read", { store: "garden", text: "SELECT 1" })).rejects.toBeDefined();
    await broken.close();
  });

  it.runIf(HAS_AUTHORIZER)("give a fault of the connection with its code and the next step, and not as an error of the text", async () => {
    let cut = false;
    const adapter = faultyAdapter(sqliteAdapter({ catalog: CONTRACT_CATALOG }), (run) => (cut ? Promise.reject(Object.assign(new Error(`read ECONNRESET ${STORE_SECRET}`), { code: "ECONNRESET" })) : run()));
    const runs: NativeRun[] = [];
    const store = openDatastore({ catalog: CONTRACT_CATALOG, adapter, native: { writes: true, record: (run) => void runs.push(run) } });
    const call = <T = unknown>(name: string, input: object): Promise<T> => callIn<T>(openStoreHost(() => store), `datastore.native.${name}`, { store: "garden", ...input });
    const { confirm } = await call<{ confirm: string }>("write", { text: "DELETE FROM \"s-people\"" });
    cut = true;
    const read = await rejects(() => call("read", { text: "SELECT 1" }), "a read");
    expect(read).toMatchObject({ code: "STORE_CUT", retryable: true, message: expect.stringContaining("Nothing changed. Try again.") });
    const write = await rejects(() => call("write", { text: "DELETE FROM \"s-people\"", confirm }), "a write");
    expect(write).toMatchObject({ code: "STORE_CUT", retryable: false, message: expect.stringContaining("It is not known if the store has the change") });
    expect(`${String(read)}${String(write)}`).not.toContain(STORE_SECRET);
    // The record of each run has the code of the fault, so a person finds the write with the unknown effect.
    expect(runs.map(({ mode, outcome, error }) => [mode, outcome, error])).toEqual([["read", "error", "STORE_CUT"], ["write", "started", undefined], ["write", "error", "STORE_CUT"]]);
    cut = false;
    expect(await call("read", { text: "SELECT 1 AS n" })).toEqual({ ok: true, rows: [{ n: 1 }], more: false });
    await store.close();
  });
});

describe.runIf(HAS_AUTHORIZER)("the telemetry of a text", () => {
  const capture = captureTelemetry();
  let unregister: () => void = () => undefined;
  beforeAll(() => {
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    unregister = capture.register();
  });
  beforeEach(() => capture.reset());
  afterAll(async () => {
    unregister();
    await capture.shutdown();
    context.disable();
  });

  it("has a span for each run with the count of the rows, and no word of the text or of a value", async () => {
    const { store } = garden({ writes: true });
    const values = ["p1", SECRET];
    const { confirm } = (await store.native.write(INSERT, { values })) as { confirm: string };
    await store.native.write(INSERT, { values, confirm });
    await store.native.read(`SELECT s_name FROM "s-people" WHERE s_name = '${SECRET}'`);
    await rejects(() => store.native.read(`DELETE FROM "s-people" WHERE s_name = '${SECRET}'`), "a write");
    await store.features();
    await store.close();
    // Each run is one operation with one call to the store in it. The first call of a write sends nothing.
    const spans = (await capture.spans()).filter(({ instrumentationScope }) => instrumentationScope.name === DATASTORE_SCOPE);
    const operations = spans.filter(({ name }) => /^datastore\.(?:native|features)/.test(name)).sort((a, b) => a.startTime[0] - b.startTime[0] || a.startTime[1] - b.startTime[1]);
    const inside = operations.map((own) => spans.filter(({ parentSpanContext }) => parentSpanContext?.spanId === own.spanContext().spanId).map(({ name, attributes }) => [name, attributes[DATASTORE_ATTRIBUTES.storeOperation]]));
    expect(operations.map(({ name, attributes }, index) => [name, attributes[DATASTORE_ATTRIBUTES.rows], ...inside[index]!.flat()])).toEqual([
      ["datastore.native-write", 0],
      ["datastore.native-write", 1, "native-write", "native-write"],
      ["datastore.native-read", 1, "native-read", "native-read"],
      ["datastore.native-read", undefined, "native-read", "native-read"],
      ["datastore.features", 0, "features", "features"],
    ]);
    const { spans: all, points, logs } = { spans: await capture.spans(), points: await capture.metricPoints(), logs: await capture.logRecords() };
    expect(JSON.stringify([all.map(({ name, attributes, events, status }) => [name, attributes, events, status]), points, logs.map(({ body, attributes }) => [body, attributes])])).not.toContain(SECRET);
  });
});

