/**
 * `SignalDbStorage` (roadmap CLI-23). The file runs the contract of `CollectionStorage` for the
 * storage over a SignalDB collection in memory. Then it tests what is particular to SignalDB: the
 * form of the items, the changes that the app makes directly on the collection, the load of the
 * persistence, the validators of the collection, the items that the storage does not trust and
 * the close.
 *
 * The file runs one time on SignalDB 1 and one time on SignalDB 2 (refer to `vitest.config.ts`). A write
 * of the app gives a promise in SignalDB 2, so each test waits for it.
 */

import { describe, it, expect, vi } from "vitest";
import { Collection } from "@signaldb/core";
import type { StorageChangeBatch } from "@procedures/collections";
import { describeCollectionStorageContract, type ContractItem } from "@procedures/collections/testing";
import { SignalDbStorage, VALUE_FIELD, documentCodec, type SignalDbItem, type SignalDbItemCodec } from "./index.js";
import { SECOND, persistenceOf } from "../test/persistence.js";

type Doc = { id: string; title: string; done?: boolean; rev?: string };

describeCollectionStorageContract(
  "SignalDbStorage",
  {
    create: () => new SignalDbStorage<ContractItem>(new Collection()),
    createWithQueryPolicy: (policy) => new SignalDbStorage<ContractItem>(new Collection(), { queryPolicy: policy }),
    createWithVersions: (versionOf) => new SignalDbStorage<ContractItem>(new Collection(), { versionOf }),
  },
  { describe, it },
);

/** The items of the collection as SignalDB keeps them. */
function itemsOf(collection: Collection<any, any>): unknown[] {
  return collection.find({}, { reactive: false }).fetch();
}

describe("SignalDbStorage: the form of the items (CLI-23)", () => {
  it("keeps a document whose id is its key as the item, so the cursors and the selectors of the app read it", async () => {
    const collection = new Collection<Doc>();
    const storage = new SignalDbStorage<Doc>(collection);
    await storage.set("a", { id: "a", title: "Write", done: false });
    await storage.setBatch([["b", { id: "b", title: "Test", done: true }]]);
    expect(itemsOf(collection)).toEqual([
      { id: "a", title: "Write", done: false },
      { id: "b", title: "Test", done: true },
    ]);
    expect(collection.find({ done: true }).fetch()).toEqual([{ id: "b", title: "Test", done: true }]);
    expect(collection.findOne({ id: "a" })?.title).toBe("Write");
    await storage.close();
  });

  it("puts each other value into an envelope, and each value comes back as it was", async () => {
    const collection = new Collection<any>();
    const storage = new SignalDbStorage<unknown>(collection);
    const values: Array<[string, unknown]> = [
      ["no-id", { title: "no id" }],
      ["other-id", { id: "x", title: "another id" }],
      ["reserved", { id: "reserved", [VALUE_FIELD]: 1 }],
      ["list", [1, 2]],
      ["null", null],
      ["text", "plain"],
    ];
    await storage.setBatch(values);
    expect(itemsOf(collection)).toEqual(values.map(([id, value]) => ({ id, [VALUE_FIELD]: value })));
    expect(await storage.getEntries()).toEqual(values);
    await storage.close();
  });

  it("documentCodec() takes another field for the envelope, and refuses the field id", () => {
    const codec = documentCodec<unknown>("$v");
    expect(codec.toItem("a", 5)).toEqual({ id: "a", $v: 5 });
    expect(codec.fromItem({ id: "a", $v: 5 })).toBe(5);
    expect(() => documentCodec("id")).toThrow(TypeError);
    expect(() => documentCodec("")).toThrow(TypeError);
  });

  it("takes the codec of the app: Mongo documents with _id in the items of SignalDB with id", async () => {
    type Public = { _id: string; title: string };
    const codec: SignalDbItemCodec<Public> = {
      toItem: (id, { _id, ...rest }) => ({ ...rest, id: _id ?? id }),
      fromItem: ({ id, ...rest }) => ({ _id: id, ...(rest as { title: string }) }),
    };
    const collection = new Collection<any>();
    const storage = new SignalDbStorage<Public>(collection, { codec });
    await storage.set("a", { _id: "a", title: "Write" });
    expect(itemsOf(collection)).toEqual([{ id: "a", title: "Write" }]);
    await collection.insert({ id: "b", title: "Test" });
    expect(await storage.getAll()).toEqual([
      { _id: "a", title: "Write" },
      { _id: "b", title: "Test" },
    ]);
    // An item whose id is not the key of the entry would break the collection
    await expect(storage.set("c", { _id: "d", title: "Wrong" })).rejects.toThrow(/gave no item with the id "c"/);
    expect(await storage.has("c")).toBe(false);
    await storage.close();
  });

  it("refuses an item of the collection without a string id", async () => {
    const collection = new Collection<any>();
    await collection.insert({ id: 7, title: "a number" });
    const storage = new SignalDbStorage<unknown>(collection);
    await expect(storage.getAll()).rejects.toThrow(/without a string id/);
    await storage.close();
  });

  it("refuses a value that is not a collection", () => {
    expect(() => new SignalDbStorage({} as never)).toThrow(TypeError);
  });
});

