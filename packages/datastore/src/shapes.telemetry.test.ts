/**
 * The telemetry of one operation of each group of the operations: rows, keys and files. Each operation gives a span, a
 * point and, for a refusal or a failure, a log record. The connection of each store has a planted secret, and the server
 * repeats it in its errors. No signal and no error has it, and no signal has the name or the value of an entry.
 */

import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { rejects } from "@mark1russell7/rigor-testkit";
import { context, SpanKind } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { fakeEtcd } from "../test/fake-etcd.js";
import { fakeRedis } from "../test/fake-redis.js";
import { fakeBucket } from "../test/fake-s3.js";
import type { Catalog } from "./catalog/index.js";
import { openDatastore, type Datastore, type StoreAdapter } from "./contract/index.js";
import { etcdAdapter } from "./etcd/index.js";
import { memoryAdapter } from "./memory/index.js";
import { redisAdapter } from "./redis/index.js";
import { s3Adapter } from "./s3/index.js";
import { DATASTORE_ATTRIBUTES as A, DATASTORE_FAILURE_EVENT, DATASTORE_OPERATION_DURATION, DATASTORE_REFUSAL_EVENT, DATASTORE_SCOPE, DATASTORE_STORE_DURATION } from "./telemetry.js";

/** A value that must not go into a signal or an error. */
const SECRET = "secret7f3a";

const CATALOG: Catalog = {
  workspace: SECRET,
  tables: [{ id: "tbl-plants0000", name: `t-${SECRET}`, title: SECRET, kind: "table", stored: `s-${SECRET}` }],
  columns: [{ id: "col-age0000000", table: "tbl-plants0000", name: "age", stored: "age", type: "number", order: 0 }],
  links: [],
  containers: [
    { id: "ctr-keys000000", shape: "key", name: `k-${SECRET}`, title: SECRET, stored: `k-${SECRET}`, keyPattern: "^(?<owner>[^:]+):(?<item>[^:]+)$" },
    { id: "ctr-files00000", shape: "file", name: `f-${SECRET}`, title: SECRET, stored: `f-${SECRET}` },
  ],
};

/** The operations of one group on one container, with the name and the value of an entry as the secret. */
interface Group {
  readonly container: string;
  /** The operations of the store that `write` and `read` do. */
  readonly calls: readonly [write: string, read: string];
  write(store: Datastore): Promise<unknown>;
  read(store: Datastore): Promise<unknown>;
  /** This method does a write that the rules refuse. */
  conflict(store: Datastore): Promise<unknown>;
}
const KEY = `${SECRET}:a`;
const row = { id: SECRET, values: { age: 7 } };
const GROUPS = {
  row: {
    container: "tbl-plants0000",
    calls: ["write", "get"],
    write: (store) => store.collection(`t-${SECRET}`).set(SECRET, row),
    read: (store) => store.collection(`t-${SECRET}`).get(SECRET),
    conflict: (store) => store.write([{ type: "set", table: `t-${SECRET}`, id: SECRET, row, expectedVersion: SECRET }]),
  },
  key: {
    container: "ctr-keys000000",
    calls: ["key.set", "key.get"],
    write: (store) => store.keySpace(`k-${SECRET}`).set(KEY, SECRET),
    read: (store) => store.keySpace(`k-${SECRET}`).get(KEY),
    conflict: (store) => store.keySpace(`k-${SECRET}`).set(KEY, SECRET, { expectedVersion: null }),
  },
  file: {
    container: "ctr-files00000",
    calls: ["file.put", "file.get"],
    write: (store) => store.bucket(`f-${SECRET}`).put(SECRET, new TextEncoder().encode(SECRET), { type: "text/plain" }),
    read: (store) => store.bucket(`f-${SECRET}`).get(SECRET),
    conflict: (store) => store.bucket(`f-${SECRET}`).put(SECRET, new Uint8Array(1), { type: "text/plain", expectedVersion: null }),
  },
} satisfies Record<string, Group>;

