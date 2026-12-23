/**
 * The tests of the procedures `datastore.data.*`. One program works on a table, on keys, on documents and on files. Each answer is JSON,
 * a refusal is an answer with its code, and the host decides for each container and each access.
 */

import { rejects } from "@mark1russell7/rigor-testkit";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, trace } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { createRegistry, invokePath, outputItems, outputValue } from "@procedures/client";
import { encodeBase64, MAX_READ_BYTES } from "@procedures/media";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { Catalog } from "../catalog/index.js";
import { openDatastore, type Datastore, type StoreAdapter } from "../contract/index.js";
import { memoryAdapter } from "../memory/index.js";
import { createDatastoreModule } from "../module.js";
import { DATASTORE_ATTRIBUTES as A, DATASTORE_SCOPE } from "../telemetry.js";
import { redisAdapter } from "../redis/index.js";
import { fakeRedis } from "../../test/fake-redis.js";
import type { DataHost } from "./procedures.js";
import { WRITE_MANY_LIMIT } from "./schemas.js";

const CATALOG: Catalog = {
  workspace: "main",
  tables: [{ id: "tbl-people0000", name: "people", title: "People", kind: "table", stored: "people" }],
  columns: [
    { id: "col-name000000", table: "tbl-people0000", name: "name", stored: "name", type: "text", order: 0 },
    { id: "col-age0000000", table: "tbl-people0000", name: "age", stored: "age", type: "number", order: 1 },
  ],
  links: [],
  containers: [
    { id: "ctr-cache00000", shape: "key", name: "cache", title: "Cache", stored: "cache" },
    { id: "ctr-letters000", shape: "document", name: "letters", title: "Letters", stored: "letters" },
    { id: "ctr-papers0000", shape: "file", name: "papers", title: "Papers", stored: "papers" },
  ],
};
const base64 = (text: string): string => encodeBase64(new TextEncoder().encode(text));

type Answer = { readonly ok: boolean; readonly code?: string; readonly message?: string; readonly record?: { readonly value: unknown; readonly version: string }; readonly records?: readonly { readonly id: string; readonly value: unknown }[] };
type Call = (name: string, input: Readonly<Record<string, unknown>>) => Promise<Answer>;
const callerOf = (dataOf: DataHost | undefined): Call => {
  const registry = createRegistry(createDatastoreModule(dataOf === undefined ? {} : { dataOf }));
  return async (name, input) => {
    const answer = (await outputValue(await invokePath(["datastore", "data", name], { store: "main", ...input }, { registry }))) as Answer;
    expect(JSON.parse(JSON.stringify(answer))).toEqual(answer);
    return answer;
  };
};
/** This function gives each item of the stream of a container. */
const streamOf = async (dataOf: DataHost, input: Readonly<Record<string, unknown>>, signal?: AbortSignal): Promise<Answer[]> => {
  const registry = createRegistry(createDatastoreModule({ dataOf }));
  const items: Answer[] = [];
  for await (const item of outputItems(await invokePath(["datastore", "data", "stream"], { store: "main", ...input }, { registry, ...(signal && { signal }) }))) items.push(item as Answer);
  return items;
};
const open = (adapter: StoreAdapter = memoryAdapter()): Datastore => openDatastore({ catalog: CATALOG, adapter });
const over = (store: Pick<Datastore, "data" | "transact"> = open()): Call => callerOf(() => store);

const capture = captureTelemetry();
let unregister: () => void = () => undefined;
beforeAll(() => {
  unregister = capture.register();
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
});
afterEach(() => capture.reset());
afterAll(async () => {
  context.disable();
  unregister();
  await capture.shutdown();
});

