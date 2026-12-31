/** The tests of the save and the delete of entries: each check before the first write, and the words of a stop in the middle. */

import { seedOf } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import type { Catalog, ContainerRecord, FieldRecord, SchemaChange } from "../catalog/index.js";
import { schemaAlgebra } from "../catalog/index.js";
import { DatastoreRefusal, openDatastore, type Datastore } from "../contract/index.js";
import { StoreUnavailable } from "../faults/index.js";
import { memoryAdapter } from "../memory/index.js";
import { DATASTORE_ATTRIBUTES, DATASTORE_OPERATION_DURATION } from "../telemetry.js";
import { deleteEntries, ENTRY_WORDS, EntryRefusal, entrySource, isEntryShape, saveEntries, type EntryShape, type EntryStore, type EntryWork, type SaveWork } from "./index.js";

const text = { type: "string" } as const;
const container = (n: number, shape: EntryShape, name: string, settings: Partial<ContainerRecord> = {}): ContainerRecord & { readonly shape: EntryShape } => ({ id: `ctr-${String(n).padStart(10, "0")}`, shape, name, stored: `s-${name}`, order: n, ...settings }) as ContainerRecord & { readonly shape: EntryShape };
const PEOPLE = container(1, "document", "People");
const KEYS = container(2, "key", "Keys");
const FILES = container(3, "file", "Files");
const LIMITED = container(4, "document", "Limited", { timeLimit: { seconds: 60 } });
const field = (n: number, name: string, value: object, holder = PEOPLE): FieldRecord => ({ id: `fld-${String(n).padStart(10, "0")}`, container: holder.id, name, stored: `s_${name.toLowerCase()}`, kind: "field", order: n, value }) as unknown as FieldRecord;
const [NAME, AGE, NOTE] = [field(1, "Name", text), field(2, "Age", { type: "integer" }), field(3, "Note", text, LIMITED)];
const CATALOG = { workspace: "one", tables: [], columns: [], links: [], containers: [PEOPLE, KEYS, FILES, LIMITED], fields: [NAME, AGE, NOTE] } as unknown as Catalog;
const without = (...ids: readonly string[]): Catalog => ({ ...CATALOG, fields: CATALOG.fields!.filter(({ id }) => !ids.includes(id)) });

const open: Datastore<SchemaChange>[] = [];
afterEach(async () => {
  for (const store of open.splice(0)) await store.close();
});
const newStore = (now?: () => number): Datastore<SchemaChange> => {
  const store = openDatastore({ catalog: CATALOG, adapter: memoryAdapter(now === undefined ? {} : { now }), changes: schemaAlgebra("one") });
  open.push(store);
  return store;
};
const work = (store: EntryStore, one = PEOPLE, more: Partial<SaveWork> = {}): SaveWork => ({ store, catalog: CATALOG, part: CATALOG, container: one, ...more });

/** This function gives a store whose write of one id fails with an error. */
function failsAt(store: EntryStore, id: string, error: unknown): EntryStore {
  const guarded = <T extends { set: (...values: never[]) => Promise<unknown>; delete: (...values: never[]) => Promise<unknown> }>(source: T): T => ({
    ...bound(source),
    set: async (name: string, ...rest: never[]) => (name === id ? Promise.reject(error) : (source.set as (...values: unknown[]) => Promise<unknown>)(name, ...rest)),
    delete: async (name: string, ...rest: never[]) => (name === id ? Promise.reject(error) : (source.delete as (...values: unknown[]) => Promise<unknown>)(name, ...rest)),
  });
  return { observed: store.observed, documents: (one) => guarded(store.documents(one)), keySpace: (one) => guarded(store.keySpace(one)), bucket: (one) => store.bucket(one) } as EntryStore;
}
const bound = <T extends object>(source: T): T => new Proxy(source, { get: (target, name) => { const value: unknown = Reflect.get(target, name, target); return typeof value === "function" ? value.bind(target) : value; }, ownKeys: (target) => Reflect.ownKeys(target) });

const versionOf = async (store: EntryStore, one: typeof PEOPLE, id: string): Promise<string> => (await entrySource(store, one).current(id))!.version;
const refusal = (code: string, message: string | RegExp): object => ({ name: "EntryRefusal", code, retryable: false, message: message instanceof RegExp ? expect.stringMatching(message) : message });

