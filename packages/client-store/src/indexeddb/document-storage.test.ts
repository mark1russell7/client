/**
 * `IndexedDbStorage` (roadmap CLI-22), with `fake-indexeddb` in Node. The file runs the contract of
 * `CollectionStorage` for the storage, and for a `HybridStorage` whose local copy is in IndexedDB.
 * Then it tests what is particular to IndexedDB: the items, the order and the versions after a new
 * connection, two connections of one database (two tabs), the records that the storage does not
 * trust, the errors of the open, and a `HybridStorage` through a reload of the page.
 */

import { describe, it, expect, vi } from "vitest";
import { IDBDatabase, IDBFactory, IDBIndex, IDBKeyRange } from "fake-indexeddb";
import { InMemoryStorage, type StorageChangeBatch } from "@procedures/collections";
import { describeCollectionStorageContract, type ContractItem } from "@procedures/collections/testing";
import { ms } from "@procedures/client";
import { HybridStorage } from "../storage/hybrid.js";
import { IndexedDbQueueStore, IndexedDbStorage, IndexedDbSyncStateStore, type IdbFactoryLike } from "../indexeddb.js";
import { connectionTo, openRaw, putRaw } from "../../test/indexeddb.js";

type Item = { id?: string; n: number; rev?: string; tags?: string[] };

describeCollectionStorageContract(
  "IndexedDbStorage",
  {
    create: () => new IndexedDbStorage<ContractItem>("contract", { indexedDB: new IDBFactory() }),
    createWithMaxTombstones: (max) => new IndexedDbStorage<ContractItem>("contract", { indexedDB: new IDBFactory(), maxTombstones: max }),
    createWithQueryPolicy: (policy) => new IndexedDbStorage<ContractItem>("contract", { indexedDB: new IDBFactory(), queryPolicy: policy }),
    createWithVersions: (versionOf) => new IndexedDbStorage<ContractItem>("contract", { indexedDB: new IDBFactory(), versionOf }),
  },
  { describe, it },
);

// The local copy of a HybridStorage in IndexedDB: the local copy and the remote have the same versionOf (roadmap CLI-16)
for (const mode of ["write-back", "local-only"] as const) {
  describeCollectionStorageContract(
    `HybridStorage (${mode}, a local copy in IndexedDB)`,
    {
      create: () =>
        new HybridStorage<ContractItem>(new InMemoryStorage<ContractItem>(), {
          mode,
          syncInterval: ms(0),
          local: new IndexedDbStorage<ContractItem>("contract-local", { indexedDB: new IDBFactory() }),
        }),
      createWithVersions: (versionOf) =>
        new HybridStorage<ContractItem>(new InMemoryStorage<ContractItem>({ versionOf }), {
          mode,
          syncInterval: ms(0),
          versionOf,
          local: new IndexedDbStorage<ContractItem>("contract-local", { indexedDB: new IDBFactory(), versionOf }),
        }),
    },
    { describe, it },
  );
}

