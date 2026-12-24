/**
 * A fake of the MongoDB driver and its server, for the tests with no server. It has only the calls that the adapter, the
 * storage and the change watcher make. It does not do an update pipeline: it reads the two updates of the counter from
 * their form. It knows the options of a collection: the validator, the size and the time series.
 *
 * The package `mingo` does the pipeline of an aggregation. It is a different program than the server, so a test with it does not
 * prove the answer of a server.
 */

import { EventEmitter } from "node:events";
import { aggregate } from "mingo";
import type { Document, MongoClient } from "mongodb";
import { wordsOf } from "../src/contract/documents.js";
import { testOf } from "../src/contract/schema.js";

/** This function makes an error of the server. */
const failure = (code: number, message: string, more: object = {}): Error => Object.assign(new Error(message), { code, ...more });

/** This function gives the values of a document at a path of an index. A list on the way gives each of its items. */
const at = (doc: unknown, path: string): unknown[] =>
  path.split(".").reduce<unknown[]>((found, part) => found.flat(9).flatMap((one) => ((one as Document | undefined)?.[part] === undefined ? [] : [(one as Document)[part] as unknown])), [doc]);

const order = (a: unknown, b: unknown): number => ((a as number) < (b as number) ? -1 : (a as number) > (b as number) ? 1 : 0);

/** The tests of the operators of a filter. MongoDB compares values of one kind only. */
const OPERATORS: Readonly<Record<string, (have: unknown, want: never) => boolean>> = {
  $in: (have, want: unknown[]) => want.includes(have),
  $ne: (have, want) => have !== want,
  $exists: (have, want) => (have !== undefined) === want,
  $regex: (have, want: string) => new RegExp(want).test(String(have)),
  $gt: (have, want) => have !== undefined && order(have, want) > 0,
  $gte: (have, want) => have !== undefined && order(have, want) >= 0,
  $lt: (have, want) => have !== undefined && order(have, want) < 0,
  $lte: (have, want) => have !== undefined && order(have, want) <= 0,
  $not: (have, want: Document) => !passes(have, want),
};
const passes = (have: unknown, want: Document): boolean => Object.entries(want).every(([word, value]) => OPERATORS[word]!(have, value as never));

/** This function tells if a document passes a filter. */
const matches = (doc: Document, filter: Document): boolean =>
  Object.entries(filter).every(([key, want]) => (typeof want !== "object" || want === null ? doc[key] === want : passes(doc[key], want as Document)));

const TYPES: Readonly<Record<string, string>> = { string: "string", number: "number", bool: "boolean" };

/** This function gives the key of a document in a unique index, or nothing when the partial filter leaves it out. */
const indexKey = (doc: Document, index: Document): string | undefined => {
  const filter = (index["partialFilterExpression"] ?? {}) as Record<string, { $type: string } | undefined>;
  const values = Object.keys(index["key"] as Document).map((path) => ({ value: at(doc, path)[0], type: TYPES[filter[path]?.$type ?? "string"] }));
  return values.every(({ value, type }) => typeof value === type) ? JSON.stringify(values) : undefined;
};

/** This function makes the error of the driver for a duplicate key. */
const duplicate = (index = 0, key: Document = {}): Error => failure(11000, "E11000 duplicate key", { keyPattern: key, writeErrors: [{ code: 11000, index }] });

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
  /** The options of each collection that a program made with a call. */
  readonly options = new Map<string, Document>();
  /** The steps that changed a definition, in their order. */
  readonly steps: string[] = [];
  readonly streams = new Set<FakeStream>();
  /** The count of the transactions that a session ended with no commit. */
  aborts = 0;
  /** The error of each new change stream, or none. */
  watchError: Error | undefined;
  /** The error of each write of one document, or none. */
  writeError: Error | undefined;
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
    startTransaction: () => {
      events = [];
    },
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
    // The end of a session ends its open transaction with no commit
    endSession: async () => {
      server.aborts += events === undefined ? 0 : 1;
      events = undefined;
    },
  };
}

/** This function gives the values of the variables of a command. Each one is a literal. */
const valuesOf = (own: Document = {}): Document => Object.fromEntries(Object.entries(own).map(([name, value]) => [name, (value as Document)["$literal"] as unknown]));