describe("the one form of the entries", () => {
  it("knows the shapes that have it", () => {
    expect((["document", "key", "file", "table", "graph"] as const).filter(isEntryShape)).toEqual(["document", "key", "file"]);
    expect(Object.keys(ENTRY_WORDS)).toEqual(["document", "key", "file"]);
  });

  it.each([[PEOPLE, { s_name: "Ada" }], [KEYS, 7]] as const)("reads, writes and deletes the entries of a container %#", async (one, value) => {
    const source = entrySource(newStore(), one);
    await source.set("a", { value, expectedVersion: null });
    await source.set("b", { value, expectedVersion: null, seconds: 60 });
    const page = await source.page({ limit: 10 });
    expect(page).toEqual([{ id: "a", value, version: expect.any(String) }, { id: "b", value, version: expect.any(String) }]);
    expect((await source.page({ limit: 10, after: "a" })).map(({ id }) => id)).toEqual(["b"]);
    expect((await source.current("a"))?.version).toBe(page[0]!.version);
    expect([await source.delete("a", page[0]!.version), await source.current("a")]).toEqual([true, undefined]);
  });

  it("keeps the bytes and the type of a file that a write does not give, and reads no bytes for its version", async () => {
    const store = newStore();
    const source = entrySource(store, FILES);
    await source.set("a.txt", { bytes: Uint8Array.from([1, 2]), type: "text/plain", expectedVersion: null });
    await source.set("a.txt.old", { bytes: Uint8Array.from([3]), expectedVersion: null });
    await source.set("a.txt", { seconds: 60, expectedVersion: (await source.current("a.txt"))!.version });
    const file = await store.bucket(FILES.id).get("a.txt");
    expect([file!.bytes, file!.info.type]).toEqual([Uint8Array.from([1, 2]), "text/plain"]);
    expect(await source.page({ limit: 5 })).toEqual([{ id: "a.txt", type: "text/plain", size: 2, version: file!.info.version }, { id: "a.txt.old", type: "application/octet-stream", size: 1, version: expect.any(String) }]);
    // The name of a file can be the start of a different name.
    expect(await source.delete("a.txt", file!.info.version)).toBe(true);
    expect(await source.current("a.txt")).toBeUndefined();
    // A file that goes away before a write of its time limit has no bytes to keep.
    await source.set("late", { seconds: 60, expectedVersion: null });
    expect((await store.bucket(FILES.id).get("late"))!.bytes).toHaveLength(0);
  });
});

