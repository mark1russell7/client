/**
 * `MongoDocumentStorage`: a `CollectionStorage` over MongoDB with flat documents, a change log,
 * versions, queries in the database and partitions (roadmap CLI-24). `MongoStorage` keeps its
 * `{ _id, data }` documents.
 *
 * The documents:
 * - An item that is a plain object is stored flat: its fields beside the fields of the storage. A
 *   key with `$` or a dot below the top level, and a top-level key with a dot, stay as they are
 *   (MongoDB 5.0 or later keeps them). Another item is stored as JSON text in `_json`: null, a
 *   primitive, an array, an object with a top-level key of the storage or a top-level key that
 *   starts with `$`, a key `__proto__`, or a class instance other than `Date`. Both ways give the
 *   item back as it was. An object with a text `$ref` and an `$id` is refused (`TypeError`):
 *   MongoDB gives it back as a `DBRef`.
 * - An item whose `_id` is its id keeps it: the storage gives it back.
 * - The fields of the storage: `_key` (the id), `_part` (the partition), `_seq` (the sequence
 *   number of the last write), `_ord` (the number of the first write: the order of the entries, as
 *   a `Map` keeps it) and `_tomb` (a deleted item).
 * - With a partition, the stored `_id` is `<partition>` + U+001F + `<id>`. An id cannot have the
 *   character U+001F. Each partition reads and writes only its documents: each write filter has the
 *   partition too, so a write of a stored `_id` of another partition fails and changes nothing.
 *
 * The stored form (roadmap CLI-76): an app with its own form of documents keeps it with the option
 * `form`, one `StoredForm` object. `DEFAULT_STORED_FORM` gives the form above, byte for byte.
 * - `storedId(partition, id)` gives the stored `_id`, and `idOf(storedId, partition)` is its inverse.
 *   The stored `_id` can be any value but `undefined` and `null`, for example `tenant:key`.
 * - `partitionFields(partition)` gives the fields that name the partition (default `{ _part }`).
 *   Each document of the partition has them, and they are the filter of the partition. A field with
 *   the value `undefined` is absent: the document does not have it, and the filter is
 *   `{ $exists: false }`. An item can have a partition field (one that is not a field of the
 *   storage) with the value of its partition: the write leaves it out and notes it in `_kpf`, and
 *   the read gives it back. The same field with another value is refused (`TypeError`).
 * - `partitionOf(doc)` gives the partition of a stored document, for `ViewMaterializer`. A delete
 *   event has only the `documentKey`: so the `_id` must tell the partition, or the collection needs
 *   `changeStreamPreAndPostImages`.
 * - The storage adds its fields (`_key`, `_seq`, `_ord`, `_tomb`, and `_kid` or `_json` as needed)
 *   in each form. A reader of the raw documents can leave them out (`DOCUMENT_STORAGE_FIELDS`), and
 *   must leave out the tombstones (`TOMBSTONE_FIELD` is `true`). `decodeStoredDocument(doc)` does
 *   this, as the storage reads a document.
 * - A document without the fields of the storage (for example one written before the app used the
 *   storage) is an item too. Its id comes from `idOf`, else from `_key`, and its item gets that id
 *   as `_id`. Its partition fields follow the rule of a written document without `_kpf`: a field
 *   with the value of the partition stays out, and a field with another value stays in. So the
 *   item has the same form before and after its first write. A document whose id neither
 *   tells (for example an `ObjectId` that `idOf` does not name) is not an item: the reads and
 *   `size()` leave it out. Its version is `0`, and it comes before the other items in the order of
 *   the entries (then by `_id`). A full result of the change log has it, and a delta has it after
 *   its first write through the storage. That write gives it its fields and a version, and keeps
 *   its place.
 * - Write through the storage. A raw write (for example `findOneAndReplace` or a script) takes no
 *   number of the sequence, so a delta of the change log does not give it, and a raw replace drops
 *   `_seq`.
 * - A raw writer must not hard-delete an item while the storage writes it. The write of a document
 *   without `_seq` is an upsert with `{ _seq: { $exists: false } }`: after a hard delete between
 *   the read and the write, the upsert inserts the document again.
 *
 * The change log:
 * - Each write gets the next number of the sequence of the collection. `_seq` is also the version
 *   of the item (`versionOf`).
 * - A delete leaves a tombstone, so `getChangesSince` gives the exact deletes. The storage keeps at
 *   most `maxTombstones` tombstones in each partition. A version before the oldest dropped
 *   tombstone gives a full result.
 * - A version names the epoch of the sequence. A version of another epoch gives a full result.
 * - The log stays exact when several processes write. On a replica set (or a sharded cluster), a
 *   write takes its numbers and writes in one transaction, so the numbers become visible in their
 *   order. On a single server, a watermark does it: each write keeps its numbers pending in the
 *   counter document until it ends, and a version stops below the lowest pending number. A
 *   pending number of a writer that stopped expires after `writeLease`. A write that ends after
 *   its lease moves its documents to new numbers, so a reader that passed the old numbers gets
 *   it. An expired pending range stays in the counter for 10 leases, and for 60 s at least. When a
 *   read finds a row in such a range, it takes marks again until the mark stops. Thus an event since
 *   an earlier mark does not give an older value of that row (roadmap O100).
 * - Two cases stay on a single server. A process can stop between a late write and the move of its
 *   documents. Then a reader that passed the old numbers does not get that change. A late write can
 *   land after its range left the counter. Then a subscriber can get an older value, until the move
 *   gives the newer value again.
 * - A reader can get a write two times, with the same value or a later value. A full answer takes
 *   its mark after it lists the items, and it can hold a write above its mark, so the next delta
 *   gives the write again. A reader can also read a late write at its old numbers, and then the move
 *   gives the write new numbers and a new version. The second case occurs only for a write that ends
 *   after `writeLease`.
 * - A version that stops below a pending number has `held`, so a reader knows to read again.
 * - The storage uses a transaction only with a client: the option `client`, or the default
 *   connection when `db` is absent. With `db` and no `client`, each write uses the watermark, also
 *   on a replica set.
 *
 * The queries: `query()` sends the conditions that MongoDB tests in the same way (the equality of
 * a string, a number or a boolean, and `$in` of them) as a filter. `queryEntries()` of the core
 * then gives the exact result, so a query always gives the result of the reference.
 *
 * The aggregations: `aggregate()` runs a read-only pipeline on the items of the partition, with
 * the guard of `scopePipeline()` and the limits of time and size.
 *
 * The preconditions (roadmap CLI-16): with the option `versionOf`, `set`, `delete` and `setBatch`
 * take an expected version. On a replica set, the test reads the items in the transaction of the
 * write, so the test and the write are one step. On a single server, each write of an item with a
 * precondition has the `_seq` that the test read in its filter (a compare-and-set). Another writer
 * between the test and the write makes the write fail with `VersionConflictError`. Then a batch of
 * more than one item can keep a part of its writes: only a transaction makes a batch all or nothing.
 * One case stays on a single server: a writer outside the storage that writes a document without
 * `_seq` between the test and the write. The guard of such a document is `{ _seq: { $exists:
 * false } }`, so it does not see that writer. On a replica set, the test and the write are one
 * transaction, and this case does not occur.
 *
 * A patch uses the same two ways, so two processes that patch one item keep each field. The one
 * difference: a patch that loses the race reads the item again and tries again, with no error.
 *
 * The option `versionField` gives the version (`_seq` as text) as a field of each item that a read
 * gives, so the item and its version come from one read. The preconditions then test `_seq`.
 */

import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { BSON, type AnyBulkWriteOperation, type ClientSession, type Collection, type Db, type Document, type Filter, type MongoClient } from "mongodb";
import {
  VersionConflictError,
  applyPatch,
  preconditionNotSupported,
  queryEntries,
  versionConflict,
  type CollectionStorage,
  type CurrentItem,
  type StorageBatchWriteOptions,
  type StorageChanges,
  type StorageItemWriteOptions,
  type StorageMetadata,
  type StoragePatch,
  type StorageQueryOptions,
  type StorageQueryPolicy,
  type StorageSelector,
  type StorageWriteOptions,
  type VersionConflict,
} from "@procedures/collections";
import { semaphore, type Semaphore } from "@mark1russell7/collections";
import { optionalMs, toMs, type Duration, type HintRowState } from "@procedures/client";
import { isPlainObject } from "@mark1russell7/optional/read";
import { ensureConnection } from "../connection.js";
import { noteOwnNumbers, notePrunedIds, ownerOf } from "./own-writes.js";
import { boundPipeline, cutResults, DEFAULT_PIPELINE_LIMITS, scopePipeline, type PipelineLimits } from "./pipeline-scope.js";
import { CHANGE_READ_DIVISOR, poolShare } from "./pool-share.js";
import { escapeRegExp as escapeRegex } from "@mark1russell7/text";

/** The fields of the storage in a stored document. */
const KEY = "_key";
const PART = "_part";
const SEQ = "_seq";
/** The number of the first write of an item since its last delete: the order of the entries. */
const ORD = "_ord";
const TOMB = "_tomb";
const JSON_FIELD = "_json";
/** True in a stored document whose item had `_id` equal to its id. */
const KEEP_ID = "_kid";
/** The partition fields that the item had with the value of its partition (roadmap CLI-76). The write leaves them out of the fields. */
const KEEP_PART = "_kpf";
const STORAGE_FIELDS: ReadonlySet<string> = new Set(["_id", KEY, PART, SEQ, ORD, TOMB, JSON_FIELD, KEEP_ID, KEEP_PART]);
/** The separator of the partition and the id in a stored `_id`. */
export const SEPARATOR = "\u001f";

/**
 * The fields that a `MongoDocumentStorage` can add to a stored document, in each stored form
 * (roadmap CLI-76). A reader of the raw documents can leave them out. The partition fields are
 * not in the list.
 */
export const DOCUMENT_STORAGE_FIELDS: readonly string[] = Object.freeze([KEY, PART, SEQ, ORD, TOMB, JSON_FIELD, KEEP_ID, KEEP_PART]);

/** The field that is `true` in a tombstone: the document of a deleted item. A reader of the raw documents leaves them out. */
export const TOMBSTONE_FIELD: "_tomb" = TOMB;

/**
 * The stored form of a `MongoDocumentStorage` (roadmap CLI-76): how an id and a partition become a
 * stored document, and back. Give the same object to the storage (`form`) and to a
 * `ViewMaterializer` (`storageSources`), or read it from `storage.form`.
 */
export interface StoredForm {
  /**
   * The stored `_id` of an id in a partition. It must give a value other than `undefined` and
   * `null`, and two ids of one partition must not give the same value.
   */
  storedId(partition: string | undefined, id: string): unknown;
  /** The inverse of `storedId`: the id of a stored `_id`, or `undefined` when the `_id` is not of the partition. */
  idOf(storedId: unknown, partition: string | undefined): string | undefined;
  /**
   * The fields that name a partition. Each document of the partition has them, and they are the
   * filter of the partition. A field with the value `undefined` is absent: the document does not
   * have it, and the filter is `{ $exists: false }`. Give the same names for each partition. A
   * top-level field of an item with one of these names and the value of the partition is left out
   * of the stored fields and noted in `_kpf`, and the read gives it back. Another value is refused
   * with a `TypeError`.
   */
  partitionFields(partition: string | undefined): Readonly<Record<string, unknown>>;
  /**
   * The partition of a stored document, or `undefined` when the document does not tell it. A
   * `ViewMaterializer` gives the document of a change event: `fullDocument`, else
   * `fullDocumentBeforeChange`, else `documentKey`. A delete event has only `documentKey`, so with
   * another `storedId`, the `_id` must tell the partition, or the collection needs
   * `changeStreamPreAndPostImages`. The storage writes a delete as a tombstone (a replace event with
   * the whole document), so the gap is only for a raw hard delete.
   */
  partitionOf(doc: Document): string | undefined;
}

/**
 * The default stored form, the form of 0.34.0. The stored `_id` is the id, or `<partition>` +
 * U+001F + `<id>` with a partition. The partition field is `_part` (absent without a partition).
 * `partitionOf` reads `_part`, else the part of `_id` before U+001F.
 */
export const DEFAULT_STORED_FORM: StoredForm = Object.freeze({
  storedId(partition: string | undefined, id: string): string {
    return partition === undefined ? id : `${partition}${SEPARATOR}${id}`;
  },
  idOf(storedId: unknown, partition: string | undefined): string | undefined {
    if (typeof storedId !== "string") return undefined;
    if (partition === undefined) return storedId.includes(SEPARATOR) ? undefined : storedId;
    const prefix = `${partition}${SEPARATOR}`;
    return storedId.startsWith(prefix) ? storedId.slice(prefix.length) : undefined;
  },
  partitionFields(partition: string | undefined): Record<string, unknown> {
    return { [PART]: partition };
  },
  partitionOf(doc: Document): string | undefined {
    if (typeof doc[PART] === "string") return doc[PART];
    const id: unknown = doc["_id"];
    const at = typeof id === "string" ? id.indexOf(SEPARATOR) : -1;
    return at > 0 ? (id as string).slice(0, at) : undefined;
  },
});

