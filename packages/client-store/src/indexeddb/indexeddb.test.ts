/**
 * The IndexedDB stores (roadmap R45), with `fake-indexeddb` in Node. The contract of the program
 * stores runs for `IndexedDbProgramStore` in `program-store/backends.test.ts`. This file tests
 * what is particular to IndexedDB: the data after a new connection, the records that a store does
 * not trust, the errors of the open, and the queue store under a `HybridStorage` restart.
 */

import { describe, it, expect, vi } from "vitest";
import { forceCloseDatabase, IDBFactory, IDBObjectStore } from "fake-indexeddb";

import { InMemoryStorage } from "@procedures/collections";
import { ms } from "@procedures/client";
import { HybridStorage } from "../storage/hybrid.js";
import type { QueuedOperation } from "../storage/queue.js";
import type { StoredProgram } from "../program-store/types.js";
import {
  DEFAULT_PROGRAM_DATABASE,
  IdbStoreConnection,
  IndexedDbProgramStore,
  IndexedDbQueueStore,
  IndexedDbSyncStateStore,
  MemoryProgramStore,
  MemoryQueueStore,
  MemorySyncStateStore,
  hasIndexedDb,
  onResult,
  type IdbFactoryLike,
} from "../indexeddb.js";
import { connectionTo, putRaw, type FakeDatabase } from "../../test/indexeddb.js";

function program(key: string, a = 1): StoredProgram {
  return {
    key,
    path: key.split("."),
    program: { $proc: ["client", "add"], input: { a, b: 2 } },
    metadata: { description: `The program ${key}` },
    storedAt: 1_700_000_000_000,
  };
}

/** The object store of the program store, for a database that the test makes. */
const programsStore = (db: FakeDatabase): unknown => db.createObjectStore("programs", { keyPath: "key" });

const operation = (id: string, n: number): QueuedOperation => ({ type: "set", data: { id, value: { n } }, timestamp: n });

