/**
 * The tests of `datastore.key.*`. One person sets keys with a time limit, counts, and lists keys by their start, on four
 * different stores. A refusal is an answer with its code, and the host decides for each use.
 */

import { rejects } from "@mark1russell7/rigor-testkit";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, trace } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { describeRegistry } from "@procedures/client";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { fakeEtcd } from "../../test/fake-etcd.js";
import { fakeRedis } from "../../test/fake-redis.js";
import { callIn, openStoreHost } from "../../test/open-store.js";
import { schemaAlgebra, type Catalog } from "../catalog/index.js";
import { openDatastore, type StoreAdapter } from "../contract/index.js";
import type { OpenStoreUse } from "../document/procedures.js";
import { etcdAdapter } from "../etcd/index.js";
import { memoryAdapter } from "../memory/index.js";
import { redisAdapter } from "../redis/index.js";
import { sqliteAdapter } from "../sqlite/index.js";
import { DATASTORE_ATTRIBUTES as A, DATASTORE_SCOPE } from "../telemetry.js";

const EMPTY: Catalog = { workspace: "shop", tables: [], columns: [], links: [] };
/** The visits of each day: the pattern names the parts of a key, and each value is a number. */
const VISITS = { id: "ctr-visits0000", shape: "key", name: "visits", title: "Visits", keyPattern: "^(?<kind>day|week):(?<date>[0-9-]+)$", valueType: { type: "number" } } as const;
const CATALOG: Catalog = { ...EMPTY, containers: [{ ...VISITS, stored: "visits" }] };

let time = Date.UTC(2026, 0, 1);
const now = (): number => time;
const etcd = (writes?: boolean): StoreAdapter => etcdAdapter({ url: "http://etcd.test", fetch: fakeEtcd(now).fetch, writes });

const PLACE = { store: "shop", container: "visits" };
const INPUTS = {
  "datastore.key.scan": { ...PLACE, prefix: "day:" },
  "datastore.key.set": { ...PLACE, key: "day:2026-01-01", value: 1 },
  "datastore.key.add": { ...PLACE, key: "day:2026-01-01", by: 1 },
};

const capture = captureTelemetry();
let unregister: () => void = () => undefined;
beforeAll(() => {
  unregister = capture.register();
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
});
afterEach(() => capture.reset());
afterAll(async () => {
  context.disable();
  trace.disable();
  unregister();
  await capture.shutdown();
});

describe.each<[string, () => StoreAdapter]>([
  ["memory", () => memoryAdapter({ now })],
  ["SQLite", () => sqliteAdapter({ catalog: CATALOG, now })],
  ["Redis", () => redisAdapter(fakeRedis(now))],
  ["etcd", () => etcd(true)],
])("the keys of a person on %s", (_name, make) => {
  it("have a time limit, a count and named parts, and come in pages by their start", async () => {
    const store = openDatastore({ catalog: CATALOG, adapter: make() });
    const host = openStoreHost(() => store);
    const call = <T = unknown>(name: string, input: object): Promise<T> => callIn<T>(host, `datastore.key.${name}`, { ...PLACE, ...input });
    const names = async (page: object): Promise<unknown> => (await call<{ entries: { key: string }[] }>("scan", page)).entries.map(({ key }) => key);

    expect(await call("set", { key: "day:2026-01-01", value: 3, seconds: 60 })).toEqual({ ok: true });
    for (const key of ["day:2026-01-02", "day:2026-01-03", "week:2026-01"]) expect(await call("set", { key, value: 1 })).toEqual({ ok: true });
    expect(await call("scan", { prefix: "day:", limit: 1 })).toEqual({ ok: true, entries: [{ key: "day:2026-01-01", value: 3, version: expect.any(String), parts: { kind: "day", date: "2026-01-01" } }] });
    expect([await names({ prefix: "day:" }), await names({ prefix: "day:", after: "day:2026-01-01", limit: 1 })]).toEqual([["day:2026-01-01", "day:2026-01-02", "day:2026-01-03"], ["day:2026-01-02"]]);
    expect([await call("add", { key: "week:2026-01", by: 4 }), await call("add", { key: "week:2026-02", by: -2, seconds: 60 })]).toEqual([{ ok: true, sum: 5 }, { ok: true, sum: -2 }]);

    time += 61_000;
    expect(await names({})).toEqual(["day:2026-01-02", "day:2026-01-03", "week:2026-01"]);

    for (const bad of [{ key: "month:1", value: 1 }, { key: "day:1", value: "one" }]) expect(await call("set", bad)).toMatchObject({ ok: false, code: "BAD_ROWS" });
    expect(await call("set", { key: "week:2026-01", value: 9, expectedVersion: null })).toMatchObject({ ok: false, code: "VERSION_CONFLICT" });
    expect(await store.keySpace("visits").get("week:2026-01")).toMatchObject({ value: 5 });
    await store.close();
  });
});