describe("saveEntries", () => {
  it("writes the stored names of a document, and gives the ids in the order of the call", async () => {
    const store = newStore();
    let made = 0;
    expect(await saveEntries(work(store, PEOPLE, { newId: () => `new-${++made}` }), [{ value: { Name: "Ada", Age: 36 } }, { id: "b", value: { Name: "Ben" } }])).toEqual(["new-1", "b"]);
    expect((await store.documents(PEOPLE.id).get("new-1"))!.value).toEqual({ s_name: "Ada", s_age: 36 });
    const [id] = await saveEntries(work(store), [{ value: { Name: "Cleo" } }]);
    expect(id).toMatch(/^[0-9a-f]{8}-/);
    await saveEntries(work(store), [{ id: "b", version: await versionOf(store, PEOPLE, "b"), value: { Name: "Bea" } }]);
    expect((await store.documents(PEOPLE.id).get("b"))!.value).toEqual({ s_name: "Bea" });
  });

  it("refuses an old version and an id that is there, and writes no entry of the call", async () => {
    const store = newStore();
    await saveEntries(work(store, KEYS), [{ id: "a", value: 1 }]);
    await expect(saveEntries(work(store, KEYS), [{ id: "b", value: 2 }, { id: "a", value: 2 }])).rejects.toMatchObject(refusal("CONFLICT", 'The container has the key "a" already. Nothing changed. Read it, then change it.'));
    await expect(saveEntries(work(store, KEYS), [{ id: "b", value: 2 }, { id: "a", version: "old", value: 2 }])).rejects.toMatchObject(refusal("CONFLICT", 'Another person or program changed the key "a" after your read. Nothing changed. Read it again, then make your change again.'));
    await expect(saveEntries(work(store, KEYS), [{ id: "gone", version: "old", value: 2 }])).rejects.toMatchObject({ code: "CONFLICT" });
    expect((await entrySource(store, KEYS).page({ limit: 9 })).map(({ id, value }) => [id, value])).toEqual([["a", 1]]);
  });

  it.each([
    ["no id of a key", KEYS, [{ value: 1 }], "Give each key its id. Nothing changed."],
    ["one id two times", KEYS, [{ id: "a", value: 1 }, { id: "a", value: 2 }], 'The call has the key "a" two times. Nothing changed.'],
    ["no value", KEYS, [{ id: "a" }], 'The key "a" has no value. Nothing changed.'],
    ["no data", FILES, [{ id: "a" }], 'The file "a" has no data. Nothing changed.'],
    ["a value of a file", FILES, [{ id: "a", value: 1 }], 'The file "a" has the field value. Give its bytes in the field data. Nothing changed.'],
    ["bytes of a key", KEYS, [{ id: "a", value: 1, data: "AA==" }], 'The key "a" has a field of a file. Only a file has the fields data, type and size. Nothing changed.'],
    ["bytes that are not base64", FILES, [{ id: "a", data: "*" }], /^The file "a": .+ Nothing changed\.$/],
    ["too many bytes", FILES, [{ id: "a", data: "AAAA" }], /^The file "a": .+ Nothing changed\.$/],
    ["a field that the container does not have", PEOPLE, [{ id: "a", value: { Name: "Ada", Colour: "red" } }], /^The document "a": .*Colour.* Nothing changed\.$/],
  ] as const)("refuses %s before the first write", async (_name, one, entries, message) => {
    const store = newStore();
    await expect(saveEntries(work(store, one, { most: 2 }), entries)).rejects.toMatchObject(refusal("BAD_ENTRY", message));
    expect(await entrySource(store, one).page({ limit: 9 })).toEqual([]);
  });

  it("keeps the bytes of a file, with a general type when the entry has none", async () => {
    const store = newStore();
    await saveEntries(work(store, FILES), [{ id: "a", data: "AQI=" }, { id: "b", data: "AQI=", type: "image/png" }]);
    expect((await entrySource(store, FILES).page({ limit: 9 })).map(({ type, size }) => [type, size])).toEqual([["application/octet-stream", 2], ["image/png", 2]]);
  });

  it("changes only the time limit of a file with no bytes in the entry", async () => {
    let time = 1_000_000;
    const store = newStore(() => time);
    await saveEntries(work(store, FILES), [{ id: "a", data: "AQI=", type: "image/png" }]);
    await saveEntries(work(store, FILES), [{ id: "a", version: await versionOf(store, FILES, "a"), seconds: 60 }]);
    expect((await store.bucket(FILES.id).get("a"))?.info).toMatchObject({ type: "image/png", size: 2 });
    time += 61_000;
    expect(await store.bucket(FILES.id).get("a")).toBeUndefined();
  });

  it("keeps the metadata of a file in each save, and its type in a save with new bytes and no type", async () => {
    const store = newStore();
    const files = store.bucket(FILES.id);
    await files.put("fern.png", Uint8Array.from([1]), { type: "image/png", metadata: { plant: "fern" } });
    const save = async (entry: object): Promise<unknown> => saveEntries(work(store, FILES), [{ id: "fern.png", version: await versionOf(store, FILES, "fern.png"), ...entry }]);
    await save({ seconds: 3_600 });
    expect(await files.get("fern.png")).toMatchObject({ bytes: Uint8Array.from([1]), info: { type: "image/png", metadata: { plant: "fern" } } });
    await save({ data: "AQI=" });
    expect(await files.get("fern.png")).toMatchObject({ bytes: Uint8Array.from([1, 2]), info: { type: "image/png", metadata: { plant: "fern" } } });
    await save({ data: "AQ==", type: "image/gif" });
    expect(await files.get("fern.png")).toMatchObject({ info: { type: "image/gif", metadata: { plant: "fern" } } });
  });

  it("needs the right of a delete for a change of the time limit, because a limit ends the full entry", async () => {
    const store = newStore();
    await saveEntries(work(store), [{ id: "a", value: { Name: "Ada", Age: 36 } }]);
    const version = await versionOf(store, PEOPLE, "a");
    const partly = { canWrite: ({ id }: FieldRecord) => id === NAME.id };
    const words = 'You have no right to write a field of "People", so you cannot change the time limit of its entries. Nothing changed.';
    for (const seconds of [0.001, null]) {
      await expect(saveEntries(work(store, PEOPLE, partly), [{ id: "a", version, seconds }])).rejects.toMatchObject({ ...refusal("NO_RIGHT", words), field: AGE });
      await expect(saveEntries(work(store, PEOPLE, partly), [{ id: "a", version, value: { Name: "Ada", Age: 36 }, seconds }])).rejects.toMatchObject(refusal("NO_RIGHT", words));
    }
    // The refusal gives no field that the caller does not see.
    await expect(saveEntries(work(store, PEOPLE, { part: without(AGE.id) }), [{ id: "a", version, seconds: 1 }])).rejects.toMatchObject({ ...refusal("NO_RIGHT", words), field: undefined });
    expect(await versionOf(store, PEOPLE, "a")).toBe(version);
    // A new entry of the caller can have a limit.
    await expect(saveEntries(work(store, PEOPLE, partly), [{ id: "b", value: { Name: "Bea" }, seconds: 60 }])).resolves.toEqual(["b"]);
  });

  it("refuses a field that the caller cannot write, and permits a save that does not change it", async () => {
    const store = newStore();
    await saveEntries(work(store), [{ id: "a", value: { Name: "Ada", Age: 36 } }]);
    const limited = work(store, PEOPLE, { canWrite: ({ id }) => id !== AGE.id });
    const version = await versionOf(store, PEOPLE, "a");
    await expect(saveEntries(limited, [{ id: "a", version, value: { Name: "Ada", Age: 37 } }])).rejects.toMatchObject({ ...refusal("NO_RIGHT", 'You have no right to write the field "Age" of "People". Nothing changed.'), field: AGE });
    await saveEntries(limited, [{ id: "a", version, value: { Name: "Bea", Age: 36 } }]);
    expect((await store.documents(PEOPLE.id).get("a"))!.value).toEqual({ s_name: "Bea", s_age: 36 });
  });

  it("keeps a field that the caller does not see", async () => {
    const store = newStore();
    await saveEntries(work(store), [{ id: "a", value: { Name: "Ada", Age: 36 } }]);
    await saveEntries(work(store, PEOPLE, { part: without(AGE.id) }), [{ id: "a", version: await versionOf(store, PEOPLE, "a"), value: { Name: "Bea" } }]);
    expect((await store.documents(PEOPLE.id).get("a"))!.value).toEqual({ s_name: "Bea", s_age: 36 });
  });

  it("changes only the time limit with no value, and keeps an end that the container cannot give", async () => {
    let time = 1_000_000;
    const now = (): number => time;
    const store = newStore(now);
    const has = async (one: typeof PEOPLE, id: string): Promise<boolean> => (await store.documents(one.id).get(id)) !== undefined;
    const save = async (one: typeof PEOPLE, id: string, entry: object, end?: number): Promise<unknown> => saveEntries(work(store, one, { now, ...(end === undefined ? {} : { ends: new Map([[id, end]]) }) }), [{ id, version: await versionOf(store, one, id), ...entry }]);
    await saveEntries(work(store, PEOPLE, { now }), ["own", "free", "short"].map((id) => ({ id, value: { Name: id }, ...(id === "free" ? {} : { seconds: 10 }) })));
    await save(PEOPLE, "free", { seconds: 10 });
    // A save of the value keeps the end of the entry itself. With `null`, the entry has the limit of its container.
    await save(PEOPLE, "own", { value: { Name: "new" } }, time + 10_000);
    await save(PEOPLE, "short", { value: { Name: "new" }, seconds: null }, time + 10_000);
    // The limit of the container starts again, but it does not cut a longer end.
    await saveEntries(work(store, LIMITED, { now }), ["long", "normal"].map((id) => ({ id, value: { Note: id }, ...(id === "long" ? { seconds: 600 } : {}) })));
    await save(LIMITED, "long", { value: { Note: "new" } }, time + 600_000);
    time += 30_000;
    expect([await has(PEOPLE, "own"), await has(PEOPLE, "free"), await has(PEOPLE, "short")]).toEqual([false, false, true]);
    await save(LIMITED, "normal", { value: { Note: "new" } }, time + 30_000);
    time += 45_000;
    expect([await has(LIMITED, "long"), await has(LIMITED, "normal")]).toEqual([true, true]);
    time += 540_000;
    expect([await has(LIMITED, "long"), await has(LIMITED, "normal")]).toEqual([false, false]);
  });
});

