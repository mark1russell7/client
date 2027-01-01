/**
 * The change hints of a `MongoDocumentStorage` (roadmap CLI-77). `versionOfStored()`,
 * `storageChangeOf()` and the numbers of the own writes are pure, so their tests always run. The
 * watcher needs change streams, so a replica set: set `MONGO_TEST_URL` to one (CI has a replica-set
 * job). On a single server, the tests of the watcher skip.
 */
import { EventEmitter } from "node:events";
import { afterAll, beforeAll, describe, expect, it, vi, type TestContext } from "vitest";
import { MongoClient, ObjectId, type Db, type Document } from "mongodb";
import {
  collectionChangeTopic,
  createCollectionProcedures,
  createEventBus,
  EventPublisher,
  invokeProcedure,
  ms,
  ProcedureRegistry,
  type Clock,
  type CollectionAdmission,
  type CollectionStorage,
  type EventItem,
} from "@procedures/client";
import { DEFAULT_STORED_FORM, MongoDocumentStorage, storageChangeSource, versionOfStored, type MongoDocumentStorageOptions, type StoredForm } from "./document-storage.js";
import { backoffOf, storageChangeOf, watchStorageChanges, type StorageChangeHint } from "./storage-hints.js";
import { noteOwnNumbers, notePrunedIds, trackOwnNumbers } from "./own-writes.js";

/**
 * A stored form of an app, a generic example: the stored `_id` is `<tenant>:<id>` (`main` without a
 * partition), and the field `tenant` names the partition. `partitionOf` reads the field, else the
 * part of the stored `_id` before ':' (a delete event has only the `_id`).
 */
const tenantForm: StoredForm = {
  storedId: (partition, id) => `${partition ?? "main"}:${id}`,
  idOf: (stored, partition) => {
    const prefix = `${partition ?? "main"}:`;
    return typeof stored === "string" && stored.startsWith(prefix) ? stored.slice(prefix.length) : undefined;
  },
  partitionFields: (partition) => ({ tenant: partition ?? "main" }),
  partitionOf: (doc) => (typeof doc["tenant"] === "string" ? doc["tenant"] : typeof doc["_id"] === "string" ? doc["_id"].split(":")[0] : undefined),
};

describe("versionOfStored (CLI-77)", () => {
  it("gives _seq as text, and 0 for a document without _seq", () => {
    expect(versionOfStored({ _id: "a", _key: "a", _seq: 7, title: "x" })).toBe("7");
    expect(versionOfStored({ _id: "t1\u001fa", _key: "a", _part: "t1", _seq: 12 })).toBe("12");
    expect(versionOfStored({ _id: "old", title: "an old document" })).toBe("0");
    expect(versionOfStored({ _id: "t1\u001fold", _part: "t1" })).toBe("0");
  });

  it("gives undefined for a tombstone, a value that is not a document, and a document without an id", () => {
    expect(versionOfStored({ _id: "a", _key: "a", _seq: 3, _tomb: true })).toBeUndefined();
    expect(versionOfStored(null as unknown as Document)).toBeUndefined();
    expect(versionOfStored([1, 2] as unknown as Document)).toBeUndefined();
    expect(versionOfStored({ _id: new ObjectId(), title: "no id" })).toBeUndefined();
  });

  it("reads the id with idOf of the form, else _key", () => {
    expect(versionOfStored({ _id: new ObjectId(), _key: "k", _seq: 4 })).toBe("4");
    expect(versionOfStored({ _id: "acme:r1", tenant: "acme" }, tenantForm)).toBe("0");
    expect(versionOfStored({ _id: "acme:r1", tenant: "acme", _seq: 9 }, tenantForm)).toBe("9");
    // A stored _id that idOf does not read, and no _key: no item
    expect(versionOfStored({ _id: 5, tenant: "acme" }, tenantForm)).toBeUndefined();
    // An explicit partition wins over partitionOf
    expect(versionOfStored({ _id: "beta:r1", tenant: "acme" }, tenantForm, "beta")).toBe("0");
    expect(versionOfStored({ _id: "beta:r1", tenant: "acme" }, tenantForm, "gamma")).toBeUndefined();
  });

  it("uses DEFAULT_STORED_FORM by default", () => {
    const doc = { _id: "t1\u001fa", _part: "t1", _seq: 2 };
    expect(versionOfStored(doc)).toBe(versionOfStored(doc, DEFAULT_STORED_FORM));
  });
});

describe("storageChangeOf (CLI-77)", () => {
  it("reads a write of the storage: an insert, a replace and an update with a new _seq", () => {
    expect(storageChangeOf({ operationType: "insert", fullDocument: { _id: "t1\u001fa", _key: "a", _part: "t1", _seq: 5 }, documentKey: { _id: "t1\u001fa" } })).toEqual({
      id: "a",
      partition: "t1",
      deleted: false,
      raw: false,
      version: "5",
      seq: 5,
    });
    // The version of an update is the _seq of the event, not the _seq of the lookup
    expect(
      storageChangeOf({
        operationType: "update",
        fullDocument: { _id: "t2\u001fc", _key: "c", _part: "t2", _seq: 9 },
        updateDescription: { updatedFields: { _seq: 8 }, removedFields: [] },
        documentKey: { _id: "t2\u001fc" },
      })
    ).toEqual({ id: "c", partition: "t2", deleted: false, raw: false, version: "8", seq: 8 });
  });

  it("reads a raw write from the event, never from the fullDocument of the lookup", () => {
    // A replace without _seq, and an insert without _seq
    expect(storageChangeOf({ operationType: "replace", fullDocument: { _id: "b", title: "raw" }, documentKey: { _id: "b" } })).toEqual({
      id: "b",
      partition: undefined,
      deleted: false,
      raw: true,
    });
    expect(storageChangeOf({ operationType: "insert", fullDocument: { _id: "b", title: "raw" }, documentKey: { _id: "b" } })).toMatchObject({ raw: true });
    // An update that does not set _seq: the lookup has a newer _seq, but the event tells a raw write. The image before tells the _seq it kept.
    expect(
      storageChangeOf({
        operationType: "update",
        fullDocument: { _id: "c", _key: "c", _seq: 12, title: "later" },
        fullDocumentBeforeChange: { _id: "c", _key: "c", _seq: 7, title: "before" },
        updateDescription: { updatedFields: { title: "raw" }, removedFields: [] },
        documentKey: { _id: "c" },
      })
    ).toEqual({ id: "c", partition: undefined, deleted: false, raw: true, seq: 7 });
    // Without the image, the lookup tells the _seq; an update that removes _seq keeps none
    expect(
      storageChangeOf({ operationType: "update", fullDocument: { _id: "c", _seq: 7 }, updateDescription: { updatedFields: { title: "raw" } }, documentKey: { _id: "c" } })
    ).toMatchObject({ raw: true, seq: 7 });
    expect(
      storageChangeOf({ operationType: "update", fullDocument: { _id: "c" }, updateDescription: { updatedFields: {}, removedFields: ["_seq"] }, documentKey: { _id: "c" } })
    ).toEqual({ id: "c", partition: undefined, deleted: false, raw: true });
  });

  it("reads a replace that copies the old _seq as raw only with the image before the change", () => {
    const replace = { operationType: "replace", fullDocument: { _id: "d", _key: "d", _seq: 4, title: "copy" }, documentKey: { _id: "d" } };
    expect(storageChangeOf({ ...replace, fullDocumentBeforeChange: { _id: "d", _key: "d", _seq: 4, title: "old" } })).toEqual({
      id: "d",
      partition: undefined,
      deleted: false,
      raw: true,
      seq: 4,
    });
    // Without the image, a replace with _seq counts as a write of the storage (the limit of the rule)
    expect(storageChangeOf(replace)).toMatchObject({ raw: false, version: "4" });
    // A write of the storage has another _seq than the image
    expect(storageChangeOf({ ...replace, fullDocumentBeforeChange: { _id: "d", _key: "d", _seq: 3 } })).toMatchObject({ raw: false, version: "4" });
  });

  it("reads the event of an adoption as a write of the storage: an adoption is never adopted again", () => {
    // The adoption sets _seq (and the fields that a raw replace took): _seq is in updatedFields
    const adoption = {
      operationType: "update",
      fullDocument: { _id: "t1\u001fr", _part: "t1", _ord: 0, _seq: 21, title: "raw" },
      fullDocumentBeforeChange: { _id: "t1\u001fr", title: "raw" },
      updateDescription: { updatedFields: { _part: "t1", _ord: 0, _seq: 21 }, removedFields: [] },
      documentKey: { _id: "t1\u001fr" },
    };
    expect(storageChangeOf(adoption)).toEqual({ id: "r", partition: "t1", deleted: false, raw: false, version: "21", seq: 21 });
  });

  it("reads a tombstone and a delete as deletes; a delete of an item is raw", () => {
    expect(storageChangeOf({ operationType: "replace", fullDocument: { _id: "t1\u001fa", _key: "a", _part: "t1", _seq: 9, _tomb: true }, documentKey: { _id: "t1\u001fa" } })).toEqual({
      id: "a",
      partition: "t1",
      deleted: true,
      raw: false,
      seq: 9,
    });
    expect(storageChangeOf({ operationType: "delete", documentKey: { _id: "t1\u001fa" } })).toEqual({ id: "a", partition: "t1", deleted: true, raw: true });
    // A delete with the image before the change reads its _key
    expect(storageChangeOf({ operationType: "delete", documentKey: { _id: new ObjectId() }, fullDocumentBeforeChange: { _key: "k", _seq: 2 } })).toMatchObject({
      id: "k",
      deleted: true,
      raw: true,
    });
  });

  it("gives undefined for an event of no item", () => {
    expect(storageChangeOf({ operationType: "drop" })).toBeUndefined();
    expect(storageChangeOf({ operationType: "invalidate" })).toBeUndefined();
    // An update whose document is gone: its delete event follows
    expect(storageChangeOf({ operationType: "update", fullDocument: null, documentKey: { _id: "a" } })).toBeUndefined();
    // The delete of a tombstone (a prune) deletes no item
    expect(storageChangeOf({ operationType: "delete", documentKey: { _id: "a" }, fullDocumentBeforeChange: { _id: "a", _key: "a", _tomb: true } })).toBeUndefined();
    // A document whose id neither idOf nor _key tells
    expect(storageChangeOf({ operationType: "insert", fullDocument: { _id: new ObjectId(), title: "x" }, documentKey: {} })).toBeUndefined();
  });

  it("reads the partition and the id with the stored form of the app", () => {
    expect(storageChangeOf({ operationType: "insert", fullDocument: { _id: "acme:r1", tenant: "acme", _seq: 3 }, documentKey: { _id: "acme:r1" } }, tenantForm)).toEqual({
      id: "r1",
      partition: "acme",
      deleted: false,
      raw: false,
      version: "3",
      seq: 3,
    });
    // A delete event has only the documentKey: the stored _id tells the partition
    expect(storageChangeOf({ operationType: "delete", documentKey: { _id: "acme:r1" } }, tenantForm)).toEqual({ id: "r1", partition: "acme", deleted: true, raw: true });
  });

  it("takes the partition of the image before the change first, then of the document after it, then of the stored _id", () => {
    // A raw replace moved the partition field: the item stays in the partition of its stored _id and of the image before
    const withoutImage = { operationType: "replace", fullDocument: { _id: "acme:a", tenant: "other", title: "moved" }, documentKey: { _id: "acme:a" } };
    const change = { ...withoutImage, fullDocumentBeforeChange: { _id: "acme:a", tenant: "acme", _key: "a", _seq: 3 } };
    expect(storageChangeOf(change, tenantForm)).toMatchObject({ id: "a", partition: "acme", deleted: false, raw: true });
    // Without the image, the document after the write names a partition whose idOf does not read the stored _id: the stored _id tells it
    expect(storageChangeOf(withoutImage, tenantForm)).toMatchObject({ id: "a", partition: "acme", raw: true });
  });
});