/** This function does the command `update` with a pipeline. A key that a different document has is in the answer, as on a server. */
function updated(server: FakeServer, database: string, { update, updates, let: own }: Document): Document {
  const namespace = `${database}/${String(update)}`;
  const docs = server.docs(namespace);
  let n = 0;
  for (const { q, u } of updates as { q: Document; u: Document[] }[]) {
    for (const doc of [...docs.values()].filter((one) => matches(one, q)).slice(0, 1)) {
      const next = aggregate([structuredClone(doc)], u, { variables: valuesOf(own) })[0] as Document;
      const index = (server.indexes.get(namespace) ?? []).find((one) => one["unique"] === true && indexKey(next, one) !== undefined && [...docs.values()].some((other) => other["_id"] !== next["_id"] && indexKey(other, one) === indexKey(next, one)));
      if (index !== undefined) return { ok: 1, n, writeErrors: [{ index: 0, code: 11000, keyPattern: index["key"] as Document, errmsg: "E11000 duplicate key" }] };
      docs.set(next["_id"], next);
      n += 1;
    }
  }
  return { ok: 1, n, nModified: n };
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
      if (key !== undefined && all().some((doc) => doc["_id"] !== next["_id"] && indexKey(doc, index) === key)) throw duplicate(at, index["key"] as Document);
    }
  };
  const cursor = (docs: Document[]) => {
    const made = {
      sort: (keys: Record<string, unknown>) => {
        const fields = Object.entries(keys).filter((entry): entry is [string, number] => typeof entry[1] === "number");
        docs = [...docs].sort((a, b) => fields.reduce((sign, [field, way]) => sign || way * order(a[field], b[field]), 0));
        return made;
      },
      limit: (count: number) => {
        docs = docs.slice(0, count);
        return made;
      },
      toArray: async () => structuredClone(docs),
    };
    return made;
  };
  const optionsOf = (): Document => server.options.get(namespace) ?? {};
  const isTimed = (): boolean => optionsOf()["timeseries"] !== undefined;
  /** This function checks a document with the validator and the unique indexes, and writes it. */
  const save = (next: Document, isNew: boolean): void => {
    if (server.writeError !== undefined) throw server.writeError;
    const { validator, capped, size, max } = optionsOf();
    if (validator !== undefined && !testOf((validator as { $jsonSchema: object }).$jsonSchema)(next)) throw failure(121, "Document failed validation");
    checkUnique(next, 0);
    const docs = server.docs(namespace);
    // A time series collection has no unique index of the ids, so each document has its own place.
    docs.set(isTimed() ? Symbol("measurement") : next["_id"], structuredClone(next));
    if (capped === true && isNew) {
      const bytes = (): number => all().reduce((sum, doc) => sum + JSON.stringify(doc).length, 0);
      while (docs.size > 1 && (bytes() > (size as number) || docs.size > (max > 0 ? (max as number) : Number.POSITIVE_INFINITY))) docs.delete([...docs.keys()][0]);
    }
  };
  /** This function gives the documents with one of the words of a search in the fields of the text index. */
  const withWords = (docs: Document[], { $search }: { $search: string }): Document[] => {
    const text = indexesOf().find((index) => Object.values(index["key"] as Document).includes("text"));
    if (text === undefined) throw failure(27, "text index required for $text query");
    const words = wordsOf($search);
    return docs.filter((doc) => Object.keys(text["key"] as Document).some((path) => at(doc, path).flat(9).some((value) => wordsOf(String(value)).some((word) => words.includes(word)))));
  };
  const search = ({ $text, ...filter }: Document): Document[] => ($text === undefined ? found(filter) : withWords(found(filter), $text as { $search: string }));
  return {
    createIndexes: async (specs: Document[]) => {
      for (const spec of specs) {
        const keys = spec["unique"] === true ? all().flatMap((doc) => indexKey(doc, spec) ?? []) : [];
        if (new Set(keys).size < keys.length) throw duplicate();
        server.docs(namespace);
        server.indexes.set(namespace, [...indexesOf().filter((index) => index["name"] !== spec["name"]), spec]);
        server.steps.push(`make-index ${namespace} ${String(spec["name"])}`);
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
      server.steps.push(`drop-index ${namespace} ${name}`);
      server.indexes.set(namespace, indexesOf().filter((index) => index["name"] !== name));
    },
    find: (filter: Document) => cursor(search(filter)),
    aggregate: (pipeline: Document[], { session, let: own }: { session?: ReturnType<typeof fakeSession>; let?: Document } = {}) => {
      const answer = (): Document[] => {
        // MongoDB reads the form of a stage before it looks at the transaction.
        const words = pipeline.flatMap((one) => ((one["$merge"] as Document | undefined)?.["whenMatched"] as string | undefined) ?? []);
        if (words.some((word) => !["replace", "keepExisting", "merge", "fail"].includes(word))) throw failure(2, "Enumeration value for field '$merge.whenMatched' is not a valid value");
        const stage = pipeline.flatMap((one) => Object.keys(one)).find((name) => name === "$out" || name === "$merge");
        if (stage !== undefined && session?.inTransaction()) throw failure(263, `Stage not supported inside of a multi-document transaction: ${stage}`);
        return aggregate(structuredClone(all()), pipeline, { variables: valuesOf(own) }) as Document[];
      };
      return {
        toArray: async () => answer(),
        async *[Symbol.asyncIterator]() {
          yield* answer();
        },
      };
    },
    insertOne: async (doc: Document) => {
      if (!isTimed() && server.docs(namespace).has(doc["_id"])) throw duplicate(0, { _id: 1 });
      save(doc, true);
    },
    replaceOne: async (filter: Document, rest: Document, { upsert }: { upsert: boolean }) => {
      const [old] = found(filter);
      if (old === undefined && !upsert) return { matchedCount: 0 };
      save({ _id: filter["_id"] as string, ...rest }, old === undefined);
      return { matchedCount: old === undefined ? 0 : 1 };
    },
    deleteOne: async (filter: Document) => {
      const [old] = found(filter);
      return { deletedCount: old !== undefined && server.docs(namespace).delete(old["_id"]) ? 1 : 0 };
    },
    deleteMany: async (filter: Document) => {
      for (const { _id } of found(filter)) server.docs(namespace).delete(_id);
    },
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
    options: { maxPoolSize: 10 },
    startSession: () => fakeSession(server),
    db: (database: string) => ({
      databaseName: database,
      client,
      admin: () => ({ command: hello }),
      command: async (command: Document) => {
        if (command["update"] !== undefined) return updated(server, database, command);
        if (command["findAndModify"] !== undefined) return { ok: 1, value: { _id: "a", at: new Date(0) }, lastErrorObject: { n: 1 } };
        if (command["collMod"] === undefined) throw failure(59, `no such command: '${Object.keys(command)[0]}'`);
        const namespace = `${database}/${String(command["collMod"])}`;
        const { validator, cappedSize, cappedMax, expireAfterSeconds } = command;
        const { expireAfterSeconds: old, ...rest } = server.options.get(namespace) ?? {};
        const end: unknown = expireAfterSeconds ?? old;
        server.steps.push(`collMod ${namespace}`);
        server.options.set(namespace, {
          ...rest,
          ...(validator === undefined ? {} : { validator: validator as Document }),
          ...(cappedSize === undefined ? {} : { size: cappedSize as number, max: cappedMax as number }),
          ...(end === undefined || end === "off" ? {} : { expireAfterSeconds: end }),
        });
        return { ok: 1 };
      },
      createCollection: async (name: string, options: Document) => {
        const namespace = `${database}/${name}`;
        if (server.collections.has(namespace)) throw failure(48, "the collection exists");
        server.docs(namespace);
        server.options.set(namespace, options);
        server.steps.push(`make ${namespace}`);
      },
      listCollections: ({ name: { $in } }: { name: { $in: string[] } }) => ({
        toArray: async () => $in.filter((name) => server.collections.has(`${database}/${name}`)).map((name) => ({ name, options: server.options.get(`${database}/${name}`) ?? {} })),
      }),
      collection: (name: string) => fakeCollection(server, `${database}/${name}`),
    }),
  };
  return client as unknown as MongoClient;
}

