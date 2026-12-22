/**
 * The option `versionField` of `MongoDocumentStorage`: the version of an item as a read-only field.
 * The rows without a server use a collection in memory. The rows of a real MongoDB need `MONGO_TEST_URL`.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MongoClient, type Db, type Document } from "mongodb";
import { versionConflictsOf } from "@procedures/collections";
import { MongoDocumentStorage, versionOfStored, type MongoDocumentStorageOptions } from "./document-storage.js";

interface Note {
  title?: string;
  n?: number;
  _version?: string;
}

/** A database in memory with one collection. It knows the filters that a write of one id uses: `_id`, `$in` of `_id` and `_seq`. */
function memoryDb(): { db: Db; docs: Map<unknown, Document>; between: { run?: (() => void) | undefined } } {
  const docs = new Map<unknown, Document>();
  const between: { run?: (() => void) | undefined } = {};
  let seq = 0;
  const passes = (doc: Document, filter: Document): boolean => {
    const id = filter["_id"] as { $in?: unknown[] } | string | undefined;
    if (id !== undefined && !(typeof id === "object" ? id.$in!.includes(doc["_id"]) : id === doc["_id"])) return false;
    if ((filter["_tomb"] as { $ne?: unknown } | undefined)?.$ne === true && doc["_tomb"] === true) return false;
    if (filter["_tomb"] === true && doc["_tomb"] !== true) return false;
    const guard = filter["_seq"] as { $exists?: boolean } | number | undefined;
    if (guard === undefined) return true;
    return typeof guard === "number" ? doc["_seq"] === guard : guard.$exists === (doc["_seq"] !== undefined);
  };
  const found = (filter: Document): Document[] => [...docs.values()].filter((doc) => passes(doc, filter)).map((doc) => structuredClone(doc));
  const cursor = (filter: Document): unknown => {
    const self = { sort: () => self, limit: () => self, toArray: async () => found(filter) };
    return self;
  };
  const replace = (filter: Document, doc: Document, upsert: boolean): number => {
    if (found(filter).length === 0) {
      if (!upsert) return 0;
      if (docs.has(doc["_id"])) throw Object.assign(new Error("E11000 duplicate key error"), { code: 11000 });
    }
    docs.set(doc["_id"], structuredClone(doc));
    return 1;
  };
  const items = {
    createIndexes: async () => [],
    find: cursor,
    findOne: async (filter: Document) => found(filter)[0] ?? null,
    countDocuments: async (filter: Document) => found(filter).length,
    replaceOne: async (filter: Document, doc: Document, options?: { upsert?: boolean }) => ({ matchedCount: replace(filter, doc, options?.upsert === true) }),
    bulkWrite: async (operations: Array<{ replaceOne: { filter: Document; replacement: Document; upsert?: boolean } }>) => {
      between.run?.();
      between.run = undefined;
      let matchedCount = 0;
      for (const { replaceOne } of operations) matchedCount += replace(replaceOne.filter, replaceOne.replacement, replaceOne.upsert === true);
      return { matchedCount };
    },
  };
  const counters = {
    updateOne: async () => ({ upsertedCount: 1 }),
    findOne: async () => null,
    findOneAndUpdate: async (_filter: unknown, _update: unknown, options: { projection?: unknown }) =>
      options.projection ? { lastRelease: { from: seq, inLease: true } } : { seq: ++seq, epoch: "e" },
  };
  const db = { collection: (name: string) => (name === "__storage_counters" ? counters : items) } as unknown as Db;
  return { db, docs, between };
}