describe("the writes of this process (CLI-77)", () => {
  const owner = {};
  const dbOf = (name: string): Db => ({ databaseName: name, client: owner }) as unknown as Db;
  const db = dbOf("own_numbers_test");

  it("takes each noted number once, and notes nothing without a tracker", () => {
    noteOwnNumbers(db, "notes", 1, 3);
    const own = trackOwnNumbers(db, "notes");
    expect(own.take(1)).toBe(false);
    noteOwnNumbers(db, "notes", 10, 2);
    noteOwnNumbers(db, "other", 12, 1);
    expect(own.take(10)).toBe(true);
    expect(own.take(10)).toBe(false);
    expect(own.take(11)).toBe(true);
    expect(own.take(12)).toBe(false);
    own.close();
    noteOwnNumbers(db, "notes", 20, 1);
    expect(own.take(20)).toBe(false);
  });

  it("keys a number of a counter of a partition by its partition (CLI-96)", () => {
    const own = trackOwnNumbers(db, "scoped");
    noteOwnNumbers(db, "scoped", 5, 2, "acme");
    noteOwnNumbers(db, "scoped", 9, 1, "");
    expect(own.take(5)).toBe(false);
    expect(own.take(5, "beta")).toBe(false);
    expect(own.take(5, "acme")).toBe(true);
    expect(own.take(5, "acme")).toBe(false);
    expect(own.take(6, "acme")).toBe(true);
    // A store without a partition notes the empty text: an event without a partition takes it
    expect(own.take(9, "acme")).toBe(false);
    expect(own.take(9)).toBe(true);
    own.close();
  });

  it("gives each tracker its own numbers, and two Db objects of one client and one database share them", () => {
    const first = trackOwnNumbers(db, "shared");
    const second = trackOwnNumbers(dbOf("own_numbers_test"), "shared");
    const otherDatabase = trackOwnNumbers(dbOf("another_database"), "shared");
    noteOwnNumbers(dbOf("own_numbers_test"), "shared", 5, 1);
    expect(first.take(5)).toBe(true);
    expect(second.take(5)).toBe(true);
    expect(otherDatabase.take(5)).toBe(false);
    // Another client with the same database name has its own trackers
    const otherClient = { databaseName: "own_numbers_test", client: {} } as unknown as Db;
    noteOwnNumbers(otherClient, "shared", 6, 1);
    expect(first.take(6)).toBe(false);
    first.close();
    second.close();
    otherDatabase.close();
  });

  it("drops a noted number after its time limit on the clock of the tracker", () => {
    let now = 1_000;
    const own = trackOwnNumbers(db, "ttl", { clock: { now: () => now } });
    noteOwnNumbers(db, "ttl", 1, 2);
    expect(own.take(1)).toBe(true);
    now += 5 * 60_000 + 1;
    expect(own.take(2)).toBe(false);
    own.close();
  });

  it("notes the stored _id of each pruned tombstone once, also for a tracker without numbers", () => {
    const own = trackOwnNumbers(db, "pruned", { numbers: false });
    noteOwnNumbers(db, "pruned", 1, 1);
    expect(own.take(1)).toBe(false);
    const oid = new ObjectId();
    notePrunedIds(db, "pruned", ["a", oid]);
    expect(own.takePruned("a")).toBe(true);
    expect(own.takePruned("a")).toBe(false);
    // An ObjectId and its hex text are two ids
    expect(own.takePruned(oid.toHexString())).toBe(false);
    expect(own.takePruned(new ObjectId(oid.toHexString()))).toBe(true);
    own.close();
  });
});

/** A stream of a fake database: the test emits its events. */
class FakeStream extends EventEmitter {
  closed = false;
  /** The pipeline of the open of the stream. */
  pipeline: Document[] = [];
  /** The options of the open of the stream. */
  options: Document = {};
  async close(): Promise<void> {
    this.closed = true;
  }
}

/** A storage of a fake database, with its streams, its timers and its log: for the rules that need no server. */
function fakeWatch(collections: { counters?: Document; items?: Document; hello?: Document } = {}) {
  const streams: FakeStream[] = [];
  const items = {
    watch: (pipeline: Document[], options: Document = {}) => {
      const stream = new FakeStream();
      stream.pipeline = pipeline;
      stream.options = options;
      streams.push(stream);
      return stream;
    },
    createIndexes: async () => [],
    // The sweep finds no document without _seq, and the redo finds no document
    find: () => {
      const cursor = { sort: () => cursor, hint: () => cursor, min: () => cursor, limit: () => cursor, toArray: async () => [] };
      return cursor;
    },
    ...collections.items,
  };
  const db = {
    databaseName: "fake",
    command: async () => collections.hello ?? { setName: "rs" },
    collection: (name: string) => (name === "__storage_counters" ? (collections.counters ?? {}) : items),
  } as unknown as Db;
  const storage = new MongoDocumentStorage<Document>({ collection: "fake_notes", db: async () => db });
  const timers: number[] = [];
  /** The callbacks of the timers: a test runs them. */
  const runs: Array<() => void> = [];
  const clock = {
    now: () => 0,
    after: (delay: number, run: () => void) => {
      timers.push(delay);
      runs.push(run);
      return () => undefined;
    },
  } as unknown as Clock;
  const logs: string[] = [];
  const log = (level: string, message: string): void => void logs.push(`${level}: ${message}`);
  const published: Array<{ topic: string; event: StorageChangeHint }> = [];
  const publish = (topic: string, event: StorageChangeHint): void => void published.push({ topic, event });
  /** The stream of the watcher, after the open of the stream. */
  const stream = async (index = 0): Promise<FakeStream> => {
    await vi.waitFor(() => expect(streams[index]).toBeDefined());
    return streams[index]!;
  };
  return { db, storage, streams, stream, timers, runs, clock, logs, log, published, publish };
}

/** The error of a server, with its code. */
const serverError = (code: number, message: string): Error => Object.assign(new Error(message), { code });

/** The rule of the rows of the tests (CLI-78): a note is for its owner, and root reads each note. */
const ownerRows: CollectionAdmission = {
  admit: (row, invocation) => (row as { value: { owner?: unknown } }).value.owner === invocation.principal?.id,
  admitsAll: (invocation) => invocation.principal?.id === "root",
};

/**
 * This function gives `subscribe`: a subscription of a principal to the topic of a collection with
 * the rule `ownerRows`, through the publisher of the events.
 */
function rowSubscribers(context: TestContext, bus: ReturnType<typeof createEventBus>, collection: string, storage: unknown) {
  const registry = new ProcedureRegistry();
  registry.registerAll(createCollectionProcedures(collection, { admission: ownerRows }));
  const publisher = new EventPublisher({ bus, topics: ["collections.*"] });
  const repository = { getStorage: <T>() => storage as CollectionStorage<T>, hasCollection: (name: string) => name === collection };
  return async (id: string): Promise<StorageChangeHint[]> => {
    const controller = new AbortController();
    context.onTestFinished(() => controller.abort());
    const output = await invokeProcedure(publisher.procedure, { topics: [collectionChangeTopic(collection)] }, { bus, repository, registry, signal: controller.signal, principal: { id, via: "test" } });
    if (output.kind !== "stream") throw new Error("events.subscribe gives a stream");
    const items = output.items as AsyncGenerator<EventItem, void, undefined>;
    await items.next();
    const received: StorageChangeHint[] = [];
    void (async () => {
      for await (const item of items) if (item.type === "event") received.push(item.data as StorageChangeHint);
    })().catch(() => undefined);
    return received;
  };
}

/** A few turns of the event loop: each event on the bus reaches its subscriber. */
const turns = async (): Promise<void> => {
  for (let turn = 0; turn < 10; turn++) await new Promise((resolve) => setImmediate(resolve));
};