describe("SignalDbStorage: the changes of the app on the collection (CLI-23)", () => {
  it("observe() gives each change that the app makes directly on the collection, with no origin", async () => {
    const collection = new Collection<Doc>();
    const storage = new SignalDbStorage<Doc>(collection);
    const batches: unknown[] = [];
    const stop = storage.observe((batch) => batches.push(batch));
    await collection.insert({ id: "a", title: "Write" });
    await collection.insert({ id: "b", title: "Test" });
    await collection.updateOne({ id: "a" }, { $set: { done: true } });
    await collection.replaceOne({ id: "b" }, { id: "b", title: "Test again" });
    await collection.removeOne({ id: "a" });
    expect(batches).toEqual([
      [{ type: "set", id: "a", value: { id: "a", title: "Write" } }],
      [{ type: "set", id: "b", value: { id: "b", title: "Test" } }],
      [{ type: "set", id: "a", value: { id: "a", title: "Write", done: true } }],
      [{ type: "set", id: "b", value: { id: "b", title: "Test again" } }],
      [{ type: "delete", id: "a" }],
    ]);
    // A batch is a copy: an observer cannot change the item of the collection
    storage.observe((batch) => {
      for (const change of batch) if (change.type === "set") change.value.title = "changed by an observer";
    });
    await collection.insert({ id: "c", title: "Ship" });
    expect(collection.findOne({ id: "c" })?.title).toBe("Ship");
    stop();
    await storage.close();
  });

  it("observe() gives one batch for each write of the storage, with its origin, and not the events of the write", async () => {
    const collection = new Collection<Doc>();
    const storage = new SignalDbStorage<Doc>(collection);
    const batches: StorageChangeBatch<Doc>[] = [];
    storage.observe((batch) => void batches.push(batch));
    await storage.setBatch(
      [
        ["a", { id: "a", title: "Write" }],
        ["b", { id: "b", title: "Test" }],
      ],
      { origin: "sync" },
    );
    await storage.patch("a", { done: true }, { origin: "app" });
    await storage.clear({ origin: "reset" });
    expect(batches).toEqual([
      [
        { type: "set", id: "a", value: { id: "a", title: "Write" }, origin: "sync" },
        { type: "set", id: "b", value: { id: "b", title: "Test" }, origin: "sync" },
      ],
      [{ type: "set", id: "a", value: { id: "a", title: "Write", done: true }, origin: "app" }],
      [{ type: "clear", origin: "reset" }],
    ]);
    await storage.close();
  });

  it("listens to the collection only while an observer is there", async () => {
    const collection = new Collection<Doc>();
    const before = collection.listenerCount("added");
    const storage = new SignalDbStorage<Doc>(collection);
    // With SignalDB 1, the storage also listens until the end of the first load
    await storage.size();
    expect(collection.listenerCount("added")).toBe(before);
    const stopFirst = storage.observe(() => undefined);
    const stopSecond = storage.observe(() => undefined);
    expect(collection.listenerCount("added")).toBe(before + 1);
    stopFirst();
    stopFirst();
    expect(collection.listenerCount("added")).toBe(before + 1);
    stopSecond();
    expect(collection.listenerCount("added")).toBe(before);
    storage.observe(() => undefined);
    await storage.close();
    expect(collection.listenerCount("added")).toBe(before);
    expect(collection.listenerCount("removed")).toBe(before);
  });

  it("gives a changed item that it cannot read to onObserverError, and the write of the app does not fail", async () => {
    const collection = new Collection<any>();
    const errors: unknown[] = [];
    const storage = new SignalDbStorage<unknown>(collection, { onObserverError: (error) => errors.push(error) });
    const batches: unknown[] = [];
    storage.observe((batch) => batches.push(batch));
    expect(await collection.insert({ id: 7, title: "a number" })).toBe(7);
    expect(batches).toEqual([]);
    expect(String(errors[0])).toMatch(/without a string id/);
    await storage.close();
  });
});