describe("versionField without a server", () => {
  const over = (options: Partial<MongoDocumentStorageOptions<Note>> = {}) => {
    const memory = memoryDb();
    return { ...memory, notes: new MongoDocumentStorage<Note>({ collection: "notes", db: () => memory.db, transactions: "never", versionField: "_version", ...options }) };
  };

  it("gives the version of the last write with each item, and stores no such field", async () => {
    const { notes, docs } = over();
    await notes.set("a", { title: "one" });
    await notes.set("a", { title: "two", _version: "99" });
    expect(await notes.get("a")).toEqual({ title: "two", _version: "2" });
    expect(await notes.getAll()).toEqual([{ title: "two", _version: "2" }]);
    expect(await notes.getBatch(["a"])).toEqual(new Map([["a", { title: "two", _version: "2" }]]));
    expect(await notes.query({ _version: "2" })).toEqual([["a", { title: "two", _version: "2" }]]);
    expect(docs.get("a")).not.toHaveProperty("_version");
    expect(await notes.versionOf("a")).toBe("2");
    expect(versionOfStored(docs.get("a")!)).toBe("2");
  });

  it("stores no version field for an item that only JSON text keeps", async () => {
    const { notes, docs } = over();
    await notes.set("a", { title: "one", $key: 1, _version: "99" } as Note);
    expect(docs.get("a")!["_json"]).toBe('{"title":"one","$key":1}');
    expect(await notes.get("a")).toEqual({ title: "one", $key: 1, _version: "1" });
  });

  it("gives the version of the patch in its answer", async () => {
    const { notes, docs } = over();
    await notes.set("a", { title: "one", n: 1 });
    expect(await notes.patch("a", { n: 2, _version: "99" })).toEqual({ title: "one", n: 2, _version: "2" });
    expect(await notes.get("a")).toEqual({ title: "one", n: 2, _version: "2" });
    expect(docs.get("a")).not.toHaveProperty("_version");
  });

  it("gives 0 for a document without a write through the storage, and takes 0 as its expected version", async () => {
    const { notes, docs } = over();
    docs.set("old", { _id: "old", title: "before" });
    expect(await notes.get("old")).toEqual({ _id: "old", title: "before", _version: "0" });
    await notes.set("old", { title: "after" }, { expectedVersion: "0" });
    expect(await notes.get("old")).toEqual({ title: "after", _version: "1" });
  });

  it("refuses a write with an old version, and its conflict has the current item", async () => {
    const { notes } = over();
    await notes.set("a", { title: "one" });
    const read = await notes.get("a");
    await notes.set("a", { title: "two" });
    const conflict = [{ id: "a", expected: "1", found: true, value: { title: "two", _version: "2" }, version: "2" }];
    for (const write of [
      () => notes.set("a", { ...read, title: "stale" }, { expectedVersion: read!._version! }),
      () => notes.setBatch([["a", { title: "stale" }], ["b", {}]], { expectedVersions: [["a", "1"]] }),
      () => notes.delete("a", { expectedVersion: "1" }),
    ]) {
      const error = await write().then(() => undefined, (reason: unknown) => reason);
      expect(error).toMatchObject({ code: "VERSION_CONFLICT" });
      expect(versionConflictsOf(error)).toEqual(conflict);
    }
    expect(await notes.getIds()).toEqual(["a"]);
    await notes.set("b", {}, { expectedVersion: null });
    await expect(notes.set("b", {}, { expectedVersion: null })).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    expect(await notes.delete("a", { expectedVersion: "2" })).toBe(true);
  });

  it("sees a writer between the test of the version and the write", async () => {
    const { notes, docs, between } = over();
    await notes.set("a", { title: "one" });
    between.run = () => docs.set("a", { ...docs.get("a"), title: "other", _seq: 50 });
    const error = await notes.set("a", { title: "mine" }, { expectedVersion: "1" }).then(() => undefined, (reason: unknown) => reason);
    expect(versionConflictsOf(error)).toEqual([{ id: "a", expected: "1", found: true, value: { title: "other", _version: "50" }, version: "50" }]);
    expect(await notes.get("a")).toEqual({ title: "other", _version: "50" });
  });

  it("goes to the storage of each partition", async () => {
    const { notes } = over();
    await notes.forPartition("t1").set("a", { title: "one" });
    expect(await notes.forPartition("t1").get("a")).toEqual({ title: "one", _version: "1" });
  });

  it("refuses the name of another field, and versionOf beside it", () => {
    for (const versionField of ["", "_id", "_seq", "_part", "$v", "a.b", "__proto__"]) {
      expect(() => new MongoDocumentStorage<Note>({ collection: "notes", versionField }), versionField).toThrow(TypeError);
    }
    expect(() => new MongoDocumentStorage<Note>({ collection: "notes", versionField: "_version", versionOf: () => "1" })).toThrow(TypeError);
  });

  it("changes nothing without the option", async () => {
    const { notes, docs } = over({ versionField: undefined });
    await notes.set("a", { title: "one", _version: "mine" });
    expect(await notes.get("a")).toEqual({ title: "one", _version: "mine" });
    expect(docs.get("a")).toHaveProperty("_version", "mine");
    await expect(notes.set("a", {}, { expectedVersion: "1" })).rejects.toThrow(TypeError);
  });
});

const url = process.env["MONGO_TEST_URL"];

describe.skipIf(!url)("versionField on a MongoDB", () => {
  let client: MongoClient;
  let db: Db;
  let next = 0;
  beforeAll(async () => {
    client = await new MongoClient(url!).connect();
    db = client.db(`version_field_${process.pid}_${Date.now()}`);
  });
  afterAll(async () => {
    await db.dropDatabase();
    await client.close();
  });

  for (const transactions of ["auto", "never"] as const) {
    it(`gives the field in each read and in the change log, and one of two writers wins (${transactions})`, async () => {
      const notes = new MongoDocumentStorage<Note>({ collection: `v${++next}`, db: () => db, client: () => client, transactions, versionField: "_version" }).forPartition("t1");
      const start = (await notes.getChangesSince()).version;
      await notes.setBatch([["a", { title: "one" }], ["b", { title: "two" }]]);
      const items = await notes.getEntries();
      for (const [id, item] of items) expect(item._version, id).toBe(await notes.versionOf(id));
      expect((await notes.getChangesSince(start)).changed).toEqual(items);
      expect(await notes.query({ title: "one" })).toEqual([items[0]]);

      const from = items[0]![1]._version!;
      const writes = await Promise.allSettled([1, 2].map((n) => notes.set("a", { n }, { expectedVersion: from })));
      expect(writes.map(({ status }) => status).sort()).toEqual(["fulfilled", "rejected"]);
      const patched = await notes.patch("a", { title: "three" });
      expect(patched).toEqual(await notes.get("a"));
      expect(await notes.delete("a", { expectedVersion: patched!._version! })).toBe(true);
    });
  }
});