describe("a stop in the middle of a save", () => {
  const entries = ["a", "b", "c"].map((id) => ({ id, value: 1 }));

  it("tells how many entries changed for a conflict, a refusal and a fault of the store", async () => {
    const at = async (error: unknown, id: string, more: Partial<SaveWork> = {}): Promise<unknown> => saveEntries(work(failsAt(newStore(), id, error), KEYS, more), entries).then(() => "saved", (thrown: unknown) => thrown);
    const conflict = Object.assign(new Error("old"), { code: "VERSION_CONFLICT" });
    expect(await at(conflict, "a")).toMatchObject(refusal("CONFLICT", /^Another person or program changed the key "a" after your read\./));
    expect(await at(conflict, "b")).toMatchObject({ ...refusal("CONFLICT", 'Another person or program changed an entry during your call. 1 of 3 entries changed, and the key "b" and each entry after it did not. Read the entries again.'), cause: conflict });
    const refused = new DatastoreRefusal("BAD_ROWS", "The value is too long");
    expect(await at(refused, "a")).toMatchObject(refusal("BAD_ENTRY", 'The key "a": The value is too long. Nothing changed.'));
    expect(await at(refused, "c")).toMatchObject(refusal("BAD_ENTRY", '2 of 3 entries changed, and the key "c" and each entry after it did not. Read the entries again. The reason: The value is too long.'));
    const fault = new Error("the disk is full");
    const reasonOf = (error: unknown): "busy" | undefined => (error === fault ? "busy" : undefined);
    // A fault before the first write changed nothing, so the host gives its usual words for it.
    expect(await at(fault, "a", { reasonOf })).toBe(fault);
    expect(await at(fault, "b")).toBe(fault);
    expect(await at(null, "b", { reasonOf })).toBe(null);
    const stopped = await at(fault, "b", { reasonOf });
    expect(stopped).toBeInstanceOf(StoreUnavailable);
    expect(stopped).toMatchObject({ reason: "busy", cause: fault, message: expect.stringContaining("1 of 3 entries changed") });
  });

  it("gives the name of a field and not its id for a value that the catalog refuses", async () => {
    const error: unknown = await saveEntries(work(newStore()), [{ id: "a", value: { Name: "Ada", Age: "old" } }]).catch((thrown: unknown) => thrown);
    expect(error).toMatchObject(refusal("BAD_ENTRY", /^The document "a": .*Age.* Nothing changed\.$/));
    expect((error as Error).message).not.toContain(AGE.id);
  });

  it("writes each entry before the stop and no entry after it, for each place of the stop", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 1, max: 6 }), fc.nat(7), async (count, stop) => {
        const store = newStore();
        const ids = Array.from({ length: count }, (_, at) => `k${at}`);
        const fault = new Error("cut");
        const save = saveEntries(work(failsAt(store, `k${stop}`, fault), KEYS, { reasonOf: () => "busy" }), ids.map((id) => ({ id, value: 1 })));
        if (stop >= count) await save;
        else await expect(save).rejects.toMatchObject(stop === 0 ? { message: "cut" } : { reason: "busy", cause: fault });
        expect((await entrySource(store, KEYS).page({ limit: 9 })).map(({ id }) => id)).toEqual(ids.slice(0, stop));
      }),
      { seed: seedOf("datastore-entries-stop"), numRuns: 40 },
    );
  });
});