/** One store with a secret in its connection, and the switch that makes its server fail with the secret in each answer. */
interface Case {
  readonly adapter: StoreAdapter;
  readonly fail: () => void;
}
const STORES: readonly (readonly [system: string, group: keyof typeof GROUPS, make: () => Case])[] = [
  ["memory", "row", () => {
    const adapter = memoryAdapter();
    let isBroken = false;
    const write: StoreAdapter["write"] = async (...call) => {
      if (isBroken) throw new RangeError("The store is closed");
      return adapter.write(...call);
    };
    return { adapter: { ...adapter, write }, fail: () => void (isBroken = true) };
  }],
  ["etcd", "key", () => {
    const server = fakeEtcd(Date.now);
    let isBroken = false;
    const fetch: typeof server.fetch = async (...call) => {
      if (isBroken) throw new TypeError(`fetch failed for ${call[0]}`);
      return server.fetch(...call);
    };
    return { adapter: etcdAdapter({ url: `http://root:${SECRET}@etcd.test:2379`, headers: { authorization: SECRET }, fetch, writes: true }), fail: () => void (isBroken = true) };
  }],
  ["redis", "key", () => {
    const server = fakeRedis(Date.now);
    let isBroken = false;
    const send: typeof server.send = async (words) => {
      if (isBroken) throw new Error("The connection is closed");
      return server.send(words);
    };
    return { adapter: redisAdapter({ ...server, send }), fail: () => void (isBroken = true) };
  }],
  ["s3", "file", () => {
    const { fetch, plant, answer } = fakeBucket();
    const credentials = { accessKeyId: `id-${SECRET}`, secretAccessKey: SECRET, sessionToken: SECRET };
    return {
      adapter: s3Adapter({ endpoint: "https://s3.example.test", bucket: "store", region: "test-1", credentials, provider: "aws", fetch }),
      fail: () => plant(() => answer(403, `<Error><Code>AccessDenied</Code><Message>${SECRET}</Message></Error>`)),
    };
  }],
];

const capture = captureTelemetry();
let unregister: () => void = () => undefined;
beforeAll(() => {
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  unregister = capture.register();
});
afterEach(() => capture.reset());
afterAll(async () => {
  unregister();
  await capture.shutdown();
  context.disable();
});

/** This function gives the signals since the last call, as data. */
async function signals() {
  const spans = (await capture.spans()).filter(({ instrumentationScope }) => instrumentationScope.name === DATASTORE_SCOPE);
  const records = await capture.logRecords();
  const { resourceMetrics } = await capture.metricReader.collect();
  const points = resourceMetrics.scopeMetrics.flatMap(({ metrics }) => metrics.flatMap(({ descriptor, dataPoints }) => dataPoints.map(({ attributes }) => ({ name: descriptor.name, attributes }))));
  const text = JSON.stringify([spans.map(({ name, attributes, events, status, links }) => [name, attributes, events, status, links]), records.map(({ eventName, body, attributes }) => [eventName, body, attributes]), points]);
  await capture.reset();
  return { spans, records, points, text };
}