/** The options of a `MongoDocumentStorage`. */
export interface MongoDocumentStorageOptions<T = unknown> {
  /** The MongoDB collection. */
  collection: string;
  /**
   * The database. The default is the database of the default connection, for each operation.
   * The writes and the change reads of a collection run one at a time for each client, so this function can make a new `Db` of that client at each call.
   * Two clients do not share this order, as with two processes. A change read of each client stays correct.
   */
  db?: (() => Db | Promise<Db>) | undefined;
  /** The partition of the storage. Without it, the storage reads and writes the documents without a partition. */
  partition?: string | undefined;
  /** The most tombstones of a partition (default 10000). */
  maxTombstones?: number | undefined;
  /** The query policy of `query()` without a policy of the call. */
  queryPolicy?: StorageQueryPolicy | undefined;
  /** The collection of the sequence counters (default `__storage_counters`). */
  counters?: string | undefined;
  /**
   * The sequence of the numbers of the writes (roadmap CLI-96). `collection` (the default): one counter for the collection.
   * `partition`: one counter and one write queue for each partition, so the writes of two partitions share no document.
   *
   * - Give the same value to each store of a collection. A store refuses a collection that has the other sequence, with a clear error.
   * - A store with `partition` refuses a collection with numbers on its counter of the collection. `moveToPartitionSequence()`
   *   moves such a collection, with all processes stopped.
   * - One partition keeps the limit of one collection with the default: approximately 400 writes a second, and a stated limit of 200.
   */
  sequence?: "collection" | "partition" | undefined;
  /**
   * The most writes of each client at one time, over the stores with the same value (roadmap CLI-96). The default is 8.
   * A write waits for a permit after its turn in the write queue of its counter.
   *
   * - With `sequence: "partition"`, each partition has its own queue. Without this bound, each partition of a process has a transaction open at once.
   * - A whole number of 1 or more, or `Infinity` for no bound. Another value is a `RangeError`.
   * - The sweeps of 2, 4, 8, 16 and `Infinity` at the bench cases `400-p2` and `4000-p2` set the default of 8.
   * - With `sequence: "partition"`, `Infinity` costs approximately 30 % of the writes a second. The bench run 42428048767
   *   gives 638.5 against 916.5 of the default sequence at `4000-p2`. The store emits a process warning one time for it.
   */
  writesInFlight?: number | undefined;
  /**
   * The time after which a pending number of a write no longer holds the watermark (default 60 s):
   * a writer that stopped does not stop the change reads. A plain number is a `TypeError`.
   */
  writeLease?: Duration | undefined;
  /**
   * The client of the database, for the transactions. The default is the client of the default
   * connection when `db` is absent. Without a client, the writes use the watermark: with `db` and
   * no `client`, a write is not a transaction, also on a replica set.
   */
  client?: (() => MongoClient | Promise<MongoClient>) | undefined;
  /**
   * `auto` (the default): a write is a transaction on a replica set or a sharded cluster, and uses
   * the watermark on a single server. `never`: each write uses the watermark.
   */
  transactions?: "auto" | "never" | undefined;
  /**
   * The version of an item, for example `(item) => item.rev` (roadmap CLI-16). With it, `set`,
   * `delete` and `setBatch` take an expected version: a write whose current item has another
   * version changes nothing and rejects with `VersionConflictError`. Without it, a write with an
   * expected version rejects with a `TypeError`. `versionOf(id)` of the storage is another thing:
   * the sequence number of the last write.
   */
  versionOf?: ((item: T) => string | undefined) | undefined;
  /**
   * The name of a field that holds the version of an item, for example `_version`. Each read gives an
   * item with this field: the sequence number of its last write, as text, or `0` for a document
   * without a write through the storage. So the item and its version come from one read.
   *
   * - The field is read only. A write leaves out the field of its item, and the stored document does not have it.
   * - The answer of `patch` has the version of that patch.
   * - `set`, `delete` and `setBatch` take an expected version, and they test it against the sequence number.
   * - The version is the one of `versionOf(id)` and of `versionOfStored()`.
   * - An item that is not a plain object has no field. Its version is still the one of `versionOf(id)`.
   * - `aggregate()` and `decodeStoredDocument()` read the stored documents, so they do not give the field.
   * - Do not give `versionOf` too: two versions of one item are a `TypeError`. The name of a field of
   *   the storage, of a partition field or of `_id` is also a `TypeError`.
   */
  versionField?: string | undefined;
  /**
   * The stored form (roadmap CLI-76): the stored `_id`, its inverse, the partition fields and the
   * partition of a document. The default `DEFAULT_STORED_FORM` writes the documents of 0.34.0.
   */
  form?: StoredForm | undefined;
}

/** One write of `writeInTransaction`: a set or a delete of an item, or a clear of the collection. */
export type StorageTransactionWrite<T> =
  | { readonly type: "set"; readonly id: string; readonly value: T }
  | { readonly type: "delete"; readonly id: string }
  | { readonly type: "clear" };

/** True for the error of a duplicate key: an insert of an upsert whose filter found no document. */
function isDuplicateKey(error: unknown): boolean {
  // A bulk write error has the code of its first write error, and the list of the write errors
  const { code, writeErrors } = (error ?? {}) as { code?: unknown; writeErrors?: unknown };
  return code === 11000 || [writeErrors].flat().some((entry) => (entry as { code?: unknown } | null)?.code === 11000);
}

/** The place in an ordered bulk write of the write that a duplicate key stopped, or `undefined` when the error does not give one. */
function duplicateIndex(error: unknown): number | undefined {
  const { writeErrors } = (error ?? {}) as { writeErrors?: unknown };
  const stopped = [writeErrors].flat().find((entry) => (entry as { code?: unknown } | null)?.code === 11000) as { index?: unknown } | undefined;
  return typeof stopped?.index === "number" ? stopped.index : undefined;
}

/** A stored document. Its `_id` comes from `storedId`: a text by default, any value but `undefined` and `null` in another form. */
type Stored = Document;

/** A range of numbers that a write took and has not written yet. */
interface PendingRange {
  from: number;
  to: number;
  /** The time of the server when the write took the numbers. */
  at: Date;
}

/** A document of the counters: the sequence of a collection or of a partition, or the floor of the log of a partition. */
interface CounterDoc {
  _id: string;
  seq?: number;
  epoch?: string;
  floor?: number;
  pending?: PendingRange[];
  /** `partition` on the counter of a collection whose stores have the option `sequence: "partition"` (roadmap CLI-96). */
  sequence?: string;
  /** On the counter of a moved collection: the number at which the counter of each partition starts (roadmap CLI-104). */
  start?: number;
}

/** The result of `moveToPartitionSequence()` (roadmap CLI-104). */
export interface SequenceMove {
  /** True when this call moved the collection. False when the collection had a counter for each partition before the call. */
  readonly moved: boolean;
  /** The last number of the counter of the collection at the move. The numbers of each partition go on above it. */
  readonly start: number;
}

/**
 * The checks of the sequence of each collection (roadmap CLI-96): by the client, then by the names of the database, the
 * counters and the collection. A check gives the start of the counters of the partitions. A check that fails leaves no entry, so the next call tries again.
 */
const SEQUENCE_CHECKS = new WeakMap<object, Map<string, Promise<number>>>();

/** The error of a store whose sequence is not the sequence of its collection (roadmap CLI-96). */
function sequenceMismatch(collection: string, sequence: "collection" | "partition"): Error {
  return sequence === "partition"
    ? new Error(
        `The collection ${collection} has numbers on its counter of the collection, so the option sequence "partition" refuses it. ` +
          "To move a live collection, stop each process that writes to it, and call moveToPartitionSequence() one time."
      )
    : new Error(`The collection ${collection} has a counter for each partition. Give the option sequence "partition" to each store of it.`);
}

/** The stage that takes the next `count` numbers of a counter. A new counter starts at `start` with a new epoch. */
function nextNumbers(count: number, start: number): Document {
  return { $set: { seq: { $add: [{ $ifNull: ["$seq", start] }, count] }, epoch: { $ifNull: ["$epoch", randomUUID()] } } };
}

/** True when a client is on a replica set or a sharded cluster: it has transactions. */
const TRANSACTIONAL = new WeakMap<object, Promise<boolean>>();

/**
 * This function tells if the server of a database has transactions: a replica set or a sharded cluster. It asks the server
 * one time for each client (the command `hello`), and an error of the command gives `false`.
 */
export function databaseHasTransactions(db: Db): Promise<boolean> {
  return hasTransactions(db);
}

function hasTransactions(db: Db): Promise<boolean> {
  const owner = ownerOf(db);
  let known = TRANSACTIONAL.get(owner);
  if (!known) {
    known = db
      .admin()
      .command({ hello: 1 })
      .then((hello) => typeof hello["setName"] === "string" || hello["msg"] === "isdbgrid")
      .catch(() => false);
    TRANSACTIONAL.set(owner, known);
  }
  return known;
}

/** The most moves of a late write to new numbers. */
const MAX_MOVES = 10;
/** The most lists of one full result, when a prune or a new epoch passes its marks. */
const MOST_FULL_TRIES = 3;
/** The most marks that one read takes after its find, while late writes land in its rows (roadmap O100). */
const MOST_SETTLES = 8;
/** An expired pending range stays in the counter for this count of leases, so a read sees a late write in its rows. */
const LATE_KEEP_LEASES = 10;
/** The shortest time in milliseconds that an expired pending range stays in the counter. */
const LATE_KEEP_MIN_MS = 60_000;

/**
 * The end of the last write of each collection: by the client, then by the names of the database and the collection.
 * These promises do not reject. A new `Db` object of the same client has the same queue (roadmap CLI-93). A write goes
 * alone, in the order of the calls. A change read is not in this queue (roadmap CLI-102). The mark of a read stops
 * below each write in flight, so a read does not need the end of a write of this process.
 */
const QUEUES = new WeakMap<object, Map<string, Promise<unknown>>>();

/** The change reads of each client at one time. A burst of reads leaves the pool to the other operations. */
const READS = new WeakMap<object, Semaphore>();

/** The default of the option `writesInFlight`: the most writes of each client at one time (roadmap CLI-96). */
export const DEFAULT_WRITES_IN_FLIGHT = 8;

/** The code of the process warning for a store with `sequence: "partition"` and no bound on its writes. */
export const UNBOUNDED_PARTITION_WARNING = "PROCEDURES_MONGO_UNBOUNDED_PARTITION";

let warnedUnboundedPartition = false;

/** This function emits the process warning of an unbounded store with a counter for each partition, one time. */
function warnUnboundedPartition(): void {
  if (warnedUnboundedPartition) return;
  warnedUnboundedPartition = true;
  process.emitWarning(
    'writesInFlight: Infinity with sequence: "partition" costs approximately 30 % of the writes a second. Use the default bound of 8.',
    { code: UNBOUNDED_PARTITION_WARNING },
  );
}

/** The permits of the writes of each client, by the value of `writesInFlight`: the stores with one value share the permits. */
const WRITES = new WeakMap<object, Map<number, Semaphore>>();

/** This function gives the permits of the writes of a client for a bound. */
function writePermitsOf(db: Db, bound: number): Semaphore {
  const owner = ownerOf(db);
  let byBound = WRITES.get(owner);
  if (!byBound) WRITES.set(owner, (byBound = new Map()));
  let permits = byBound.get(bound);
  if (!permits) byBound.set(bound, (permits = semaphore(bound)));
  return permits;
}

/** This function starts a write after each earlier write of the collection. */
function enqueueWrite<R>(db: Db, name: string, task: () => Promise<R>): Promise<R> {
  const owner = ownerOf(db);
  let queues = QUEUES.get(owner);
  if (!queues) QUEUES.set(owner, (queues = new Map()));
  const collection = `${db.databaseName}\u0000${name}`;
  const run = (queues.get(collection) ?? Promise.resolve()).then(task);
  const settled = run.then(
    () => undefined,
    () => undefined
  );
  const known = queues;
  known.set(collection, settled);
  void settled.then(() => {
    if (known.get(collection) === settled) known.delete(collection);
  });
  return run;
}

/** This function starts a change read within the share of the client. The read waits for no write. */
function withReadPermit<R>(db: Db, task: () => Promise<R>): Promise<R> {
  const owner = ownerOf(db);
  let reads = READS.get(owner);
  if (!reads) READS.set(owner, (reads = semaphore(poolShare(db, CHANGE_READ_DIVISOR))));
  return reads.run(task);
}

/**
 * True for a value of a field that BSON gives back as it is: a key with `$` or a dot stays as it is
 * (MongoDB 5.0 or later). False when only JSON text keeps it: a class instance other than `Date`,
 * or a key `__proto__`. An object that BSON gives back as a `DBRef` adds a problem.
 */
function isNativeValue(value: unknown, path: string, problems: string[]): boolean {
  if (Array.isArray(value)) return value.every((element, index) => isNativeValue(element, `${path}.${index}`, problems));
  if (typeof value !== "object" || value === null) return true;
  const proto = Object.getPrototypeOf(value) as unknown;
  if (proto !== Object.prototype && proto !== null) return value instanceof Date;
  const object = value as Record<string, unknown>;
  // The test of the BSON reader: a text `$ref`, an `$id`, and no `$db` or a text `$db`
  if (typeof object["$ref"] === "string" && object["$id"] !== undefined && object["$id"] !== null && (object["$db"] === undefined || typeof object["$db"] === "string")) {
    problems.push(`the field ${path} has $ref and $id, and MongoDB gives it back as a DBRef`);
  }
  for (const [key, field] of Object.entries(object)) {
    if (key === "__proto__") return false;
    if (!isNativeValue(field, `${path}.${key}`, problems)) return false;
  }
  return true;
}

/** The fields of the flat document of an item. */
interface FlatItem {
  /** True when the item has `_id`, equal to its id. */
  keepsId: boolean;
  /** The partition fields that the item has with the value of its partition: the write leaves them out. */
  kept: string[];
  fields: Array<[string, unknown]>;
}

/**
 * The item of a stored document (not a tombstone) whose id is known. `_json` gives the item as it
 * was. Else the fields of the storage stay out, the item gets `_id` when it had it (`_kid`), when
 * the document is from outside the storage (no `_key`) or with `addId`, and it gets back the
 * partition fields of `_kpf`. A partition field with the value of the partition stays out (for a
 * document from outside the storage too); a field with another value stays in.
 */
function itemOf(doc: Document, id: string, partitionEntries: ReadonlyArray<readonly [string, unknown]>, addId: boolean): unknown {
  if (typeof doc[JSON_FIELD] === "string") {
    const item = JSON.parse(doc[JSON_FIELD]) as unknown;
    if (addId && isPlainObject(item) && !("_id" in item)) return { _id: id, ...item };
    return item;
  }
  const outside = doc[KEY] === undefined;
  const value: Record<string, unknown> = {};
  if (addId || outside || doc[KEEP_ID] === true) value["_id"] = id;
  const partitionValues = new Map(partitionEntries);
  for (const [key, field] of Object.entries(doc)) {
    if (STORAGE_FIELDS.has(key)) continue;
    // The value of the partition comes back only through `_kpf`, so the item has one form at each age of its document
    if (partitionValues.has(key) && isDeepStrictEqual(field, partitionValues.get(key))) continue;
    put(value, key, field);
  }
  const kept = doc[KEEP_PART];
  if (Array.isArray(kept)) {
    for (const [name, field] of partitionEntries) if (kept.includes(name) && !STORAGE_FIELDS.has(name)) put(value, name, field);
  }
  return value;
}

/** The options of `decodeStoredDocument`. */
export interface DecodeStoredDocumentOptions {
  /** The stored form of the storage, for example `storage.form` (default `DEFAULT_STORED_FORM`). */
  form?: StoredForm | undefined;
  /** The partition of the document. The default is `form.partitionOf(doc)`. */
  partition?: string | undefined;
  /**
   * True (the default): an item that is a plain object without `_id` gets its id as `_id`. False:
   * the item is as the storage gives it, with `_id` only when it had it.
   */
  addId?: boolean | undefined;
}

/** An item of a stored document, from `decodeStoredDocument`. */
export interface StoredDocumentEntry<T> {
  /** The id of the item. */
  id: string;
  /** The partition of the document. */
  partition: string | undefined;
  /** The item. */
  item: T;
}