describe.each<[string, unknown, Readonly<Record<string, unknown>>, unknown]>([
  ["people", { name: "Ada", age: 1 }, { age: 2 }, { name: "Ada", age: 2 }],
  ["cache", { hits: 1, by: "Ada" }, { hits: 2 }, { hits: 2, by: "Ada" }],
  ["letters", { title: "Old", more: { pages: 1 } }, { title: "New" }, { title: "New", more: { pages: 1 } }],
  ["papers", { type: "text/plain", base64: base64("old") }, { base64: base64("new") }, { type: "text/plain", base64: base64("new") }],
])("the records of %s", (container, first, fields, next) => {
  it("write, read, patch, list and delete with the same calls", async () => {
    const call = over();
    expect(await call("get", { container, id: "a" })).toEqual({ ok: true });
    expect(await call("patch", { container, id: "a", fields })).toEqual({ ok: true });
    expect(await call("write", { container, id: "a", value: first, expectedVersion: null })).toEqual({ ok: true, changed: [true] });
    expect(await call("get", { container, id: "a" })).toEqual({ ok: true, record: { id: "a", value: first, version: expect.any(String) } });
    expect(await call("patch", { container, id: "a", fields })).toEqual({ ok: true, record: { id: "a", value: next, version: expect.any(String) } });
    await call("write", { container, id: "b", value: first });
    const list = async (page: object): Promise<unknown> => (await call("list", { container, ...page })).records!.map(({ id }) => id);
    expect([await list({}), await list({ after: "a" }), await list({ prefix: "a" }), await list({ limit: 1 })]).toEqual([["a", "b"], ["b"], ["a"], ["a"]]);
    expect([await call("delete", { container, id: "a" }), await call("delete", { container, id: "a" })]).toEqual([{ ok: true, changed: [true] }, { ok: true, changed: [false] }]);
  });

  it("come from one call of many writes, and go as a stream of pages", async () => {
    const store = open();
    const records = ["c", "a", "b", "x"].map((id) => ({ id, value: first }));
    expect(await over(store)("writeMany", { container, records })).toEqual({ ok: true, count: 4 });
    expect(await over(store)("get", { container, id: "b" })).toMatchObject({ record: { value: first } });
    const pages = async (page: object): Promise<unknown> => (await streamOf(() => store, { container, ...page })).map((item) => item.records!.map(({ id }) => id));
    expect([await pages({ limit: 3 }), await pages({ after: "a", limit: 1 }), await pages({ prefix: "x" }), await pages({ prefix: "none" })]).toEqual([[["a", "b", "c"], ["x"]], [["b"], ["c"], ["x"]], [["x"]], []]);
  });

  it("keep a newer version", async () => {
    const call = over();
    await call("write", { container, id: "a", value: first });
    const { version } = (await call("get", { container, id: "a" })).record!;
    await call("patch", { container, id: "a", fields });
    for (const [name, more] of [["write", { value: first }], ["delete", {}]] as const) expect(await call(name, { container, id: "a", expectedVersion: version, ...more })).toMatchObject({ ok: false, code: "VERSION_CONFLICT" });
    expect((await call("get", { container, id: "a" })).record?.value).toEqual(next);
  });
});

describe("many writes in one call", () => {
  it("stop at a refused record, and the answer has the count of the records that stay", async () => {
    const store = open(memoryAdapter());
    const call = over(store);
    expect(await call("writeMany", { container: "letters", records: [{ id: "a", value: {} }, { id: "b", value: "secret" }, { id: "c", value: {} }] })).toEqual({ ok: false, code: "BAD_ROWS", message: expect.not.stringContaining("secret"), count: 1 });
    expect((await store.data("letters").list()).map(({ id }) => id)).toEqual(["a"]);
    // The store of a table takes a batch as one step, so no record of the batch stays.
    expect(await call("writeMany", { container: "people", records: [{ id: "p1", value: { name: "Ada" } }, { id: "p2", value: { name: 1 } }] })).toMatchObject({ ok: false, code: "BAD_ROWS", count: 0 });
    expect(await call("writeMany", { container: "papers", records: [{ id: "a", value: { type: "text/plain", base64: base64("one") } }, { id: "b", value: { type: "text/plain", base64: "!" } }] })).toMatchObject({ ok: false, code: "BAD_ROWS", count: 0 });
    expect([await store.data("people").list(), await store.data("papers").list()]).toEqual([[], []]);
  });

  it("have a limit, and a fault goes to the caller", async () => {
    await expect(over()("writeMany", { container: "cache", records: [] })).rejects.toBeDefined();
    await expect(over()("writeMany", { container: "cache", records: Array.from({ length: WRITE_MANY_LIMIT + 1 }, (_none, n) => ({ id: `k${n}`, value: n })) })).rejects.toBeDefined();
    const call = over({ data: () => ({ ...open().data("cache"), writeMany: () => Promise.reject(new Error("The disk is full")) }), transact: async () => [] });
    expect(String(await rejects(() => call("writeMany", { container: "cache", records: [{ id: "a", value: 1 }] }), "a fault"))).toContain("The disk is full");
  });
});