describe("SignalDbStorage: the collection of the app (CLI-23)", () => {
  it("waits for the load of the persistence before each operation", async () => {
    let release!: () => void;
    const loaded = new Promise<void>((resolve) => (release = resolve));
    const persistence = persistenceOf<Doc>({
      load: async () => {
        await loaded;
        return [{ id: "saved", title: "From the last run" }];
      },
    });
    const collection = new Collection<Doc, string>({ persistence });
    const storage = new SignalDbStorage<Doc>(collection);
    const read = storage.getAll();
    const write = storage.set("new", { id: "new", title: "After the load" });
    let done = false;
    void read.then(() => (done = true));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(done).toBe(false);
    release();
    expect(await read).toEqual([{ id: "saved", title: "From the last run" }]);
    await write;
    expect(await storage.getAll()).toEqual([
      { id: "saved", title: "From the last run" },
      { id: "new", title: "After the load" },
    ]);
    await storage.close();
  });

  it("operates in memory after a failed load of the persistence, as the collection does", async () => {
    const persistence = persistenceOf<Doc>({
      load: async () => {
        throw new Error("no IndexedDB");
      },
    });
    // SignalDB 2 prints the error of a load that no handler takes
    const printed = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const collection = new Collection<Doc, string>({ persistence });
    const storage = new SignalDbStorage<Doc>(collection);
    await storage.set("a", { id: "a", title: "In memory" });
    expect(await storage.get("a")).toEqual({ id: "a", title: "In memory" });
    await storage.close();
    printed.mockRestore();
  });

  it("close() leaves the collection open with its items, and a new storage reads them", async () => {
    const collection = new Collection<Doc>();
    const first = new SignalDbStorage<Doc>(collection);
    await first.set("a", { id: "a", title: "Keep" });
    const batches: unknown[] = [];
    first.observe((batch) => batches.push(batch));
    await first.close();
    await collection.insert({ id: "b", title: "After the close" });
    expect(batches).toEqual([]);
    const second = new SignalDbStorage<Doc>(collection);
    expect(await second.getEntries()).toEqual([
      ["a", { id: "a", title: "Keep" }],
      ["b", { id: "b", title: "After the close" }],
    ]);
    await second.close();
  });

  it("a close during the load of the persistence rejects the operations that wait", async () => {
    let release!: () => void;
    const loaded = new Promise<void>((resolve) => (release = resolve));
    const persistence = persistenceOf<Doc>({
      load: async () => {
        await loaded;
        return [];
      },
    });
    const storage = new SignalDbStorage<Doc>(new Collection<Doc, string>({ persistence }));
    const write = storage.set("a", { id: "a", title: "Too late" });
    await storage.close();
    release();
    await expect(write).rejects.toThrow(/closed/);
  });

  it("a validator of the collection that refuses one item of setBatch() changes nothing, and the collection still operates", async () => {
    const collection = new Collection<Doc>();
    collection.on("validate", (item) => {
      if (item.title === "") throw new Error("A title is necessary");
    });
    const storage = new SignalDbStorage<Doc>(collection);
    await storage.set("a", { id: "a", title: "Keep" });
    await expect(
      storage.setBatch([
        ["a", { id: "a", title: "Changed" }],
        ["b", { id: "b", title: "" }],
      ]),
    ).rejects.toThrow("A title is necessary");
    expect(await storage.getEntries()).toEqual([["a", { id: "a", title: "Keep" }]]);
    // The batch of the collection ended: the indexes and the cursors operate
    await collection.insert({ id: "c", title: "New" });
    expect(collection.findOne({ id: "c" })?.title).toBe("New");
    expect(await storage.getBatch(["a", "c"])).toEqual(
      new Map([
        ["a", { id: "a", title: "Keep" }],
        ["c", { id: "c", title: "New" }],
      ]),
    );
    await storage.close();
  });

  it("gives each item of setBatch() to the validators of an insert and of a replacement, and a refusal changes nothing", async () => {
    const collection = new Collection<Doc>();
    const events = collection as unknown as { on(event: string, listener: (...items: Doc[]) => void): void };
    const storage = new SignalDbStorage<Doc>(collection);
    await storage.set("a", { id: "a", title: "Keep" });
    const inserted: string[] = [];
    const replaced: string[][] = [];
    events.on("validate.insert", (item) => void inserted.push(item!.id));
    events.on("validate.replace", (item, previous) => {
      replaced.push([previous!.title, item!.title]);
      if (item!.title === "") throw new Error("A title is necessary");
    });
    await expect(
      storage.setBatch([
        ["b", { id: "b", title: "B" }],
        ["a", { id: "a", title: "" }],
      ]),
    ).rejects.toThrow("A title is necessary");
    expect(inserted).toEqual(["b"]);
    expect(replaced).toEqual([["Keep", ""]]);
    expect(await storage.getEntries()).toEqual([["a", { id: "a", title: "Keep" }]]);
    await storage.close();
  });

  it("an error of a listener of the app in a batch ends the batch of the collection, and the write rejects", async () => {
    const collection = new Collection<Doc>();
    const storage = new SignalDbStorage<Doc>(collection);
    await storage.setBatch([
      ["a", { id: "a", title: "A" }],
      ["b", { id: "b", title: "B" }],
    ]);
    const batches: StorageChangeBatch<Doc>[] = [];
    storage.observe((batch) => void batches.push(batch));
    // A listener of the app that throws in the removal of the second item: SignalDB removed the item before its event
    let removals = 0;
    const failing = (): void => {
      if (++removals === 2) throw new Error("the listener of the app failed");
    };
    collection.on("removed", failing);
    await expect(storage.deleteBatch(["a", "b"])).rejects.toThrow("the listener of the app failed");
    collection.off("removed", failing);
    // The observers get the change before the error
    expect(batches[0]?.[0]).toEqual({ type: "delete", id: "a" });
    await collection.insert({ id: "c", title: "C" });
    expect(collection.find({}).count()).toBe(1);
    await storage.close();
  });

  it("the cursor of the app sees the writes of the storage", async () => {
    const collection = new Collection<Doc>();
    const storage = new SignalDbStorage<Doc>(collection);
    const seen: string[] = [];
    const cursor = collection.find({ done: true });
    cursor.observeChanges({ added: (item) => seen.push(item.id) }, true);
    await storage.set("a", { id: "a", title: "Open", done: false });
    await storage.patch("a", { done: true });
    await vi.waitFor(() => expect(seen).toEqual(["a"]));
    cursor.cleanup();
    await storage.close();
  });

  it("gives the name of the collection and the metadata", async () => {
    const collection = new Collection<Doc>({ name: "todos" });
    const storage = new SignalDbStorage<Doc>(collection);
    await storage.set("a", { id: "a", title: "Write" });
    expect(storage.name).toBe("todos");
    expect(await storage.getMetadata()).toEqual({ type: "custom", size: 1, stats: { backend: "signaldb", collection: "todos" } });
    await storage.close();
  });

  it("the items of a codec are SignalDbItem objects", () => {
    const item: SignalDbItem = documentCodec<Doc>().toItem("a", { id: "a", title: "Write" });
    expect(item).toEqual({ id: "a", title: "Write" });
  });
});