describe("the rows of the hints for a subscriber with a row condition (CLI-78)", () => {
  /** An update event of the note n1. The raw update does not write `_seq`. */
  const update = (at: number, fields: Document, after: Document | undefined, before?: Document): Document => ({
    _id: { t: at },
    operationType: "update",
    documentKey: { _id: "n1" },
    updateDescription: { updatedFields: fields, removedFields: [] },
    ...(after && { fullDocument: { _id: "n1", _key: "n1", ...after } }),
    ...(before && { fullDocumentBeforeChange: { _id: "n1", _key: "n1", ...before } }),
  });

  /** A watcher on a fake stream with the subscribers ann, bob, carl and root. Each adoption gives `adopted`. */
  const rows = async (context: TestContext, options: Parameters<typeof watchStorageChanges>[2] = {}, swept: readonly Document[] = []) => {
    const fake = fakeWatch();
    if (swept.length > 0) vi.spyOn(fake.storage as unknown as { rawDocuments: () => Promise<readonly Document[]> }, "rawDocuments").mockResolvedValue(swept);
    vi.spyOn(fake.storage as unknown as { adoptRawAll: (raws: readonly unknown[]) => Promise<unknown[]> }, "adoptRawAll").mockImplementation(async (raws) => raws.map(() => "adopted"));
    const bus = createEventBus();
    const subscribe = rowSubscribers(context, bus, "fake_notes", fake.storage);
    const [ann, bob, carl, root] = [await subscribe("ann"), await subscribe("bob"), await subscribe("carl"), await subscribe("root")];
    const watch = watchStorageChanges(fake.storage, bus, { clock: fake.clock, log: fake.log, ...options });
    context.onTestFinished(() => watch.stop());
    return { ...fake, changes: await fake.stream(), ann, bob, carl, root };
  };
  const gone = { changed: [], deleted: ["n1"] };
  const noIds = { changed: [], deleted: [] };

  it("gives each subscriber the ids of its rows when the event has the image before the change", async (context) => {
    const { changes, ann, bob, carl, root } = await rows(context);
    changes.emit("change", update(1, { owner: "bob", _seq: 2 }, { owner: "bob", _seq: 2 }, { owner: "ann", _seq: 1 }));
    await turns();
    const changed = { changed: ["n1"], deleted: [], versions: [{ id: "n1", version: "2" }] };
    expect(ann).toMatchObject([gone]);
    expect(bob).toEqual([changed]);
    expect(carl).toEqual([]);
    expect(root).toEqual([changed]);
  });

  it("gives a hint without ids to a subscriber that the row after the change refuses, without the image", async (context) => {
    const { changes, ann, bob, carl } = await rows(context);
    changes.emit("change", update(1, { owner: "bob", _seq: 2 }, { owner: "bob", _seq: 2 }));
    await turns();
    expect(bob).toEqual([{ changed: ["n1"], deleted: [], versions: [{ id: "n1", version: "2" }] }]);
    expect(ann).toEqual([noIds]);
    expect(carl).toEqual([noIds]);
  });

  it("gives the delete of an insert and of a tombstone to the subscribers that read the row", async (context) => {
    const { changes, ann, carl } = await rows(context);
    changes.emit("change", { _id: { t: 1 }, operationType: "insert", documentKey: { _id: "n1" }, fullDocument: { _id: "n1", _key: "n1", owner: "ann", _seq: 1 } });
    changes.emit("change", update(2, { _tomb: true, _seq: 2 }, { _tomb: true, _seq: 2 }, { owner: "ann", _seq: 1 }));
    await turns();
    expect(ann).toEqual([{ changed: ["n1"], deleted: [], versions: [{ id: "n1", version: "1" }] }, gone]);
    // An insert has no row before it, so its hint is no hint for Carl, also without an image
    expect(carl).toEqual([]);
  });

  it("carries the row before a raw write to the hint of its adoption", async (context) => {
    const { changes, ann, bob, carl } = await rows(context);
    changes.emit("change", update(1, { owner: "carl" }, { owner: "carl", _seq: 1 }, { owner: "ann", _seq: 1 }));
    changes.emit("change", update(2, { owner: "bob" }, { owner: "bob", _seq: 1 }, { owner: "carl", _seq: 1 }));
    await turns();
    expect([ann, bob, carl]).toEqual([[], [], []]);
    // The image of the adoption has the owner of the raw write already
    changes.emit("change", update(3, { _seq: 2 }, { owner: "bob", _seq: 2 }, { owner: "bob", _seq: 1 }));
    await turns();
    expect(ann).toMatchObject([gone]);
    expect(bob).toEqual([{ changed: ["n1"], deleted: [], versions: [{ id: "n1", version: "2" }] }]);
    // No hint told Carl the row, but a read of the collection between the two raw writes gave it
    expect(carl).toMatchObject([gone]);
    // The hint took the row: the next event has its own image
    changes.emit("change", update(4, { owner: "carl", _seq: 3 }, { owner: "carl", _seq: 3 }, { owner: "bob", _seq: 2 }));
    await turns();
    expect(ann).toHaveLength(1);
    expect(bob).toHaveLength(2);
  });

  it("gives no hint of a raw insert to a subscriber that cannot read it, when the server refuses the adoption", async (context) => {
    const { storage, changes, ann, carl } = await rows(context);
    vi.spyOn(storage as unknown as { adoptRawAll: () => Promise<unknown[]> }, "adoptRawAll").mockRejectedValue(serverError(13, "not authorized"));
    changes.emit("change", { _id: { t: 1 }, operationType: "insert", documentKey: { _id: "n1" }, fullDocument: { _id: "n1", _key: "n1", owner: "ann" } });
    await turns();
    expect(ann).toEqual([{ changed: ["n1"], deleted: [] }]);
    expect(carl).toEqual([]);
  });

  it("gives a hint without ids at the adoption of another process, for a raw write that had a hint already", async (context) => {
    // Another process adopts: a client that pulls by number sees the write after the adoption only
    const { changes, ann, bob, carl } = await rows(context, { rawWrites: "ignore" });
    changes.emit("change", update(1, { owner: "bob" }, { owner: "bob", _seq: 1 }, { owner: "ann", _seq: 1 }));
    await turns();
    expect(ann).toMatchObject([gone]);
    changes.emit("change", update(2, { _seq: 2 }, { owner: "bob", _seq: 2 }, { owner: "bob", _seq: 1 }));
    await turns();
    expect(ann).toMatchObject([gone, noIds]);
    expect(bob).toEqual([{ changed: ["n1"], deleted: [] }, { changed: ["n1"], deleted: [], versions: [{ id: "n1", version: "2" }] }]);
    expect(carl).toEqual([noIds]);
    changes.emit("change", update(3, { text: "new", _seq: 3 }, { owner: "bob", text: "new", _seq: 3 }, { owner: "bob", _seq: 2 }));
    await turns();
    expect(ann).toHaveLength(2);
  });

  it("gives the delete again at the adoption of a raw write that did not fit in the queue", async (context) => {
    const { storage, changes, ann, carl } = await rows(context, { adoptQueueLimit: 1 });
    let end = (): void => undefined;
    vi.spyOn(storage as unknown as { adoptRawAll: (raws: readonly unknown[]) => Promise<unknown[]> }, "adoptRawAll").mockImplementation(async (raws) => {
      await new Promise<void>((resolve) => (end = resolve));
      return raws.map(() => "adopted");
    });
    const other = (id: string, at: number): Document => ({ ...update(at, { owner: "bob" }, { _id: id, _key: id, owner: "bob", _seq: 1 }, { _id: id, _key: id, owner: "bob", _seq: 1 }), documentKey: { _id: id } });
    // One adoption runs and one waits: the raw write of n1 gets its hint now
    changes.emit("change", other("n2", 1));
    await turns();
    changes.emit("change", other("n3", 2));
    changes.emit("change", update(3, { owner: "bob" }, { owner: "bob", _seq: 1 }, { owner: "ann", _seq: 1 }));
    await turns();
    expect(ann).toMatchObject([gone]);
    changes.emit("change", update(4, { _seq: 2 }, { owner: "bob", _seq: 2 }, { owner: "bob", _seq: 1 }));
    await turns();
    expect(ann).toMatchObject([gone, gone]);
    expect(carl).toEqual([]);
    end();
  });

  it("gives a hint without ids at the tombstone of a raw delete that another process adopts", async (context) => {
    const { changes, ann } = await rows(context, { rawWrites: "ignore" });
    changes.emit("change", { _id: { t: 1 }, operationType: "delete", documentKey: { _id: "n1" }, fullDocumentBeforeChange: { _id: "n1", _key: "n1", owner: "ann", _seq: 1 } });
    changes.emit("change", { _id: { t: 2 }, operationType: "insert", documentKey: { _id: "n1" }, fullDocument: { _id: "n1", _key: "n1", _tomb: true, _seq: 2 } });
    await turns();
    expect(ann).toMatchObject([gone, noIds]);
  });

  it("skips an own write after a raw write with rawWrites: ignore, and keeps no row of a document without an id", async (context) => {
    const { db, changes, bob } = await rows(context, { rawWrites: "ignore", untoldRowLimit: 1 });
    noteOwnNumbers(db, "fake_notes", 2, 2);
    changes.emit("change", update(1, { text: "raw" }, { owner: "bob", text: "raw", _seq: 1 }, { owner: "bob", _seq: 1 }));
    changes.emit("change", update(2, { text: "own", _seq: 2 }, { owner: "bob", text: "own", _seq: 2 }, { owner: "bob", text: "raw", _seq: 1 }));
    // Two documents that are no items: with a kept row for each one, the limit of 1 gives a reset hint
    for (const id of [7, 8]) changes.emit("change", { _id: { t: id }, operationType: "update", documentKey: { _id: id }, updateDescription: { updatedFields: { a: 1 }, removedFields: [] }, fullDocument: { _id: id, a: 1 }, fullDocumentBeforeChange: { _id: id } });
    await turns();
    expect(bob).toEqual([{ changed: ["n1"], deleted: [] }]);
  });

  it("gives the ids of each raw write with rawWrites: ignore, also after more than 8 of them", async (context) => {
    const { changes, ann, bob, carl } = await rows(context, { rawWrites: "ignore" });
    for (let at = 1; at < 12; at++) changes.emit("change", update(at, { text: String(at) }, { owner: "bob", text: String(at), _seq: 1 }, { owner: "bob", _seq: 1 }));
    await turns();
    expect(bob).toHaveLength(11);
    expect([ann, carl]).toEqual([[], []]);
  });

  it("gives a hint without ids at the adoption of a document of the sweep, because nobody knows its row before", async (context) => {
    const raw = { _id: "n1", _key: "n1", owner: "bob" };
    const { changes, ann, bob } = await rows(context, { sweepAtOpen: true }, [raw]);
    // The sweep starts when the stream is live: at its first token
    changes.emit("resumeTokenChanged", { _data: "1" });
    await turns();
    changes.emit("change", update(1, { _seq: 1 }, { owner: "bob", _seq: 1 }, { owner: "bob" }));
    await turns();
    expect(bob).toEqual([{ changed: ["n1"], deleted: [], versions: [{ id: "n1", version: "1" }] }]);
    expect(ann).toEqual([noIds]);
  });

  it("gives the delete to a subscriber that read the row after a raw write, when another process writes before the adoption", async (context) => {
    const { changes, ann, bob, carl } = await rows(context);
    changes.emit("change", update(1, { owner: "carl" }, { owner: "carl", _seq: 1 }, { owner: "ann", _seq: 1 }));
    await turns();
    changes.emit("change", update(2, { owner: "bob", _seq: 2 }, { owner: "bob", _seq: 2 }, { owner: "carl", _seq: 1 }));
    await turns();
    expect(ann).toMatchObject([gone]);
    expect(carl).toMatchObject([gone]);
    expect(bob).toEqual([{ changed: ["n1"], deleted: [], versions: [{ id: "n1", version: "2" }] }]);
  });

  it("gives a hint without ids when one of the rows since the last hint is unknown, or when there are more than 8", async (context) => {
    const { changes, ann, carl } = await rows(context);
    const raw = (at: number, before?: Document) => changes.emit("change", update(at, { text: String(at) }, { owner: "bob", text: String(at), _seq: 1 }, before));
    raw(1, { owner: "bob", _seq: 1 });
    raw(2);
    raw(3, { owner: "bob", _seq: 1 });
    changes.emit("change", update(4, { _seq: 2 }, { owner: "bob", _seq: 2 }, { owner: "bob", _seq: 1 }));
    await turns();
    expect([ann, carl]).toEqual([[noIds], [noIds]]);
    for (let at = 5; at < 13; at++) raw(at, { owner: "bob", _seq: 2 });
    changes.emit("change", update(13, { _seq: 3 }, { owner: "bob", _seq: 3 }, { owner: "bob", _seq: 2 }));
    await turns();
    // Each of the 8 rows is for Bob only
    expect([ann, carl]).toEqual([[noIds], [noIds]]);
    for (let at = 14; at < 23; at++) raw(at, { owner: "bob", _seq: 3 });
    changes.emit("change", update(23, { _seq: 4 }, { owner: "bob", _seq: 4 }, { owner: "bob", _seq: 3 }));
    await turns();
    expect([ann, carl]).toEqual([[noIds, noIds], [noIds, noIds]]);
  });

  it("publishes an own write that comes before the adoption of a raw write, and skips the other own writes", async (context) => {
    const { db, changes, ann, bob } = await rows(context);
    noteOwnNumbers(db, "fake_notes", 2, 2);
    changes.emit("change", update(1, { owner: "carl" }, { owner: "carl", _seq: 1 }, { owner: "ann", _seq: 1 }));
    changes.emit("change", update(2, { owner: "bob", _seq: 2 }, { owner: "bob", _seq: 2 }, { owner: "carl", _seq: 1 }));
    changes.emit("change", update(3, { text: "new", _seq: 3 }, { owner: "bob", text: "new", _seq: 3 }, { owner: "bob", _seq: 2 }));
    await turns();
    expect(ann).toMatchObject([gone]);
    expect(bob).toEqual([{ changed: ["n1"], deleted: [], versions: [{ id: "n1", version: "2" }] }]);
  });

  it("carries the row before an update whose document is gone to the hint of the delete", async (context) => {
    const { changes, ann, carl } = await rows(context, { rawWrites: "ignore" });
    changes.emit("change", update(1, { owner: "bob", _seq: 2 }, undefined, { owner: "ann", _seq: 1 }));
    changes.emit("change", { _id: { t: 2 }, operationType: "delete", documentKey: { _id: "n1" }, fullDocumentBeforeChange: { _id: "n1", _key: "n1", owner: "bob", _seq: 2 } });
    await turns();
    expect(ann).toMatchObject([gone]);
    expect(carl).toEqual([]);
  });

  it("keeps no row of a document after the delete of its tombstone", async (context) => {
    const { changes, ann } = await rows(context, { rawWrites: "ignore", untoldRowLimit: 1 });
    changes.emit("change", update(1, { owner: "bob", _seq: 2 }, undefined, { owner: "ann", _seq: 1 }));
    changes.emit("change", { _id: { t: 2 }, operationType: "delete", documentKey: { _id: "n1" }, fullDocumentBeforeChange: { _id: "n1", _key: "n1", _tomb: true, _seq: 3 } });
    // With the row of n1 still there, the row of n2 is over the limit of 1 and gives a reset hint
    changes.emit("change", { ...update(3, { owner: "bob", _seq: 4 }, undefined), documentKey: { _id: "n2" }, fullDocumentBeforeChange: { _id: "n2", _key: "n2", owner: "ann", _seq: 1 } });
    await turns();
    expect(ann).toEqual([]);
  });

  it("gives a reset hint when it cannot keep more rows, and a hint without ids for a document that it cannot read", async (context) => {
    const { changes, ann, logs } = await rows(context, { untoldRowLimit: 1 });
    changes.emit("change", update(1, { owner: "bob" }, { owner: "bob", _seq: 1 }, { owner: "ann", _seq: 1 }));
    changes.emit("change", { ...update(2, { owner: "bob" }, { _id: "n2", _key: "n2", owner: "bob", _seq: 1 }), documentKey: { _id: "n2" } });
    await turns();
    expect(ann).toEqual([{ changed: [], deleted: [], reset: true }]);
    changes.emit("change", { _id: { t: 3 }, operationType: "insert", documentKey: { _id: "n3" }, fullDocument: { _id: "n3", _key: "n3", _seq: 2, _json: "{" } });
    await turns();
    expect(ann.slice(1)).toEqual([noIds]);
    expect(logs.filter((line) => line.includes("its row is unknown"))).toHaveLength(1);
    const { storage } = fakeWatch();
    expect(() => watchStorageChanges(storage, () => undefined, { untoldRowLimit: 0 })).toThrow(RangeError);
  });

  it("decodes no document when no subscriber has a row condition", async (context) => {
    const { storage, stream, clock, log } = fakeWatch();
    const bus = createEventBus();
    const root = await rowSubscribers(context, bus, "fake_notes", storage)("root");
    const watch = watchStorageChanges(storage, bus, { clock, log });
    context.onTestFinished(() => watch.stop());
    const decode = vi.spyOn(storage as unknown as { withVersion: () => unknown }, "withVersion");
    (await stream()).emit("change", update(1, { owner: "bob", _seq: 2 }, { owner: "bob", _seq: 2 }, { owner: "ann", _seq: 1 }));
    await turns();
    expect(root).toHaveLength(1);
    expect(decode).not.toHaveBeenCalled();
  });
});