describe("a key space", () => {
  it("comes from a change of a person, and then it takes keys", async () => {
    const adapter = sqliteAdapter({ catalog: EMPTY });
    const store = openDatastore({ catalog: EMPTY, adapter, changes: schemaAlgebra("shop") });
    const host = openStoreHost(() => store);
    expect(await callIn(host, "datastore.key.set", INPUTS["datastore.key.set"])).toMatchObject({ ok: false, code: "NO_TABLE" });
    expect(await callIn(host, "datastore.store.change", { store: "shop", changes: [{ op: "add-record", collection: "containers", record: VISITS }] })).toMatchObject({ ok: true });
    expect(await callIn(host, "datastore.key.set", INPUTS["datastore.key.set"])).toEqual({ ok: true });
    await store.close();
  });

  it("gives the reason of a store that has no keys, and of a store that is open for reads only", async () => {
    const files = openDatastore({ catalog: { ...EMPTY, containers: [{ id: "ctr-visits0000", shape: "file", name: "visits", title: "Visits", stored: "visits" }] }, adapter: memoryAdapter() });
    expect(await callIn(openStoreHost(() => files), "datastore.key.scan", PLACE)).toMatchObject({ ok: false, code: "NO_TABLE" });
    const closed = openDatastore({ catalog: CATALOG, adapter: etcd() });
    const host = openStoreHost(() => closed);
    for (const path of ["datastore.key.set", "datastore.key.add"] as const) expect(await callIn(host, path, INPUTS[path])).toMatchObject({ ok: false, code: "READ_ONLY", message: expect.stringContaining("writes") });
    expect(await callIn(host, "datastore.key.scan", PLACE)).toEqual({ ok: true, entries: [] });
  });

  it("gives a fault of the store to the caller", async () => {
    const adapter = memoryAdapter();
    const keys: NonNullable<StoreAdapter["keySpace"]> = (container) => ({ ...adapter.keySpace!(container), set: async () => Promise.reject(new Error("the disk is full")) });
    const store = openDatastore({ catalog: CATALOG, adapter: { ...adapter, keySpace: keys } });
    expect(await rejects(() => callIn(openStoreHost(() => store), "datastore.key.set", INPUTS["datastore.key.set"]), "a fault")).toMatchObject({ message: "the disk is full" });
  });
});

describe("the access to keys", () => {
  it("is a decision of the host for each use, and a write is a different use", async () => {
    const uses: OpenStoreUse[] = [];
    const host = openStoreHost((use) => void uses.push(use) as undefined);
    for (const [path, input] of Object.entries(INPUTS)) expect(await callIn(host, path, input)).toMatchObject({ ok: false, code: "NOT_FOUND" });
    expect(uses).toEqual(["read", "write", "write"].map((use) => ({ ...PLACE, use })));
    const own = describeRegistry(host).procedures.filter(({ path }) => path.join(".") in INPUTS);
    expect(Object.fromEntries(own.map(({ path, effects }) => [path.at(-1), [effects?.writes, effects?.destructive]]))).toEqual({ scan: [[], false], set: [["datastore"], true], add: [["datastore"], false] });
  });
});

describe("the telemetry of the keys", () => {
  it("has the count of the keys and the code of a refusal, and no key or value", async () => {
    const store = openDatastore({ catalog: CATALOG, adapter: memoryAdapter() });
    const host = openStoreHost(() => store);
    await callIn(host, "datastore.key.set", { ...PLACE, key: "day:2026-09-09", value: 4711 });
    await callIn(host, "datastore.key.set", { ...PLACE, key: "month:4711", value: 4711 });
    await callIn(host, "datastore.key.scan", INPUTS["datastore.key.scan"]);
    const spans = (await capture.spans()).filter(({ name, instrumentationScope }) => name.startsWith("datastore.key.") && instrumentationScope.name === DATASTORE_SCOPE).filter(({ attributes }) => attributes[A.method] !== undefined);
    expect(spans.map(({ attributes }) => [attributes[A.method], attributes[A.outcome], attributes[A.rows], attributes[A.problemCodes]])).toEqual([
      ["datastore.key.set", "ok", 1, undefined],
      ["datastore.key.set", "problems", undefined, ["BAD_ROWS"]],
      ["datastore.key.scan", "ok", 1, undefined],
    ]);
    expect(JSON.stringify((await capture.spans()).map(({ name, attributes, events }) => [name, attributes, events]))).not.toMatch(/2026-09-09|4711/);
  });
});