/**
 * This function reads a raw document of a `MongoDocumentStorage` collection as the storage reads
 * it (roadmap CLI-76), for an app that reads the collection directly (a query, a view, an
 * aggregation). It gives `undefined` for a tombstone and for a document whose id neither `idOf`
 * nor `_key` tells. Else it parses `_json`, leaves out the fields of the storage
 * (`DOCUMENT_STORAGE_FIELDS`) and gives the item its id as `_id` (see `addId`).
 *
 * @example
 * ```typescript
 * const items = docs.flatMap((doc) => decodeStoredDocument<Note>(doc, { form: notes.form })?.item ?? []);
 * ```
 */
export function decodeStoredDocument<T = Document>(doc: Document, options: DecodeStoredDocumentOptions = {}): StoredDocumentEntry<T> | undefined {
  if (!isPlainObject(doc) || doc[TOMB] === true) return undefined;
  const form = options.form ?? DEFAULT_STORED_FORM;
  const partition = options.partition ?? form.partitionOf(doc);
  const fromId = form.idOf(doc["_id"], partition);
  const id = typeof fromId === "string" ? fromId : typeof doc[KEY] === "string" ? doc[KEY] : undefined;
  if (id === undefined) return undefined;
  const entries = Object.entries(form.partitionFields(partition));
  return { id, partition, item: itemOf(doc, id, entries, options.addId ?? true) as T };
}

/**
 * This function gives the version of a raw stored document of a `MongoDocumentStorage`: the
 * version that `storage.versionOf(id)` gives for the same document (roadmap CLI-77). The storage
 * uses it too, so the two never differ.
 *
 * - The version is the sequence number of the last write through the storage (`_seq`), as text.
 * - A document without `_seq` (an old document, or one that a raw replace wrote) has the version `0`.
 * - A tombstone, a value that is not a plain object, and a document whose id neither `idOf` nor
 *   `_key` tells give `undefined`: they are no items, as for `decodeStoredDocument`.
 *
 * @param doc - The stored document, for example the `fullDocument` of a change event
 * @param form - The stored form of the storage, for example `storage.form` (default `DEFAULT_STORED_FORM`)
 * @param partition - The partition of the document. The default is `form.partitionOf(doc)`.
 *
 * @example
 * ```typescript
 * const version = versionOfStored(change.fullDocument, notes.form); // the same as await notes.versionOf(id)
 * ```
 */
export function versionOfStored(doc: Document, form: StoredForm = DEFAULT_STORED_FORM, partition?: string): string | undefined {
  if (!isPlainObject(doc) || doc[TOMB] === true) return undefined;
  const place = partition ?? form.partitionOf(doc);
  if (typeof form.idOf(doc["_id"], place) !== "string" && typeof doc[KEY] !== "string") return undefined;
  return seqVersion(doc);
}

/** The version of the `_seq` of a stored document: the number as text, or `0` without it. */
function seqVersion(doc: Document): string {
  const seq = doc[SEQ];
  return typeof seq === "number" ? String(seq) : "0";
}

/**
 * The parts of a storage that `watchStorageChanges` reads (roadmap CLI-77). The package does not
 * export this type: it is for the modules of the storage.
 */
export interface StorageChangeSource {
  /** The database of the storage. */
  db(): Promise<Db>;
  /** The MongoDB collection of the items. */
  collection: string;
  /** The collection of the sequence counters. */
  counters: string;
  /** The stored form. */
  form: StoredForm;
  /** The partition of the storage, or undefined for the storage of the whole collection. */
  partition: string | undefined;
  /** This method adopts a raw write: see `RawStorageWrite`. */
  adopt(raw: RawStorageWrite): Promise<RawAdoption>;
  /**
   * This method adopts several raw writes: the writes of each partition take one block of numbers.
   * A partition whose writes fail gives `{ error }` for each of its writes.
   */
  adoptAll(raws: readonly RawStorageWrite[]): Promise<RawAdoptionResult[]>;
  /**
   * One page of the documents without `_seq` (the sweep of the raw writes), in the order of `_id`,
   * after the `_id` of `after` (from the start without it).
   */
  rawDocuments(after: { readonly id: unknown } | undefined, limit: number): Promise<Document[]>;
  /** The stored documents of these stored `_id`s: the watcher adopts a raw write again after a full queue or a failure. */
  storedDocuments(ids: readonly unknown[]): Promise<Document[]>;
  /** The item of a stored document of a partition, as the reads of the storage give it. A tombstone gives `{ found: false }`. */
  rowOf(doc: Document, id: string, partition: string | undefined): HintRowState;
  /**
   * The partitions that the storage knows: each partition with a floor document in the counters
   * (the first write of a storage and each prune write one), and each partition of
   * `forPartition()` in this process. It rejects when the counters cannot be read.
   */
  partitions(): Promise<Array<string | undefined>>;
}

/**
 * A raw write of the collection: a change event of a document that the storage did not write.
 * The storage adopts it: one conditional write gives the document a new `_seq` through the path of
 * each write (the transaction, or the watermark and the late move), so `changes(since)` has it.
 *
 * - The filter is the stored `_id` and the `_seq` that the event saw (or no `_seq`): when the
 *   document changed since (a later adoption, or a write of the storage), the adoption does
 *   nothing. Thus one adoption wins.
 * - The adoption sets `_seq`, and the storage fields and partition fields that the document does
 *   not have: from the image before the change, else from the stored `_id` (`form.idOf()`,
 *   `form.partitionOf()`). It never changes a field of the item.
 * - A hard delete (no `after`) needs the image before the change: the adoption inserts a tombstone
 *   with a new `_seq`, and the insert fails when the `_id` exists again.
 * - The numbers of an adoption are never noted as numbers of this process: its change event is
 *   the hint of the raw write.
 */
export interface RawStorageWrite {
  /** The stored `_id` of the document (`documentKey._id`). */
  readonly storedId: unknown;
  /** The `_seq` of the state that the event saw, or undefined for a document without `_seq`. */
  readonly seq: number | undefined;
  /** The document after the write, or undefined for a hard delete. */
  readonly after?: Document | undefined;
  /** The image of the document before the change, when the collection keeps it (`changeStreamPreAndPostImages`). */
  readonly before?: Document | undefined;
}

/** The result of an adoption: `adopted`, `lost` (the document changed since: another adoption or write won), or `unknown` (no image and no stored `_id` tells the id and the partition). */
export type RawAdoption = "adopted" | "lost" | "unknown";

/**
 * The key of a stored `_id` in a map: its extended JSON. Two object ids with other fields are two
 * keys, and an `ObjectId` and its hex text are two keys too (audit 2026-11-08).
 */
function storedIdKey(id: unknown): string {
  return BSON.EJSON.stringify({ v: id as never }, { relaxed: false });
}

/** The order of two stored `_id` values of one place: two texts by their text, else by their keys. */
function idOrder(a: unknown, b: unknown, keyA: string, keyB: string): number {
  const [x, y] = typeof a === "string" && typeof b === "string" ? [a, b] : [keyA, keyB];
  return x < y ? -1 : x > y ? 1 : 0;
}

/** The filter of a write that needs the document as a read found it. A document without `_seq` (not written through the storage yet) keeps that state until the write. */
function seqGuard(doc: Document | undefined): Document {
  return { [SEQ]: typeof doc?.[SEQ] === "number" ? doc[SEQ] : { $exists: false } };
}

/** True when two values have the same BSON. */
function sameBson(a: unknown, b: unknown): boolean {
  try {
    return Buffer.from(BSON.serialize({ v: a })).equals(Buffer.from(BSON.serialize({ v: b })));
  } catch {
    return false;
  }
}

/** The result of one raw write of `adoptAll()`: a `RawAdoption`, or the error of the write of its partition. */
export type RawAdoptionResult = RawAdoption | { readonly error: unknown };

/** The most floor documents that `partitions()` reads. */
const MAX_KNOWN_PARTITIONS = 10_000;

/** The reader of the parts of a storage. The class sets it, so it can read its private fields. */
let sourceOfStorage: <T>(storage: MongoDocumentStorage<T>) => StorageChangeSource;

/** This function gives the parts of a storage that `watchStorageChanges` reads. The package does not export it. */
export function storageChangeSource<T>(storage: MongoDocumentStorage<T>): StorageChangeSource {
  return sourceOfStorage(storage);
}

/**
 * The write parts of the storage of one partition that a `ViewMaterializer` uses for a target in a
 * stored form (roadmap CLI-81). The materializer writes the rows of a view through them, so each
 * row is a document of the storage. The package does not export this type: it is for the modules
 * of the storage.
 */
export interface StorageWriteTarget {
  /** The MongoDB collection of the items. */
  readonly collection: string;
  /** The collection of the sequence counters. */
  readonly counters: string;
  /** The stored form. */
  readonly form: StoredForm;
  /** The partition of the storage, or undefined for the storage of the whole collection. */
  readonly partition: string | undefined;
  /** The lease of a pending number of a write, in milliseconds. */
  readonly writeLeaseMs: number;
  /** The most tombstones of the partition. */
  readonly maxTombstones: number;
  /** The partition fields and their values. An `undefined` value is an absent field. */
  readonly partitionFields: ReadonlyMap<string, unknown>;
  /** The filter of the documents of the partition, the tombstones too. */
  partitionFilter(): Document;
  /** The stored `_id` of an id. It throws for an id that the storage refuses. */
  storedId(id: string): unknown;
  /** The id of a stored document (its stored `_id`, else `_key`), or undefined. */
  idOfDoc(doc: Document): string | undefined;
  /** The stored document of an item, as a write of the storage makes it. It throws a `TypeError` for an item that a document cannot keep. */
  encode(id: string, value: unknown, seq: number, ord: number): Document;
  /** The tombstone of an id, as a delete of the storage makes it. */
  tombstone(id: string, seq: number): Document;
  /** This method creates the indexes of the storage. */
  ready(): Promise<void>;
  /**
   * This method takes `count` pending numbers, and writes with them (the watermark path of the
   * writes). A late write moves its documents to new numbers. The numbers are not noted as numbers
   * of this process, so a watcher of the collection publishes the hints of the write.
   */
  withPendingNumbers<R>(db: Db, count: number, write: (first: number) => Promise<R>): Promise<R>;
  /** This method writes the floor document of the partition once (roadmap O66). */
  noteFloor(db: Db): Promise<void>;
  /** The sequence of the numbers: one counter for the collection, or one for each partition (roadmap CLI-96). */
  readonly sequence: "collection" | "partition";
  /** This method drops the oldest tombstones over the limit, and raises the floor of the change log. */
  prune(db: Db): Promise<void>;
}

/** The reader of the write parts of a storage. The class sets it, so it can read its private fields. */
let writeTargetOfStorage: <T>(storage: MongoDocumentStorage<T>) => StorageWriteTarget;

/** This function gives the write parts of a storage for a `ViewMaterializer` (roadmap CLI-81). The package does not export it. */
export function storageWriteTarget<T>(storage: MongoDocumentStorage<T>): StorageWriteTarget {
  return writeTargetOfStorage(storage);
}

/** This function sets an own field (a key `__proto__` does not change the prototype). */
function put(target: Record<string, unknown>, key: string, value: unknown): void {
  Object.defineProperty(target, key, { value, enumerable: true, writable: true, configurable: true });
}

/** The value of a scalar condition that MongoDB tests in the same way as the core. */
function isScalar(value: unknown): value is string | number | boolean {
  return typeof value === "string" || typeof value === "boolean" || (typeof value === "number" && Number.isFinite(value));
}

/** The options of `selectorPrefilter`. */
export interface SelectorPrefilterOptions {
  /**
   * The stored `_id` of an id. With it, a condition on `_id` with text values tests the stored
   * `_id` (and uses its index). Without it, the condition tests `_key`.
   */
  storedId?: ((id: string) => unknown) | undefined;
  /** More fields that only the storage writes, for example the partition fields: a condition on one of them does not go in the filter. */
  storageFields?: Iterable<string> | undefined;
}

/** The field of a stored document for a path of a selector, or undefined when the filter cannot test it. */
function storedPath(path: string, reserved: ReadonlySet<string>): string | undefined {
  if (path === "_id") return KEY;
  // path-check: a field path of a MongoDB document, not a procedure path.
  const parts = path.split(".");
  const first = parts[0]!;
  if (first === "_id" || STORAGE_FIELDS.has(first) || reserved.has(first)) return undefined;
  // A part with `$` is a field name of an item, but an operator for MongoDB
  if (parts.some((part) => part.startsWith("$"))) return undefined;
  return path;
}

/**
 * The filter of a condition on `_id` against the stored `_id`, or undefined. A flat item with an
 * `_id` has its id as `_id`, and an item stored as JSON passes the filter of `query()` anyway.
 */
function idConditionFilter(condition: unknown, storedId: (id: string) => unknown): Document | undefined {
  try {
    if (typeof condition === "string") return { _id: storedId(condition) };
    if (!isPlainObject(condition)) return undefined;
    const operators: Document = {};
    const eq = condition["$eq"];
    if (typeof eq === "string") operators["$eq"] = storedId(eq);
    const among = condition["$in"];
    if (Array.isArray(among) && among.length > 0 && among.every((value) => typeof value === "string")) operators["$in"] = among.map((value: string) => storedId(value));
    return Object.keys(operators).length > 0 ? { _id: operators } : undefined;
  } catch {
    // An id that the storage refuses: no condition is a correct filter (it can pass more)
    return undefined;
  }
}

/** The filter of one condition, or undefined when the filter cannot test it in the same way. */
function conditionFilter(path: string, condition: unknown, options: SelectorPrefilterOptions, reserved: ReadonlySet<string>): Document | undefined {
  if (path === "_id" && options.storedId) return idConditionFilter(condition, options.storedId);
  const field = storedPath(path, reserved);
  if (field === undefined) return undefined;
  if (isScalar(condition)) return { [field]: condition };
  if (!isPlainObject(condition)) return undefined;
  const operators: Document = {};
  const eq = condition["$eq"];
  if (isScalar(eq)) operators["$eq"] = eq;
  const among = condition["$in"];
  if (Array.isArray(among) && among.length > 0 && among.every(isScalar)) operators["$in"] = among;
  return Object.keys(operators).length > 0 ? { [field]: operators } : undefined;
}

/**
 * This function gives a filter that each item of the selector passes (a filter can pass more),
 * or undefined for no condition. Only conditions that MongoDB tests in the same way go in it.
 */
export function selectorPrefilter(selector: StorageSelector, options: SelectorPrefilterOptions = {}): Document | undefined {
  return prefilter(selector, options, new Set(options.storageFields ?? []));
}