describe("the stream of a container", () => {
  const filled = async (): Promise<Datastore> => {
    const store = open();
    await store.data("cache").writeMany(["a", "b", "c"].map((id) => ({ id, value: id })));
    return store;
  };

  it("asks the host for each page, and its last item is a refusal when the right goes", async () => {
    const store = await filled();
    let asked = 0;
    const items = await streamOf(() => ((asked += 1) <= 2 ? store : undefined), { container: "cache", limit: 1 });
    expect(items).toMatchObject([{ ok: true, records: [{ id: "a" }] }, { ok: true, records: [{ id: "b" }] }, { ok: false, code: "NOT_FOUND" }]);
  });

  it("stops when the caller stops the call, and gives a fault as an error", async () => {
    const store = await filled();
    const stop = new AbortController();
    const seen = await streamOf(() => (stop.abort(), store), { container: "cache", limit: 1 }, stop.signal).catch((error: unknown) => error);
    expect(Array.isArray(seen) ? seen.length : 0).toBeLessThanOrEqual(1);
    await rejects(() => streamOf(() => Promise.reject(new Error("The server is gone")), { container: "cache" }), "a fault");
  });

  it("has one span for each page in the trace of the caller", async () => {
    const store = await filled();
    const caller = trace.getTracer("test").startSpan("caller");
    await context.with(trace.setSpan(context.active(), caller), () => streamOf(() => store, { container: "cache", limit: 2 }));
    caller.end();
    const spans = (await capture.spans()).filter(({ name }) => name === "datastore.data.stream");
    expect(spans.map(({ attributes }) => attributes[A.rows])).toEqual([2, 1]);
    expect(new Set(spans.map((span) => span.spanContext().traceId))).toEqual(new Set([caller.spanContext().traceId]));
  });
});

describe("a transaction", () => {
  const person = { type: "set", container: "people", id: "p1", value: { name: "Ada", age: 1 } };

  it("does all writes and gives one answer for each", async () => {
    const call = over();
    const writes = [person, { type: "patch", container: "people", id: "p1", fields: { age: 2 } }, { type: "delete", container: "people", id: "none" }];
    expect(await call("transact", { level: "commit", writes })).toEqual({ ok: true, changed: [true, true, false] });
    expect((await call("get", { container: "people", id: "p1" })).record?.value).toEqual({ name: "Ada", age: 2 });
  });

  it("gives the store the bytes of a file", async () => {
    const seen: unknown[] = [];
    const store = open();
    const call = over({ data: (container) => store.data(container), transact: async (_level, writes) => (seen.push(...writes), [true, true]) });
    await call("transact", { level: "commit", writes: [{ type: "set", container: "papers", id: "a", value: { type: "text/plain", base64: base64("one") } }, { type: "patch", container: "papers", id: "a", fields: { base64: base64("two") } }] });
    expect(seen).toMatchObject([{ value: { type: "text/plain", bytes: new TextEncoder().encode("one") } }, { fields: { bytes: new TextEncoder().encode("two") } }]);
  });

  it("is refused before the first write when the store or the level cannot hold it", async () => {
    const keys = over(open(redisAdapter(fakeRedis(Date.now))));
    const one = { type: "set", container: "cache", id: "a", value: 1 };
    const refused = await keys("transact", { level: "serial", writes: [one, { ...one, id: "b" }] });
    expect(refused).toMatchObject({ ok: false, code: "NO_CAPABILITY", capability: "serial" });
    expect(refused.message).toContain("Each write of a key is its own commit");
    expect(await keys("list", { container: "cache" })).toEqual({ ok: true, records: [] });

    const call = over();
    expect(await call("transact", { level: "one-record", writes: [person, person] })).toMatchObject({ ok: false, code: "BAD_LEVEL" });
    expect(await call("list", { container: "people" })).toEqual({ ok: true, records: [] });
    await expect(call("transact", { level: "dirty", writes: [person] })).rejects.toBeDefined();
  });

  it("asks the host for each container, and does nothing when it refuses one", async () => {
    const store = open();
    const asked: string[] = [];
    const call = callerOf(({ container, access }) => (asked.push(`${access} ${container}`), container === "people" ? store : undefined));
    expect(await call("transact", { level: "commit", writes: [person, person, { type: "delete", container: "cache", id: "k" }] })).toMatchObject({ ok: false, code: "NOT_FOUND" });
    expect(asked).toEqual(["write people", "write cache"]);
    expect(await store.data("people").list()).toEqual([]);
  });
});