describe("deleteEntries", () => {
  const filled = async (one = KEYS): Promise<Datastore<SchemaChange>> => {
    const store = newStore();
    await saveEntries(work(store, one), ["a", "b"].map((id) => ({ id, value: one === KEYS ? 1 : { Name: id } })));
    return store;
  };
  const entriesOf = async (store: EntryStore, one: typeof PEOPLE): Promise<{ id: string; version: string }[]> => (await entrySource(store, one).page({ limit: 9 })).map(({ id, version }) => ({ id, version }));

  it("deletes the entries with their versions, and refuses an old version before the first delete", async () => {
    const store = await filled();
    const [a, b] = await entriesOf(store, KEYS);
    await expect(deleteEntries(work(store, KEYS), [a!, { id: "b", version: "old" }])).rejects.toMatchObject(refusal("CONFLICT", /^Another person or program changed the key "b" after your read\./));
    expect(await entriesOf(store, KEYS)).toHaveLength(2);
    expect([await deleteEntries(work(store, KEYS), [a!, b!]), await entriesOf(store, KEYS)]).toEqual([2, []]);
  });

  it("refuses an id that is in the call two times, before the first delete", async () => {
    const store = newStore();
    await saveEntries(work(store, KEYS), [{ id: "a", value: 1 }]);
    const version = await versionOf(store, KEYS, "a");
    await expect(deleteEntries(work(store, KEYS), [{ id: "a", version }, { id: "a", version }])).rejects.toMatchObject(refusal("BAD_ENTRY", 'The call has the key "a" two times. Nothing changed.'));
    expect(await versionOf(store, KEYS, "a")).toBe(version);
  });

  it("needs the right to write each field, and gives no name of a field that the caller does not see", async () => {
    const store = await filled(PEOPLE);
    const entries = await entriesOf(store, PEOPLE);
    const words = 'You have no right to write a field of "People", so you cannot delete its entries. Nothing changed.';
    const refusedAs = async (more: Partial<EntryWork>): Promise<unknown> => deleteEntries(work(store, PEOPLE, more), entries).catch((error: unknown) => error);
    expect(await refusedAs({ canWrite: ({ id }) => id !== AGE.id })).toMatchObject({ ...refusal("NO_RIGHT", words), field: AGE });
    const hidden = await refusedAs({ part: without(AGE.id) });
    expect(hidden).toMatchObject(refusal("NO_RIGHT", words));
    expect(hidden).toBeInstanceOf(EntryRefusal);
    expect((hidden as EntryRefusal).field).toBeUndefined();
    expect(await entriesOf(store, PEOPLE)).toHaveLength(2);
  });
});