function prefilter(selector: StorageSelector, options: SelectorPrefilterOptions, reserved: ReadonlySet<string>): Document | undefined {
  const parts: Document[] = [];
  for (const [key, condition] of Object.entries(selector as Record<string, unknown>)) {
    if (condition === undefined) continue;
    if (key === "$and" && Array.isArray(condition)) {
      for (const branch of condition) {
        const filter = isPlainObject(branch) ? prefilter(branch as StorageSelector, options, reserved) : undefined;
        if (filter) parts.push(filter);
      }
    } else if (key === "$or" && Array.isArray(condition) && condition.length > 0) {
      const branches = condition.map((branch) => (isPlainObject(branch) ? prefilter(branch as StorageSelector, options, reserved) : undefined));
      // A branch without a condition passes each item: then the $or tests nothing
      if (branches.every((branch): branch is Document => branch !== undefined)) parts.push({ $or: branches });
    } else if (!key.startsWith("$")) {
      const filter = conditionFilter(key, condition, options, reserved);
      if (filter) parts.push(filter);
    }
  }
  if (parts.length === 0) return undefined;
  return parts.length === 1 ? parts[0] : { $and: parts };
}

/** The sequence counter of a collection or of a partition. */
interface Counter {
  seq: number;
  epoch: string;
  sequence?: string;
}

/** The watermark of a collection, with the floor of the log of a partition. */
interface Watermark extends Counter {
  /** The floor of the log of the partition: 0 when the partition has no floor document. */
  floor: number;
  /** True when the version stops below a pending number. */
  readonly held: boolean;
  /** The pending ranges whose lease ended: a late write can land in them after this mark. */
  readonly late: ReadonlyArray<{ readonly from: number; readonly to: number }>;
}

/** The end of a read that waited for its late writes (roadmap O100). */
interface Settled {
  /** The mark of the version. */
  readonly mark: Watermark;
  /** The rows of the finds after the first find, in their order. */
  readonly later: readonly Document[];
  /** True when the marks did not stop: the version is new, so no event starts at it. */
  readonly alone: boolean;
}

/**
 * A `CollectionStorage` over MongoDB with flat documents, a change log, versions, queries in the
 * database and partitions (roadmap CLI-24).
 *
 * @example
 * ```typescript
 * const notes = new MongoDocumentStorage<Note>({ collection: "notes" });
 * server.usePartitions("notes", { storageOf: (partition) => notes.forPartition(partition), resolve });
 * ```
 */
export class MongoDocumentStorage<T> implements CollectionStorage<T> {
  private readonly options: MongoDocumentStorageOptions<T>;
  private readonly collectionName: string;
  private readonly partition: string | undefined;
  private readonly maxTombstones: number;
  private readonly countersName: string;
  private readonly writeLeaseMs: number;
  /** The most writes of each client at one time, over the stores with this value. `Infinity` is no bound. */
  private readonly writesInFlight: number;
  /** The storages of the partitions, for `forPartition`: the same storage for the same partition. */
  private readonly partitions: Map<string, MongoDocumentStorage<T>>;
  /** The stored form of the documents (roadmap CLI-76). A `ViewMaterializer` of the collection takes the same form. */
  readonly form: StoredForm;
  /** The fields that name the partition, in their order. An `undefined` value is an absent field. */
  private readonly partitionEntries: ReadonlyArray<readonly [string, unknown]>;
  /** The values of the partition fields that are not fields of the storage, by name. */
  private readonly partitionValues: ReadonlyMap<string, unknown>;
  /** The fields that only the storage writes: its fields, the partition fields and the version field. */
  private readonly reserved: ReadonlySet<string>;
  /** The field of an item that has its version, or undefined without the option. */
  private readonly versionField: string | undefined;
  private indexes: Promise<void> | undefined;
  /** True after this storage wrote (or found) the floor document of its partition (roadmap O66). A failed write leaves it false. */
  private floorNoted = false;
  /** The sequence of the numbers (roadmap CLI-96). */
  private readonly sequence: "collection" | "partition";
  /** The `_id` of the counter of the numbers: the collection, or the partition with the option `sequence: "partition"`. */
  private readonly counterId: string;
  /** The partition of the notes of the own numbers with a counter for each partition, else `undefined` (roadmap CLI-96). */
  private readonly ownScope: string | undefined;
  private closed = false;

  static {
    sourceOfStorage = <S>(storage: MongoDocumentStorage<S>): StorageChangeSource => ({
      db: () => storage.database(),
      collection: storage.collectionName,
      counters: storage.countersName,
      form: storage.form,
      partition: storage.partition,
      adopt: (raw) => storage.adoptRaw(raw),
      adoptAll: (raws) => storage.adoptRawAll(raws),
      rawDocuments: (after, limit) => storage.rawDocuments(after, limit),
      storedDocuments: (ids) => storage.storedDocuments(ids),
      rowOf: (doc, id, partition) => {
        if (doc[TOMB] === true) return { found: false };
        const entries = partition === storage.partition ? storage.partitionEntries : Object.entries(storage.form.partitionFields(partition));
        return { found: true, value: storage.withVersion(itemOf(doc, id, entries, false), seqVersion(doc)) };
      },
      partitions: () => storage.knownPartitions(),
    });
    writeTargetOfStorage = <S>(storage: MongoDocumentStorage<S>): StorageWriteTarget => ({
      collection: storage.collectionName,
      counters: storage.countersName,
      sequence: storage.sequence,
      form: storage.form,
      partition: storage.partition,
      writeLeaseMs: storage.writeLeaseMs,
      maxTombstones: storage.maxTombstones,
      partitionFields: new Map(storage.partitionEntries),
      partitionFilter: () => storage.partitionFilter(),
      storedId: (id) => storage.storedId(id),
      idOfDoc: (doc) => storage.idOfDoc(doc),
      encode: (id, value, seq, ord) => storage.encode(id, value as S, seq, ord),
      tombstone: (id, seq) => storage.tombstoneOf(id, seq),
      ready: async () => {
        await storage.collection();
      },
      withPendingNumbers: (db, count, write) => storage.withPendingNumbers(db, db.collection<Stored>(storage.collectionName), count, write, (): void => undefined),
      noteFloor: (db) => storage.noteFloor(db),
      prune: (db) => storage.pruneTombstones(db, db.collection<Stored>(storage.collectionName)),
    });
  }

  constructor(options: MongoDocumentStorageOptions<T>, partitions?: Map<string, MongoDocumentStorage<T>>) {
    if (options.partition !== undefined && (options.partition === "" || options.partition.includes(SEPARATOR))) {
      throw new Error("A partition must be a text without the character U+001F");
    }
    const form = options.form ?? DEFAULT_STORED_FORM;
    for (const name of ["storedId", "idOf", "partitionFields", "partitionOf"] as const) {
      if (typeof form[name] !== "function") throw new TypeError(`The stored form must have the function ${name}`);
    }
    this.form = form;
    const fields = form.partitionFields(options.partition);
    if (!isPlainObject(fields) || Object.keys(fields).length === 0) throw new TypeError("partitionFields must give an object with at least one field");
    for (const name of Object.keys(fields)) {
      if (name === "_id" || name.startsWith("$") || name.includes(".") || name === "__proto__" || (STORAGE_FIELDS.has(name) && name !== PART)) {
        throw new TypeError(`partitionFields cannot have the field ${JSON.stringify(name)}`);
      }
    }
    this.partitionEntries = Object.entries(fields);
    this.partitionValues = new Map(this.partitionEntries.filter(([name]) => !STORAGE_FIELDS.has(name)));
    const versionField = options.versionField;
    if (versionField !== undefined) {
      if (options.versionOf) throw new TypeError("Give versionField or versionOf, not the two: an item has one version");
      if (typeof versionField !== "string" || versionField === "" || versionField === "_id" || versionField === "__proto__" || versionField.startsWith("$") || versionField.includes(".") || STORAGE_FIELDS.has(versionField) || Object.hasOwn(fields, versionField)) {
        throw new TypeError(`versionField cannot be ${JSON.stringify(versionField)}`);
      }
    }
    this.versionField = versionField;
    this.reserved = new Set([...STORAGE_FIELDS, ...Object.keys(fields), ...(versionField === undefined ? [] : [versionField])]);
    this.options = options;
    this.collectionName = options.collection;
    this.partition = options.partition;
    this.maxTombstones = options.maxTombstones ?? 10_000;
    if (!Number.isSafeInteger(this.maxTombstones) || this.maxTombstones < 0) throw new Error("maxTombstones must be a whole number of 0 or more");
    this.countersName = options.counters ?? "__storage_counters";
    const sequence = options.sequence ?? "collection";
    if (sequence !== "collection" && sequence !== "partition") throw new TypeError(`sequence must be "collection" or "partition", not ${JSON.stringify(sequence)}`);
    this.sequence = sequence;
    this.counterId = sequence === "partition" ? `seq${SEPARATOR}${this.collectionName}${SEPARATOR}${this.partition ?? ""}` : this.collectionName;
    this.ownScope = sequence === "partition" ? (this.partition ?? "") : undefined;
    this.writeLeaseMs = Math.round(optionalMs(options.writeLease, "writeLease") ?? 60_000);
    if (!Number.isSafeInteger(this.writeLeaseMs) || this.writeLeaseMs < 1) throw new Error("writeLease must be 1 ms or more");
    this.writesInFlight = options.writesInFlight ?? DEFAULT_WRITES_IN_FLIGHT;
    if (!(this.writesInFlight === Infinity || (Number.isSafeInteger(this.writesInFlight) && this.writesInFlight >= 1))) {
      throw new RangeError(`writesInFlight must be a whole number of 1 or more, or Infinity, not ${String(options.writesInFlight)}`);
    }
    if (this.writesInFlight === Infinity && this.sequence === "partition") warnUnboundedPartition();
    this.partitions = partitions ?? new Map();
  }

  /** The storage of a partition of the same collection. It gives the same storage for the same partition. */
  forPartition(partition: string): MongoDocumentStorage<T> {
    let storage = this.partitions.get(partition);
    if (!storage) {
      storage = new MongoDocumentStorage<T>({ ...this.options, partition }, this.partitions);
      this.partitions.set(partition, storage);
    }
    return storage;
  }

  // ===========================================================================
  // The database
  // ===========================================================================

  private async database(): Promise<Db> {
    this.checkOpen();
    return this.options.db ? await this.options.db() : (await ensureConnection()).getDb();
  }

  private async collection(): Promise<{ db: Db; items: Collection<Stored> }> {
    const db = await this.database();
    const items = db.collection<Stored>(this.collectionName);
    const prefix = Object.fromEntries(this.partitionEntries.map(([name]) => [name, 1]));
    this.indexes ??= items
      .createIndexes([{ key: { ...prefix, [SEQ]: 1 } }, { key: { ...prefix, [ORD]: 1 } }, { key: { ...prefix, [TOMB]: 1 } }])
      .then(() => undefined)
      .catch((error: unknown) => {
        this.indexes = undefined;
        throw error;
      });
    await this.indexes;
    return { db, items };
  }

  /** The filter of the documents of the partition. */
  private partitionFilter(): Document {
    // An object value is an equality too, never a set of operators
    const condition = (value: unknown): unknown => (value === undefined ? { $exists: false } : typeof value === "object" && value !== null ? { $eq: value } : value);
    return Object.fromEntries(this.partitionEntries.map(([name, value]) => [name, condition(value)]));
  }

  /** This method puts the partition fields on a stored document, in their order. An absent field stays absent. */
  private putPartition(doc: Stored): void {
    for (const [name, value] of this.partitionEntries) if (value !== undefined) put(doc, name, value);
  }

  /** The filter of the items (not the tombstones) of the partition. */
  private liveFilter(extra?: Document): Filter<Stored> {
    return { ...this.partitionFilter(), [TOMB]: { $ne: true }, ...extra } as Filter<Stored>;
  }

  /** The stored `_id` of an id. An id with the separator could name an item of a partition: it is refused. */
  private storedId(id: string): unknown {
    if (typeof id !== "string" || id.includes(SEPARATOR)) throw new Error("An id must be a text without the character U+001F");
    const stored = this.form.storedId(this.partition, id);
    if (stored === undefined || stored === null) throw new TypeError(`storedId gave ${String(stored)} for the id ${JSON.stringify(id)}`);
    return stored;
  }

  /** The id of a stored document: the inverse of its stored `_id`, else `_key`, or undefined when neither tells it. */
  private idOfDoc(doc: Document): string | undefined {
    const id = this.form.idOf(doc["_id"], this.partition);
    if (typeof id === "string") return id;
    const key = doc[KEY];
    return typeof key === "string" ? key : undefined;
  }

  /** The place of a stored document in the order of the entries. A document without `_ord` comes first. */
  private placeOf(doc: Document): number {
    const ord = doc[ORD];
    return typeof ord === "number" ? ord : 0;
  }

  /** The filter of a write of one stored document: its `_id` and the partition. */
  private writeFilter(id: string): Filter<Stored> {
    return { _id: this.storedId(id), ...this.partitionFilter() } as Filter<Stored>;
  }

  /** The stored document of an item, with the number of this write and the number of its place. */
  private encode(id: string, value: T, seq: number, ord: number): Stored {
    const doc: Stored = { _id: this.storedId(id), [KEY]: id, [SEQ]: seq, [ORD]: ord };
    this.putPartition(doc);
    const flat = this.flatOf(id, value);
    if (flat) {
      if (flat.keepsId) doc[KEEP_ID] = true;
      if (flat.kept.length > 0) doc[KEEP_PART] = flat.kept;
      for (const [key, field] of flat.fields) put(doc, key, field);
    } else {
      doc[JSON_FIELD] = JSON.stringify(this.withoutVersion(value));
    }
    return doc;
  }

  /**
   * The fields of the flat document of an item, or undefined when only JSON text keeps it: an item
   * that is not a plain object, an `_id` other than its id, a top-level key of the storage or with
   * `$`, a key `__proto__`, a class instance other than `Date`. It throws a `TypeError` for a flat
   * item that a document cannot keep: a partition field with another value than the partition, or
   * an object that MongoDB gives back as a `DBRef`.
   */
  private flatOf(id: string, value: T): FlatItem | undefined {
    if (!isPlainObject(value)) return undefined;
    if ("_id" in value && value["_id"] !== id) return undefined;
    const flat: FlatItem = { keepsId: "_id" in value, kept: [], fields: [] };
    const problems: string[] = [];
    for (const [key, field] of Object.entries(value)) {
      // The version field is read only: the storage gives it at each read
      if (key === "_id" || key === this.versionField) continue;
      if (key.startsWith("$") || key === "__proto__" || STORAGE_FIELDS.has(key)) return undefined;
      if (this.partitionValues.has(key)) {
        // The partition field restores it on read; another value would put the document in another partition
        if (isDeepStrictEqual(field, this.partitionValues.get(key))) flat.kept.push(key);
        else problems.push(`the field ${key} names the partition and has another value than the partition`);
        continue;
      }
      if (!isNativeValue(field, key, problems)) return undefined;
      flat.fields.push([key, field]);
    }
    if (problems.length > 0) throw new TypeError(`The storage cannot keep the item ${JSON.stringify(id)}: ${problems.join("; ")}`);
    return flat;
  }