describe("the host", () => {
  const CALLS: readonly [string, Readonly<Record<string, unknown>>, string][] = [
    ["get", { id: "a" }, "read"],
    ["list", {}, "read"],
    ["stream", {}, "read"],
    ["write", { id: "a", value: 1 }, "write"],
    ["writeMany", { records: [{ id: "a", value: 1 }] }, "write"],
    ["patch", { id: "a", fields: {} }, "write"],
    ["delete", { id: "a" }, "write"],
  ];

  it("opens no container when it has no function for it", async () => {
    const call = callerOf(undefined);
    for (const [name, input] of CALLS) expect(await call(name, { container: "cache", ...input })).toMatchObject({ ok: false, code: "NOT_FOUND" });
    expect(await call("transact", { level: "commit", writes: [{ type: "delete", container: "cache", id: "a" }] })).toMatchObject({ ok: false, code: "NOT_FOUND" });
  });

  it.each(CALLS)("gets the place and the access of %s", async (name, input, access) => {
    const places: unknown[] = [];
    const call = callerOf((place) => void places.push(place));
    expect(await call(name, { container: "cache", ...input })).toMatchObject({ ok: false, code: "NOT_FOUND" });
    expect(places).toEqual([{ store: "main", container: "cache", access }]);
  });
});

describe("a refusal", () => {
  it("names a container that is not there, and bytes that are not base64 text", async () => {
    const call = over();
    expect(await call("get", { container: "none", id: "a" })).toMatchObject({ ok: false, code: "NO_TABLE" });
    for (const value of [{ type: "text/plain", base64: "secret!" }, { type: "text/plain" }, "secret"]) {
      const answer = await call("write", { container: "papers", id: "a", value });
      expect(answer).toMatchObject({ ok: false, code: "BAD_ROWS" });
      expect(answer.message).not.toContain("secret");
    }
  });

  it("is the answer for a file that is too large for one call", async () => {
    const store = open();
    await store.data("papers").write("full", { type: "text/plain", bytes: new Uint8Array(MAX_READ_BYTES) });
    await store.data("papers").write("over", { type: "text/plain", bytes: new Uint8Array(MAX_READ_BYTES + 1) });
    const call = over(store);
    expect((await call("get", { container: "papers", id: "full" })).ok).toBe(true);
    expect(await call("get", { container: "papers", id: "over" })).toMatchObject({ ok: false, code: "TOO_LARGE" });
  });

  it("is not the answer for a fault, also when the fault has the code of a refusal", async () => {
    for (const fault of [new Error("The disk is full"), Object.assign(new Error("The server is gone"), { code: "NOT_FOUND" })]) {
      const call = callerOf(() => Promise.reject(fault));
      expect(String(await rejects(() => call("get", { container: "cache", id: "a" }), "a fault"))).toContain(fault.message);
    }
    const store = open();
    const call = over({ data: (container) => store.data(container), transact: () => Promise.reject(new Error("The disk is full")) });
    await rejects(() => call("transact", { level: "commit", writes: [{ type: "delete", container: "cache", id: "a" }] }), "a fault");
  });
});

it("each call has a span with the count of the records or the code of the refusal, and no id or value", async () => {
  const call = over();
  await call("write", { container: "cache", id: "secret-key", value: "secret-value" });
  await call("get", { container: "cache", id: "secret-key" });
  await call("get", { container: "cache", id: "secret-none" });
  await call("list", { container: "cache" });
  await call("get", { container: "none", id: "secret-key" });
  const spans = (await capture.spans()).filter(({ name, instrumentationScope }) => instrumentationScope.name === DATASTORE_SCOPE && name.startsWith("datastore.data."));
  expect(spans.map(({ name, attributes }) => [name, attributes[A.outcome], attributes[A.rows], attributes[A.problemCodes]])).toEqual([
    ["datastore.data.write", "ok", 1, undefined],
    ["datastore.data.get", "ok", 1, undefined],
    ["datastore.data.get", "ok", 0, undefined],
    ["datastore.data.list", "ok", 1, undefined],
    ["datastore.data.get", "problems", undefined, ["NO_TABLE"]],
  ]);
  expect(JSON.stringify(spans.map(({ attributes, events, status }) => [attributes, events, status]))).not.toContain("secret");
});
