/**
 * A fake MongoDB server and its clients. A fake client stands for the driver, so the real `MongoDocumentStorage` and
 * `watchStorageChanges` of `@procedures/mongo` do the work. Two clients on one server stand for two programs.
 *
 * The fake has only the calls that the adapter and the storage make on these paths. It does not do an update pipeline:
 * it reads the two updates of the counter from their form.
 */

import { EventEmitter } from "node:events";
import type { Document, MongoClient } from "mongodb";

/** This function tells if a document passes a filter of the storage. */
const matches = (doc: Document, filter: Document): boolean =>
  Object.entries(filter).every(([key, want]) => {
    const have = doc[key] as unknown;
    if (typeof want !== "object" || want === null) return have === want;
    const test = want as { $in?: unknown[]; $ne?: unknown; $exists?: boolean; $regex?: string };
    if (test.$in !== undefined) return test.$in.includes(have);
    if ("$ne" in test) return have !== test.$ne;
    if (test.$exists !== undefined) return (have !== undefined) === test.$exists;
    return new RegExp(test.$regex!).test(String(have));
  });

/** This function gives the key of a document in a unique index, or nothing when the partial filter leaves it out. */
const indexKey = (doc: Document, index: Document): string | undefined => {
  const values = Object.keys(index["key"] as Document).map((path) => path.split(".").reduce<unknown>((value, part) => (value as Document | undefined)?.[part], doc));
  return values.every((value) => typeof value === "string") ? JSON.stringify(values) : undefined;
};

/** This function makes the error of the driver for a duplicate key. */
const duplicate = (index = 0): Error => Object.assign(new Error("E11000 duplicate key"), { code: 11000, writeErrors: [{ code: 11000, index }] });

/** One change stream of the fake. */
class FakeStream extends EventEmitter {
  readonly namespace: string;
  private readonly streams: Set<FakeStream>;

  constructor(namespace: string, streams: Set<FakeStream>) {
    super();
    this.namespace = namespace;
    this.streams = streams;
    streams.add(this);
    setImmediate(() => this.emit("resumeTokenChanged", { _data: "open" }));
  }

  async close(): Promise<void> {
    this.streams.delete(this);
  }
}

/** The data of the fake server. Each client of one server sees the same documents. */
export class FakeServer {
  collections = new Map<string, Map<unknown, Document>>();
  readonly indexes = new Map<string, Document[]>();
  readonly streams = new Set<FakeStream>();
  /** The error of each new change stream, or none. */
  watchError: Error | undefined;
  private token = 0;

  docs(namespace: string): Map<unknown, Document> {
    const docs = this.collections.get(namespace) ?? new Map<unknown, Document>();
    this.collections.set(namespace, docs);
    return docs;
  }

  /** This method gives a change event to each open stream of a collection. */
  emit(namespace: string, event: Document): void {
    const [db, coll] = namespace.split("/");
    for (const stream of this.streams) if (stream.namespace === namespace) stream.emit("change", { _id: { _data: String(++this.token) }, ns: { db, coll }, ...event });
  }
}

/** The session of a fake client: a transaction that fails puts each collection back, and a commit sends the events. */
function fakeSession(server: FakeServer) {
  let events: [string, Document][] | undefined;
  return {
    events: () => events,
    inTransaction: () => events !== undefined,
    withTransaction: async <T>(body: () => Promise<T>): Promise<T> => {
      const before = new Map([...server.collections].map(([name, docs]) => [name, new Map(docs)]));
      events = [];
      try {
        const result = await body();
        for (const [namespace, event] of events) server.emit(namespace, event);
        return result;
      } catch (error) {
        server.collections = before;
        throw error;
      } finally {
        events = undefined;
      }
    },
    endSession: async () => undefined,
  };
}

