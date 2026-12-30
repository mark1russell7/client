/**
 * The tests of `datastore.entries.save` and `datastore.entries.delete`. Each call runs on two equal stores, one time through the function
 * and one time through the procedure: the result, the refusal and the entries after it are the same.
 */

import { rejects } from "@mark1russell7/rigor-testkit";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, trace } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { describeRegistry } from "@procedures/client";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { callIn, openStoreHost } from "../../test/open-store.js";
import type { Catalog, ContainerRecord, FieldRecord } from "../catalog/index.js";
import { DatastoreRefusal, openDatastore, type Datastore } from "../contract/index.js";
import { WRITE_MANY_LIMIT } from "../data/schemas.js";
import { StoreUnavailable } from "../faults/index.js";
import { memoryAdapter } from "../memory/index.js";
import { DATASTORE_ATTRIBUTES as A, DATASTORE_DURATION, DATASTORE_SCOPE } from "../telemetry.js";
import { deleteEntries, EntryRefusal, entrySource, saveEntries, type DeletedEntry, type EntryShape, type EntryStore, type SavedEntry, type SaveWork } from "./index.js";
import type { EntriesHost, EntriesUse } from "./procedures.js";

const text = { type: "string" } as const;
const container = (n: number, shape: EntryShape, name: string): ContainerRecord & { readonly shape: EntryShape } => ({ id: `ctr-${String(n).padStart(10, "0")}`, shape, name, title: name, stored: `s-${name}`, order: n }) as ContainerRecord & { readonly shape: EntryShape };
const [PEOPLE, KEYS, FILES] = [container(1, "document", "People"), container(2, "key", "Keys"), container(3, "file", "Files")];
const field = (n: number, name: string, value: object): FieldRecord => ({ id: `fld-${String(n).padStart(10, "0")}`, container: PEOPLE.id, name, stored: `s_${name.toLowerCase()}`, kind: "field", order: n, value }) as unknown as FieldRecord;
const [NAME, AGE] = [field(1, "Name", text), field(2, "Age", { type: "integer" })];
const CATALOG = { workspace: "one", tables: [], columns: [], links: [], containers: [PEOPLE, KEYS, FILES], fields: [NAME, AGE] } as unknown as Catalog;

const open: Datastore[] = [];
/** This function gives a store with the entries `a` and `b` in each container. Their versions are `1` and `2`, but a file has a random version. */
async function filledStore(): Promise<Datastore> {
  const store = openDatastore({ catalog: CATALOG, adapter: memoryAdapter() });
  open.push(store);
  for (const id of ["a", "b"]) {
    await store.documents(PEOPLE.id).set(id, { s_name: id, s_age: 36 });
    await store.keySpace(KEYS.id).set(id, 1);
    await store.bucket(FILES.id).put(id, Uint8Array.from([1, 2]), { type: "image/png" });
  }
  return store;
}

const capture = captureTelemetry();
let unregister: () => void = () => undefined;
beforeAll(() => {
  unregister = capture.register();
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
});
afterEach(async () => {
  for (const store of open.splice(0)) await store.close();
  await capture.reset();
});
afterAll(async () => {
  context.disable();
  trace.disable();
  unregister();
  await capture.shutdown();
});

const workOf = (store: EntryStore, one: typeof PEOPLE, more: Partial<SaveWork> = {}): SaveWork => ({ store, catalog: CATALOG, part: CATALOG, container: one, ...more });
const hostOf = (entriesOf?: EntriesHost) => openStoreHost(undefined, entriesOf === undefined ? {} : { entriesOf });
const PLACE = { store: "shop", container: "one" };
/** This function gives a result, or a refusal in the form of an answer. */
const answerOf = async <T extends object>(run: Promise<T>): Promise<object> =>
  run.catch((error: unknown) => {
    if (!(error instanceof EntryRefusal)) throw error;
    return { ok: false, code: error.code, message: error.message, ...(error.field !== undefined && { field: { id: error.field.id, name: error.field.name } }) };
  });
/** This function gives the entries of a container. The version of a file is random, so the page has none. */
const pageOf = async (store: EntryStore, one: typeof PEOPLE): Promise<unknown> => (await entrySource(store, one).page({ limit: 9 })).map(({ version, ...entry }) => (one === FILES ? entry : { version, ...entry }));
/** This function puts the random version of a file in the place of the version `1`. */
const currentOf = async <T extends { readonly id?: string | undefined; readonly version?: string | number | undefined }>(store: EntryStore, one: typeof PEOPLE, entries: readonly T[]): Promise<readonly T[]> =>
  Promise.all(entries.map(async (entry) => (one === FILES && entry.version === "1" ? { ...entry, version: (await entrySource(store, one).current(entry.id!))!.version } : entry)));
const noAge: Partial<SaveWork> = { canWrite: ({ id }) => id !== AGE.id };
const hiddenAge: Partial<SaveWork> = { part: { ...CATALOG, fields: [NAME] } as Catalog };