describe("the telemetry of a save and a delete", () => {
  it("gives one operation to each call, also to a refusal before the first write, and no id or value", async () => {
    const capture = captureTelemetry();
    const unregister = capture.register();
    try {
      const store = newStore();
      await saveEntries(work(store, KEYS), [{ id: "secret-a", value: "secret-1" }, { id: "secret-b", value: 2 }]);
      await expect(saveEntries(work(store, KEYS), [{ id: "secret-a", value: "secret-3" }])).rejects.toMatchObject({ code: "CONFLICT" });
      await deleteEntries(work(store, KEYS), [{ id: "secret-a", version: await versionOf(store, KEYS, "secret-a") }]);
      await expect(deleteEntries(work(store, PEOPLE, { canWrite: () => false }), [{ id: "secret-a", version: "1" }])).rejects.toMatchObject({ code: "NO_RIGHT" });
      await expect(saveEntries(work(failsAt(store, "secret-c", new Error("secret-4")), KEYS), [{ id: "secret-c", value: 1 }])).rejects.toThrow("secret-4");

      const points = (await capture.metricPoints()).filter(({ name, attributes }) => name === DATASTORE_OPERATION_DURATION && /-entries$/.test(String(attributes[DATASTORE_ATTRIBUTES.operation])));
      expect(points.map(({ attributes }) => [attributes[DATASTORE_ATTRIBUTES.operation], attributes[DATASTORE_ATTRIBUTES.outcome]].join(" ")).sort()).toEqual(["delete-entries ok", "delete-entries refused", "save-entries error", "save-entries ok", "save-entries refused"]);
      const spans = (await capture.spans()).filter(({ name }) => /-entries$/.test(name));
      expect(spans.map(({ name, attributes }) => [name, attributes[DATASTORE_ATTRIBUTES.batchSize]])).toEqual([["datastore.save-entries", 2], ["datastore.save-entries", undefined], ["datastore.delete-entries", 1], ["datastore.delete-entries", undefined], ["datastore.save-entries", undefined]]);
      expect(JSON.stringify([points.map(({ attributes }) => attributes), spans.map(({ name, attributes, events }) => [name, attributes, events])])).not.toContain("secret");
    } finally {
      unregister();
      await capture.shutdown();
    }
  });
});