describe("IndexedDbProgramStore", () => {
  it("keeps the programs for a new connection to the same database", async () => {
    const factory = new IDBFactory();
    const first = new IndexedDbProgramStore("site-programs", { indexedDB: factory });
    await first.put(program("reports.weekly"));
    await first.put(program("reports.daily"));
    await first.close();

    const second = new IndexedDbProgramStore("site-programs", { indexedDB: factory });
    expect(second.name).toBe("site-programs");
    expect(second.kind).toBe("indexeddb");
    expect((await second.list()).map((p) => p.key)).toEqual(["reports.daily", "reports.weekly"]);
    // Another database of the same browser has other programs
    expect(await new IndexedDbProgramStore("other", { indexedDB: factory }).list()).toEqual([]);
    expect(new IndexedDbProgramStore(undefined, { indexedDB: factory }).name).toBe(DEFAULT_PROGRAM_DATABASE);
  });

  it("checks each record that it reads", async () => {
    const factory = new IDBFactory();
    await putRaw(factory, "programs", "programs", [{ value: { key: "bad.one", path: ["bad", "one"], program: { input: 1 }, storedAt: 1 } }], programsStore);
    const store = new IndexedDbProgramStore("programs", { indexedDB: factory });
    await expect(store.get("bad.one")).rejects.toThrow("procedure ref");
    await expect(store.list()).rejects.toThrow("procedure ref");
    expect(await store.delete("bad.one")).toBe(true);
    expect(await store.list()).toEqual([]);
  });

  it("refuses a database of the same name without its object store", async () => {
    const factory = new IDBFactory();
    await putRaw(factory, "taken", "something-else", [{ value: { a: 1 }, key: "k" }], (db) => db.createObjectStore("something-else"));
    const store = new IndexedDbProgramStore("taken", { indexedDB: factory });
    await expect(store.list()).rejects.toThrow("has no object store programs");
  });

  it("fails each operation without IndexedDB, and opens again after a failed open", async () => {
    // Node has no indexedDB in its global scope
    expect(hasIndexedDb()).toBe(false);
    await expect(new IndexedDbProgramStore().list()).rejects.toThrow("IndexedDB is not available");

    const real = new IDBFactory();
    let tries = 0;
    const flaky: IdbFactoryLike = {
      open: (name, version) => {
        tries++;
        if (tries === 1) throw new Error("the browser refuses IndexedDB now");
        return real.open(name, version);
      },
    };
    const store = new IndexedDbProgramStore("programs", { indexedDB: flaky });
    await expect(store.put(program("a.b"))).rejects.toThrow("refuses IndexedDB");
    await store.put(program("a.b"));
    expect((await store.get("a.b"))?.key).toBe("a.b");
    expect(tries).toBe(2);
  });

  it("throws after close(), and the programs stay", async () => {
    const factory = new IDBFactory();
    const store = new IndexedDbProgramStore("programs", { indexedDB: factory });
    await store.put(program("a.b"));
    await store.close();
    await store.close();
    await expect(store.get("a.b")).rejects.toThrow("is closed");
    expect(await new IndexedDbProgramStore("programs", { indexedDB: factory }).get("a.b")).toEqual({ ...program("a.b"), version: expect.anything() });
  });

  it("opens a new connection after the browser closed the old one, with the event close and before it", async () => {
    const factory = new IDBFactory();
    const connections: unknown[] = [];
    const open = factory.open.bind(factory);
    factory.open = (name: string, version?: number) => {
      const request = open(name, version);
      request.addEventListener("success", () => void connections.push(request.result));
      return request;
    };
    const store = new IndexedDbProgramStore("programs", factory);
    await store.put(program("a.b"));
    forceCloseDatabase(connections[0] as never);
    expect((await store.get("a.b"))?.path).toEqual(["a", "b"]);
    expect(connections).toHaveLength(2);
    // No event: the connection is closed, and the store does not know it
    (connections[1] as { close(): void }).close();
    expect(await Promise.all([store.get("a.b"), store.get("no.such")])).toMatchObject([{ path: ["a", "b"] }, undefined]);
    expect(connections).toHaveLength(3);
    await store.close();
    await expect(store.get("a.b")).rejects.toThrow("is closed");
  });

  it("closes its connection when another connection asks for a new version", async () => {
    const factory = new IDBFactory();
    const store = new IndexedDbProgramStore("programs", { indexedDB: factory });
    await store.put(program("a.b"));
    // An upgrade of another tab: the store closes its connection, so the upgrade does not wait
    await new Promise<void>((resolve, reject) => {
      const request = factory.open("programs", 2);
      request.onsuccess = () => {
        request.result.close();
        resolve();
      };
      request.onerror = () => reject(request.error);
    });
    // The store opens version 1, and the database has version 2 now
    await expect(store.get("a.b")).rejects.toMatchObject({ name: "VersionError" });
  });

  it("opens the database again after another connection deletes it", async () => {
    const factory = new IDBFactory();
    const store = new IndexedDbProgramStore("programs", { indexedDB: factory });
    await store.put(program("a.b"));
    await new Promise<void>((resolve, reject) => {
      const request = factory.deleteDatabase("programs");
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
    expect(await store.list()).toEqual([]);
    await store.put(program("a.c"));
    expect((await store.list()).map((p) => p.key)).toEqual(["a.c"]);
  });

  it("refuses an expected version of a deleted program, and reads only the record of the key in a put", async () => {
    const factory = new IDBFactory();
    const store = new IndexedDbProgramStore("programs", { indexedDB: factory });
    await store.put(program("a.b"));
    const old = (await store.get("a.b"))!.version!;
    await store.delete("a.b");
    const all = vi.spyOn(IDBObjectStore.prototype, "getAll");
    try {
      // Another person saves a program of the same key
      await store.put(program("a.b", 2));
      expect(all).not.toHaveBeenCalled();
    } finally {
      all.mockRestore();
    }
    await expect(store.put(program("a.b", 3), { expectedVersion: old })).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    await expect(store.delete("a.b", { expectedVersion: old })).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    expect((await store.get("a.b"))?.program).toMatchObject({ input: { a: 2 } });
  });

  it("takes the numeric version of a record of an older release as the expected version", async () => {
    const factory = new IDBFactory();
    await putRaw(factory, "programs", "programs", [{ value: { ...program("a.b"), version: 7 } }], programsStore);
    const store = new IndexedDbProgramStore("programs", { indexedDB: factory });
    await store.put(program("a.b", 2), { expectedVersion: 7 });
    expect((await store.get("a.b"))?.version).toMatch(/^8-/);
  });

  it("refuses an empty name of a database, as each other store does", () => {
    expect(() => new IndexedDbProgramStore("")).toThrow(TypeError);
    expect(() => new IdbStoreConnection("", "records", {})).toThrow("needs the name of a database");
  });

  it("the memory stores of the entry are the fallbacks", async () => {
    const store = new MemoryProgramStore();
    await store.put(program("a.b"));
    expect((await store.list()).map((p) => p.key)).toEqual(["a.b"]);
    const queue = new MemoryQueueStore();
    await queue.append(operation("a", 1));
    expect(await queue.load()).toHaveLength(1);
  });
});

describe("IndexedDbQueueStore", () => {
  it("keeps the operations in order: append, replace, clear, and a new connection loads them", async () => {
    const factory = new IDBFactory();
    const queue = new IndexedDbQueueStore("users-queue", { indexedDB: factory });
    expect(queue.name).toBe("users-queue");
    expect(await queue.load()).toEqual([]);
    await queue.append(operation("a", 1));
    await queue.append(operation("b", 2));
    await queue.append(operation("c", 3));
    expect((await queue.load()).map((op) => op.timestamp)).toEqual([1, 2, 3]);

    await queue.replace([operation("c", 3), operation("d", 4)]);
    await queue.append(operation("e", 5));
    await queue.close();

    const again = new IndexedDbQueueStore("users-queue", { indexedDB: factory });
    expect((await again.load()).map((op) => op.timestamp)).toEqual([3, 4, 5]);
    await again.clear();
    expect(await again.load()).toEqual([]);
    await again.replace([]);
    expect(await again.load()).toEqual([]);
  });

  it("a replace() that fails changes nothing: the clear and the operations before the error are undone", async () => {
    const factory = new IDBFactory();
    const queue = new IndexedDbQueueStore("atomic-queue", { indexedDB: factory });
    await queue.append(operation("a", 1));
    // A function has no structured clone: the add of the second operation throws
    const broken = { type: "set", data: { id: "x", value: { f: () => 1 } }, timestamp: 3 } as unknown as QueuedOperation;
    await expect(queue.replace([operation("b", 2), broken])).rejects.toThrow();
    expect((await queue.load()).map((op) => op.timestamp)).toEqual([1]);
    await queue.close();
  });

  it("keeps the operations that the caller gave, also when the caller changes them before the write", async () => {
    const queue = new IndexedDbQueueStore("copies", { indexedDB: new IDBFactory() });
    const first = operation("a", 1) as QueuedOperation & { timestamp: number };
    const append = queue.append(first);
    first.timestamp = 99;
    await append;
    expect((await queue.load()).map((op) => op.timestamp)).toEqual([1]);

    const all = [operation("b", 2), operation("c", 3)];
    const replace = queue.replace(all);
    all.length = 0;
    await replace;
    expect((await queue.load()).map((op) => op.timestamp)).toEqual([2, 3]);
  });

  it("refuses a record that is not a queued operation, and a database without a name", async () => {
    const factory = new IDBFactory();
    await putRaw(factory, "queue", "operations", [{ value: { type: "unknown" } }], (db) => db.createObjectStore("operations", { autoIncrement: true }));
    await expect(new IndexedDbQueueStore("queue", { indexedDB: factory }).load()).rejects.toThrow("not a queued operation (record 1)");
    expect(() => new IndexedDbQueueStore("")).toThrow(TypeError);
  });

  it("keeps the queue of a HybridStorage through a restart: the writes of local-only reach the remote later", async () => {
    const factory = new IDBFactory();
    const remote = new InMemoryStorage<{ n: number }>();
    const options = { syncOnInit: false, syncInterval: ms(0), queueStore: new IndexedDbQueueStore("items-queue", { indexedDB: factory }) };

    const first = new HybridStorage<{ n: number }>(connectionTo(remote), { ...options, mode: "local-only" });
    await first.set("a", { n: 1 });
    await first.setBatch([["b", { n: 2 }], ["c", { n: 3 }]]);
    await first.delete("c");
    expect(first.getPendingOpsCount()).toBe(3);
    await first.close();
    expect(await remote.size()).toBe(0);

    // A restart: a new storage and a new connection to the same database
    const second = new HybridStorage<{ n: number }>(connectionTo(remote), {
      ...options,
      mode: "local-only",
      queueStore: new IndexedDbQueueStore("items-queue", { indexedDB: factory }),
    });
    expect(await second.getEntries()).toEqual([["a", { n: 1 }], ["b", { n: 2 }]]);
    await second.setMode("write-through");
    expect(await remote.getEntries()).toEqual([["a", { n: 1 }], ["b", { n: 2 }]]);
    expect(second.getPendingOpsCount()).toBe(0);
    await second.close();
    expect(await new IndexedDbQueueStore("items-queue", { indexedDB: factory }).load()).toEqual([]);
  });
});

describe("IndexedDbSyncStateStore (CLI-21)", () => {
  it("keeps the cursor and the bases for a new connection: a reset, the changes and the forgotten ids", async () => {
    const factory = new IDBFactory();
    const first = new IndexedDbSyncStateStore("items-sync", { indexedDB: factory });
    expect(first.name).toBe("items-sync");
    expect(await first.load()).toBeUndefined();
    await first.write({ reset: true, cursor: "v1", bases: [["a", "1"], ["b", null]], forgotten: [] });
    await first.write({ reset: false, cursor: "v2", bases: [["c", "3"]], forgotten: ["a"] });
    await first.close();
    const second = new IndexedDbSyncStateStore("items-sync", { indexedDB: factory });
    const state = await second.load();
    expect(state?.cursor).toBe("v2");
    expect([...(state?.bases ?? [])].sort()).toEqual([["b", null], ["c", "3"]]);
    // A reset without a cursor replaces the whole state
    await second.write({ reset: true, cursor: undefined, bases: [["d", "4"]], forgotten: [] });
    expect(await second.load()).toEqual({ bases: [["d", "4"]] });
    await second.clear();
    expect(await second.load()).toBeUndefined();
    await second.close();
  });

  it("refuses a record that is not a sync state, and a database without a name", async () => {
    const factory = new IDBFactory();
    await putRaw(factory, "odd-sync", "state", [{ value: { kind: "base", id: 7 }, key: "base:7" }], (db) => db.createObjectStore("state"));
    await expect(new IndexedDbSyncStateStore("odd-sync", { indexedDB: factory }).load()).rejects.toThrow(/not a sync state/);
    expect(() => new IndexedDbSyncStateStore("")).toThrow(TypeError);
    // The memory store is the fallback
    const memory = new MemorySyncStateStore();
    await memory.write({ reset: true, cursor: "v1", bases: [], forgotten: [] });
    expect(await memory.load()).toEqual({ cursor: "v1", bases: [] });
  });

  it("keeps the sync state of a HybridStorage through a reload: the first pull asks only for the changes", async () => {
    const factory = new IDBFactory();
    const data = new InMemoryStorage<{ n: number; rev: string }>();
    const sinces: Array<string | undefined> = [];
    const remote = connectionTo(data);
    const getChangesSince = remote.getChangesSince!.bind(remote);
    remote.getChangesSince = (since?: string) => {
      sinces.push(since);
      return getChangesSince(since);
    };
    // A local copy that keeps its items, as a durable storage does
    const local = new InMemoryStorage<{ n: number; rev: string }>();
    const options = {
      syncInterval: ms(0),
      local: connectionTo(local) as InMemoryStorage<{ n: number; rev: string }>,
      versionOf: (item: { rev: string }) => item.rev,
    };
    const first = new HybridStorage<{ n: number; rev: string }>(remote, { ...options, syncState: new IndexedDbSyncStateStore("items-state", { indexedDB: factory }) });
    await first.getAll();
    await first.set("a", { n: 1, rev: "r1" });
    await first.syncFromRemote();
    await first.close();
    const cursor = (await data.getChangesSince()).version;
    sinces.length = 0;
    const second = new HybridStorage<{ n: number; rev: string }>(remote, { ...options, syncState: new IndexedDbSyncStateStore("items-state", { indexedDB: factory }) });
    expect(await second.getEntries()).toEqual([["a", { n: 1, rev: "r1" }]]);
    expect(sinces).toEqual([cursor]);
    await second.close();
  });
});

describe("IdbStoreConnection", () => {
  it("takes the options of the stores or only the factory, and onResult() undoes the transaction of a failed step", async () => {
    const indexedDB = new IDBFactory();
    const first = new IdbStoreConnection("records", "notes", {}, { indexedDB, durability: "strict" });
    await first.run("readwrite", (store) => {
      store.put({ n: 1 }, "a");
      return () => undefined;
    });
    const second = new IdbStoreConnection("records", "notes", {}, indexedDB);
    const failed = second.run("readwrite", (store, fail) => {
      store.put({ n: 2 }, "a");
      onResult(store.get("a"), fail, () => {
        throw new Error("the step refuses the record");
      });
      return () => undefined;
    });
    await expect(failed).rejects.toThrow("the step refuses the record");
    const read = second.run("readonly", (store) => {
      const request = store.get("a");
      return () => request.result;
    });
    expect(await read).toEqual({ n: 1 });
    await Promise.all([first.close(), second.close()]);
  });
});