  /** The id and the item of a stored document, or undefined when the document does not tell its id. */
  private decode(doc: Document, known?: string): [string, T] | undefined {
    const id = this.idOfDoc(doc) ?? known;
    if (id === undefined) return undefined;
    return [id, this.withVersion(itemOf(doc, id, this.partitionEntries, false), seqVersion(doc)) as T];
  }

  /** The item with its version in the version field. Without the option, and for an item that is not a plain object, it is the item. */
  private withVersion(item: unknown, version: string): unknown {
    if (this.versionField !== undefined && isPlainObject(item)) (item as Record<string, unknown>)[this.versionField] = version;
    return item;
  }

  /** The item without the version field: the form that the storage writes. */
  private withoutVersion(item: unknown): unknown {
    if (this.versionField === undefined || !isPlainObject(item) || !(this.versionField in item)) return item;
    return Object.fromEntries(Object.entries(item).filter(([key]) => key !== this.versionField));
  }

  /** The function that gives the version of the current item of a stored document, or undefined for a storage without versions. */
  private versionReader(doc: Document | undefined): ((item: T) => string | undefined) | undefined {
    return this.versionField === undefined ? this.options.versionOf : () => (doc ? seqVersion(doc) : undefined);
  }

  /** The entries of stored documents, in their order. A document that does not tell its id is left out. */
  private decodeAll(docs: readonly Document[]): Array<[string, T]> {
    const entries: Array<[string, T]> = [];
    for (const doc of docs) {
      const entry = this.decode(doc);
      if (entry) entries.push(entry);
    }
    return entries;
  }

  /**
   * The next `count` numbers of the sequence of the collection. They stay pending in the counter
   * document until `release()`, so the watermark of the readers stays below them.
   */
  private async allocate(db: Db, count: number, start: number): Promise<{ first: number; epoch: string }> {
    const counter = (await db.collection<CounterDoc>(this.countersName).findOneAndUpdate(
      { _id: this.counterId },
      [
        nextNumbers(count, start),
        {
          $set: {
            pending: {
              $concatArrays: [{ $ifNull: ["$pending", []] }, [{ from: { $subtract: ["$seq", count - 1] }, to: "$seq", at: "$$NOW" }]],
            },
          },
        },
      ],
      { upsert: true, returnDocument: "after" }
    )) as unknown as Counter | null;
    if (!counter) throw new Error(`The sequence of ${this.collectionName} is not available`);
    const first = counter.seq - count + 1;
    if (this.sequence === "collection" && counter.sequence === "partition") {
      await this.release(db, first).catch(() => undefined);
      throw sequenceMismatch(this.collectionName, "collection");
    }
    return { first, epoch: counter.epoch };
  }

  /**
   * This method ends the pending numbers of a write, and drops the pending numbers older than the
   * keep time. In the same atomic step, the server tells if the numbers were still in their lease: the
   * time since `at` only grows, so a range in its lease at the end was in its lease for the whole
   * write, and no reader passed its numbers.
   */
  private async release(db: Db, first: number): Promise<boolean> {
    const live = { $gt: ["$$this.at", { $subtract: ["$$NOW", this.writeLeaseMs] }] };
    // An expired range stays for the keep time, so a read that finds a row of a late write sees its range (roadmap O100)
    const keepMs = Math.max(LATE_KEEP_LEASES * this.writeLeaseMs, LATE_KEEP_MIN_MS);
    const kept = { $gt: ["$$this.at", { $subtract: ["$$NOW", keepMs] }] };
    const after = (await db.collection<CounterDoc>(this.countersName).findOneAndUpdate(
      { _id: this.counterId },
      [
        {
          $set: {
            lastRelease: {
              from: first,
              inLease: {
                $anyElementTrue: [
                  { $map: { input: { $filter: { input: { $ifNull: ["$pending", []] }, cond: { $eq: ["$$this.from", first] } } }, in: live } },
                ],
              },
            },
            pending: { $filter: { input: { $ifNull: ["$pending", []] }, cond: { $and: [{ $ne: ["$$this.from", first] }, kept] } } },
          },
        },
      ],
      { returnDocument: "after", projection: { lastRelease: 1 } }
    )) as { lastRelease?: { from?: number; inLease?: boolean } } | null;
    return after?.lastRelease?.from === first && after.lastRelease.inLease === true;
  }

  /** This method moves the documents of a late write from its numbers to new numbers. */
  private async move(collection: Collection<Stored>, first: number, count: number, next: number): Promise<void> {
    const shift = next - first;
    await collection.updateMany({ ...this.partitionFilter(), [SEQ]: { $gte: first, $lte: first + count - 1 } } as Filter<Stored>, [
      {
        $set: {
          // A new item keeps its place at its first number: the place moves with it
          [ORD]: { $cond: [{ $eq: [`$${ORD}`, `$${SEQ}`] }, { $add: [`$${SEQ}`, shift] }, `$${ORD}`] },
          [SEQ]: { $add: [`$${SEQ}`, shift] },
        },
      },
    ]);
  }

  /** The client for the transactions of the writes, or undefined for the watermark. */
  private async transactionClient(db: Db): Promise<MongoClient | undefined> {
    if (this.options.transactions === "never") return undefined;
    const client = this.options.client ? await this.options.client() : this.options.db ? undefined : (await ensureConnection()).getClient();
    return client && (await hasTransactions(db)) ? client : undefined;
  }

  /**
   * This method takes numbers and writes with them. On a replica set, the two are one
   * transaction. Else the numbers stay pending until the write ends, and a late write moves its
   * documents to new numbers. With `own` false (an adoption of a raw write), a watcher of this
   * process does not take the numbers as its own.
   */
  private async withNumbers<R>(
    db: Db,
    collection: Collection<Stored>,
    count: number,
    write: (first: number, session?: ClientSession) => Promise<R>,
    own = true
  ): Promise<R> {
    const noteOwn = own ? noteOwnNumbers : (): void => undefined;
    const start = await this.checkSequence(db);
    const client = await this.transactionClient(db);
    if (client) {
      const session = client.startSession();
      try {
        return await session.withTransaction(async () => {
          const counter = (await db.collection<CounterDoc>(this.countersName).findOneAndUpdate(
            { _id: this.counterId },
            start === 0 ? { $inc: { seq: count }, $setOnInsert: { epoch: randomUUID() } } : [nextNumbers(count, start)],
            { upsert: true, returnDocument: "after", session }
          )) as unknown as Counter | null;
          if (!counter) throw new Error(`The sequence of ${this.collectionName} is not available`);
          // The error aborts the transaction, so the counter keeps its number
          if (this.sequence === "collection" && counter.sequence === "partition") throw sequenceMismatch(this.collectionName, "collection");
          // A watcher of the collection in this process skips the events of these numbers (roadmap CLI-77)
          noteOwn(db, this.collectionName, counter.seq - count + 1, count, this.ownScope);
          return write(counter.seq - count + 1, session);
        });
      } finally {
        await session.endSession();
      }
    }
    return this.withPendingNumbers(db, collection, count, (first) => write(first), noteOwn);
  }

  /**
   * This method takes `count` pending numbers and writes with them: the watermark path of the
   * writes. The numbers stay pending until the write ends. A late write (its numbers left their
   * lease, so a reader can have passed them) moves its documents to new numbers. `noteOwn` notes
   * the numbers for a watcher of this process (roadmap CLI-77).
   */
  private async withPendingNumbers<R>(
    db: Db,
    collection: Collection<Stored>,
    count: number,
    write: (first: number) => Promise<R>,
    noteOwn: (db: Db, collection: string, first: number, count: number, scope?: string) => void
  ): Promise<R> {
    const start = await this.checkSequence(db);
    let { first } = await this.allocate(db, count, start);
    noteOwn(db, this.collectionName, first, count, this.ownScope);
    let result: R;
    try {
      result = await write(first);
    } catch (error) {
      await this.release(db, first).catch(() => undefined);
      throw error;
    }
    for (let moves = 0; !(await this.release(db, first)); moves++) {
      if (moves >= MAX_MOVES) throw new Error(`A write of ${this.collectionName} stayed late after ${MAX_MOVES} moves to new numbers`);
      // Late: a reader can have passed these numbers. The write takes new ones.
      const next = (await this.allocate(db, count, start)).first;
      noteOwn(db, this.collectionName, next, count, this.ownScope);
      await this.move(collection, first, count, next);
      first = next;
    }
    return result;
  }

  /**
   * The watermark of the collection: the highest number below each pending number of a write whose
   * lease has not ended, the epoch, and the floor of the partition. Each number up to it is written,
   * abandoned or late. The pending ranges whose lease ended are the late ranges. One command reads them. Only the first read of a
   * store writes: it makes the counter. With the option `sequence: "partition"`, the first read of each process also marks the counter of the collection.
   */
  private async watermark(db: Db): Promise<Watermark> {
    const start = await this.checkSequence(db);
    const counters = db.collection<CounterDoc>(this.countersName);
    const floorId = this.floorId();
    type Read = { _id: string; seq: number; epoch: string; floor?: number; low: number | null; late?: Array<{ from: number; to: number }>; sequence?: string };
    const live = { $gt: ["$$this.at", { $subtract: ["$$NOW", this.writeLeaseMs] }] };
    const read = (): Promise<Read[]> =>
      counters
        .aggregate<Read>([
          { $match: { _id: { $in: [this.counterId, floorId] } } },
          {
            $project: {
              seq: 1,
              epoch: 1,
              floor: 1,
              sequence: 1,
              low: { $min: { $map: { input: { $filter: { input: { $ifNull: ["$pending", []] }, cond: live } }, in: "$$this.from" } } },
              late: {
                $map: { input: { $filter: { input: { $ifNull: ["$pending", []] }, cond: { $not: [live] } } }, in: { from: "$$this.from", to: "$$this.to" } },
              },
            },
          },
        ])
        .toArray();
    let docs = await read();
    if (!docs.some((doc) => doc._id === this.counterId)) {
      // A duplicate key: another read made the counter at the same time
      await counters.updateOne({ _id: this.counterId }, { $setOnInsert: { seq: start, epoch: randomUUID() } }, { upsert: true }).catch((error: unknown) => {
        if (!isDuplicateKey(error)) throw error;
      });
      docs = await read();
    }
    const mark = docs.find((doc) => doc._id === this.counterId);
    if (!mark) throw new Error(`The sequence of ${this.collectionName} is not available`);
    if (this.sequence === "collection" && mark.sequence === "partition") throw sequenceMismatch(this.collectionName, "collection");
    const seq = typeof mark.low === "number" ? Math.min(mark.seq, mark.low - 1) : mark.seq;
    const floor = docs.find((doc) => doc._id === floorId)?.floor;
    return { seq, epoch: mark.epoch, floor: typeof floor === "number" ? floor : 0, held: seq < mark.seq, late: mark.late ?? [] };
  }

  /**
   * This method checks once for each collection that a store with the option `sequence: "partition"` can use it (roadmap
   * CLI-96). One atomic step marks the counter of the collection, unless that counter has numbers. A store with the default
   * reads the mark in its own steps on that counter, so it needs no check of its own.
   *
   * The result is the number at which the counter of each partition starts: `0`, or the last number of the collection
   * before its move (roadmap CLI-104).
   */
  private checkSequence(db: Db): Promise<number> {
    if (this.sequence === "collection") return Promise.resolve(0);
    const owner = ownerOf(db);
    let checks = SEQUENCE_CHECKS.get(owner);
    if (!checks) SEQUENCE_CHECKS.set(owner, (checks = new Map()));
    const key = `${db.databaseName}\u0000${this.countersName}\u0000${this.collectionName}`;
    let check = checks.get(key);
    if (!check) {
      const mark = async (): Promise<number> => {
        const counter = await db.collection<CounterDoc>(this.countersName).findOneAndUpdate(
          { _id: this.collectionName },
          // A counter with numbers keeps its mark as it is: absent for a collection of the default sequence
          [{ $set: { sequence: { $cond: [{ $gt: [{ $ifNull: ["$seq", 0] }, 0] }, "$sequence", "partition"] } } }],
          { upsert: true, returnDocument: "after" }
        );
        if (counter?.sequence !== "partition") throw sequenceMismatch(this.collectionName, "partition");
        return counter.start ?? 0;
      };
      // Two processes can insert the counter at the same time: the second finds it at its next try
      check = mark().catch((error: unknown) => (isDuplicateKey(error) ? mark() : Promise.reject(error)));
      checks.set(key, check);
      const own = checks;
      check.catch(() => {
        if (own.get(key) === check) own.delete(key);
      });
    }
    return check;
  }

  /**
   * This method moves a live collection to a counter for each partition (roadmap CLI-104). Stop each process that writes
   * to the collection or reads its change log, call this method one time, then start the processes with
   * `sequence: "partition"`. The method needs a store with that option.
   *
   * - The move is one atomic step on the counter of the collection. It changes no item, so its time does not grow with the collection.
   * - The counter of each partition starts at the last number of the collection. Thus a version of an item never comes a second time.
   * - Each partition gets a new epoch at its first read or write. A reader with a version from before the move gets a full
   *   result, so it loses no write.
   * - The method refuses a collection with a write in its lease, and it changes nothing. That write comes from a process
   *   that still writes, or from a process that stopped less than one lease ago.
   * - A process that stayed on the counter of the collection gets a clear error at its next read or write.
   * - The storage cannot see a write that is longer than its lease. That write gets an error, but its documents can be in
   *   the collection, below the versions of the readers. So make sure that each process is stopped.
   */
  async moveToPartitionSequence(): Promise<SequenceMove> {
    if (this.sequence !== "partition") throw new TypeError('moveToPartitionSequence needs a store with the option sequence "partition"');
    const id = this.collectionName;
    const db = await this.database();
    const counters = db.collection<CounterDoc>(this.countersName);
    const live = { $gt: ["$$this.at", { $subtract: ["$$NOW", this.writeLeaseMs] }] };
    const inLease = { $size: { $filter: { input: { $ifNull: ["$pending", []] }, cond: live } } };
    const isMoved = { $eq: ["$sequence", "partition"] };
    const step = async (): Promise<SequenceMove> => {
      const before = await counters.findOneAndUpdate(
        { _id: id },
        [
          { $set: { inLease } },
          {
            $set: {
              start: { $cond: [{ $or: [isMoved, { $gt: ["$inLease", 0] }] }, "$start", { $ifNull: ["$seq", 0] }] },
              sequence: { $cond: [{ $or: [isMoved, { $eq: ["$inLease", 0] }] }, "partition", "$sequence"] },
            },
          },
          { $unset: "inLease" },
        ],
        { upsert: true, returnDocument: "before" }
      );
      if (before?.sequence === "partition") return { moved: false, start: before.start ?? 0 };
      const after = await counters.findOne({ _id: id });
      if (after?.sequence !== "partition") {
        throw new Error(
          `The collection ${id} has a write in its lease, so it did not move. ` +
            `Stop each process that writes to it, wait ${this.writeLeaseMs} ms, and call moveToPartitionSequence() again.`
        );
      }
      return { moved: true, start: after.start ?? 0 };
    };
    // Another process can insert the counter at the same time: the second try finds it
    return step().catch((error: unknown) => (isDuplicateKey(error) ? step() : Promise.reject(error)));
  }