describe.each(STORES)("the telemetry of the store %s with the group %s", (system, group, make) => {
  const { container, calls, write, read, conflict }: Group = GROUPS[group];
  const [writeCall, readCall] = calls;
  const open = (): Case & { readonly store: Datastore } => {
    const own = make();
    return { ...own, store: openDatastore({ catalog: CATALOG, adapter: own.adapter }) };
  };

  it("has a span with the store and the container, and a point of the rate and the time, for a write and a read", async () => {
    const { store } = open();
    await write(store);
    await read(store);
    const { spans, records, points, text } = await signals();
    const operation = spans.find(({ name }) => name === "datastore.write")!;
    expect(operation.attributes).toEqual({ [A.system]: system, [A.operation]: "write", [A.outcome]: "ok", [A.rows]: 1 });
    const client = spans.filter(({ kind }) => kind === SpanKind.CLIENT);
    expect(client.map(({ name, attributes }) => [name, attributes[A.system], attributes[A.table]])).toEqual(calls.map((call) => [`${call} ${container}`, system, container]));
    expect(client[0]!.parentSpanContext?.spanId).toBe(operation.spanContext().spanId);
    expect(points.filter(({ name }) => name === DATASTORE_OPERATION_DURATION).map(({ attributes }) => attributes)).toEqual([{ [A.system]: system, [A.operation]: "write", [A.outcome]: "ok" }]);
    expect(points.filter(({ name }) => name === DATASTORE_STORE_DURATION).map(({ attributes }) => attributes)).toEqual(calls.map((call) => ({ [A.system]: system, [A.storeOperation]: call })));
    expect(records).toEqual([]);
    expect(text).not.toContain(SECRET);
  });

  it("has a log record in the trace of a refusal", async () => {
    const { store } = open();
    await write(store);
    await signals();
    await rejects(() => conflict(store), "a conflict");
    const { spans, records, points, text } = await signals();
    const operation = spans.find(({ name }) => name === "datastore.write")!;
    const attributes = { [A.system]: system, [A.operation]: "write", [A.outcome]: "refused", [A.errorType]: "VERSION_CONFLICT" };
    expect(operation.attributes).toEqual(attributes);
    expect(records.map(({ eventName, spanContext }) => [eventName, spanContext?.spanId])).toEqual([[DATASTORE_REFUSAL_EVENT, operation.spanContext().spanId]]);
    expect(points).toContainEqual({ name: DATASTORE_OPERATION_DURATION, attributes });
    expect(text).not.toContain(SECRET);
  });

  it("has the error of a store with no secret of the connection, in the signals and in the error of the caller", async () => {
    const { store, fail } = open();
    fail();
    const error = (await rejects(() => write(store), "a write")) as Error;
    const { spans, records, points, text } = await signals();
    const operation = spans.find(({ name }) => name === "datastore.write")!;
    expect(operation.attributes).toMatchObject({ [A.system]: system, [A.outcome]: "error" });
    expect(records.map(({ eventName, spanContext }) => [eventName, spanContext?.spanId])).toEqual([[DATASTORE_FAILURE_EVENT, operation.spanContext().spanId]]);
    expect(points).toContainEqual({ name: DATASTORE_STORE_DURATION, attributes: { [A.system]: system, [A.storeOperation]: writeCall, [A.errorType]: expect.any(String) } });
    expect(text).not.toContain(SECRET);
    // Only the writes of the memory store fail in this test.
    const errors = [error, ...(group === "row" ? [] : [(await rejects(() => read(store), readCall)) as Error])];
    for (const one of errors) expect(`${String(one)} ${one.stack} ${JSON.stringify(one)} ${String(one.cause)}`).not.toContain(SECRET);
    expect((await signals()).text).not.toContain(SECRET);
  });
});

it("a query by the named part of a key has a span with the plan, and no text of the key", async () => {
  const store = openDatastore({ catalog: CATALOG, adapter: redisAdapter(fakeRedis(Date.now)) });
  await GROUPS.key.write(store);
  await signals();
  const { rows } = (await store.query({ format: "query/1", from: { table: `k-${SECRET}` }, where: { [`k-${SECRET}.owner`]: SECRET } })) as { readonly rows: readonly unknown[] };
  expect(rows).toHaveLength(1);
  const { spans, text } = await signals();
  const query = spans.find(({ name }) => name === "datastore.query")!;
  expect(query.attributes).toMatchObject({ [A.outcome]: "ok", [A.rows]: 1 });
  expect([...(query.attributes[A.planStore] as string[]), ...(query.attributes[A.planCore] as string[])]).toEqual(expect.arrayContaining(["from", "where"]));
  expect(text).not.toContain(SECRET);
});