/** This function makes one collection of a fake client. */
function fakeCollection(server: FakeServer, namespace: string) {
  const all = () => [...server.docs(namespace).values()];
  const found = (filter: Document) => all().filter((doc) => matches(doc, filter));
  const indexesOf = () => server.indexes.get(namespace) ?? [];
  /** This function throws when a document has the key of a different document in a unique index. */
  const checkUnique = (next: Document, at: number): void => {
    for (const index of indexesOf()) {
      const key = index["unique"] === true ? indexKey(next, index) : undefined;
      if (key !== undefined && all().some((doc) => doc["_id"] !== next["_id"] && indexKey(doc, index) === key)) throw duplicate(at);
    }
  };
  const cursor = (docs: Document[]) => {
    const made = { sort: () => made, limit: () => made, toArray: async () => docs };
    return made;
  };
  return {
    createIndexes: async (specs: Document[]) => {
      for (const spec of specs) {
        if (spec["unique"] !== true) continue;
        const keys = all().flatMap((doc) => indexKey(doc, spec) ?? []);
        if (new Set(keys).size < keys.length) throw duplicate();
        server.indexes.set(namespace, [...indexesOf(), spec]);
      }
      return [];
    },
    listIndexes: () => ({
      toArray: async () => {
        if (!server.collections.has(namespace) && !server.indexes.has(namespace)) throw Object.assign(new Error("ns does not exist"), { code: 26 });
        return [{ name: "_id_" }, ...indexesOf()];
      },
    }),
    dropIndex: async (name: string) => {
      server.indexes.set(namespace, indexesOf().filter((index) => index["name"] !== name));
    },
    find: (filter: Document) => cursor(found(filter)),
    findOne: async (filter: Document) => found(filter)[0] ?? null,
    countDocuments: async (filter: Document) => found(filter).length,
    updateOne: async (filter: Document, update: { $setOnInsert: Document }) => {
      if (found(filter).length === 0) server.docs(namespace).set(filter["_id"], { _id: filter["_id"] as string, ...update.$setOnInsert });
    },
    findOneAndUpdate: async (filter: Document, update: Document | Document[]) => {
      const doc = server.docs(namespace).get(filter["_id"]) ?? { _id: filter["_id"] as string };
      const stage = Array.isArray(update) ? (update[0] as Document)["$set"] : undefined;
      // The release of pending numbers: the fake has no lease, so each write is in time.
      if (stage?.lastRelease !== undefined) return { lastRelease: { from: stage.lastRelease.from as number, inLease: true } };
      const count = (stage === undefined ? (update as Document)["$inc"].seq : stage.seq.$add[1]) as number;
      const next = { ...doc, seq: ((doc["seq"] as number | undefined) ?? 0) + count, epoch: "epoch" };
      server.docs(namespace).set(filter["_id"], next);
      return next;
    },
    bulkWrite: async (operations: { replaceOne: { filter: Document; replacement: Document; upsert?: boolean } }[], options: { session?: ReturnType<typeof fakeSession> }) => {
      let matchedCount = 0;
      operations.forEach(({ replaceOne: { filter, replacement, upsert } }, at) => {
        const old = found(filter)[0];
        if (old === undefined && upsert !== true) return;
        if (old === undefined && server.docs(namespace).has(replacement["_id"])) throw duplicate(at);
        checkUnique(replacement, at);
        server.docs(namespace).set(replacement["_id"], replacement);
        matchedCount += old === undefined ? 0 : 1;
        const event = { operationType: old === undefined ? "insert" : "replace", documentKey: { _id: replacement["_id"] as string }, fullDocument: replacement };
        const held = options.session?.events();
        if (held === undefined) server.emit(namespace, event);
        else held.push([namespace, event]);
      });
      return { matchedCount };
    },
    watch: () => {
      if (server.watchError !== undefined) throw server.watchError;
      return new FakeStream(namespace, server.streams);
    },
  };
}

/** This function makes a client of one program on a fake server. */
export function fakeClient(server: FakeServer, { replicaSet = true }: { replicaSet?: boolean } = {}): MongoClient {
  const hello = async () => (replicaSet ? { setName: "rs0" } : { isWritablePrimary: true });
  const client = {
    startSession: () => fakeSession(server),
    db: (database: string) => ({
      databaseName: database,
      client,
      admin: () => ({ command: hello }),
      command: hello,
      collection: (name: string) => fakeCollection(server, `${database}/${name}`),
    }),
  };
  return client as unknown as MongoClient;
}