describe("watchStorageChanges without a server (CLI-77)", () => {
  it("rejects ready and stops when the first open fails with an error that does not go away", async () => {
    for (const code of [13, 18, 40573]) {
      const { storage, stream, timers, clock, logs, log, publish } = fakeWatch();
      const watch = watchStorageChanges(storage, publish, { clock, log });
      (await stream()).emit("error", serverError(code, `refused ${code}`));
      await expect(watch.ready).rejects.toMatchObject({ code });
      // No retry: no timer of a backoff
      expect(timers).toEqual([]);
      expect(logs.filter((line) => line.startsWith("error"))).toHaveLength(1);
      await watch.stop();
    }
  });

  it("opens the stream again after an error that can go away, and ready waits", async () => {
    const { storage, stream, timers, clock, log, publish } = fakeWatch();
    const watch = watchStorageChanges(storage, publish, { clock, log, backoff: { initialDelay: ms(10), jitter: 0 } });
    (await stream()).emit("error", serverError(6, "host unreachable"));
    await vi.waitFor(() => expect(timers).toEqual([10]));
    const state = await Promise.race([
      watch.ready.then(
        () => "ready",
        () => "rejected"
      ),
      new Promise((resolve) => setTimeout(() => resolve("waits"), 20)),
    ]);
    expect(state).toBe("waits");
    await watch.stop();
    await expect(watch.ready).resolves.toBeUndefined();
  });

  it("writes to the logger with the context in the fields, and the logger wins over the old log (CLI-88)", async () => {
    const { storage, stream, timers, clock, logs, log, publish } = fakeWatch();
    const lines: Array<{ level: string; message: string; fields: Record<string, unknown> }> = [];
    const logger = { log: (level: string, message: string, fields: Record<string, unknown>) => void lines.push({ level, message, fields }) };
    const watch = watchStorageChanges(storage, publish, { clock, log, logger, backoff: { initialDelay: ms(10), jitter: 0 } });
    const error = serverError(6, "host unreachable");
    (await stream()).emit("error", error);
    await vi.waitFor(() => expect(timers).toEqual([10]));
    expect(lines).toEqual([
      {
        level: "warn",
        message: "The change stream failed: it opens again after a backoff",
        fields: { component: "storage-hints", collection: "fake_notes", reason: "the stream failed: host unreachable", error, attempt: 1, delayMs: 10, resumeToken: false },
      },
    ]);
    // The old log gets nothing when a logger is set
    expect(logs).toEqual([]);
    await watch.stop();
  });

  it("keeps the old log and the old console line without a logger (CLI-88)", async () => {
    const old = fakeWatch();
    const watch = watchStorageChanges(old.storage, old.publish, { clock: old.clock, log: old.log, backoff: { initialDelay: ms(10), jitter: 0 } });
    (await old.stream()).emit("error", serverError(6, "host unreachable"));
    await vi.waitFor(() => expect(old.logs).toEqual(["warn: the stream failed: host unreachable: the stream of fake_notes opens again in 10 ms"]));
    await watch.stop();

    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    try {
      const plain = fakeWatch();
      const quiet = watchStorageChanges(plain.storage, plain.publish, { clock: plain.clock, backoff: { initialDelay: ms(10), jitter: 0 } });
      (await plain.stream()).emit("error", serverError(6, "host unreachable"));
      await vi.waitFor(() => expect(warn).toHaveBeenCalledWith("[storage-hints] the stream failed: host unreachable: the stream of fake_notes opens again in 10 ms"));
      await quiet.stop();
    } finally {
      warn.mockRestore();
    }
  });

  it("publishes a gap to the plain topic and to each partition of the counters, of forPartition, of the hints, of the bus and of gapPartitions", async () => {
    const floors = [{ _id: "floor\u001ffake_notes\u001ft9" }, { _id: "floor\u001ffake_notes\u001f" }];
    const { storage, stream, clock, log } = fakeWatch({ counters: { find: () => ({ limit: () => ({ toArray: async () => floors }) }) } });
    storage.forPartition("t6");
    const bus = createEventBus();
    const events: Array<{ topic: string; event: StorageChangeHint }> = [];
    const topics = ["t5", "t6", "t7", "t8", "t9"].map((partition) => collectionChangeTopic("fake_notes", partition));
    for (const topic of [collectionChangeTopic("fake_notes"), ...topics]) bus.on<StorageChangeHint>(topic, (event) => void events.push({ topic, event }));
    // A subscriber of another collection: its partition gets no gap
    bus.on(collectionChangeTopic("another", "t0"), () => undefined);
    // The partitions of the subscribers that the bus tells: here t7, and the others above
    const watch = watchStorageChanges(storage, bus, { clock, log, gapPartitions: () => ["t8", undefined] });
    const changes = await stream();
    // A write of the storage in the partition t5 (of another process): a hint
    changes.emit("change", { _id: { t: 1 }, operationType: "insert", fullDocument: { _id: "t5\u001fa", _key: "a", _part: "t5", _seq: 3 }, documentKey: { _id: "t5\u001fa" } });
    changes.emit("change", { _id: { t: 2 }, operationType: "drop" });
    const gapTopics = (): string[] => events.filter(({ event }) => event.reset === true && event.changed.length === 0 && event.deleted.length === 0).map(({ topic }) => topic);
    await vi.waitFor(() => expect(gapTopics()).toHaveLength(6));
    expect(new Set(gapTopics())).toEqual(new Set([collectionChangeTopic("fake_notes"), ...topics]));
    await watch.stop();
  });

  it("publishes a gap to the partitions of the hints and of gapPartitions when the counters cannot be read, and logs it", async () => {
    const { storage, stream, clock, logs, log, published, publish } = fakeWatch({
      counters: { find: () => ({ limit: () => ({ toArray: async () => Promise.reject(new Error("no read")) }) }) },
    });
    const watch = watchStorageChanges(storage, publish, { clock, log, gapPartitions: () => ["t8"] });
    const changes = await stream();
    changes.emit("change", { _id: { t: 1 }, operationType: "insert", fullDocument: { _id: "t5\u001fa", _key: "a", _part: "t5", _seq: 3 }, documentKey: { _id: "t5\u001fa" } });
    changes.emit("change", { _id: { t: 2 }, operationType: "rename" });
    const gaps = (): string[] => published.filter(({ event }) => event.reset === true && event.changed.length === 0).map(({ topic }) => topic);
    await vi.waitFor(() => expect(gaps()).toHaveLength(3));
    expect(gaps()).toEqual([undefined, "t5", "t8"].map((partition) => collectionChangeTopic("fake_notes", partition)));
    expect(logs.some((line) => line.startsWith("warn") && line.includes("cannot be read"))).toBe(true);
    await watch.stop();
  });

  it("logs a refused adoption once, and publishes the hints of the raw writes without a version", async () => {
    const refused = serverError(13, "not authorized on fake to execute command findAndModify");
    const { storage, stream, clock, logs, log, published, publish } = fakeWatch({ counters: { findOneAndUpdate: async () => Promise.reject(refused) } });
    const watch = watchStorageChanges(storage, publish, { clock, log });
    const changes = await stream();
    changes.emit("change", { _id: { t: 1 }, operationType: "insert", fullDocument: { _id: "r1", title: "raw" }, documentKey: { _id: "r1" } });
    changes.emit("change", { _id: { t: 2 }, operationType: "insert", fullDocument: { _id: "r2", title: "raw" }, documentKey: { _id: "r2" } });
    await vi.waitFor(() => expect(published).toHaveLength(2));
    expect(published.map(({ event }) => event)).toEqual([
      { changed: ["r1"], deleted: [] },
      { changed: ["r2"], deleted: [] },
    ]);
    const errors = logs.filter((line) => line.startsWith("error"));
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('rawWrites: "ignore"');
    await watch.stop();
  });

  it("leaves a raw write whose partition no form tells, with a log and a hint without a version", async () => {
    const { storage, stream, clock, logs, log, published, publish } = fakeWatch();
    const watch = watchStorageChanges(storage, publish, { clock, log });
    // The partition field names the partition "", which is no partition: the storage cannot adopt the document
    (await stream()).emit("change", { _id: { t: 1 }, operationType: "insert", fullDocument: { _id: "x", _key: "x", _part: "" }, documentKey: { _id: "x" } });
    await vi.waitFor(() => expect(published).toHaveLength(1));
    expect(published[0]!.event).toEqual({ changed: ["x"], deleted: [] });
    expect(logs.some((line) => line.includes('{"_id":"x"}') && line.includes("leaves it"))).toBe(true);
    await watch.stop();
  });

  it("refuses an unknown rawWrites or ownWrites, and a sweep without adoptions", () => {
    const { storage, publish } = fakeWatch();
    expect(() => watchStorageChanges(storage, publish, { rawWrites: "keep" as never })).toThrow(TypeError);
    expect(() => watchStorageChanges(storage, publish, { ownWrites: "keep" as never })).toThrow(TypeError);
    expect(() => watchStorageChanges(storage, publish, { rawWrites: "ignore", sweep: true })).toThrow(TypeError);
    expect(() => watchStorageChanges(storage, publish, { sweep: "yes" as never })).toThrow(TypeError);
    expect(() => watchStorageChanges(storage, publish, { rawWrites: "ignore", sweepAtOpen: true })).toThrow(TypeError);
    expect(() => watchStorageChanges(storage, publish, { sweepAtOpen: "yes" as never })).toThrow(TypeError);
    expect(() => watchStorageChanges(storage, publish, { adoptQueueLimit: 0 })).toThrow(RangeError);
    expect(() => watchStorageChanges(storage, publish, { adoptRedoLimit: -1 })).toThrow(RangeError);
  });

  it("rejects ready on a single server before it opens a stream", async () => {
    const { storage, streams, timers, clock, logs, log, publish } = fakeWatch({ hello: { isWritablePrimary: true } });
    const watch = watchStorageChanges(storage, publish, { clock, log });
    await expect(watch.ready).rejects.toMatchObject({ code: 40573 });
    expect(streams).toEqual([]);
    expect(timers).toEqual([]);
    expect(logs.filter((line) => line.startsWith("error"))).toHaveLength(1);
    await watch.stop();
  });

  /** The private methods of the storage that the watcher calls. */
  type Internals = {
    adoptRawAll: (raws: ReadonlyArray<{ storedId: unknown; seq?: number | undefined }>) => Promise<unknown[]>;
    rawDocuments: (after: unknown, limit: number) => Promise<Document[]>;
    storedDocuments: (ids: readonly unknown[]) => Promise<Document[]>;
  };

  /** The first adoption waits until the test lets it end: the queue fills up behind it. */
  const gatedAdoptions = (internals: Internals) => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const adopted: Array<{ id: unknown; seq: number | undefined }> = [];
    let calls = 0;
    vi.spyOn(internals, "adoptRawAll").mockImplementation(async (raws) => {
      if (calls++ === 0) await gate;
      adopted.push(...raws.map((raw) => ({ id: raw.storedId, seq: raw.seq })));
      return raws.map(() => "adopted");
    });
    return { adopted, release: () => release() };
  };

  it("adopts again the raw writes that did not fit in a full queue when the queue is empty, with their documents then", async () => {
    const { storage, stream, clock, logs, log, published, publish } = fakeWatch();
    const internals = storage as unknown as Internals;
    const { adopted, release } = gatedAdoptions(internals);
    const sweeps = vi.spyOn(internals, "rawDocuments").mockResolvedValue([]);
    // r4 has no _seq yet; r5 kept its _seq 5 after a raw update; r6 has a newer write of the storage
    const now: Document[] = [{ _id: "r4", title: "raw" }, { _id: "r5", _seq: 5, title: "new" }, { _id: "r6", _seq: 9, title: "newer" }];
    const reads: unknown[][] = [];
    vi.spyOn(internals, "storedDocuments").mockImplementation(async (ids) => {
      reads.push([...ids]);
      return now.filter((doc) => ids.includes(doc["_id"]));
    });
    const watch = watchStorageChanges(storage, publish, { clock, log, adoptQueueLimit: 2 });
    const changes = await stream();
    // r1 is in the adoption, r2 and r3 wait, and r4, r5 and r6 do not fit
    for (const id of ["r1", "r2", "r3", "r4"]) changes.emit("change", { _id: { t: id }, operationType: "insert", fullDocument: { _id: id, title: "raw" }, documentKey: { _id: id } });
    for (const [id, seq] of [["r5", 5], ["r6", 6]] as const) {
      changes.emit("change", { _id: { t: id }, operationType: "update", fullDocument: { _id: id, _seq: seq, title: "new" }, updateDescription: { updatedFields: { title: "new" }, removedFields: [] }, documentKey: { _id: id } });
    }
    await vi.waitFor(() => expect(published).toHaveLength(3));
    expect(published.map(({ event }) => event)).toEqual(["r4", "r5", "r6"].map((id) => ({ changed: [id], deleted: [] })));
    expect(logs.filter((line) => line.includes("wait for an adoption"))).toHaveLength(1);
    release();
    await vi.waitFor(() => expect(adopted.map(({ id }) => id)).toEqual(["r1", "r2", "r3", "r4", "r5"]));
    // The redo reads the documents in chunks no bigger than the queue; r5 keeps the _seq that the raw update kept, and the newer write of r6 has its own event
    expect(reads).toEqual([["r4", "r5"], ["r6"]]);
    expect(adopted.slice(3)).toEqual([
      { id: "r4", seq: undefined },
      { id: "r5", seq: 5 },
    ]);
    // No sweep: the sweep at the open is off by default
    expect(sweeps).not.toHaveBeenCalled();
    expect(published).toHaveLength(3);
    await watch.stop();
  });

  it("publishes a reset hint when the raw writes to adopt again are too many, and sweeps when the queue is empty", async () => {
    const { storage, stream, clock, logs, log, published, publish } = fakeWatch();
    const internals = storage as unknown as Internals;
    const { adopted, release } = gatedAdoptions(internals);
    const sweeps = vi.spyOn(internals, "rawDocuments").mockResolvedValue([]);
    vi.spyOn(internals, "storedDocuments").mockImplementation(async (ids) => ids.map((id) => ({ _id: id, title: "raw" })));
    const watch = watchStorageChanges(storage, publish, { clock, log, adoptQueueLimit: 1, adoptRedoLimit: 1 });
    const changes = await stream();
    // r1 is in the adoption, r2 waits, r3 is kept to adopt again, and r4 is over the limit
    for (const id of ["r1", "r2", "r3", "r4"]) changes.emit("change", { _id: { t: id }, operationType: "insert", fullDocument: { _id: id, title: "raw" }, documentKey: { _id: id } });
    await vi.waitFor(() => expect(published).toHaveLength(2));
    expect(published).toEqual([
      { topic: collectionChangeTopic("fake_notes"), event: { changed: ["r3"], deleted: [] } },
      { topic: collectionChangeTopic("fake_notes"), event: { changed: [], deleted: [], reset: true } },
    ]);
    expect(logs.filter((line) => line.includes("wait to be adopted again"))).toHaveLength(1);
    release();
    await vi.waitFor(() => expect(adopted.map(({ id }) => id)).toEqual(["r1", "r2", "r3"]));
    expect(sweeps).toHaveBeenCalledTimes(1);
    await watch.stop();
  });

  it("leaves a document that the sweep cannot place: one log, no hint, and the next sweeps leave it", async () => {
    const { storage, stream, clock, logs, log, published, publish } = fakeWatch();
    const internals = storage as unknown as Internals;
    const adoptions = vi.spyOn(internals, "adoptRawAll").mockResolvedValue([]);
    // The stored _id 7 is no id of the form, and the document has no _key
    const sweeps = vi.spyOn(internals, "rawDocuments").mockResolvedValue([{ _id: 7, title: "x" }]);
    const watch = watchStorageChanges(storage, publish, { clock, log });
    const changes = await stream();
    // Each drop is a gap: a reset hint, then a sweep
    changes.emit("change", { _id: { t: 1 }, operationType: "drop" });
    await vi.waitFor(() => expect(logs.filter((line) => line.includes("cannot place"))).toHaveLength(1));
    expect(logs.find((line) => line.includes("cannot place"))).toContain('{"_id":{"$numberInt":"7"}}');
    changes.emit("change", { _id: { t: 2 }, operationType: "drop" });
    await vi.waitFor(() => expect(sweeps).toHaveBeenCalledTimes(2));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(logs.filter((line) => line.includes("cannot place"))).toHaveLength(1);
    expect(adoptions).not.toHaveBeenCalled();
    expect(published.every(({ event }) => event.reset === true && event.changed.length === 0)).toBe(true);
    await watch.stop();
  });

  it("tries a failed adoption again after the backoff, and after the last try publishes a reset hint to its partition", async () => {
    const { storage, stream, runs, clock, logs, log, published, publish } = fakeWatch({ counters: { findOneAndUpdate: async () => Promise.reject(serverError(6, "host unreachable")) } });
    const watch = watchStorageChanges(storage, publish, { clock, log, backoff: { initialDelay: ms(10), jitter: 0 } });
    (await stream()).emit("change", { _id: { t: 1 }, operationType: "insert", fullDocument: { _id: "t5\u001fa", _key: "a", _part: "t5" }, documentKey: { _id: "t5\u001fa" } });
    // Each try fails: the adoption waits on the clock, then tries again
    for (let tries = 1; tries < 5; tries++) {
      await vi.waitFor(() => expect(runs).toHaveLength(tries));
      expect(published).toEqual([]);
      runs[tries - 1]!();
    }
    await vi.waitFor(() => expect(published).toHaveLength(1));
    expect(published[0]).toEqual({ topic: collectionChangeTopic("fake_notes", "t5"), event: { changed: [], deleted: [], reset: true } });
    expect(runs).toHaveLength(4);
    expect(logs.some((line) => line.startsWith("warn") && line.includes("host unreachable") && line.includes('"t5"'))).toBe(true);
    await watch.stop();
  });
});