/** The next task: each promise that is ready runs before it. */
const nextTask = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

describe("SignalDbStorage: the first load of the persistence", () => {
  it("keeps the writes that the app makes while a read of the persistence is open", async () => {
    const saved = new Map<string, Doc>([
      ["old", { id: "old", title: "Old" }],
      ["gone", { id: "gone", title: "Gone" }],
    ]);
    let writes = 0;
    let collection!: Collection<Doc, string>;
    const pending: unknown[] = [];
    const persistence = persistenceOf<Doc>({
      load: async () => {
        // The read has its result. Then the app writes, before the collection gets the result.
        const items = [...saved.values()].map((item) => ({ ...item }));
        await nextTask();
        const id = `w${++writes}`;
        pending.push(collection.insert({ id, title: "A write during the load" }));
        if (collection.findOne({ id: "old" })) pending.push(collection.updateOne({ id: "old" }, { $set: { title: `Changed by ${id}` } }));
        if (collection.findOne({ id: "gone" })) pending.push(collection.removeOne({ id: "gone" }));
        await nextTask();
        return items;
      },
      saved,
    });
    collection = new Collection<Doc, string>({ persistence });
    const storage = new SignalDbStorage<Doc>(collection);
    const batches: StorageChangeBatch<Doc>[] = [];
    storage.observe((batch) => void batches.push(batch));
    const ids = (await storage.getAll()).map((item) => item.id);
    await Promise.all(pending);
    const expected = Array.from({ length: writes }, (_, index) => `w${index + 1}`);
    expect(ids).toEqual(expect.arrayContaining(expected));
    // SignalDB 1 reads two times, so the app sees the items of the first read. SignalDB 2 reads one time.
    if (writes > 1) {
      expect((await storage.get("old"))?.title).toBe(`Changed by w${writes}`);
      expect(await storage.has("gone")).toBe(false);
    }
    // The persistence also has each write
    await vi.waitFor(() => expect([...saved.keys()]).toEqual(expect.arrayContaining(expected)));
    if (writes > 1) await vi.waitFor(() => expect(saved.has("gone")).toBe(false));
    // The observers get each write of the app one time
    const told = batches.flat().filter((change) => change.type === "set" && change.id.startsWith("w"));
    expect(told).toHaveLength(writes);
    await storage.close();
  });

  // The guard is for SignalDB 1 only. SignalDB 2 keeps these writes itself.
  it.skipIf(SECOND)("gives a lost write that the collection refuses to onObserverError, and the storage operates", async () => {
    let refuse = false;
    let collection!: Collection<Doc, string>;
    const persistence = persistenceOf<Doc>({
      load: async () => {
        await nextTask();
        if (!collection.findOne({ id: "w" })) collection.insert({ id: "w", title: "A write during the load" });
        refuse = true;
        return [{ id: "old", title: "Old" }];
      },
    });
    collection = new Collection<Doc, string>({ persistence });
    const write = collection.replaceOne.bind(collection);
    collection.replaceOne = ((...args: Parameters<typeof write>) => {
      if (refuse) throw new Error("The collection refuses the item");
      return write(...args);
    }) as typeof collection.replaceOne;
    const errors: unknown[] = [];
    const storage = new SignalDbStorage<Doc>(collection, { onObserverError: (error) => void errors.push(error) });
    expect((await storage.getAll()).map((item) => item.id)).toEqual(["old"]);
    expect(errors).toEqual([new Error("The collection refuses the item")]);
    refuse = false;
    await storage.set("b", { id: "b", title: "B" });
    expect(await storage.has("b")).toBe(true);
    await storage.close();
  });

  it("keeps an item away that the app added and removed during the load", async () => {
    let collection!: Collection<Doc, string>;
    const pending: unknown[] = [];
    const persistence = persistenceOf<Doc>({
      load: async () => {
        pending.push(collection.insert({ id: "short", title: "Short" }));
        pending.push(collection.removeOne({ id: "short" }));
        await nextTask();
        return [{ id: "old", title: "Old" }];
      },
    });
    collection = new Collection<Doc, string>({ persistence });
    const storage = new SignalDbStorage<Doc>(collection);
    expect((await storage.getAll()).map((item) => item.id)).toEqual(["old"]);
    await Promise.all(pending);
    await storage.close();
  });
});