describe("IndexedDbStorage (CLI-22)", () => {
  it("keeps the items, their order and the versions for a new connection to the same database", async () => {
    const factory = new IDBFactory();
    const first = new IndexedDbStorage<Item>("users", { indexedDB: factory });
    expect(first.name).toBe("users");
    await first.setBatch([["c", { n: 3 }], ["a", { n: 1 }], ["b", { n: 2 }]]);
    await first.set("a", { n: 10 });
    await first.delete("c");
    await first.set("c", { n: 30 });
    expect(await first.patch("b", { tags: ["x"] })).toEqual({ n: 2, tags: ["x"] });
    const version = (await first.getChangesSince()).version;
    await first.close();

    // A reload of the page: a new storage and a new connection to the same database
    const second = new IndexedDbStorage<Item>("users", { indexedDB: factory });
    const entries = [["a", { n: 10 }], ["b", { n: 2, tags: ["x"] }], ["c", { n: 30 }]];
    expect(await second.getEntries()).toEqual(entries);
    expect(await second.getIds()).toEqual(["a", "b", "c"]);
    expect(await second.size()).toBe(3);
    // The version of the first connection stays valid: a delta, not every item
    const quiet = await second.getChangesSince(version);
    expect(quiet).toEqual({ version, full: false, changed: [], deleted: [] });
    await second.delete("a");
    await second.set("d", { n: 4 });
    const delta = await second.getChangesSince(version);
    expect({ full: delta.full, changed: delta.changed, deleted: delta.deleted }).toEqual({ full: false, changed: [["d", { n: 4 }]], deleted: ["a"] });
    expect(await second.getMetadata()).toEqual({ type: "custom", size: 3, stats: { backend: "indexeddb", database: "users" } });
    await second.close();

    // Another database of the same browser has other items, and another epoch
    const other = new IndexedDbStorage<Item>("orders", { indexedDB: factory });
    expect(await other.getAll()).toEqual([]);
    expect((await other.getChangesSince(version)).full).toBe(true);
    await other.close();
  });

  it("keeps the dropped deletes of the change log through a new connection", async () => {
    const factory = new IDBFactory();
    const first = new IndexedDbStorage<Item>("log", { indexedDB: factory, maxTombstones: 1 });
    await first.setBatch([["a", { n: 1 }], ["b", { n: 2 }], ["c", { n: 3 }]]);
    const start = (await first.getChangesSince()).version;
    await first.delete("a");
    await first.close();
    const second = new IndexedDbStorage<Item>("log", { indexedDB: factory, maxTombstones: 1 });
    expect((await second.getChangesSince(start)).deleted).toEqual(["a"]);
    // The second delete drops the first one: the start version gives every item now
    await second.delete("b");
    expect(await second.getChangesSince(start)).toMatchObject({ full: true, changed: [["c", { n: 3 }]], deleted: [] });
    await second.close();
  });

  it("two connections of one database share the items, the order and the change log, as two tabs do", async () => {
    const factory = new IDBFactory();
    const tab1 = new IndexedDbStorage<Item>("shared", { indexedDB: factory });
    const tab2 = new IndexedDbStorage<Item>("shared", { indexedDB: factory });
    const batches: Array<StorageChangeBatch<Item>> = [];
    tab1.observe((batch) => batches.push(batch));
    await tab1.set("a", { n: 1 });
    const version = (await tab1.getChangesSince()).version;
    await tab2.set("b", { n: 2 });
    await tab1.set("c", { n: 3 });
    await tab2.set("a", { n: 10 });
    await Promise.all([tab1.patch("b", { x: 1 }), tab2.patch("b", { y: 2 })]);
    expect(await tab1.getEntries()).toEqual([["a", { n: 10 }], ["b", { n: 2, x: 1, y: 2 }], ["c", { n: 3 }]]);
    expect((await tab2.getChangesSince(version)).changed.map(([id]) => id)).toEqual(["c", "a", "b"]);
    // observe() tells only the writes of its own storage
    expect(batches.flatMap((batch) => batch.map((change) => change.type === "set" && change.id))).toEqual(["a", "c", "b"]);
    await tab1.close();
    await tab2.close();
  });

  it("a write that fails changes nothing: a value without a copy, a patch that cannot apply, and a closed storage", async () => {
    const factory = new IDBFactory();
    const storage = new IndexedDbStorage<unknown>("atomic", { indexedDB: factory });
    await storage.setBatch([["a", { n: 1, tags: ["x"] }]]);
    await expect(storage.setBatch([["b", { n: 2 }], ["c", { f: () => 1 }]])).rejects.toThrow();
    await expect(storage.patch("a", { $set: { "n.deep": 1 } })).rejects.toThrow();
    await expect(storage.patch("a", { $insert: { "tags.5": "y" } })).rejects.toThrow();
    expect(await storage.getEntries()).toEqual([["a", { n: 1, tags: ["x"] }]]);
    await expect(storage.set(7 as unknown as string, 1)).rejects.toThrow(TypeError);
    await storage.close();
    await expect(storage.get("a")).rejects.toThrow("is closed");
    expect(() => storage.observe(() => undefined)).toThrow("is closed");
    expect(await new IndexedDbStorage("atomic", { indexedDB: factory }).getEntries()).toEqual([["a", { n: 1, tags: ["x"] }]]);
  });

  it("checks each record that it reads", async () => {
    const factory = new IDBFactory();
    const storage = new IndexedDbStorage<Item>("odd", { indexedDB: factory });
    await storage.set("ok", { n: 1 });
    await storage.close();
    await putRaw(factory, "odd", "items", [
      // An item without a place in the order
      { value: { id: "no-order", value: { n: 2 } } },
      // An item and a tombstone at the same time
      { value: { id: "both", order: 100, at: 100, deletedAt: 101, value: { n: 3 } } },
    ]);
    const again = new IndexedDbStorage<Item>("odd", { indexedDB: factory });
    await expect(again.get("no-order")).rejects.toThrow('a record that is not an item of an IndexedDbStorage (id "no-order")');
    await expect(again.getAll()).rejects.toThrow("not an item of an IndexedDbStorage (record 2)");
    await expect(again.has("both")).rejects.toThrow("not an item");
    expect(await again.get("ok")).toEqual({ n: 1 });
    await again.close();

    // A counter of another form: the reads of the items work, and the writes and the change log refuse it
    await putRaw(factory, "odd", "log", [{ value: { epoch: 7, seq: 1 }, key: "counter" }]);
    const third = new IndexedDbStorage<Item>("odd", { indexedDB: factory });
    await expect(third.set("x", { n: 1 })).rejects.toThrow("no counter of an IndexedDbStorage");
    await expect(third.getChangesSince()).rejects.toThrow("no counter of an IndexedDbStorage");
    expect(await third.get("ok")).toEqual({ n: 1 });
    expect(await third.has("x")).toBe(false);
    await third.close();
  });

  it("refuses a limit of the change log that is not a whole number, and keeps each delete with Infinity", async () => {
    const indexedDB = new IDBFactory();
    for (const maxTombstones of [Number.NaN, -1, 1.5, "3" as unknown as number]) {
      expect(() => new IndexedDbStorage("limits", { indexedDB, maxTombstones }), String(maxTombstones)).toThrow(RangeError);
    }
    const storage = new IndexedDbStorage<Item>("limits", { indexedDB, maxTombstones: Number.POSITIVE_INFINITY });
    await storage.set("a", { n: 1 });
    const { version } = await storage.getChangesSince();
    await storage.delete("a");
    expect(await storage.getChangesSince(version)).toMatchObject({ full: false, deleted: ["a"] });
  });

  it("writes the values that the caller gave, also when the caller changes them before the write", async () => {
    const storage = new IndexedDbStorage<Item>("copies", { indexedDB: new IDBFactory() });
    await storage.setBatch([["a", { n: 1 }], ["b", { n: 2 }], ["c", { n: 3 }]]);
    const fields = { n: 10 };
    const patched = storage.patch("a", fields);
    fields.n = 99;
    await patched;
    expect(await storage.get("a")).toEqual({ n: 10 });

    const ids = ["a", "b"];
    const deleted = storage.deleteBatch(ids);
    ids[0] = "c";
    ids.length = 1;
    expect(await deleted).toBe(2);
    expect(await storage.getIds()).toEqual(["c"]);
  });

  it("gives the same delta with a key range and with a cursor, and the range needs one request", async () => {
    const storage = new IndexedDbStorage<Item>("delta", { indexedDB: new IDBFactory() });
    await storage.setBatch(Array.from({ length: 30 }, (_, n): [string, Item] => [`id${n}`, { n }]));
    const { version } = await storage.getChangesSince();
    await storage.set("id7", { n: 70 });
    await storage.delete("id3");
    await storage.set("new", { n: 1 });
    await storage.delete("id9");
    await storage.set("id1", { n: 10 });
    const expected = { full: false, changed: [["id7", { n: 70 }], ["new", { n: 1 }], ["id1", { n: 10 }]], deleted: ["id3", "id9"] };
    expect(await storage.getChangesSince(version)).toMatchObject(expected);

    vi.stubGlobal("IDBKeyRange", IDBKeyRange);
    const cursors = vi.spyOn(IDBIndex.prototype, "openCursor");
    try {
      expect(await storage.getChangesSince(version)).toMatchObject(expected);
      expect(cursors).not.toHaveBeenCalled();
    } finally {
      cursors.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it("clears the items without a read of their values", async () => {
    const storage = new IndexedDbStorage<Item>("clear", { indexedDB: new IDBFactory() });
    await storage.setBatch([["b", { n: 2 }], ["a", { n: 1 }]]);
    const { version } = await storage.getChangesSince();
    const values = vi.spyOn(IDBIndex.prototype, "getAll");
    try {
      await storage.clear();
      expect(values).not.toHaveBeenCalled();
    } finally {
      values.mockRestore();
    }
    expect(await storage.getChangesSince(version)).toMatchObject({ full: false, changed: [], deleted: ["b", "a"] });
  });

  it("gives the durability of the options to each transaction, and the queue store waits for the disk", async () => {
    const indexedDB = new IDBFactory();
    const transactions = vi.spyOn(IDBDatabase.prototype, "transaction");
    const durability = async (write: () => Promise<unknown>): Promise<unknown> => {
      transactions.mockClear();
      await write();
      return transactions.mock.calls.at(-1)?.[2];
    };
    try {
      expect(await durability(() => new IndexedDbStorage<Item>("d1", { indexedDB }).set("a", { n: 1 }))).toEqual({ durability: "default" });
      expect(await durability(() => new IndexedDbStorage<Item>("d2", { indexedDB, durability: "strict" }).set("a", { n: 1 }))).toEqual({ durability: "strict" });
      expect(await durability(() => new IndexedDbQueueStore("d3", { indexedDB }).clear())).toEqual({ durability: "strict" });
      expect(await durability(() => new IndexedDbQueueStore("d4", { indexedDB, durability: "relaxed" }).clear())).toEqual({ durability: "relaxed" });
    } finally {
      transactions.mockRestore();
    }
  });

  it("refuses a database of the same name without its object stores, a name that is empty, and a browser without IndexedDB", async () => {
    const factory = new IDBFactory();
    // The database of a queue store has the object store operations only
    const db = await openRaw(factory, "taken", (raw) => raw.createObjectStore("operations", { autoIncrement: true }));
    db.close();
    await expect(new IndexedDbStorage("taken", { indexedDB: factory }).getAll()).rejects.toThrow("has no object store items");
    expect(() => new IndexedDbStorage("")).toThrow(TypeError);
    // Node has no indexedDB in its global scope
    await expect(new IndexedDbStorage("users").size()).rejects.toThrow("IndexedDB is not available");

    // A failed open tries again at the next operation
    let tries = 0;
    const flaky: IdbFactoryLike = {
      open: (name, version) => {
        tries++;
        if (tries === 1) throw new Error("the browser refuses IndexedDB now");
        return factory.open(name, version);
      },
    };
    const storage = new IndexedDbStorage<Item>("flaky", { indexedDB: flaky });
    await expect(storage.set("a", { n: 1 })).rejects.toThrow("refuses IndexedDB");
    await storage.set("a", { n: 1 });
    expect(await storage.get("a")).toEqual({ n: 1 });
    await storage.close();
  });
});

describe("HybridStorage over IndexedDbStorage: a reload of the page (CLI-22)", () => {
  it("a new storage in local-only mode reads the items of the last run, and sends the queue later", async () => {
    const factory = new IDBFactory();
    const remote = new InMemoryStorage<Item>();
    const options = { syncOnInit: false, syncInterval: ms(0) } as const;
    const first = new HybridStorage<Item>(connectionTo(remote), {
      ...options,
      mode: "local-only",
      local: new IndexedDbStorage<Item>("items", { indexedDB: factory }),
      queueStore: new IndexedDbQueueStore("items-queue", { indexedDB: factory }),
    });
    await first.set("a", { n: 1 });
    await first.setBatch([["b", { n: 2 }], ["c", { n: 3 }]]);
    await first.delete("c");
    await first.close();

    const second = new HybridStorage<Item>(connectionTo(remote), {
      ...options,
      mode: "local-only",
      local: new IndexedDbStorage<Item>("items", { indexedDB: factory }),
      queueStore: new IndexedDbQueueStore("items-queue", { indexedDB: factory }),
    });
    expect(await second.getEntries()).toEqual([["a", { n: 1 }], ["b", { n: 2 }]]);
    expect(await second.query({ n: { $gt: 1 } })).toEqual([["b", { n: 2 }]]);
    expect(await remote.size()).toBe(0);
    await second.setMode("write-through");
    expect(await remote.getEntries()).toEqual([["a", { n: 1 }], ["b", { n: 2 }]]);
    await second.close();
    expect(await new IndexedDbStorage<Item>("items", { indexedDB: factory }).getEntries()).toEqual([["a", { n: 1 }], ["b", { n: 2 }]]);
  });

  it("keeps the local copy and the sync state: the first pull after the reload asks only for the changes", async () => {
    const factory = new IDBFactory();
    const data = new InMemoryStorage<Item>({ versionOf: (item) => item.rev });
    const sinces: Array<string | undefined> = [];
    const remote = connectionTo(data);
    const getChangesSince = remote.getChangesSince!.bind(remote);
    remote.getChangesSince = (since?: string) => {
      sinces.push(since);
      return getChangesSince(since);
    };
    const versionOf = (item: Item): string | undefined => item.rev;
    const open = (): HybridStorage<Item> =>
      new HybridStorage<Item>(remote, {
        syncInterval: ms(0),
        versionOf,
        local: new IndexedDbStorage<Item>("docs", { indexedDB: factory, versionOf }),
        queueStore: new IndexedDbQueueStore("docs-queue", { indexedDB: factory }),
        syncState: new IndexedDbSyncStateStore("docs-sync", { indexedDB: factory }),
      });
    await data.set("r", { n: 0, rev: "r0" });
    const first = open();
    expect(await first.getEntries()).toEqual([["r", { n: 0, rev: "r0" }]]);
    await first.set("a", { n: 1, rev: "r1" });
    await first.syncFromRemote();
    await first.close();
    const cursor = (await data.getChangesSince()).version;

    sinces.length = 0;
    await data.set("b", { n: 2, rev: "r2" });
    const second = open();
    expect(await second.getEntries()).toEqual([["r", { n: 0, rev: "r0" }], ["a", { n: 1, rev: "r1" }], ["b", { n: 2, rev: "r2" }]]);
    expect(sinces).toEqual([cursor]);
    // The precondition of a caller goes to the local copy in IndexedDB (roadmap CLI-16)
    await expect(second.set("a", { n: 9, rev: "r9" }, { expectedVersion: "r0" })).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    await second.close();
  });

  it('capture: "observe" queues the writes of the application to the IndexedDbStorage, and sends them', async () => {
    const factory = new IDBFactory();
    const remote = new InMemoryStorage<Item>();
    const local = new IndexedDbStorage<Item>("app", { indexedDB: factory });
    const hybrid = new HybridStorage<Item>(connectionTo(remote), { syncInterval: ms(0), local, capture: "observe", origin: "tab-1" });
    await hybrid.getAll();
    const origins: Array<string | undefined> = [];
    remote.observe((batch) => origins.push(...batch.map((change) => change.origin)));
    // The application writes to its local copy directly
    await local.set("a", { n: 1 }, { origin: "app" });
    await local.patch("a", { n: 2 }, { origin: "app" });
    await vi.waitFor(async () => expect(await remote.get("a")).toEqual({ n: 2 }));
    await vi.waitFor(() => expect(hybrid.getStatus()).toMatchObject({ pendingChanges: 0, syncing: false }));
    expect(origins.every((origin) => origin === "tab-1")).toBe(true);
    // An own write of the storage is not captured a second time
    await hybrid.set("b", { n: 3 });
    expect(await remote.getEntries()).toEqual([["a", { n: 2 }], ["b", { n: 3 }]]);
    await hybrid.close();
  });
});
