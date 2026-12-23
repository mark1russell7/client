/** A database in memory for the tests of `MongoDocumentStorage` that need no server. */
import type { Db, Document } from "mongodb";

/** The parts of a database in memory. */
export interface MemoryDb {
  readonly db: Db;
  /** The stored documents, by their `_id`. */
  readonly docs: Map<unknown, Document>;
  /** The next write of the items runs this function first, one time: another writer between a read and a write. */
  readonly between: { run?: (() => unknown) | undefined };
  /** A second connection to the same documents, as another process has. Its writes do not wait for the writes of the first one. */
  connect(): Db;
}

/** A database in memory with one collection. It knows the filters that a write of one id uses: `_id`, `$in` of `_id` and `_seq`. It has no transactions. */
export function memoryDb(): MemoryDb {
  const docs = new Map<unknown, Document>();
  const between: MemoryDb["between"] = {};
  const other = async (): Promise<void> => {
    const { run } = between;
    between.run = undefined;
    await run?.();
  };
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
    replaceOne: async (filter: Document, doc: Document, options?: { upsert?: boolean }) => {
      await other();
      return { matchedCount: replace(filter, doc, options?.upsert === true) };
    },
    bulkWrite: async (operations: Array<{ replaceOne: { filter: Document; replacement: Document; upsert?: boolean } }>) => {
      await other();
      let matchedCount = 0;
      for (const { replaceOne } of operations) matchedCount += replace(replaceOne.filter, replaceOne.replacement, replaceOne.upsert === true);
      return { matchedCount };
    },
  };
  const counters = {
    updateOne: async () => ({ upsertedCount: 1 }),
    findOne: async () => null,
    // The release of a write names its first number. Each other call takes one number
    findOneAndUpdate: async (_filter: unknown, update: Array<{ $set?: { lastRelease?: { from: number } } }>) => {
      const released = update[0]?.$set?.lastRelease;
      return released ? { lastRelease: { from: released.from, inLease: true } } : { seq: ++seq, epoch: "e" };
    },
  };
  const connect = (): Db => ({ collection: (name: string) => (name === "__storage_counters" ? counters : items) }) as unknown as Db;
  return { db: connect(), docs, between, connect };
}