describe("datastore.entries.save", () => {
  it.each<[string, typeof PEOPLE, readonly SavedEntry[], Partial<SaveWork>?]>([
    ["no entry", KEYS, []],
    ["a new document with no id", PEOPLE, [{ value: { Name: "Ada", Age: 36 } }, { id: "c", value: { Name: "Ben" } }], { newId: () => "made" }],
    ["a change of a document", PEOPLE, [{ id: "a", version: "1", value: { Name: "Bea" } }]],
    ["a version that is a number", KEYS, [{ id: "a", version: 1, value: { list: [1, null] } }]],
    ["the value null", KEYS, [{ id: "c", value: null }]],
    ["only the time limit", KEYS, [{ id: "a", version: "1", seconds: 60 }]],
    ["the limit of the container", PEOPLE, [{ id: "a", version: "1", value: { Name: "Bea" }, seconds: null }]],
    ["a file with its type and its size", FILES, [{ id: "c", data: "AQI=", type: "image/gif", size: 2 }]],
    ["the bytes of a file that keeps its type", FILES, [{ id: "a", version: "1", data: "AQ==" }]],
    ["an old version", KEYS, [{ id: "c", value: 2 }, { id: "a", version: "old", value: 2 }]],
    ["an id that is there", KEYS, [{ id: "a", value: 2 }]],
    ["one id two times", KEYS, [{ id: "c", value: 1 }, { id: "c", value: 2 }]],
    ["a key with no value", KEYS, [{ id: "c" }]],
    ["a file with a wrong size", FILES, [{ id: "c", data: "AQI=", size: 3 }]],
    ["a file with more bytes than the host permits", FILES, [{ id: "c", data: "AQID" }], { most: 2 }],
    ["a field that the container does not have", PEOPLE, [{ id: "c", value: { Colour: "red" } }]],
    ["a field that the caller cannot write", PEOPLE, [{ id: "a", version: "1", value: { Name: "a", Age: 37 } }], noAge],
    ["a time limit of a caller that does not see each field", PEOPLE, [{ id: "a", version: "1", seconds: 1 }], hiddenAge],
  ])("gives the result of the function: %s", async (_name, one, entries, more) => {
    const [own, other] = [await filledStore(), await filledStore()];
    const expected = await answerOf(saveEntries(workOf(own, one, more), await currentOf(own, one, entries)).then((ids) => ({ ok: true, ids })));
    expect(await callIn(hostOf(() => workOf(other, one, more)), "datastore.entries.save", { ...PLACE, entries: await currentOf(other, one, entries) })).toEqual(expected);
    expect(await pageOf(other, one)).toEqual(await pageOf(own, one));
  });

  it("tells the count of the entries before a stop in the middle, and gives a fault as an error with its retry", async () => {
    const fault = new Error("the disk is full");
    /** This function gives a store whose write of the key `d` fails. */
    const stopping = async (error: unknown): Promise<EntryStore> => {
      const store = await filledStore();
      return { documents: (id) => store.documents(id), bucket: (id) => store.bucket(id), keySpace: (id) => { const keys = store.keySpace(id); return { ...keys, get: (key) => keys.get(key), set: async (key, value, options) => (key === "d" ? Promise.reject(error) : keys.set(key, value, options)) }; } };
    };
    const save = async (error: unknown): Promise<unknown> => {
      const store = await stopping(error);
      return callIn(hostOf(() => workOf(store, KEYS, { reasonOf: (one) => (one === fault ? "busy" : undefined) })), "datastore.entries.save", { ...PLACE, entries: ["c", "d"].map((id) => ({ id, value: 1 })) });
    };
    expect(await save(Object.assign(new Error("old"), { code: "VERSION_CONFLICT" }))).toEqual({ ok: false, code: "CONFLICT", message: expect.stringContaining("1 of 2 entries changed") });
    expect(await save(new DatastoreRefusal("BAD_ROWS", "The value is too long"))).toEqual({ ok: false, code: "BAD_ENTRY", message: expect.stringContaining("1 of 2 entries changed") });
    const stopped = await rejects(() => save(fault), "a fault");
    expect(stopped).toBeInstanceOf(StoreUnavailable);
    expect(stopped).toMatchObject({ reason: "busy", retryable: false, message: expect.stringContaining("1 of 2 entries changed") });
  });

  it("gives the refusal of a store as an answer", async () => {
    const store = openDatastore({ catalog: { ...CATALOG, containers: [], fields: [] }, adapter: memoryAdapter() });
    expect(await callIn(hostOf(() => workOf(store, KEYS)), "datastore.entries.save", { ...PLACE, entries: [{ id: "a", value: 1 }] })).toMatchObject({ ok: false, code: "NO_TABLE" });
  });

  it("refuses an input with too many entries or a field that it does not know, before the host gives a store", async () => {
    let asked = 0;
    const host = hostOf(() => void (asked += 1) as undefined);
    for (const entries of [Array.from({ length: WRITE_MANY_LIMIT + 1 }, (_, n) => ({ id: `k${n}`, value: n })), [{ id: "a", value: 1, limit: 3 }], [{ id: "", value: 1 }]]) await rejects(() => callIn(host, "datastore.entries.save", { ...PLACE, entries }), "a bad input");
    expect(asked).toBe(0);
  });
});