  /** The id of the document of the oldest kept change of the partition. */
  private async floorOf(db: Db): Promise<number> {
    const doc = await db.collection<CounterDoc>(this.countersName).findOne({ _id: this.floorId() });
    return typeof doc?.["floor"] === "number" ? doc["floor"] : 0;
  }

  private floorId(): string {
    return `floor${SEPARATOR}${this.collectionName}${SEPARATOR}${this.partition ?? ""}`;
  }

  /**
   * This method writes the floor document of the partition once for this storage, before its first
   * write (roadmap O66). Then `knownPartitions()` of each process finds the partition, also without
   * a prune, and a gap of `watchStorageChanges()` sends it a reset hint.
   *
   * - The floor `0` is neutral: `getChangesSince` gives a full result only for a version below the
   *   floor, and a version is never below `0`. A missing floor document also reads as `0`. So the
   *   document changes no result of the change log.
   * - `$setOnInsert` writes only a new document: a floor of a prune (`$max`) stays as it is.
   * - A duplicate key (another process inserted the same document first) is a success.
   * - The upsert runs in the queue of the writes, before the task, so never in the transaction of
   *   `withNumbers()`: it adds no write conflict to the transaction of the user, and a transaction
   *   that tries again does not write it again.
   * - A failure does not fail the write of the user. The flag stays false, so the next write tries again.
   */
  private async noteFloor(db: Db): Promise<void> {
    if (this.floorNoted) return;
    try {
      await db.collection<CounterDoc>(this.countersName).updateOne({ _id: this.floorId() }, { $setOnInsert: { floor: 0 } }, { upsert: true });
      this.floorNoted = true;
    } catch (error) {
      if (isDuplicateKey(error)) this.floorNoted = true;
    }
  }

  /** This method drops the oldest tombstones of the partition over the limit, and keeps the floor of the log. */
  private async pruneTombstones(db: Db, items: Collection<Stored>): Promise<void> {
    const count = await items.countDocuments({ ...this.partitionFilter(), [TOMB]: true } as Filter<Stored>);
    const excess = count - this.maxTombstones;
    if (excess <= 0) return;
    const oldest = await items
      .find({ ...this.partitionFilter(), [TOMB]: true } as Filter<Stored>, { projection: { _id: 1, [SEQ]: 1 } })
      .sort({ [SEQ]: 1 })
      .limit(excess)
      .toArray();
    if (oldest.length === 0) return;
    // A watcher of this process reads the delete of a pruned tombstone without the image before the change (roadmap CLI-77)
    notePrunedIds(db, this.collectionName, oldest.map((doc) => doc._id));
    // The floor goes up before the delete: a reader far behind gets a full result, never a delta without the deletes
    const floor = Math.max(...oldest.map((doc) => Number(doc[SEQ])));
    await db.collection<CounterDoc>(this.countersName).updateOne({ _id: this.floorId() }, { $max: { floor } }, { upsert: true });
    await items.deleteMany({ _id: { $in: oldest.map((doc) => doc._id) } } as Filter<Stored>);
  }

  /** The ids of stored documents, in their order. A document that does not tell its id is left out. */
  private idsOf(docs: readonly Document[]): string[] {
    const ids: string[] = [];
    for (const doc of docs) {
      const id = this.idOfDoc(doc);
      if (id !== undefined) ids.push(id);
    }
    return ids;
  }

  /** The items of the partition, in the order of the entries. */
  private async liveDocs(extra?: Document): Promise<Document[]> {
    const { items } = await this.collection();
    return items.find(this.liveFilter(extra)).sort({ [ORD]: 1, _id: 1 }).toArray();
  }

  /** The places (`_ord`) of the items of some ids that the partition has. */
  private async placesOf(collection: Collection<Stored>, ids: readonly string[]): Promise<Map<string, number>> {
    const docs = await collection
      .find(this.liveFilter({ _id: { $in: [...new Set(ids)].map((id) => this.storedId(id)) } }), { projection: { [KEY]: 1, [ORD]: 1 } })
      .toArray();
    const places = new Map<string, number>();
    for (const doc of docs) {
      const id = this.idOfDoc(doc);
      if (id !== undefined) places.set(id, this.placeOf(doc));
    }
    return places;
  }

  // ===========================================================================
  // Reads
  // ===========================================================================

  async get(id: string): Promise<T | undefined> {
    const { items } = await this.collection();
    const doc = await items.findOne(this.liveFilter({ _id: this.storedId(id) }));
    return doc ? this.decode(doc, id)?.[1] : undefined;
  }

  async getAll(): Promise<T[]> {
    return this.decodeAll(await this.liveDocs()).map(([, value]) => value);
  }

  async getEntries(): Promise<Array<[string, T]>> {
    return this.decodeAll(await this.liveDocs());
  }

  async getIds(): Promise<string[]> {
    const { items } = await this.collection();
    const docs = await items.find(this.liveFilter(), { projection: { _id: 1, [KEY]: 1 } }).sort({ [ORD]: 1, _id: 1 }).toArray();
    return this.idsOf(docs);
  }

  async find(predicate: (item: T) => boolean): Promise<T[]> {
    return (await this.getAll()).filter(predicate);
  }

  async query(selector: StorageSelector, options?: StorageQueryOptions, policy?: StorageQueryPolicy): Promise<Array<[string, T]>> {
    const rule = policy ?? this.options.queryPolicy;
    // The reference checks the selector and the options first, without a read of the database
    queryEntries([], selector, options, rule);
    const filter = selectorPrefilter(selector, { storedId: (id) => this.storedId(id), storageFields: this.reserved });
    const docs = await this.liveDocs(filter ? { $or: [{ [JSON_FIELD]: { $exists: true } }, filter] } : undefined);
    return queryEntries(this.decodeAll(docs), selector, options, rule) as Array<[string, T]>;
  }

  async has(id: string): Promise<boolean> {
    const { items } = await this.collection();
    return (await items.countDocuments(this.liveFilter({ _id: this.storedId(id) }), { limit: 1 })) > 0;
  }

  async size(): Promise<number> {
    const { items } = await this.collection();
    // A document with `_key` tells its id. A document from outside the storage counts only when `idOf` names it, as in getAll
    const [all, outside] = await Promise.all([
      items.countDocuments(this.liveFilter()),
      items.find(this.liveFilter({ [KEY]: { $exists: false } }), { projection: { _id: 1 } }).toArray(),
    ]);
    return all - (outside.length - this.idsOf(outside).length);
  }

  async getBatch(ids: string[]): Promise<Map<string, T>> {
    const result = new Map<string, T>();
    if (ids.length === 0) {
      this.checkOpen();
      return result;
    }
    const { items } = await this.collection();
    const docs = await items.find(this.liveFilter({ _id: { $in: ids.map((id) => this.storedId(id)) } })).toArray();
    const byId = new Map(this.decodeAll(docs));
    // The order of the ids of the call
    for (const id of ids) if (byId.has(id)) result.set(id, byId.get(id)!);
    return result;
  }

  /**
   * This method runs a read-only aggregation pipeline on the items of the partition. The filter of
   * the partition goes on each read of the pipeline, also in its sub-pipelines (`scopePipeline`),
   * and the tombstones stay out. `$out`, `$merge`, the stages of the server and the JavaScript
   * operators are refused. The pipeline reads the stored documents: an item stored flat has the
   * fields of the storage beside its fields, and an item stored as JSON has only `_json`.
   */
  async aggregate(pipeline: readonly Document[], limits: PipelineLimits = {}): Promise<{ docs: Document[]; truncated: boolean }> {
    const maxResults = limits.maxResults ?? DEFAULT_PIPELINE_LIMITS.maxResults;
    const maxTimeMS = Math.round(toMs(limits.maxTime ?? DEFAULT_PIPELINE_LIMITS.maxTime, "maxTime"));
    if (!Number.isSafeInteger(maxResults) || maxResults < 1) throw new Error("maxResults must be a whole number of 1 or more");
    if (!Number.isSafeInteger(maxTimeMS) || maxTimeMS < 1) throw new Error("maxTime must be 1 ms or more");
    // The pipeline reads only this collection: another collection needs its own right
    const scopedPipeline = scopePipeline(pipeline, { match: { ...this.partitionFilter(), [TOMB]: { $ne: true } }, collections: [this.collectionName] });
    const bounded = boundPipeline(scopedPipeline, maxResults);
    const { items } = await this.collection();
    const results = await items.aggregate(bounded.pipeline, { maxTimeMS }).toArray();
    return cutResults(results, maxResults, bounded.limited);
  }

  /**
   * The version of an item: the sequence number of its last write, or undefined for a missing id.
   * An item without a write through the storage (no `_seq`) has the version `0`. It is the version
   * of `versionOfStored()` of the stored document (roadmap CLI-77): the two share one rule.
   */
  async versionOf(id: string): Promise<string | undefined> {
    const { items } = await this.collection();
    const doc = await items.findOne(this.liveFilter({ _id: this.storedId(id) }), { projection: { [SEQ]: 1 } });
    // The filter finds the document by the stored `_id` of the id in the partition: it is the item
    return doc ? seqVersion(doc) : undefined;
  }

  /**
   * This method gives a full result. An event with values can land between the first mark and the
   * list, so the first mark is not a version that this list can have. The method takes a second mark
   * after the list and reads the rows between the two marks. The second mark is the version.
   *
   * That read stops at the second mark. A row past the mark keeps the value of the list, and its later
   * value comes after this result, in order. So the value of an id does not go back at a subscriber.
   * The cost is one more aggregate for each full result, and two more finds when the mark moved.
   * A late write can land in the rows of the second read. Then `settle` takes marks again (roadmap O100).
   */
  private async fullResult(db: Db, items: Collection<Stored>, first: Watermark): Promise<StorageChanges<T>> {
    const result = (mark: Watermark, docs: readonly Document[], alone = false): StorageChanges<T> => ({
      version: this.versionText(mark, alone),
      full: true,
      changed: this.decodeAll(docs),
      deleted: [],
      ...(mark.held ? { held: true } : {}),
    });
    let mark = first;
    for (let tries = 1; ; tries += 1) {
      const listed = await items.find(this.liveFilter()).sort({ [ORD]: 1, _id: 1 }).toArray();
      const after = await this.watermark(db);
      if (after.epoch === mark.epoch) {
        if (after.seq <= mark.seq) return result(mark, listed);
        const docs = await items.find({ ...this.partitionFilter(), [SEQ]: { $gt: mark.seq, $lte: after.seq } } as Filter<Stored>).toArray();
        const settled = await this.settle(db, items, docs, after);
        // A prune raises the floor before its delete, so a query that missed a tombstone sees the new floor here (roadmap CLI-93)
        if (settled && mark.seq >= (await this.floorOf(db))) {
          return result(settled.mark, this.withLaterDocs(listed, [...docs, ...settled.later]), settled.alone);
        }
      }
      // The log does not tell the changes since this mark. Each later read from this version, an event too, gets a full result
      if (tries === MOST_FULL_TRIES) return result(mark, listed);
      mark = after;
    }
  }

  /** The listed documents with later documents over them, in the order of the entries. A tombstone removes its document. */
  private withLaterDocs(listed: readonly Document[], later: readonly Document[]): Document[] {
    // The key knows the type of the `_id`: before, `String()` gave each object `_id` one key
    const keyOf = (doc: Document): string => storedIdKey(doc["_id"]);
    const docs = new Map(listed.map((doc) => [keyOf(doc), doc]));
    for (const doc of later) {
      if (doc[TOMB] === true) docs.delete(keyOf(doc));
      else docs.set(keyOf(doc), doc);
    }
    return [...docs]
      .sort(([keyA, a], [keyB, b]) => this.placeOf(a) - this.placeOf(b) || idOrder(a["_id"], b["_id"], keyA, keyB))
      .map(([, doc]) => doc);
  }

  async getChangesSince(since?: string): Promise<StorageChanges<T>> {
    const { db, items } = await this.collection();
    return withReadPermit(db, async () => {
      const counter = await this.watermark(db);
      const version = `${counter.epoch}.${counter.seq}`;
      const held = counter.held ? { held: true } : {};
      const full = (): Promise<StorageChanges<T>> => this.fullResult(db, items, counter);
      // A version that no event has ends with a third part (roadmap O100)
      const match = since === undefined ? null : /^([^.]+)\.(\d+)(?:\.[^.]+)?$/.exec(since);
      if (!match || match[1] !== counter.epoch) return full();
      const from = Number(match[2]);
      if (from < counter.floor || from > counter.seq) return full();
      // No number is above this version: the read needs no query of the items
      if (from === counter.seq) return { version, full: false, changed: [], deleted: [], ...held };
      // A number above the watermark can belong to a write that is not visible yet: the next read gives it
      const docs = await items
        .find({ ...this.partitionFilter(), [SEQ]: { $gt: from, $lte: counter.seq } } as Filter<Stored>)
        .sort({ [SEQ]: 1 })
        .toArray();
      const settled = await this.settle(db, items, docs, counter);
      if (!settled) return full();
      // A prune raises the floor before its delete, so a query that missed a tombstone sees the new floor here (roadmap CLI-93)
      if (from < (await this.floorOf(db))) return full();
      const changed: Array<[string, T]> = [];
      const deleted: string[] = [];
      for (const doc of this.withLaterRows(docs, settled.later)) {
        const id = this.idOfDoc(doc);
        if (id === undefined) continue;
        if (doc[TOMB] === true) deleted.push(id);
        else changed.push(this.decode(doc, id)!);
      }
      const { mark, alone } = settled;
      return { version: this.versionText(mark, alone), full: false, changed, deleted, ...(mark.held ? { held: true } : {}) };
    });
  }