/** A resume token of the server form: the type byte `82`, the timestamp, and a rest. */
const serverToken = (seconds: number, increment: number, rest = "2B0229296E04"): { _data: string } => ({
  _data: `82${seconds.toString(16).padStart(8, "0")}${increment.toString(16).padStart(8, "0")}${rest}`,
});

describe("the age of the token of watchStorageChanges (CLI-110)", () => {
  it("moves at a later cluster time on the clock of the watcher, and not at the same cluster time again", async () => {
    const { storage, stream, clock, log, publish } = fakeWatch();
    let at = 0;
    const timed = { now: () => at, after: clock.after } as Clock;
    const watch = watchStorageChanges(storage, publish, { clock: timed, log });
    const open = await stream();
    at = 100;
    expect(watch.tokenAgeMs).toBe(100);
    open.emit("resumeTokenChanged", serverToken(10, 1));
    expect(watch.tokenAgeMs).toBe(0);
    at = 180;
    open.emit("resumeTokenChanged", serverToken(10, 1, "FF"));
    expect(watch.tokenAgeMs).toBe(80);
    open.emit("resumeTokenChanged", serverToken(11, 0));
    expect(watch.tokenAgeMs).toBe(0);
    await watch.stop();
  });
});

const url = process.env["MONGO_TEST_URL"];
const withMongo = url ? describe : describe.skip;
let client: MongoClient | undefined;
let db: Db;
let replicaSet = false;
let next = 0;

beforeAll(async () => {
  if (!url) return;
  client = new MongoClient(url);
  await client.connect();
  const hello = await client.db("admin").command({ hello: 1 });
  replicaSet = typeof hello["setName"] === "string";
  if (!replicaSet && process.env["MONGO_TEST_TOPOLOGY"] === "replica-set") throw new Error("MONGO_TEST_TOPOLOGY is replica-set, but the test database is a single server");
  db = client.db(`client_mongo_hints_${process.pid}_${Date.now()}`);
});

afterAll(async () => {
  if (!client) return;
  await db.dropDatabase().catch(() => undefined);
  await client.close();
});

/** The longest wait of `eventually`. */
const EVENTUALLY_MS = 10_000;
/** The time limit of each test: more than the wait of `eventually`, with room for the setup. */
const TEST_TIMEOUT_MS = 30_000;