describe("SignalDbStorage: the writes of the storage and of the app at the same time", () => {
  /** A collection whose persistence takes a task for each save. SignalDB 2 sends its events after the save. */
  const slowCollection = (): Collection<Doc, string> => new Collection<Doc, string>({ persistence: persistenceOf<Doc>({ load: async () => [], save: nextTask }) });

  it("tells the changes of one id in their order, and only the write of the storage has the origin", async () => {
    const collection = slowCollection();
    const storage = new SignalDbStorage<Doc>(collection);
    await storage.size();
    const told: string[] = [];
    storage.observe((batch) => {
      for (const change of batch) told.push(change.type === "set" ? `${change.id} ${change.value.title} ${change.origin ?? "-"}` : change.type);
    });
    const write = storage.setBatch(
      [
        ["a", { id: "a", title: "Sync" }],
        ["b", { id: "b", title: "Sync" }],
      ],
      { origin: "sync" },
    );
    await vi.waitFor(() => expect(collection.findOne({ id: "b" })).toBeDefined());
    // The app writes the same id again, and one different id
    await Promise.all([collection.replaceOne({ id: "a" }, { id: "a", title: "App" }), collection.insert({ id: "c", title: "App" }), write]);
    expect(told.filter((line) => line.startsWith("a"))).toEqual(["a Sync sync", "a App -"]);
    expect([...told].sort()).toEqual(["a App -", "a Sync sync", "b Sync sync", "c App -"]);
    expect((await storage.get("a"))?.title).toBe("App");
    await storage.close();
  });

  it("a write that a listener of the app makes for a write of the storage comes after it, with no origin", async () => {
    const collection = new Collection<Doc>();
    const answers: unknown[] = [];
    collection.on("added", (item) => void answers.push(collection.updateOne({ id: item.id }, { $set: { done: true } })));
    const storage = new SignalDbStorage<Doc>(collection);
    const told: string[] = [];
    storage.observe((batch) => {
      for (const change of batch) told.push(change.type === "set" ? `${change.id} ${String(change.value.done)} ${change.origin ?? "-"}` : change.type);
    });
    await storage.set("a", { id: "a", title: "Sync" }, { origin: "sync" });
    await Promise.all(answers);
    expect(told).toEqual(["a undefined sync", "a true -"]);
    await storage.close();
  });

  it("runs its writes one at a time, so an expected version sees the write before it", async () => {
    const collection = slowCollection();
    collection.on("validate", () => undefined);
    const storage = new SignalDbStorage<Doc>(collection, { versionOf: (doc) => doc.rev });
    await storage.set("a", { id: "a", title: "First", rev: "r1" });
    const results = await Promise.allSettled([
      storage.set("a", { id: "a", title: "Second", rev: "r2" }, { expectedVersion: "r1" }),
      storage.set("a", { id: "a", title: "Too late", rev: "r3" }, { expectedVersion: "r1" }),
      storage.patch("a", { done: true }),
    ]);
    expect(results.map((result) => result.status)).toEqual(["fulfilled", "rejected", "fulfilled"]);
    expect(await storage.get("a")).toEqual({ id: "a", title: "Second", rev: "r2", done: true });
    await storage.close();
  });

  it("a set of an id two times in one batch keeps the last value", async () => {
    const storage = new SignalDbStorage<Doc>(slowCollection());
    await storage.setBatch([
      ["a", { id: "a", title: "One" }],
      ["a", { id: "a", title: "Two" }],
    ]);
    expect(await storage.getEntries()).toEqual([["a", { id: "a", title: "Two" }]]);
    await storage.close();
  });

  it("each read gives a new copy: a change of a value does not change the item of the collection", async () => {
    const storage = new SignalDbStorage<Doc>(new Collection<Doc>());
    await storage.set("a", { id: "a", title: "Keep" });
    for (const value of [await storage.get("a"), (await storage.getAll())[0], (await storage.getBatch(["a"])).get("a")]) value!.title = "changed";
    expect((await storage.get("a"))?.title).toBe("Keep");
    await storage.close();
  });
});