  /**
   * This method protects a read from late writes (roadmap O100). A late write can land in the rows of a
   * read after the mark of the read. An event since that mark, with a find before the landing, then has
   * an older value of the row.
   *
   * When a found row is in a late range of its mark, the method takes a new mark. When that mark moved,
   * the method finds the rows up to it and examines them in the same way. A row that landed late came
   * from a find before the mark of the version, so an event since that version has the row or a later
   * value. Other rows landed before the mark of their find, and that order gives the same result.
   * `undefined` tells that the epoch changed.
   */
  private async settle(db: Db, items: Collection<Stored>, found: readonly Document[], first: Watermark): Promise<Settled | undefined> {
    let mark = first;
    const later: Document[] = [];
    for (let docs = found, marks = 0; this.hasLateRows(docs, mark); marks += 1) {
      // The marks did not stop: a version that no event has keeps the subscribers from the events of earlier marks
      if (marks === MOST_SETTLES) return { mark, later, alone: true };
      const next = await this.watermark(db);
      if (next.epoch !== mark.epoch) return undefined;
      if (next.seq <= mark.seq) break;
      docs = await items
        .find({ ...this.partitionFilter(), [SEQ]: { $gt: mark.seq, $lte: next.seq } } as Filter<Stored>)
        .sort({ [SEQ]: 1 })
        .toArray();
      later.push(...docs);
      mark = next;
    }
    return { mark, later, alone: false };
  }

  /** True when a row of `docs` has a number in a late range of `mark`. */
  private hasLateRows(docs: readonly Document[], mark: Watermark): boolean {
    if (mark.late.length === 0) return false;
    return docs.some((doc) => {
      const seq = doc[SEQ] as number;
      return mark.late.some((range) => seq >= range.from && seq <= range.to);
    });
  }

  /** The rows of a delta with the rows of later finds over them, by id, in the order of their numbers. A tombstone stays. */
  private withLaterRows(docs: readonly Document[], later: readonly Document[]): readonly Document[] {
    if (later.length === 0) return docs;
    const rows = new Map<string, Document>();
    for (const doc of [...docs, ...later]) rows.set(storedIdKey(doc["_id"]), doc);
    return [...rows.values()].sort((a, b) => (a[SEQ] as number) - (b[SEQ] as number));
  }

  /** The text of the version of a mark. A version that no event has gets a third part. */
  private versionText(mark: Watermark, alone: boolean): string {
    return alone ? `${mark.epoch}.${mark.seq}.${randomUUID()}` : `${mark.epoch}.${mark.seq}`;
  }

  // ===========================================================================
  // Writes
  // ===========================================================================

  private async write<R>(task: (db: Db, items: Collection<Stored>) => Promise<R>): Promise<R> {
    const { db, items } = await this.collection();
    const run = async (): Promise<R> => {
      // The floor document of the partition, outside each transaction of the task (roadmap O66)
      await this.noteFloor(db);
      return task(db, items);
    };
    // The permit comes after the turn in the queue, so a write that waits for an earlier write of its counter holds no permit
    if (this.writesInFlight === Infinity) return enqueueWrite(db, this.counterId, run);
    const permits = writePermitsOf(db, this.writesInFlight);
    return enqueueWrite(db, this.counterId, () => permits.run(run));
  }

  async set(id: string, value: T, options?: StorageItemWriteOptions): Promise<void> {
    await this.setBatch([[id, value]], options?.expectedVersion === undefined ? undefined : { expectedVersions: [[id, options.expectedVersion]] });
  }

  /**
   * This method writes several items. With `expectedVersions`, a conflict of one id rejects with
   * `VersionConflictError` (roadmap CLI-16): the class comment tells when a batch is all or nothing.
   */
  async setBatch(items: Array<[string, T]>, options?: StorageBatchWriteOptions): Promise<void> {
    const expected = this.preconditions(options?.expectedVersions ?? []);
    if (items.length === 0) {
      this.checkOpen();
      return;
    }
    // The ids and the encoding are checked before a number of the sequence goes
    for (const [id, value] of items) {
      this.storedId(id);
      this.flatOf(id, value);
      JSON.stringify(value);
    }
    await this.write(async (db, collection) => {
      const ids = items.map(([id]) => id);
      const places = await this.placesOf(collection, ids);
      await this.withNumbers(db, collection, items.length, async (first, session) => {
        const guards = await this.checkVersions(collection, expected, session);
        const operationsAt = (known: ReadonlyMap<string, number>): AnyBulkWriteOperation<Stored>[] => {
          const placed = new Map(known);
          return items.map(([id, value], index) => {
            const seq = first + index;
            // A new id takes its place at its first write; a later write of the batch keeps it
            if (!placed.has(id)) placed.set(id, seq);
            // The guard of an id with a precondition: the write fails when another writer came first
            const guard = guards.get(id);
            guards.delete(id);
            return { replaceOne: { filter: { ...this.writeFilter(id), ...guard }, replacement: this.encode(id, value, seq, placed.get(id)!), upsert: true } };
          });
        };
        // The race of a new id: another process made it after the query of this upsert, so a new try from the
        // stopped write is a rewrite, with the same number. These numbers stay pending, so no reader passes them.
        // A real duplicate stops one write two times, and it reaches the caller. So a batch has at most one try more than it has writes.
        let known = places;
        for (let from = 0, tries = 0; ; tries++) {
          try {
            await collection.bulkWrite(operationsAt(known).slice(from), { ordered: true, ...(session ? { session } : {}) });
            return;
          } catch (error) {
            if (session || !isDuplicateKey(error)) throw error;
            if (expected.length > 0) throw await this.lateConflict(collection, expected);
            const at = duplicateIndex(error);
            if (at === undefined || (tries > 0 && at === 0)) throw error;
            from += at;
            known = await this.placesOf(collection, ids);
          }
        }
      });
    });
  }

  /**
   * This method merges fields into an item in one step: two patches at the same time keep each field,
   * also from two processes.
   *
   * - On a replica set, it reads the item in the transaction of the write, after the counter. A second
   *   writer of the counter waits for the commit, so no write comes between the read and the write.
   * - On a single server, the write has the `_seq` of the read in its filter. When another write came
   *   first, the method reads the item again and merges the fields into the newer item.
   * - When another process deletes the item before the write, the answer is `undefined`: the patch does
   *   not bring the item back.
   */
  async patch(id: string, fields: StoragePatch, _options?: StorageWriteOptions): Promise<T | undefined> {
    return this.write(async (db, collection) => {
      const read = (session?: ClientSession): Promise<Document | null> =>
        collection.findOne(this.liveFilter({ _id: this.storedId(id) }), session ? { session } : {});
      const merged = (doc: Document): T => applyPatch(this.decode(doc, id)![1], fields) as T;
      const before = await read();
      if (!before) return undefined;
      // The encoding is checked before a number of the sequence goes
      this.flatOf(id, merged(before));
      // This error ends the write of an item that went. It gives the number back, and it stays in this method
      const gone = new Error(`The item ${id} of ${this.collectionName} went before its patch`);
      try {
        return await this.withNumbers(db, collection, 1, async (first, session) => {
          for (let doc = session ? await read(session) : before; doc; doc = await read(session)) {
            const next = merged(doc);
            const { matchedCount } = await collection.replaceOne(
              { ...this.writeFilter(id), ...seqGuard(doc) } as Filter<Stored>,
              this.encode(id, next, first, this.placeOf(doc)),
              session ? { session } : {}
            );
            if (matchedCount > 0) return this.withVersion(next, String(first)) as T;
          }
          throw gone;
        });
      } catch (error) {
        if (error === gone) return undefined;
        throw error;
      }
    });
  }

  /**
   * This method deletes an item. With `expectedVersion`, a conflict rejects with
   * `VersionConflictError` and deletes nothing (roadmap CLI-16).
   */
  async delete(id: string, options?: StorageItemWriteOptions): Promise<boolean> {
    if (options?.expectedVersion === undefined) return (await this.deleteBatch([id], options)) > 0;
    const expected = this.preconditions([[id, options.expectedVersion]]);
    return this.write(async (db, collection) => {
      const live = await collection.findOne(this.liveFilter({ _id: this.storedId(id) }), { projection: { _id: 1 } });
      if (!live) {
        // No item to delete: the precondition holds only for the expected version null
        await this.checkVersions(collection, expected);
        return false;
      }
      await this.tombstone(db, collection, [id], expected);
      return true;
    });
  }

  async deleteBatch(ids: string[], _options?: StorageWriteOptions): Promise<number> {
    if (ids.length === 0) {
      this.checkOpen();
      return 0;
    }
    return this.write(async (db, collection) => {
      const unique = [...new Set(ids)];
      const live = await collection
        .find(this.liveFilter({ _id: { $in: unique.map((id) => this.storedId(id)) } }), { projection: { _id: 1, [KEY]: 1 } })
        .toArray();
      if (live.length === 0) return 0;
      const liveIds = new Set(this.idsOf(live));
      const deleted = unique.filter((id) => liveIds.has(id));
      await this.tombstone(db, collection, deleted);
      return deleted.length;
    });
  }

  async clear(_options?: StorageWriteOptions): Promise<void> {
    await this.write(async (db, collection) => {
      const live = await collection.find(this.liveFilter(), { projection: { _id: 1, [KEY]: 1 } }).sort({ [ORD]: 1, _id: 1 }).toArray();
      const ids = this.idsOf(live);
      if (ids.length === 0) return;
      await this.tombstone(db, collection, ids);
    });
  }

  /**
   * This method does sets, deletes and clears of this collection in a transaction of the caller. Thus one transaction can
   * write the items of many collections, all or none.
   *
   * - The session must be in a transaction, on a replica set or a sharded cluster. Else the method throws a `TypeError`.
   * - The method does not wait for the write queue of the collection. The counter of the sequence is in the transaction,
   *   so a second writer of the counter waits for the commit, and the numbers become visible in their order.
   * - Each write that changes an item takes one number. A delete of an id with no item and a clear of an empty
   *   collection take no number.
   * - `expectedVersions` holds the expected version of each id before the writes. A conflict throws
   *   `VersionConflictError`, and the caller aborts the transaction.
   * - The function of `session.withTransaction` can start again after a transient error. The method reads the items in
   *   the session, so a second start gives the same result.
   * - The prune of the tombstones waits for the next delete outside a transaction.
   *
   * @returns For each write, `true` when it changed the collection.
   */
  async writeInTransaction(
    session: ClientSession,
    writes: readonly StorageTransactionWrite<T>[],
    options: { readonly expectedVersions?: ReadonlyArray<readonly [string, string | null]> | undefined } = {}
  ): Promise<boolean[]> {
    const expected = this.preconditions(options.expectedVersions ?? []);
    if (!session.inTransaction()) throw new TypeError("writeInTransaction needs a session in a transaction");
    for (const write of writes) {
      if (write.type === "clear") continue;
      this.storedId(write.id);
      if (write.type === "set") {
        this.flatOf(write.id, write.value);
        JSON.stringify(write.value);
      }
    }
    const { db, items } = await this.collection();
    // The floor document of the partition, outside the transaction (roadmap O66)
    await this.noteFloor(db);
    if (!(await hasTransactions(db))) throw new TypeError(`writeInTransaction needs a replica set or a sharded cluster, and the database of ${this.collectionName} has no transactions`);
    const start = await this.checkSequence(db);
    const guards = await this.checkVersions(items, expected, session);
    if (guards.size > 0) throw new Error("The test of the versions in a transaction gave guards");
    const clears = writes.some((write) => write.type === "clear");
    const ids = [...new Set(writes.flatMap((write) => (write.type === "clear" ? [] : [write.id])))];
    const found = await items
      .find(this.liveFilter(clears ? undefined : { _id: { $in: ids.map((id) => this.storedId(id)) } }), { projection: { _id: 1, [KEY]: 1, [ORD]: 1 }, session })
      .sort({ [ORD]: 1, _id: 1 })
      .toArray();
    const places = new Map<string, number>();
    for (const doc of found) {
      const id = this.idOfDoc(doc);
      if (id !== undefined) places.set(id, this.placeOf(doc));
    }
    // The writes that change an item, in their order. A live id keeps its place, and a new id takes its first number.
    const live = new Set(places.keys());
    const steps: Array<{ readonly type: "set"; readonly id: string; readonly value: T } | { readonly type: "delete"; readonly id: string }> = [];
    const done = writes.map((write): boolean => {
      if (write.type === "set") {
        steps.push(write);
        live.add(write.id);
        return true;
      }
      const gone = write.type === "clear" ? [...live] : live.has(write.id) ? [write.id] : [];
      for (const id of gone) {
        steps.push({ type: "delete", id });
        live.delete(id);
      }
      return gone.length > 0;
    });
    if (steps.length === 0) return done;
    const counter = (await db.collection<CounterDoc>(this.countersName).findOneAndUpdate(
      { _id: this.counterId },
      start === 0 ? { $inc: { seq: steps.length }, $setOnInsert: { epoch: randomUUID() } } : [nextNumbers(steps.length, start)],
      { upsert: true, returnDocument: "after", session }
    )) as unknown as Counter | null;
    if (!counter) throw new Error(`The sequence of ${this.collectionName} is not available`);
    if (this.sequence === "collection" && counter.sequence === "partition") throw sequenceMismatch(this.collectionName, "collection");
    const first = counter.seq - steps.length + 1;
    noteOwnNumbers(db, this.collectionName, first, steps.length, this.ownScope);
    const operations = steps.map((step, index): AnyBulkWriteOperation<Stored> => {
      const seq = first + index;
      if (step.type === "delete") {
        places.delete(step.id);
        return { replaceOne: { filter: this.writeFilter(step.id), replacement: this.tombstoneOf(step.id, seq) } };
      }
      if (!places.has(step.id)) places.set(step.id, seq);
      return { replaceOne: { filter: this.writeFilter(step.id), replacement: this.encode(step.id, step.value, seq, places.get(step.id)!), upsert: true } };
    });
    await items.bulkWrite(operations, { ordered: true, session });
    return done;
  }

  /** The tombstone of an id: the document of a deleted item, with the number of the delete. */
  private tombstoneOf(id: string, seq: number): Stored {
    const tomb: Stored = { _id: this.storedId(id), [KEY]: id, [SEQ]: seq, [TOMB]: true };
    this.putPartition(tomb);
    return tomb;
  }