async function eventually(check: () => void | Promise<void>): Promise<void> {
  const until = Date.now() + EVENTUALLY_MS;
  for (;;) {
    try {
      await check();
      return;
    } catch (error) {
      if (Date.now() > until) throw error;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  }
}

/** The longest wait for the lock of the failpoint. A lock that is older is stale: a waiter takes it. */
const LOCK_WAIT_MS = 45_000;

/**
 * The failpoint `failCommand` and the server parameters are global to the server, and the test files
 * run at the same time. This lock (a document in a shared database) lets one test of a failpoint run
 * at a time. It ends with the test. A run that stopped while it held the lock leaves a stale lock:
 * after LOCK_WAIT_MS, a waiter takes it.
 */
async function lockFailpoints(context: TestContext): Promise<void> {
  const locks = client!.db("client_mongo_test_locks").collection<{ _id: string; at: Date }>("locks");
  const until = Date.now() + LOCK_WAIT_MS;
  let at = new Date();
  for (;;) {
    at = new Date();
    try {
      await locks.insertOne({ _id: "failCommand", at });
      break;
    } catch (error) {
      if ((error as { code?: unknown }).code !== 11000 || Date.now() > until) throw error;
      // A stale lock: its test ended long ago without a release
      const stale = await locks.deleteOne({ _id: "failCommand", at: { $lt: new Date(Date.now() - LOCK_WAIT_MS) } });
      if (stale.deletedCount === 0) await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  context.onTestFinished(async () => {
    // Only this lock: a waiter may have taken it as stale
    await locks.deleteOne({ _id: "failCommand", at });
  });
}

/** A new collection name, a storage of it, and the events that a subscriber of the bus gets. */
function setup<T = Document>(options: Partial<MongoDocumentStorageOptions<T>> = {}) {
  const collection = `h${++next}`;
  const storage = new MongoDocumentStorage<T>({ collection, db: () => db, client: () => client!, ...options });
  const bus = createEventBus();
  const events: Array<{ topic: string; event: StorageChangeHint }> = [];
  /** This function subscribes to a topic of the bus: the events go to `events`. */
  const listen = (topic: string): void => {
    bus.on<StorageChangeHint>(topic, (event) => void events.push({ topic, event }));
  };
  const logs: string[] = [];
  const log = (level: string, message: string): void => void logs.push(`${level}: ${message}`);
  return { collection, storage, bus, events, listen, logs, log };
}

/** The events of an id, in `changed` or in `deleted`. */
const eventsOf = (events: ReadonlyArray<{ topic: string; event: StorageChangeHint }>, id: string) =>
  events.filter(({ event }) => event.changed.includes(id) || event.deleted.includes(id));

/** The hints of a list after a sentinel: a raw insert of `sentinel` whose hint comes last, so each earlier event is in the list. */
async function settle(collection: string, published: ReadonlyArray<{ topic: string; event: StorageChangeHint }>, sentinel: string): Promise<void> {
  await db.collection(collection).insertOne({ _id: sentinel as never, title: "sentinel" });
  await eventually(() => expect(eventsOf(published, sentinel)).toHaveLength(1));
}

/** A new collection that keeps the image of each document before a change (`changeStreamPreAndPostImages`). */
async function withImages(collection: string): Promise<void> {
  await db.createCollection(collection, { changeStreamPreAndPostImages: { enabled: true } });
}

withMongo("watchStorageChanges on MongoDB (CLI-77)", { timeout: TEST_TIMEOUT_MS }, () => {
  it("rejects ready on a single server: change streams need a replica set", async (context) => {
    if (replicaSet) return context.skip?.("the test is for a single server");
    const { storage, logs, log } = setup();
    const watch = watchStorageChanges(storage, () => undefined, { log });
    try {
      // The watcher asks the server with hello before it opens a stream: ready rejects at once
      const result = await Promise.race([
        watch.ready.then(
          () => "ready",
          (error: unknown) => error
        ),
        new Promise((resolve) => setTimeout(() => resolve("waits"), EVENTUALLY_MS)),
      ]);
      // The logs of the watcher are in the message of a failure
      expect({ result, logs }).toMatchObject({ result: { code: 40573 } });
    } finally {
      await watch.stop();
    }
  });

  it("adopts a raw write: the hint has the new version of versionOf, and changes(since) has the write", async (context) => {
    if (!replicaSet) return context.skip?.("change streams need a replica set");
    const { collection, storage, bus, events, listen, log } = setup<{ title: string }>();
    const notes = storage.forPartition("t1");
    const topic = collectionChangeTopic(collection, "t1");
    listen(topic);
    const watch = watchStorageChanges(storage, bus, { log, backoff: { initialDelay: ms(20), jitter: 0 } });
    try {
      await watch.ready;
      const start = (await notes.getChangesSince()).version;
      // An old document, written directly in MongoDB: the storage gives it a _seq and the place of an old document
      await db.collection(collection).insertOne({ _id: "t1\u001fraw" as never, _part: "t1", title: "raw" });
      await eventually(() => expect(eventsOf(events, "raw")).toHaveLength(1));
      const adopted = await notes.versionOf("raw");
      expect(Number(adopted)).toBeGreaterThan(0);
      // The hint of the adoption: the adoption is not an own write, so ownWrites "skip" does not skip it
      expect(eventsOf(events, "raw")[0]).toEqual({ topic, event: { changed: ["raw"], deleted: [], versions: [{ id: "raw", version: adopted }] } });
      expect(await db.collection(collection).findOne({ _id: "t1\u001fraw" as never })).toEqual({ _id: "t1\u001fraw", _part: "t1", title: "raw", _ord: 0, _seq: Number(adopted) });
      // The item does not change: a document from outside the storage keeps its _id
      expect(await notes.get("raw")).toEqual({ _id: "raw", title: "raw" });
      const delta = await notes.getChangesSince(start);
      expect(delta.full).toBe(false);
      expect(delta.changed).toEqual([["raw", { _id: "raw", title: "raw" }]]);

      // A write through the storage: the procedures publish it, so the watcher skips it (ownWrites "skip")
      await notes.set("a", { title: "a" });
      const written = await notes.versionOf("a");
      // A raw $set keeps _seq: the storage adopts it with a new version, never the old one
      await db.collection(collection).updateOne({ _id: "t1\u001fa" as never }, { $set: { title: "raw a" } });
      await eventually(() => expect(eventsOf(events, "a")).toHaveLength(1));
      const version = await notes.versionOf("a");
      expect(Number(version)).toBeGreaterThan(Number(written));
      expect(eventsOf(events, "a")[0]!.event).toEqual({ changed: ["a"], deleted: [], versions: [{ id: "a", version }] });
      expect(await notes.get("a")).toEqual({ title: "raw a" });
      expect((await notes.getChangesSince(`${start.split(".")[0]}.${written}`)).changed).toEqual([["a", { title: "raw a" }]]);

      // A raw delete without the image before the change: a hint without a version, and no tombstone
      await notes.delete("a");
      await db.collection(collection).deleteOne({ _id: "t1\u001fraw" as never });
      await eventually(() => expect(eventsOf(events, "raw")).toHaveLength(2));
      expect(eventsOf(events, "raw")[1]!.event).toEqual({ changed: [], deleted: ["raw"] });
      expect(await db.collection(collection).countDocuments({ _id: "t1\u001fraw" as never })).toBe(0);
      // The delete through the storage (a tombstone) is skipped
      expect(eventsOf(events, "a")).toHaveLength(1);
      expect(events.every((entry) => entry.topic === topic)).toBe(true);
    } finally {
      await watch.stop();
    }
  });

  it("sweeps the documents without _seq that were written before the watcher started with sweepAtOpen: changes(since) has them", async (context) => {
    if (!replicaSet) return context.skip?.("change streams need a replica set");
    const { collection, storage, bus, events, listen, log } = setup<{ title: string }>();
    const notes = storage.forPartition("t1");
    listen(collectionChangeTopic(collection, "t1"));
    const start = (await notes.getChangesSince()).version;
    // Raw documents of an import: no event of a stream tells them to the watcher
    await db.collection(collection).insertMany([
      { _id: "t1\u001fs1" as never, _part: "t1", title: "one" },
      { _id: "t1\u001fs2" as never, _part: "t1", title: "two" },
    ]);
    const watch = watchStorageChanges(storage, bus, { log, sweepAtOpen: true });
    try {
      await watch.ready;
      await eventually(async () => expect(await db.collection(collection).countDocuments({ _seq: { $exists: false } })).toBe(0));
      const delta = await notes.getChangesSince(start);
      expect(delta.full).toBe(false);
      expect([...delta.changed].sort(([a], [b]) => a.localeCompare(b))).toEqual([
        ["s1", { _id: "s1", title: "one" }],
        ["s2", { _id: "s2", title: "two" }],
      ]);
      // The event of each adoption is its hint, with its version
      await eventually(() => expect(eventsOf(events, "s1")).toHaveLength(1));
      expect(eventsOf(events, "s1")[0]!.event.versions).toEqual([{ id: "s1", version: await notes.versionOf("s1") }]);
    } finally {
      await watch.stop();
    }
  });

  it("pages the documents without _seq in the order of _id, from the one after the last of a page", async () => {
    const { collection, storage } = setup<{ title: string }>();
    await db.collection(collection).insertMany([
      { _id: "c" as never, title: "3" },
      { _id: "a" as never, title: "1" },
      { _id: "b" as never, title: "2", _seq: 4 },
      { _id: "d" as never, title: "4" },
    ]);
    const internals = storage as unknown as {
      rawDocuments(after: { readonly id: unknown } | undefined, limit: number): Promise<Document[]>;
      storedDocuments(ids: readonly unknown[]): Promise<Document[]>;
    };
    expect((await internals.rawDocuments(undefined, 2)).map((doc) => doc["_id"])).toEqual(["a", "c"]);
    expect((await internals.rawDocuments({ id: "c" }, 2)).map((doc) => doc["_id"])).toEqual(["d"]);
    // The last _id of a page can have its _seq now: the next page starts after it all the same
    expect((await internals.rawDocuments({ id: "b" }, 2)).map((doc) => doc["_id"])).toEqual(["c", "d"]);
    expect(await internals.rawDocuments({ id: "d" }, 2)).toEqual([]);
    expect((await internals.storedDocuments(["b", "x", "a"])).map((doc) => doc["_id"]).sort()).toEqual(["a", "b"]);
  });

  it("adopts each raw write once: the event of the adoption is never adopted again", async (context) => {
    if (!replicaSet) return context.skip?.("change streams need a replica set");
    const { collection, storage, log } = setup<{ title: string }>();
    const published: Array<{ topic: string; event: StorageChangeHint }> = [];
    const watch = watchStorageChanges(storage, (topic, event) => void published.push({ topic, event }), { log });
    try {
      await watch.ready;
      await db.collection(collection).insertOne({ _id: "r" as never, title: "one" });
      await eventually(() => expect(eventsOf(published, "r")).toHaveLength(1));
      // A second raw write after the adoption: adopted once more
      await db.collection(collection).updateOne({ _id: "r" as never }, { $set: { title: "two" } });
      await eventually(() => expect(eventsOf(published, "r")).toHaveLength(2));
      await settle(collection, published, "sentinel");
      // Two raw writes, two adoptions: no loop
      expect(eventsOf(published, "r")).toHaveLength(2);
      const version = await storage.versionOf("r");
      expect(eventsOf(published, "r")[1]!.event.versions).toEqual([{ id: "r", version }]);
      expect(Number(eventsOf(published, "r")[0]!.event.versions![0]!.version)).toBeLessThan(Number(version));
    } finally {
      await watch.stop();
    }
  });

  it("lets one adoption win when two watchers race, and a write of the storage wins the same way", async (context) => {
    if (!replicaSet) return context.skip?.("change streams need a replica set");
    const { collection, storage, log } = setup<{ title: string }>();
    // A second process: its own client, its own database object, its own storage
    const other = new MongoClient(url!);
    await other.connect();
    const otherDb = other.db(db.databaseName);
    const otherStorage = new MongoDocumentStorage<{ title: string }>({ collection, db: () => otherDb, client: () => other });
    const first: Array<{ topic: string; event: StorageChangeHint }> = [];
    const second: Array<{ topic: string; event: StorageChangeHint }> = [];
    const watches = [
      watchStorageChanges(storage, (topic, event) => void first.push({ topic, event }), { log }),
      watchStorageChanges(otherStorage, (topic, event) => void second.push({ topic, event }), { log }),
    ];
    try {
      await Promise.all(watches.map((watch) => watch.ready));
      await db.collection(collection).insertMany([
        { _id: "r1" as never, title: "raw" },
        { _id: "r2" as never, title: "raw" },
      ]);
      await settle(collection, first, "s1");
      await eventually(() => expect(eventsOf(second, "s1")).toHaveLength(1));
      // One adoption of each write: each watcher publishes the one event of the winner
      for (const id of ["r1", "r2"]) {
        const version = await storage.versionOf(id);
        expect(eventsOf(first, id).map(({ event }) => event.versions)).toEqual([[{ id, version }]]);
        expect(eventsOf(second, id).map(({ event }) => event.versions)).toEqual([[{ id, version }]]);
      }

      // A write of the storage that comes before the adoption: the adoption sees another _seq, and does nothing
      const source = storageChangeSource(storage);
      await db.collection(collection).insertOne({ _id: "late" as never, title: "raw" });
      await eventually(() => expect(eventsOf(first, "late")).toHaveLength(1));
      const before = await storage.versionOf("late");
      await expect(source.adopt({ storedId: "late", seq: undefined, after: { _id: "late", title: "raw" } })).resolves.toBe("lost");
      await expect(source.adopt({ storedId: "late", seq: Number(before) - 1, after: { _id: "late", title: "raw" } })).resolves.toBe("lost");
      expect(await storage.versionOf("late")).toBe(before);
      await settle(collection, first, "s2");
      expect(eventsOf(first, "late")).toHaveLength(1);
    } finally {
      await Promise.all(watches.map((watch) => watch.stop()));
      await other.close();
    }
  });

  it("publishes raw writes without a version and writes nothing with rawWrites: ignore", async (context) => {
    if (!replicaSet) return context.skip?.("change streams need a replica set");
    const { collection, storage, log } = setup<{ title: string }>();
    const published: Array<{ topic: string; event: StorageChangeHint }> = [];
    const watch = watchStorageChanges(storage, (topic, event) => void published.push({ topic, event }), { rawWrites: "ignore", log });
    try {
      await watch.ready;
      await db.collection(collection).insertOne({ _id: "r" as never, title: "raw" });
      await eventually(() => expect(eventsOf(published, "r")).toHaveLength(1));
      expect(published[0]!.event).toEqual({ changed: ["r"], deleted: [] });
      await settle(collection, published, "sentinel");
      expect(await db.collection(collection).findOne({ _id: "r" as never })).toEqual({ _id: "r", title: "raw" });
      expect(await storage.versionOf("r")).toBe("0");
    } finally {
      await watch.stop();
    }
  });

  it("publishes and adopts nothing for a prune of tombstones, with and without the image before the change", async (context) => {
    if (!replicaSet) return context.skip?.("change streams need a replica set");
    for (const images of [false, true]) {
      const { collection, storage, log } = setup<{ title: string }>({ maxTombstones: 1 });
      if (images) await withImages(collection);
      const published: Array<{ topic: string; event: StorageChangeHint }> = [];
      const watch = watchStorageChanges(storage, (topic, event) => void published.push({ topic, event }), { log });
      try {
        await watch.ready;
        await storage.setBatch([
          ["a", { title: "a" }],
          ["b", { title: "b" }],
          ["c", { title: "c" }],
        ]);
        // Each delete writes a tombstone, and the prune deletes the oldest tombstones over 1
        for (const id of ["a", "b", "c"]) await storage.delete(id);
        expect(await db.collection(collection).countDocuments({ _tomb: true })).toBe(1);
        const counter = await db.collection("__storage_counters").findOne({ _id: collection as never });
        await settle(collection, published, "sentinel");
        // Only the hint of the sentinel: the writes of the storage are own writes, and a prune is no change of an item
        expect(published.map(({ event }) => [...event.changed, ...event.deleted])).toEqual([["sentinel"]]);
        // No tombstone came back: one number for the sentinel only
        expect(await db.collection(collection).countDocuments({ _tomb: true })).toBe(1);
        const after = await db.collection("__storage_counters").findOne({ _id: collection as never });
        expect(after?.["seq"]).toBe(Number(counter?.["seq"]) + 1);
      } finally {
        await watch.stop();
      }
    }
  });

  it("adopts a raw hard delete as a tombstone with the image before the change", async (context) => {
    if (!replicaSet) return context.skip?.("change streams need a replica set");
    const { collection, storage, log } = setup<{ title: string }>();
    await withImages(collection);
    const notes = storage.forPartition("t1");
    const published: Array<{ topic: string; event: StorageChangeHint }> = [];
    const watch = watchStorageChanges(storage, (topic, event) => void published.push({ topic, event }), { log });
    try {
      await watch.ready;
      await notes.set("a", { title: "a" });
      const start = (await notes.getChangesSince()).version;
      await db.collection(collection).deleteOne({ _id: "t1\u001fa" as never });
      await eventually(() => expect(eventsOf(published, "a")).toHaveLength(1));
      // The hint of the tombstone: a delete on the topic of the partition of the image
      expect(published[0]).toEqual({ topic: collectionChangeTopic(collection, "t1"), event: { changed: [], deleted: ["a"] } });
      const tomb = await db.collection(collection).findOne({ _id: "t1\u001fa" as never });
      expect(tomb).toMatchObject({ _key: "a", _part: "t1", _tomb: true });
      expect((await notes.getChangesSince(start)).deleted).toEqual(["a"]);

      // A raw insert of the same _id after the delete: the tombstone insert fails, so the newer document stays
      const source = storageChangeSource(storage);
      await db.collection(collection).replaceOne({ _id: "t1\u001fa" as never }, { _part: "t1", _key: "a", title: "again" });
      await expect(source.adopt({ storedId: "t1\u001fa", seq: undefined, before: { _id: "t1\u001fa", _key: "a", _part: "t1", title: "a" } })).resolves.toBe("lost");
      await eventually(async () => expect(await notes.get("a")).toEqual({ title: "again" }));
    } finally {
      await watch.stop();
    }
  });

  it("gives back the storage fields and the partition fields that a raw replace took, and never changes a field of the item", async (context) => {
    if (!replicaSet) return context.skip?.("change streams need a replica set");
    const { collection, storage, log } = setup<{ tenant?: string; title: string }>({ form: tenantForm });
    await withImages(collection);
    const acme = storage.forPartition("acme");
    const published: Array<{ topic: string; event: StorageChangeHint }> = [];
    const watch = watchStorageChanges(storage, (topic, event) => void published.push({ topic, event }), { log });
    try {
      await watch.ready;
      // The item has the partition field: the storage keeps it in _kpf
      await acme.set("a", { tenant: "acme", title: "a" });
      const stored = await db.collection(collection).findOne({ _id: "acme:a" as never });
      expect(stored).toMatchObject({ _key: "a", tenant: "acme", _kpf: ["tenant"] });
      expect(typeof stored!["_ord"]).toBe("number");
      // A raw replace that drops _key, _ord, _kpf and _seq
      await db.collection(collection).replaceOne({ _id: "acme:a" as never }, { tenant: "acme", title: "raw" });
      await eventually(() => expect(eventsOf(published, "a")).toHaveLength(1));
      expect(published[0]!.topic).toBe(collectionChangeTopic(collection, "acme"));
      expect(await db.collection(collection).findOne({ _id: "acme:a" as never })).toMatchObject({ _key: "a", _ord: stored!["_ord"], _kpf: ["tenant"], tenant: "acme", title: "raw" });
      expect(await acme.get("a")).toEqual({ tenant: "acme", title: "raw" });

      // A raw replace that drops the partition field too: the stored _id tells the partition, and the item gets no field
      await db.collection(collection).replaceOne({ _id: "acme:a" as never }, { title: "raw 2" });
      await eventually(() => expect(eventsOf(published, "a")).toHaveLength(2));
      const doc = await db.collection(collection).findOne({ _id: "acme:a" as never });
      expect(doc).toMatchObject({ _key: "a", tenant: "acme", title: "raw 2" });
      expect(doc?.["_kpf"]).toBeUndefined();
      expect(await acme.get("a")).toEqual({ title: "raw 2" });
      expect(eventsOf(published, "a")[1]!.event.versions).toEqual([{ id: "a", version: await acme.versionOf("a") }]);
    } finally {
      await watch.stop();
    }
  });

  it("gives a raw write a number that a reader of changes(since) never passes (the watermark)", async (context) => {
    if (!replicaSet) return context.skip?.("change streams need a replica set");
    const { collection, log } = setup();
    // The writes take the watermark, not a transaction; the reader is another process
    const storage = new MongoDocumentStorage<Document>({ collection, db: () => db, client: () => client!, transactions: "never" });
    const otherClient = new MongoClient(url!);
    await otherClient.connect();
    const readerOf = new MongoDocumentStorage<Document>({ collection, db: () => otherClient.db(db.databaseName), transactions: "never" });
    const published: Array<{ topic: string; event: StorageChangeHint }> = [];
    const watch = watchStorageChanges(storage, (topic, event) => void published.push({ topic, event }), { log });
    try {
      await watch.ready;
      let cursor = (await readerOf.getChangesSince()).version;
      const seen = new Set<string>();
      const ids = Array.from({ length: 20 }, (_, index) => `r${index}`);
      let writing = true;
      const reads = (async () => {
        while (writing) {
          const changes = await readerOf.getChangesSince(cursor);
          for (const [id] of changes.changed) seen.add(id);
          cursor = changes.version;
        }
      })();
      for (const id of ids) await db.collection(collection).insertOne({ _id: id as never, title: id });
      await eventually(() => expect(ids.every((id) => eventsOf(published, id).length === 1)).toBe(true));
      writing = false;
      await reads;
      // The reader goes on from its cursor: a number that it passed before its write would never come back
      await eventually(async () => {
        const changes = await readerOf.getChangesSince(cursor);
        expect(changes.full).toBe(false);
        for (const [id] of changes.changed) seen.add(id);
        cursor = changes.version;
        expect(ids.filter((id) => !seen.has(id))).toEqual([]);
      });
    } finally {
      await watch.stop();
      await otherClient.close();
    }
  });

  it("publishes the writes of this process too with ownWrites: publish", async (context) => {
    if (!replicaSet) return context.skip?.("change streams need a replica set");
    const { collection, storage, log } = setup<{ title: string }>();
    const published: Array<{ topic: string; event: StorageChangeHint }> = [];
    const watch = watchStorageChanges(storage, (topic, event) => void published.push({ topic, event }), { ownWrites: "publish", log });
    try {
      await watch.ready;
      await storage.set("a", { title: "a" });
      await eventually(() => expect(eventsOf(published, "a")).toHaveLength(1));
      expect(published[0]).toEqual({ topic: collectionChangeTopic(collection), event: { changed: ["a"], deleted: [], versions: [{ id: "a", version: await storage.versionOf("a") }] } });
      await storage.delete("a");
      await eventually(() => expect(eventsOf(published, "a")).toHaveLength(2));
      expect(published[1]!.event).toEqual({ changed: [], deleted: ["a"] });
    } finally {
      await watch.stop();
    }
  });

  it("skips the own write of its partition with a counter for each partition, and publishes the same number of another partition (CLI-96)", async (context) => {
    if (!replicaSet) return context.skip?.("change streams need a replica set");
    const { collection, storage, log } = setup<{ title: string }>({ sequence: "partition" });
    const otherClient = new MongoClient(url!);
    await otherClient.connect();
    const other = new MongoDocumentStorage<{ title: string }>({ collection, db: () => otherClient.db(db.databaseName), client: () => otherClient, sequence: "partition" });
    const published: Array<{ topic: string; event: StorageChangeHint }> = [];
    const watch = watchStorageChanges(storage, (topic, event) => void published.push({ topic, event }), { log });
    try {
      await watch.ready;
      await storage.forPartition("acme").set("a", { title: "a" });
      // A note of acme that no event took yet: the write of beta in another process has the same number
      noteOwnNumbers(db, collection, 2, 1, "acme");
      await other.forPartition("beta").set("b", { title: "b" });
      await other.forPartition("beta").set("c", { title: "c" });
      expect(await other.forPartition("beta").versionOf("c")).toBe("2");
      await eventually(() => expect(eventsOf(published, "c")).toHaveLength(1));
      await settle(collection, published, "sentinel");
      expect(eventsOf(published, "a")).toEqual([]);
      expect(eventsOf(published, "b")).toHaveLength(1);
    } finally {
      await watch.stop();
      await otherClient.close();
    }
  });

  it("reads the partition and the id with the stored form, and takes the name of the procedures", async (context) => {
    if (!replicaSet) return context.skip?.("change streams need a replica set");
    const { collection, storage, log } = setup<{ title: string }>({ form: tenantForm });
    const acme = storage.forPartition("acme");
    const published: Array<{ topic: string; event: StorageChangeHint }> = [];
    const watch = watchStorageChanges(storage, (topic, event) => void published.push({ topic, event }), { collection: "app.notes", log });
    try {
      await watch.ready;
      await db.collection(collection).insertOne({ _id: "acme:r1" as never, tenant: "acme", title: "raw" });
      await eventually(() => expect(eventsOf(published, "r1")).toHaveLength(1));
      const version = await acme.versionOf("r1");
      expect(Number(version)).toBeGreaterThan(0);
      expect(published[0]).toEqual({ topic: "collections.app%2Enotes.acme", event: { changed: ["r1"], deleted: [], versions: [{ id: "r1", version }] } });
      // A hard delete has only the documentKey: the stored _id tells the partition, and the hint has no version
      await db.collection(collection).deleteOne({ _id: "acme:r1" as never });
      await eventually(() => expect(eventsOf(published, "r1")).toHaveLength(2));
      expect(published[1]).toEqual({ topic: "collections.app%2Enotes.acme", event: { changed: [], deleted: ["r1"] } });
    } finally {
      await watch.stop();
    }
  });

  it("watches only the partition of a storage of a partition", async (context) => {
    if (!replicaSet) return context.skip?.("change streams need a replica set");
    const { collection, storage, log } = setup<{ title: string }>();
    const published: Array<{ topic: string; event: StorageChangeHint }> = [];
    const watch = watchStorageChanges(storage.forPartition("t2"), (topic, event) => void published.push({ topic, event }), { log });
    try {
      await watch.ready;
      await db.collection(collection).insertMany([
        { _id: "t1\u001fx" as never, _part: "t1", title: "other" },
        { _id: "t2\u001fy" as never, _part: "t2", title: "mine" },
      ]);
      await eventually(() => expect(eventsOf(published, "y")).toHaveLength(1));
      expect(published.map(({ topic }) => topic)).toEqual([collectionChangeTopic(collection, "t2")]);
      // The storage of t2 adopts only its own documents
      expect(await db.collection(collection).findOne({ _id: "t1\u001fx" as never })).toEqual({ _id: "t1\u001fx", _part: "t1", title: "other" });
    } finally {
      await watch.stop();
    }
  });

  it("opens the stream again after an error, from the resume token: no change is lost", { timeout: LOCK_WAIT_MS + TEST_TIMEOUT_MS }, async (context) => {
    if (!replicaSet) return context.skip?.("change streams need a replica set");
    await lockFailpoints(context);
    const admin = client!.db("admin");
    const failpoints = await admin.command({ configureFailPoint: "failCommand", mode: "off" }).then(
      () => true,
      () => false
    );
    if (!failpoints) {
      if (process.env["MONGO_TEST_FAILPOINTS"] === "1") throw new Error("MONGO_TEST_FAILPOINTS is 1, but the server has no test commands (enableTestCommands)");
      return context.skip?.("the failpoints need a server with enableTestCommands");
    }
    // Its own client, so the failpoint fails only the getMore of the stream
    const own = new MongoClient(url!, { appName: "storage-hints-resume" });
    await own.connect();
    const ownDb = own.db(db.databaseName);
    const collection = `h${++next}`;
    const storage = new MongoDocumentStorage<{ title: string }>({ collection, db: () => ownDb });
    const published: Array<{ topic: string; event: StorageChangeHint }> = [];
    const logs: string[] = [];
    const watch = watchStorageChanges(storage, (topic, event) => void published.push({ topic, event }), {
      backoff: { initialDelay: ms(20), jitter: 0 },
      log: (level, message) => void logs.push(`${level}: ${message}`),
    });
    try {
      await watch.ready;
      await db.collection(collection).insertOne({ _id: "r1" as never, title: "before" });
      await eventually(() => expect(eventsOf(published, "r1")).toHaveLength(1));
      // The next getMore of the stream fails with an error that the driver does not resume (BadValue).
      // No error label: with the label ResumableChangeStreamError, the driver would resume the stream itself.
      // The driver ends the stream with an error or a close: the watcher opens it again in both cases.
      await admin.command({ configureFailPoint: "failCommand", mode: { times: 1 }, data: { failCommands: ["getMore"], appName: "storage-hints-resume", errorCode: 2, errorLabels: [] } });
      await db.collection(collection).insertOne({ _id: "r2" as never, title: "during" });
      await eventually(() => expect(logs.some((line) => line.startsWith("warn") && line.includes("opens again")), logs.join("\n")).toBe(true));
      await db.collection(collection).insertOne({ _id: "r3" as never, title: "after" });
      await eventually(() => expect(eventsOf(published, "r3")).toHaveLength(1));
      expect(eventsOf(published, "r2")).toHaveLength(1);
      // The new stream does not give the changes before its token again
      expect(eventsOf(published, "r1")).toHaveLength(1);
      // No gap: the new stream started from the token, so no hint without ids
      expect(published.every(({ event }) => event.changed.length + event.deleted.length > 0)).toBe(true);
    } finally {
      await admin.command({ configureFailPoint: "failCommand", mode: "off" });
      await watch.stop();
      await own.close();
    }
  });

  it("gives a subscriber with a row condition the ids of its rows, for a raw write and a write of another process (CLI-78)", async (context) => {
    if (!replicaSet) return context.skip?.("change streams need a replica set");
    const { collection, storage, bus, log } = setup<{ owner: string }>();
    await withImages(collection);
    const other = new MongoDocumentStorage<{ owner: string }>({ collection, db: async () => client!.db(db.databaseName), client: () => client! });
    await other.set("n1", { owner: "ann" });
    await other.set("n2", { owner: "ann" });
    const subscribe = rowSubscribers(context, bus, collection, storage);
    const [ann, bob, carl] = [await subscribe("ann"), await subscribe("bob"), await subscribe("carl")];
    const watch = watchStorageChanges(storage, bus, { log, ownWrites: "publish" });
    try {
      await watch.ready;
      // A raw write: the hint is the event of its adoption
      await db.collection(collection).updateOne({ _id: "n1" as never }, { $set: { owner: "bob" } });
      await eventually(() => expect(ann).toMatchObject([{ changed: [], deleted: ["n1"] }]));
      await eventually(async () => expect(bob).toEqual([{ changed: ["n1"], deleted: [], versions: [{ id: "n1", version: await storage.versionOf("n1") }] }]));
      await other.set("n2", { owner: "bob" });
      await eventually(() => expect(ann.slice(1)).toMatchObject([{ changed: [], deleted: ["n2"] }]));
      // A raw delete: the adoption writes the tombstone
      await db.collection(collection).deleteOne({ _id: "n2" as never });
      await eventually(() => expect(bob[bob.length - 1]).toEqual({ changed: [], deleted: ["n2"] }));
      expect(ann).toHaveLength(2);
      expect(carl).toEqual([]);
    } finally {
      await watch.stop();
    }
  });
});

describe("watchStorageChanges and an event over the BSON limit (CLI-107)", () => {
  const isGap = ({ event }: { event: StorageChangeHint }): boolean => event.reset === true && event.changed.length === 0 && event.deleted.length === 0;

  it("ends the pipeline with the split stage, and joins the fragments of an event into one hint", async () => {
    const { storage, stream, streams, clock, log, published, publish } = fakeWatch();
    const watch = watchStorageChanges(storage, publish, { clock, log });
    const changes = await stream();
    expect(streams[0]!.pipeline).toEqual([{ $changeStreamSplitLargeEvent: {} }]);
    changes.emit("change", { _id: { t: 1 }, operationType: "insert", documentKey: { _id: "t5\u001fa" }, splitEvent: { fragment: 1, of: 2 } });
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(published).toEqual([]);
    changes.emit("change", { _id: { t: 2 }, fullDocument: { _id: "t5\u001fa", _key: "a", _part: "t5", _seq: 3 }, splitEvent: { fragment: 2, of: 2 } });
    await vi.waitFor(() => expect(published).toHaveLength(1));
    expect(published[0]!.topic).toBe(collectionChangeTopic("fake_notes", "t5"));
    expect(isGap(published[0]!)).toBe(false);
    await watch.stop();
  });

  it("opens the stream again before a split event that it read in part, and joins all its fragments (audit 2026-11-08)", async () => {
    const { storage, stream, runs, clock, log, published, publish } = fakeWatch();
    const watch = watchStorageChanges(storage, publish, { clock, log, backoff: { initialDelay: ms(10), jitter: 0 } });
    const first = await stream();
    // The token of a batch, then the token and the change of fragment 1, in the order of the driver
    first.emit("resumeTokenChanged", { t: 0 });
    first.emit("resumeTokenChanged", { t: 1 });
    first.emit("change", { _id: { t: 1 }, operationType: "insert", documentKey: { _id: "t5\u001fa" }, splitEvent: { fragment: 1, of: 2 } });
    first.emit("error", serverError(6, "host unreachable"));
    await vi.waitFor(() => expect(runs).toHaveLength(1));
    runs[0]!();
    const second = await stream(1);
    // Before, the stream opened after fragment 1, and fragment 2 alone gave a gap
    expect(second.options["startAfter"]).toEqual({ t: 0 });
    second.emit("change", { _id: { t: 1 }, operationType: "insert", documentKey: { _id: "t5\u001fa" }, splitEvent: { fragment: 1, of: 2 } });
    second.emit("change", { _id: { t: 2 }, fullDocument: { _id: "t5\u001fa", _key: "a", _part: "t5", _seq: 3 }, splitEvent: { fragment: 2, of: 2 } });
    await vi.waitFor(() => expect(published).toHaveLength(1));
    expect(isGap(published[0]!)).toBe(false);
    await watch.stop();
  });

  it("opens no split stage with splitLargeEvents false", async () => {
    const { storage, stream, clock, log, publish } = fakeWatch();
    const watch = watchStorageChanges(storage, publish, { clock, log, splitLargeEvents: false });
    expect((await stream()).pipeline).toEqual([]);
    await watch.stop();
  });

  it("publishes a gap for a split event without its first fragments", async () => {
    const { storage, stream, clock, logs, log, published, publish } = fakeWatch();
    const watch = watchStorageChanges(storage, publish, { clock, log });
    (await stream()).emit("change", { _id: { t: 2 }, fullDocument: { _id: "t5\u001fa", _key: "a", _part: "t5", _seq: 3 }, splitEvent: { fragment: 2, of: 2 } });
    await vi.waitFor(() => expect(published.some(isGap)).toBe(true));
    expect(published.every(isGap)).toBe(true);
    expect(logs.some((line) => line.includes("without its first 1 fragments"))).toBe(true);
    await watch.stop();
  });

  it("opens the stream with no split stage after a server that does not know the stage", async () => {
    const { storage, stream, runs, clock, logs, log, publish } = fakeWatch();
    const watch = watchStorageChanges(storage, publish, { clock, log, backoff: { initialDelay: ms(10), jitter: 0 } });
    (await stream()).emit("error", serverError(40324, "Unrecognized pipeline stage name"));
    await vi.waitFor(() => expect(runs).toHaveLength(1));
    runs[0]!();
    expect((await stream(1)).pipeline).toEqual([]);
    expect(logs.some((line) => line.startsWith("warn") && line.includes("does not know the stage"))).toBe(true);
    await watch.stop();
  });

  it("keeps the backoff on a reopen at the same token, and after 5 errors at one token opens without it and publishes a gap", async () => {
    const { storage, stream, timers, runs, clock, logs, log, published, publish } = fakeWatch();
    const watch = watchStorageChanges(storage, publish, { clock, log, backoff: { initialDelay: ms(10), jitter: 0 } });
    const tooLarge = serverError(10334, "BSONObj size is invalid");
    for (let index = 0; index < 5; index++) {
      const changes = await stream(index);
      changes.emit("resumeTokenChanged", { t: 1 });
      changes.emit("error", tooLarge);
      await vi.waitFor(() => expect(timers).toHaveLength(index + 1));
      expect(published).toEqual([]);
      runs[index]!();
    }
    expect(timers).toEqual([10, 20, 40, 80, 160]);
    expect(logs.some((line) => line.includes("failed 5 times at one token with the code 10334"))).toBe(true);
    await vi.waitFor(() => expect(published.some(isGap)).toBe(true));
    await stream(5);
    await watch.stop();
  });

  it("does not count an error that the driver resumes", async () => {
    const { storage, stream, runs, clock, logs, log, published, publish } = fakeWatch();
    const watch = watchStorageChanges(storage, publish, { clock, log, backoff: { initialDelay: ms(10), jitter: 0 } });
    for (let index = 0; index < 6; index++) {
      const changes = await stream(index);
      changes.emit("resumeTokenChanged", { t: 1 });
      changes.emit("error", serverError(6, "host unreachable"));
      await vi.waitFor(() => expect(runs).toHaveLength(index + 1));
      runs[index]!();
    }
    await stream(6);
    expect(published).toEqual([]);
    expect(logs.some((line) => line.includes("at one token"))).toBe(false);
    await watch.stop();
  });
});

describe("backoffOf and the backoff of service", () => {
  // The formula of backoffOf before it called backoffDelay of @mark1russell7/service
  const before = (initial: number, max: number, factor: number, jitter: number, attempt: number, r: number): number => {
    const full = Math.min(max, initial * factor ** attempt);
    return full - full * jitter * r;
  };

  it("gives the delays of the old formula for each try, with the same random numbers", () => {
    const draws = [0, 0.25, 0.5, 0.999_999, 0.123_456_789];
    const policies = [
      { initialDelay: undefined, maxDelay: undefined, backoffMultiplier: undefined, jitter: undefined },
      { initialDelay: 10, maxDelay: 40, backoffMultiplier: undefined, jitter: 0 },
      { initialDelay: 0, maxDelay: 0, backoffMultiplier: 3, jitter: 0.5 },
      { initialDelay: 7, maxDelay: 1_000_000, backoffMultiplier: 1.5, jitter: 0.3 },
      { initialDelay: 250, maxDelay: 250, backoffMultiplier: 1, jitter: 1 },
    ];
    const random = vi.spyOn(Math, "random");
    try {
      for (const policy of policies) {
        const options = Object.fromEntries(Object.entries(policy).filter(([, value]) => value !== undefined).map(([key, value]) => [key, key.endsWith("Delay") ? ms(value as number) : value]));
        const delayOf = backoffOf(options);
        for (let attempt = 0; attempt < 40; attempt++) {
          for (const r of draws) {
            random.mockReturnValueOnce(r);
            const [initial, max, factor, jitter] = [policy.initialDelay ?? 250, policy.maxDelay ?? 30_000, policy.backoffMultiplier ?? 2, policy.jitter ?? 1];
            const expected = before(initial, max, factor, jitter, attempt, r);
            const got = delayOf(attempt);
            // The two formulas round differently in the last bits: full * (1 - j * r) against full - full * j * r.
            // The old difference loses bits when j * r is near 1, so the bound is a part of the delay before its jitter.
            expect(Math.abs(got - expected)).toBeLessThanOrEqual(Math.min(max, initial * factor ** attempt) * 1e-12);
          }
        }
      }
    } finally {
      random.mockRestore();
    }
  });

  it("refuses the policies that the old formula refused", () => {
    expect(() => backoffOf({ initialDelay: ms(50), maxDelay: ms(10) })).toThrow(RangeError);
    expect(() => backoffOf({ backoffMultiplier: 0.5 })).toThrow(RangeError);
    expect(() => backoffOf({ jitter: 2 })).toThrow(RangeError);
  });
});