describe("datastore.entries.delete", () => {
  it.each<[string, typeof PEOPLE, readonly DeletedEntry[], Partial<SaveWork>?]>([
    ["two keys", KEYS, [{ id: "a", version: "1" }, { id: "b", version: 2 }]],
    ["a document", PEOPLE, [{ id: "b", version: "2" }]],
    ["a file", FILES, [{ id: "a", version: "1" }]],
    ["an old version", KEYS, [{ id: "a", version: "1" }, { id: "b", version: "old" }]],
    ["one id two times", KEYS, [{ id: "a", version: "1" }, { id: "a", version: "1" }]],
    ["a field that the caller cannot write", PEOPLE, [{ id: "a", version: "1" }], noAge],
    ["a field that the caller does not see", PEOPLE, [{ id: "a", version: "1" }], hiddenAge],
  ])("gives the result of the function: %s", async (_name, one, entries, more) => {
    const [own, other] = [await filledStore(), await filledStore()];
    const expected = await answerOf(deleteEntries(workOf(own, one, more), await currentOf(own, one, entries)).then((count) => ({ ok: true, count })));
    expect(await callIn(hostOf(() => workOf(other, one, more)), "datastore.entries.delete", { ...PLACE, entries: await currentOf(other, one, entries) })).toEqual(expected);
    expect(await pageOf(other, one)).toEqual(await pageOf(own, one));
  });
});

describe("the access to the entries", () => {
  it("is a decision of the host for each use, with the ids of the call", async () => {
    const uses: EntriesUse[] = [];
    const host = hostOf((use) => void uses.push(use) as undefined);
    const absent = { ok: false, code: "NOT_FOUND", message: "The host gives no such store or container to this caller" };
    expect(await callIn(host, "datastore.entries.save", { ...PLACE, entries: [{ id: "a", value: 1 }, { value: 2 }] })).toEqual(absent);
    expect(await callIn(host, "datastore.entries.delete", { ...PLACE, entries: [{ id: "b", version: "1" }] })).toEqual(absent);
    expect(uses).toEqual([{ ...PLACE, use: "save", ids: ["a"] }, { ...PLACE, use: "delete", ids: ["b"] }]);
    expect(await callIn(hostOf(), "datastore.entries.delete", { ...PLACE, entries: [] })).toEqual(absent);
    const own = describeRegistry(host).procedures.filter(({ path }) => path[1] === "entries");
    expect(own.map(({ path, effects }) => [path.at(-1), effects])).toEqual(["delete", "save"].map((name) => [name, { reads: ["datastore"], writes: ["datastore"], idempotent: false, destructive: true }]));
  });
});

describe("the telemetry of the entries", () => {
  it("has a span and a point for each call, with the count of the entries or the code of a refusal, and no id, name or value", async () => {
    const store = await filledStore();
    const broken: EntryStore = { ...store, keySpace: () => { throw new Error("secret-4"); } };
    const call = async (one: EntryStore, name: string, entries: readonly object[]): Promise<unknown> => callIn(hostOf(() => workOf(one, KEYS)), `datastore.entries.${name}`, { ...PLACE, entries });
    await call(store, "save", [{ id: "secret-1", value: "secret-2" }, { id: "secret-3", value: 1 }]);
    await call(store, "save", [{ id: "secret-1", value: 1 }]);
    await call(store, "delete", [{ id: "a", version: "1" }]);
    await rejects(() => call(broken, "save", [{ id: "secret-5", value: 1 }]), "a fault");

    const all = (await capture.spans()).filter(({ instrumentationScope }) => instrumentationScope.name === DATASTORE_SCOPE);
    const spans = all.filter(({ attributes }) => String(attributes[A.method]).startsWith("datastore.entries."));
    expect(spans.map(({ name, attributes }) => [name, attributes[A.outcome], attributes[A.rows], attributes[A.problemCodes]])).toEqual([
      ["datastore.entries.save", "ok", 2, undefined],
      ["datastore.entries.save", "problems", undefined, ["CONFLICT"]],
      ["datastore.entries.delete", "ok", 1, undefined],
      ["datastore.entries.save", "error", undefined, undefined],
    ]);
    // The operation of the store is in the trace of the procedure, as its child.
    const operations = all.filter(({ name }) => /-entries$/.test(name));
    expect(operations.map(({ parentSpanContext }) => parentSpanContext?.spanId)).toEqual(spans.map((span) => span.spanContext().spanId));
    const points = (await capture.metricPoints()).filter(({ name, attributes }) => name === DATASTORE_DURATION && String(attributes[A.method]).startsWith("datastore.entries."));
    expect(points.map(({ attributes }) => `${attributes[A.method]} ${attributes[A.outcome]}`).sort()).toEqual(["datastore.entries.delete ok", "datastore.entries.save error", "datastore.entries.save ok", "datastore.entries.save problems"]);
    expect(JSON.stringify([all.map(({ name, attributes, events }) => [name, attributes, events]), points.map(({ attributes }) => attributes)])).not.toContain("secret");
  });
});