  /**
   * This method replaces the items of the ids with tombstones, with new numbers, in the queue of the
   * collection. With preconditions, it tests them first (roadmap CLI-16).
   */
  private async tombstone(db: Db, collection: Collection<Stored>, ids: string[], expected: ReadonlyArray<readonly [string, string | null]> = []): Promise<void> {
    await this.withNumbers(db, collection, ids.length, async (first, session) => {
      const guards = await this.checkVersions(collection, expected, session);
      const operations: AnyBulkWriteOperation<Stored>[] = ids.map((id, index) => ({
        replaceOne: { filter: { ...this.writeFilter(id), ...guards.get(id) }, replacement: this.tombstoneOf(id, first + index) },
      }));
      const result = await collection.bulkWrite(operations, { ordered: true, ...(session ? { session } : {}) });
      // A guard that found no document: another writer came between the test and the write
      if (expected.length > 0 && !session && result.matchedCount < operations.length) throw await this.lateConflict(collection, expected);
    });
    await this.pruneTombstones(db, collection);
  }

  // ===========================================================================
  // The raw writes (roadmap CLI-77)
  // ===========================================================================

  /**
   * This method adopts a raw write: one conditional write through the path of each write gives the
   * document a new `_seq` (see `RawStorageWrite`). It is for `watchStorageChanges()`, and it is no
   * general setter of `_seq`.
   */
  private async adoptRaw(raw: RawStorageWrite): Promise<RawAdoption> {
    const [result] = await this.adoptRawAll([raw]);
    if (result === undefined || typeof result !== "string") throw (result as { error: unknown } | undefined)?.error;
    return result;
  }

  /**
   * This method adopts several raw writes. The writes of each partition take one block of numbers
   * through the path of each write. A number of a write that does not win stays unused.
   */
  private async adoptRawAll(raws: readonly RawStorageWrite[]): Promise<RawAdoptionResult[]> {
    const results: RawAdoptionResult[] = raws.map(() => "unknown");
    const groups = new Map<MongoDocumentStorage<T>, Array<{ index: number; raw: RawStorageWrite; id: string }>>();
    raws.forEach((raw, index) => {
      const target = this.adoptionTarget(raw);
      if (!target) return;
      let group = groups.get(target.storage);
      if (!group) groups.set(target.storage, (group = []));
      group.push({ index, raw, id: target.id });
    });
    for (const [storage, group] of groups) {
      try {
        const done = await storage.adoptGroup(group);
        group.forEach((entry, position) => (results[entry.index] = done[position] ?? "lost"));
      } catch (error) {
        for (const entry of group) results[entry.index] = { error };
      }
    }
    return results;
  }

  /** The adoption of raw writes of this partition, with one block of numbers. */
  private async adoptGroup(group: ReadonlyArray<{ raw: RawStorageWrite; id: string }>): Promise<RawAdoption[]> {
    return this.write(async (db, collection) => {
      const results = await this.withNumbers(
        db,
        collection,
        group.length,
        async (first, session): Promise<RawAdoption[]> => {
          const out: RawAdoption[] = [];
          for (const [position, { raw, id }] of group.entries()) {
            const seq = first + position;
            out.push(raw.after === undefined ? await this.adoptDelete(collection, raw, id, seq, session) : await this.adoptWrite(collection, raw, raw.after, id, seq, session));
          }
          return out;
        },
        false
      );
      if (results.some((result, position) => result === "adopted" && group[position]!.raw.after === undefined)) await this.pruneTombstones(db, collection);
      return results;
    });
  }

  /** A raw hard delete: a tombstone with the id and the partition of the image before the change. */
  private async adoptDelete(collection: Collection<Stored>, raw: RawStorageWrite, id: string, seq: number, session: ClientSession | undefined): Promise<RawAdoption> {
    // In a transaction, a duplicate key would end the transaction: the read comes first
    if (session && (await collection.findOne({ _id: raw.storedId } as Filter<Stored>, { projection: { _id: 1 }, session }))) return "lost";
    const tomb: Stored = { _id: raw.storedId, [KEY]: id, [SEQ]: seq, [TOMB]: true };
    this.putPartition(tomb);
    try {
      await collection.insertOne(tomb, session ? { session } : {});
      return "adopted";
    } catch (error) {
      // A raw insert of the same _id came after the delete: that insert is the newer state
      if (isDuplicateKey(error)) return "lost";
      throw error;
    }
  }

  /** A raw insert, replace or update: one conditional write on the exact state of the event. */
  private async adoptWrite(collection: Collection<Stored>, raw: RawStorageWrite, after: Document, id: string, seq: number, session: ClientSession | undefined): Promise<RawAdoption> {
    const fields = this.restoredFields(raw, after, id);
    // The exact state of the event: the same `_seq` (or none), and no field that the adoption sets
    const filter: Document = { _id: raw.storedId, [SEQ]: raw.seq ?? { $exists: false } };
    for (const name of Object.keys(fields)) filter[name] = { $exists: false };
    const result = await collection.updateOne(filter as Filter<Stored>, { $set: { ...fields, [SEQ]: seq } }, session ? { session } : {});
    return result.matchedCount === 1 ? "adopted" : "lost";
  }

  /** One page of the documents without `_seq`, in the order of `_id` (the sweep of `watchStorageChanges()`). */
  private async rawDocuments(after: { readonly id: unknown } | undefined, limit: number): Promise<Document[]> {
    const db = await this.database();
    // The scan walks the index of _id from the last _id: `min` bounds the scan, in the order of the
    // BSON types. `min` includes that _id, so the page skips it. No index can find the documents
    // without a field (a partial index cannot express $exists: false): the scan reads each document.
    let cursor = db.collection(this.collectionName).find({ [SEQ]: { $exists: false } }).hint({ _id: 1 });
    if (after) cursor = cursor.min({ _id: after.id });
    const docs = await cursor.limit(after ? limit + 1 : limit).toArray();
    if (after && docs.length > 0 && sameBson(docs[0]!["_id"], after.id)) docs.shift();
    return docs.slice(0, limit);
  }

  /** The stored documents of these stored `_id`s, for the adoptions that `watchStorageChanges()` does again. */
  private async storedDocuments(ids: readonly unknown[]): Promise<Document[]> {
    const db = await this.database();
    const filter: Document = { _id: { $in: [...ids] } };
    return db.collection(this.collectionName).find(filter).toArray();
  }

  /**
   * The storage of the partition of a raw write and the id of its document, or undefined when
   * neither the documents of the event nor the stored `_id` tell them. The partition comes from
   * `form.partitionOf()` of the image before the change, else of the document after the write,
   * else of the stored `_id` (the order of `storageChangeOf()`). The document must not have a
   * partition field with another value.
   */
  private adoptionTarget(raw: RawStorageWrite): { storage: MongoDocumentStorage<T>; id: string } | undefined {
    const doc = raw.after ?? raw.before;
    if (!doc) return undefined;
    const places = new Set<string | undefined>();
    for (const source of [raw.before, raw.after, { _id: raw.storedId }]) if (isPlainObject(source)) places.add(this.form.partitionOf(source));
    for (const place of places) {
      if (place !== this.partition && (this.partition !== undefined || place === undefined)) continue;
      let storage: MongoDocumentStorage<T>;
      try {
        storage = place === this.partition ? this : this.forPartition(place as string);
      } catch {
        continue;
      }
      if (!storage.holds(doc)) continue;
      const fromId = this.form.idOf(raw.storedId, place);
      const key = raw.after?.[KEY] ?? raw.before?.[KEY];
      const id = typeof fromId === "string" ? fromId : typeof key === "string" ? key : undefined;
      if (id === undefined || id.includes(SEPARATOR)) continue;
      return { storage, id };
    }
    return undefined;
  }

  /** True when each partition field of a document has the value of this partition, or is absent (a raw replace can drop it). */
  private holds(doc: Document): boolean {
    for (const [name, value] of this.partitionEntries) {
      if (!(name in doc)) continue;
      if (value === undefined || !isDeepStrictEqual(doc[name], value)) return false;
    }
    return true;
  }

  /**
   * The storage fields and the partition fields that a raw write took from the document, for the
   * adoption to set again. No field of the item is in it.
   *
   * - The partition fields of this partition that the document does not have.
   * - `_key` (with `_kid`) of the image before the change. Without the image, `_key` only when
   *   `form.idOf()` does not tell the id, with `_kid`: the item keeps its `_id`, as a document from
   *   outside the storage.
   * - `_ord` of the image before the change, else `0`, the place of a document without `_ord`
   *   (the rule of the old documents).
   * - The names of `_kpf` of the image before the change that the document has with the value of
   *   the partition.
   */
  private restoredFields(raw: RawStorageWrite, after: Document, id: string): Document {
    const before = raw.before;
    const fields: Document = {};
    for (const [name, value] of this.partitionEntries) if (value !== undefined && !(name in after)) fields[name] = value;
    if (after[KEY] === undefined) {
      if (typeof before?.[KEY] === "string") {
        fields[KEY] = before[KEY];
        if (before[KEEP_ID] === true && after[KEEP_ID] === undefined) fields[KEEP_ID] = true;
      } else if (this.form.idOf(raw.storedId, this.partition) !== id) {
        fields[KEY] = id;
        if (after[KEEP_ID] === undefined) fields[KEEP_ID] = true;
      }
    }
    if (after[ORD] === undefined) fields[ORD] = typeof before?.[ORD] === "number" ? before[ORD] : 0;
    const kept = before?.[KEEP_PART];
    if (after[KEEP_PART] === undefined && Array.isArray(kept)) {
      const names = kept.filter((name): name is string => typeof name === "string" && this.partitionValues.has(name) && isDeepStrictEqual(after[name], this.partitionValues.get(name)));
      if (names.length > 0) fields[KEEP_PART] = names;
    }
    return fields;
  }

  /** The partitions that the storage knows: the floor documents of the counters (of the first writes and of the prunes), and the storages of `forPartition()`. */
  private async knownPartitions(): Promise<Array<string | undefined>> {
    const db = await this.database();
    const prefix = `floor${SEPARATOR}${this.collectionName}${SEPARATOR}`;
    const floors = await db
      .collection<CounterDoc>(this.countersName)
      .find({ _id: { $regex: `^${escapeRegex(prefix)}` } } as Filter<CounterDoc>, { projection: { _id: 1 } })
      .limit(MAX_KNOWN_PARTITIONS)
      .toArray();
    const found = new Set<string | undefined>(this.partitions.keys());
    for (const floor of floors) {
      const rest = String(floor._id).slice(prefix.length);
      found.add(rest === "" ? undefined : rest);
    }
    return [...found];
  }

  /**
   * The preconditions of a write (roadmap CLI-16), after a check of their ids. A storage without
   * `versionOf` and without `versionField` throws a `TypeError` before the write starts.
   */
  private preconditions(expected: ReadonlyArray<readonly [string, string | null]>): ReadonlyArray<readonly [string, string | null]> {
    if (expected.length === 0) return expected;
    if (!this.options.versionOf && this.versionField === undefined) throw preconditionNotSupported(`The MongoDocumentStorage of the collection ${this.collectionName}`);
    for (const [id] of expected) this.storedId(id);
    return expected;
  }

  /** The current state of each id of the preconditions: the item, or no item for a tombstone or a missing document. */
  private async currentDocs(collection: Collection<Stored>, ids: readonly string[], session?: ClientSession): Promise<Map<string, Document>> {
    const docs = await collection
      .find({ ...this.partitionFilter(), _id: { $in: [...new Set(ids)].map((id) => this.storedId(id)) } } as Filter<Stored>, session ? { session } : {})
      .toArray();
    const byId = new Map<string, Document>();
    for (const doc of docs) {
      const id = this.idOfDoc(doc);
      if (id !== undefined) byId.set(id, doc);
    }
    return byId;
  }

  /** The current item of a stored document: no item for a tombstone or a missing document. */
  private currentOf(doc: Document | undefined): CurrentItem<T> {
    const entry = doc && doc[TOMB] !== true ? this.decode(doc) : undefined;
    return entry ? { found: true, value: entry[1] } : { found: false };
  }

  /**
   * This method tests the expected versions (roadmap CLI-16). A conflict throws
   * `VersionConflictError`. It gives the guard of each id for a write without a transaction: the
   * `_seq` that the test read, or no document. In a transaction, the guards are empty.
   */
  private async checkVersions(collection: Collection<Stored>, expected: ReadonlyArray<readonly [string, string | null]>, session?: ClientSession): Promise<Map<string, Document>> {
    const guards = new Map<string, Document>();
    if (expected.length === 0) return guards;
    const docs = await this.currentDocs(collection, expected.map(([id]) => id), session);
    const conflicts: VersionConflict[] = [];
    for (const [id, version] of expected) {
      const doc = docs.get(id);
      const conflict = versionConflict(id, version, this.currentOf(doc), this.versionReader(doc)!);
      if (conflict) conflicts.push(conflict);
    }
    if (conflicts.length > 0) throw new VersionConflictError(conflicts);
    if (session) return guards;
    for (const [id] of expected) guards.set(id, seqGuard(docs.get(id)));
    return guards;
  }

  /**
   * The error of a guard that failed: another writer changed an id between the test and the write.
   * It has the current item of each id of the preconditions.
   */
  private async lateConflict(collection: Collection<Stored>, expected: ReadonlyArray<readonly [string, string | null]>): Promise<VersionConflictError> {
    const docs = await this.currentDocs(collection, expected.map(([id]) => id));
    const conflicts = expected.map(([id, version]): VersionConflict => {
      const current = this.currentOf(docs.get(id));
      const versionOf = this.versionReader(docs.get(id))!;
      const conflict = versionConflict(id, version, current, versionOf);
      if (conflict) return conflict;
      // The current item has the expected version again, after a write of another writer
      const now = current.found ? versionOf(current.value) : null;
      return current.found ? { id, expected: version, found: true, value: current.value, ...(now !== undefined && { version: now }) } : { id, expected: version, found: false, version: null };
    });
    return new VersionConflictError(conflicts, "Another writer changed an item between the test of its version and the write");
  }

  // ===========================================================================
  // The life of the storage
  // ===========================================================================

  /**
   * This method closes the storage. The connection belongs to the package or to the caller, so it
   * stays open. After `close()`, each operation rejects, and a second `close()` does nothing.
   */
  async close(): Promise<void> {
    this.closed = true;
  }

  private checkOpen(): void {
    if (this.closed) throw new Error(`The MongoDocumentStorage of the collection ${this.collectionName} is closed`);
  }

  async getMetadata(): Promise<StorageMetadata> {
    return {
      type: "custom",
      size: await this.size(),
      stats: { collectionName: this.collectionName, ...(this.partition !== undefined ? { partition: this.partition } : {}) },
    };
  }
}
