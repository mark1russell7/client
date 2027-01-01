/**
 * The change hints of a `MongoDocumentStorage` collection (roadmap CLI-77). `watchStorageChanges()`
 * watches the change stream of the collection, and publishes each change as a
 * `CollectionChangeEvent` on the topic of the collection procedures. Thus a subscriber also gets
 * the writes that did not go through the procedures: a raw write, a script, another process, a
 * view.
 *
 * - The topic is `collectionChangeTopic(name, partition)`, as the procedures publish it: the
 *   partition of a document comes from `storage.form.partitionOf()`.
 * - The event is a hint, without `since` and without `version` (the version of the change log): the
 *   subscriber reads the changes with `changes`, as for each event without `since`. The event has
 *   the id in `changed` or in `deleted`, and the version of the item in `versions` (a field of
 *   `CollectionChangeEvent`): the version that `storage.versionOf(id)` gives after the write.
 * - A write through the storage gives the document a new `_seq`. The watcher reads that from the
 *   event, never from the `fullDocument` of the lookup: an update with `_seq` in
 *   `updateDescription.updatedFields`, an insert or a replace with `_seq`. With the image before
 *   the change, a replace whose `_seq` is the `_seq` before is a raw write (a copy). Without the
 *   image, a replace with `_seq` counts as a write of the storage.
 * - A raw write, with `rawWrites: "adopt"` (the default): the watcher publishes nothing for
 *   its event. The storage adopts it: one conditional write through the path of each write gives
 *   the document a new `_seq` (and the storage fields and partition fields that a raw replace took
 *   away), so `changes(since)` has it. The event of the adoption is a write of the storage: its
 *   hint goes out, with the new version. When two watchers adopt the same write, or a write of the
 *   storage comes first, one write wins and the others do nothing. A raw write never gets the old
 *   version. With `rawWrites: "ignore"` (for example for a user that can only read), the hint of a
 *   raw write goes out without a version, and `changes(since)` does not have the write.
 * - The adoptions wait in one queue for each watcher: one adoption at a time, and the raw writes
 *   that wait together take one block of numbers for each partition. An adoption that fails with
 *   an error that can go away tries again after the backoff. When the queue is full, the hint of
 *   the next raw write goes out without a version. The watcher keeps the ids of the raw writes that
 *   did not fit or that failed (at most 10,000), and adopts them again when the queue is empty,
 *   after a sweep. An adoption that fails for good (after its last try, or a second time), or an id
 *   over that limit, gives its partition a reset hint (`reset: true`): its subscribers read it in full.
 * - The adoption is exact only with the images before the change (`changeStreamPreAndPostImages`).
 *   An insert and a replace show their document, but an update shows only its fields: without the
 *   image, the `_seq` that the update kept comes from the lookup. When a write of the storage comes
 *   after the raw update, the adoption can then give that write a newer version, and a client that
 *   holds the version of that write gets a conflict of its precondition.
 * - The sweep: after each gap (`sweep`, on by default with `rawWrites: "adopt"`), after a full
 *   queue, and when the stream opens (`sweepAtOpen`, off by default), the watcher sends each
 *   document without `_seq` to the same queue, in pages. Thus a document without `_seq` gets its
 *   number. A raw update of a document with `_seq` keeps that `_seq`: no sweep finds it, so a gap
 *   publishes a reset hint. The scan walks the index of `_id` and reads each document of the
 *   collection: a partial index cannot express `$exists: false`. A document that the sweep cannot
 *   place (no id, or another partition) goes to the log once, and the next sweeps leave it.
 * - A raw hard delete of an item: with the image before the change, the storage adopts it as a
 *   tombstone. Without the image (no `changeStreamPreAndPostImages` on the collection), the hint
 *   goes out without a version, and the delete stays out of `changes(since)`.
 * - A delete of a tombstone (the storage prunes the oldest ones) deletes no item: no hint, no
 *   adoption. The image before the change tells it. Without the image, the watcher knows the
 *   prunes of this process only.
 * - The writes of this process through the storage: with `ownWrites: "skip"` (the default), the
 *   watcher skips their events, because the collection procedures publish them already, with
 *   `since`. Thus a subscriber gets one event for each write. With `ownWrites: "publish"`, the
 *   watcher publishes each change. Use it when the writes of this process do not go through the
 *   procedures, or when the procedures publish no events (`changeEvents: false`). An adoption is
 *   never an own write.
 * - Each hint of an item carries its rows (`withHintImages()`), for the row filter of each
 *   subscriber (roadmap CLI-78): the document after the change, and the image before it. Without
 *   the image (no `changeStreamPreAndPostImages` on the collection), the row before is unknown. A
 *   subscriber whose row condition refuses the row after the change then gets a hint without ids.
 * - The hint of an adopted raw write is the event of the adoption, and the image before that event
 *   has the raw write already. So the watcher keeps each row of the document since its last hint
 *   with a version, and the next one carries them: a reader of the collection can have each one.
 *   Over 8 rows of a document, they are unknown. When an own write comes before the adoption, the
 *   watcher does not skip its event. The watcher keeps the rows of at most 10,000 documents. Over
 *   that limit, it drops them all, and each of their partitions gets one reset hint.
 * - The event of an adoption with no kept row has an unknown row before it: the sweep, a refused
 *   adoption, or the adoption of another process with `rawWrites: "ignore"`.
 * - After an error of the stream, the watcher opens the stream again after a backoff, from the
 *   resume token of the last event: it loses no change. When the server does not have the token
 *   any more, or the collection was dropped or renamed, the watcher cannot know what it missed: it
 *   publishes a reset hint (a gap: no ids, `reset: true`) on the plain topic and on the topic of
 *   each partition that it knows: the partitions of the counters, of `forPartition()`, of the
 *   hints, of the subscribed topics of the bus, and of `gapPartitions`. The counters have a floor
 *   document for each partition with a write through a storage. The subscribers read the
 *   collection in full.
 * - The pipeline of the stream is `[]`: the storage of a partition (`forPartition()`) watches the
 *   whole collection and drops the events of other partitions.
 * - Change streams need a replica set or a sharded cluster. The watcher asks the server (`hello`)
 *   before the first open: on a single server, `ready` rejects (code 40573).
 */
import { chunk } from "@mark1russell7/collections";
import { backoffDelay, type Backoff } from "@mark1russell7/service/backoff";
import { MongoAPIError, MongoParseError, BSON, type ChangeStream, type Db, type Document } from "mongodb";
import {
  collectionChangeTopic,
  collectionTopicPartition,
  optionalMs,
  realClock,
  type Cancel,
  type Clock,
  type CollectionChangeEvent,
  type HintImages,
  type HintRowState,
  type LogFields,
  type Logger,
  type ResubscribeBackoff,
  withHintImages,
  writeLog,
} from "@procedures/client";
import {
  DEFAULT_STORED_FORM,
  TOMBSTONE_FIELD,
  storageChangeSource,
  versionOfStored,
  type MongoDocumentStorage,
  type RawAdoptionResult,
  type RawStorageWrite,
  type StoredForm,
} from "./document-storage.js";
import { SAME_TOKEN_LIMIT, SPLIT_LARGE_EVENT_STAGE, UNKNOWN_STAGE_CODE, eventJoiner, sameTokenFaults } from "./split-events.js";
import { trackOwnNumbers, type OwnNumbers } from "./own-writes.js";
import { tokenAge } from "./token-age.js";

/** The change of one item of a change event of a `MongoDocumentStorage` collection, from `storageChangeOf()`. */
export interface StorageChange {
  /** The id of the item. */
  readonly id: string;
  /** The partition of the document. */
  readonly partition: string | undefined;
  /** True for a delete: a tombstone, or a delete of the document. */
  readonly deleted: boolean;
  /**
   * True for a raw write: a write that did not give the document a new `_seq` (see the module
   * comment), and each delete of a document that is not a tombstone.
   */
  readonly raw: boolean;
  /** The version of the item after a write of the storage (`versionOfStored()`). A delete and a raw write have no version. */
  readonly version?: string | undefined;
  /** The new `_seq` of a write of the storage, or the `_seq` that a raw write kept (none for a document without `_seq`). */
  readonly seq?: number | undefined;
}

/**
 * The change event of `watchStorageChanges()`: a `CollectionChangeEvent` without `since` (a hint),
 * with the version of each changed item in `versions`. A subscriber of the collection procedures
 * reads it as each other event. It is an alias of `CollectionChangeEvent`.
 */
export type StorageChangeHint = CollectionChangeEvent;

/**
 * The function or the bus that gets the events of `watchStorageChanges()`, for example the bus of
 * the procedures. A bus with `channels()` (the `EventBus` of `@procedures/client`) also tells the
 * subscribed topics: the hint of a gap goes to their partitions.
 */
export type StorageHintPublisher =
  | ((topic: string, event: StorageChangeHint) => void | Promise<void>)
  | { emit(topic: string, event: StorageChangeHint): void; channels?(): readonly string[] };

/** The options of `watchStorageChanges()`. */
export interface WatchStorageChangesOptions {
  /**
   * The name of the collection in the topic: the name of `createCollectionProcedures()`.
   * @default the MongoDB collection of the storage
   */
  collection?: string | undefined;
  /**
   * The topic of the events of a partition, or undefined for no event. Give the same rule as the
   * option `changeEvents.topic` of the procedures.
   * @default `collectionChangeTopic(collection, partition)`
   */
  topic?: ((collection: string, partition: string | undefined) => string | undefined) | undefined;
  /**
   * `skip`: the watcher skips the events of the writes of this process through the storage, because
   * the collection procedures publish them. `publish`: the watcher publishes each change.
   * @default "skip"
   */
  ownWrites?: "skip" | "publish" | undefined;
  /**
   * `adopt`: the storage gives each raw write a new `_seq`, so `changes(since)` has it, and the hint
   * goes out with the new version. The watcher needs write access. `ignore`: the hint of a raw
   * write goes out without a version, and the storage writes nothing (for a user that can only read).
   * @default "adopt"
   */
  rawWrites?: "adopt" | "ignore" | undefined;
  /**
   * More partitions for the hint of a gap. The host gives the partitions that its subscribers
   * subscribed to, when the publisher cannot tell them (a function, or a bus without
   * `channels()`). The watcher adds the plain topic, the partitions of the counters and of
   * `forPartition()`, the partitions of the hints, and the subscribed topics of the bus. Each
   * partition with a write through a storage (in any process) has a floor document in the
   * counters (roadmap O66). So give `gapPartitions` only for the partitions that only raw writes
   * wrote.
   */
  gapPartitions?: (() => Iterable<string | undefined>) | undefined;
  /**
   * True: after each gap, the watcher adopts each document without `_seq` (a raw write during the
   * gap), in pages, through the queue of the adoptions. It needs `rawWrites: "adopt"`. With
   * `false`, a sweep still runs when the watcher had more raw writes to adopt again than it can
   * keep.
   * @default true with `rawWrites: "adopt"`, else false
   */
  sweep?: boolean | undefined;
  /**
   * True: a sweep also runs when the stream opens first, for the raw writes before the watcher
   * started. It needs `rawWrites: "adopt"`. The first watcher on a legacy collection adopts every
   * legacy document, and the next delta of every subscriber is the whole collection.
   * @default false
   */
  sweepAtOpen?: boolean | undefined;
  /**
   * The most raw writes that wait for an adoption. Internal: for the tests.
   * @internal
   * @default 10_000
   */
  adoptQueueLimit?: number | undefined;
  /**
   * The most raw writes that the watcher keeps to adopt again. Internal: for the tests.
   * @internal
   * @default 10_000
   */
  adoptRedoLimit?: number | undefined;
  /**
   * The most rows before a raw write that the watcher keeps for the next hint. Internal: for the tests.
   * @internal
   * @default 10_000
   */
  untoldRowLimit?: number | undefined;
  /**
   * The backoff before the stream opens again after an error.
   * @default { initialDelay: ms(250), maxDelay: seconds(30), backoffMultiplier: 2, jitter: 1 }
   */
  backoff?: ResubscribeBackoff | undefined;
  /**
   * True to end the pipeline of the stream with the stage `$changeStreamSplitLargeEvent`. The watcher
   * then joins the fragments of an event over 16 MiB. With false, such an event fails at each open,
   * and after 5 failures at its token the subscribers get a gap.
   * @default true
   */
  splitLargeEvents?: boolean | undefined;
  /** The clock of the timers and of the time limit of the own writes (default the clock of the platform). The timers do not keep a process alive. */
  clock?: Clock | undefined;
  /**
   * The logger of the watcher (CLI-88). The fields of each line hold its context: `collection`,
   * `operationType`, `resumeToken` (true when the watcher has a token), `error`, `attempt` and
   * `delayMs`. When both are set, `logger` wins over `log`.
   * @default the console, with the prefix `[storage-hints]`
   */
  logger?: Logger | undefined;
  /**
   * The log function of each line, with the context in the text.
   * @deprecated Use `logger`. Without a `logger`, the watcher still uses `log`.
   */
  log?: ((level: "info" | "warn" | "error", message: string) => void) | undefined;
}

/** The handle of `watchStorageChanges()`. */
export interface StorageChangesWatch {
  /**
   * It resolves when the first stream is open (each later change reaches the publisher), or when
   * `stop()` runs. It rejects when the first open fails with an error that does not go away (a
   * single server, a refused authentication or permission): the watcher then stops. The watcher
   * opens the stream again after the other errors.
   */
  readonly ready: Promise<void>;
  /**
   * The milliseconds of the clock since the resume token of the stream last moved to a later cluster time, or since the start
   * before the first move. The same cluster time again does not move it. A large value on an open watcher tells a stalled feed (roadmap CLI-110).
   */
  readonly tokenAgeMs: number;
  /** This method stops the watcher: it closes the stream and cancels the timer of a backoff. */
  stop(): Promise<void>;
}

/** A raw write that waits for its adoption: of a change event, of the sweep, or adopted again. `done` ends a write of the sweep or of the redo. */
interface AdoptJob {
  readonly item: StorageChange;
  readonly raw: RawStorageWrite;
  /** The row before the raw write, for a hint with no adoption. The sweep does not know it. */
  readonly before?: RowBefore;
  readonly tries: number;
  readonly kind?: "sweep" | "redo" | undefined;
  readonly done?: (() => void) | undefined;
}

/**
 * The row of an item before a change: its stored document, `null` for no document, or undefined
 * when the event does not tell it.
 */
type RowBefore = Document | null | undefined;

/** The rows that a document had before its raw writes, until the hint with their version. */
interface PastRows {
  readonly rows: RowBefore[];
  readonly partition: string | undefined;
}

/** This function adds a row to the past rows of a document. Over the limit, the rows are unknown. */
function addRow(rows: RowBefore[], row: RowBefore): void {
  // One unknown row makes the hint a hint without ids: more rows add nothing. The hint of a raw write gives its last row again.
  if (rows.includes(undefined) || (rows.length > 0 && rows[rows.length - 1] === row)) return;
  if (rows.length < MAX_UNTOLD_STATES) rows.push(row);
  else rows.splice(0, rows.length, undefined);
}

/** The documents of a change of an item, for the images of its hint. */
interface ChangeRows {
  /** The stored `_id`. */
  readonly storedId: unknown;
  /** The document after the change, or undefined for a deleted document. */
  readonly after: Document | undefined;
  readonly before: RowBefore;
  /** True for the event of an adoption: its row before has the raw write already. */
  readonly adoption?: boolean;
}

/** The fields of the storage that the change of an item reads. */
const SEQ = "_seq";
const KEY = "_key";
/** The storage fields that an adoption sets. It can set the partition fields too. */
const ADOPTION_FIELDS: ReadonlySet<string> = new Set([SEQ, KEY, "_kid", "_ord", "_kpf"]);

/** The codes of the errors after which the server does not know the resume token: the watcher opens a new stream and publishes a gap. */
export const LOST_TOKEN_CODES: ReadonlySet<number> = new Set([260, 280, 286]);

/** The codes of a refused access: Unauthorized, AuthenticationFailed, and the access error of Atlas. */
const REFUSED_CODES: ReadonlySet<number> = new Set([13, 18, 8000]);

/** The codes of the errors of a first open that do not go away: a refused access, no change streams on a single server (40573), a command that the server does not know (115). */
const PERMANENT_CODES: ReadonlySet<number> = new Set([...REFUSED_CODES, 40573, 115]);

/** The most partitions whose topics get the hint of a gap. */
const MAX_GAP_PARTITIONS = 10_000;

/** The most raw writes of one adoption: they take one block of numbers for each partition. */
const ADOPT_BATCH = 100;

/** The most raw writes that wait for an adoption. The hint of a raw write over the limit goes out without a version. */
const MAX_ADOPT_QUEUE = 10_000;

/** The tries of an adoption that fails with an error that can go away. */
const ADOPT_TRIES = 5;

/** The documents of one page of the sweep. */
const SWEEP_PAGE = 500;

/** The most raw writes that the watcher keeps to adopt again. Over the limit, the partition gets a reset hint. */
const MAX_ADOPT_REDO = 10_000;

/** The most documents whose past rows the watcher keeps. Over the limit, it drops them all, and each of their partitions gets one reset hint. */
const MAX_UNTOLD_ROWS = 10_000;

/** The most rows of one document that wait for its next hint. Over the limit, its rows are unknown. */
const MAX_UNTOLD_STATES = 8;

/** The most documents that the sweep cannot place and that the next sweeps leave. */
const MAX_UNPLACED = 10_000;

/** The hint of a gap: no ids, and the subscribers read the collection in full. */
function resetHint(): StorageChangeHint {
  return { changed: [], deleted: [], reset: true };
}

/** The code of a command that the server does not know (an old server without `hello`). */
export const COMMAND_NOT_FOUND = 59;

function asDocument(value: unknown): Document | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Document) : undefined;
}

function seqOf(doc: Document | undefined): number | undefined {
  const seq = doc?.[SEQ];
  return typeof seq === "number" ? seq : undefined;
}

/** The row before a change event: an insert has none, and the other events tell it with the image only. */
function rowBefore(change: Document): RowBefore {
  return change["operationType"] === "insert" ? null : asDocument(change["fullDocumentBeforeChange"]);
}

/**
 * True when a write of the storage looks as the adoption of a raw write: an update that sets only the fields that an adoption
 * sets, or a new tombstone with no document before it. The row before the raw write is then not in the event.
 */
function isAdoption(change: Document, item: StorageChange, form: StoredForm): boolean {
  if (change["operationType"] === "insert") return item.deleted;
  const update = asDocument(change["updateDescription"]);
  if (change["operationType"] !== "update" || !update) return false;
  const removed = update["removedFields"];
  if (Array.isArray(removed) && removed.length > 0) return false;
  const others = Object.keys(asDocument(update["updatedFields"]) ?? {}).filter((path) => !ADOPTION_FIELDS.has(path));
  if (others.length === 0) return true;
  const partitionFields = form.partitionFields(item.partition);
  return others.every((path) => Object.hasOwn(partitionFields, path));
}

/** The new `_seq` of a write of the storage, read from the event, or undefined for a raw write. */
function writtenSeq(type: string, change: Document, after: Document, before: Document | undefined): number | undefined {
  if (type === "update") return seqOf(asDocument(asDocument(change["updateDescription"])?.["updatedFields"]));
  const seq = seqOf(after);
  // A replace that copies the `_seq` of the document before it is a raw write. It needs the image before the change.
  if (seq !== undefined && type === "replace" && before !== undefined && seqOf(before) === seq) return undefined;
  return seq;
}

/** The `_seq` of the document after a raw write: the state that the event saw. */
function keptSeq(type: string, change: Document, after: Document, before: Document | undefined): number | undefined {
  if (type !== "update") return seqOf(after);
  const removed = asDocument(change["updateDescription"])?.["removedFields"];
  if (Array.isArray(removed) && removed.includes(SEQ)) return undefined;
  // An update that did not touch `_seq` keeps the `_seq` before it. Without the image, the lookup tells it.
  return seqOf(before ?? after);
}

/**
 * This function reads the change of an item from a change event of a `MongoDocumentStorage`
 * collection (roadmap CLI-77), for an app that watches the collection itself. It gives `undefined`
 * for an event of no item: another operation (for example `drop`), an update whose document is
 * gone (its delete event follows), the delete of a tombstone, or a document whose id neither
 * `idOf` nor `_key` tells.
 *
 * - The partition is `form.partitionOf()` of `fullDocumentBeforeChange`, else of `fullDocument`,
 *   else of `documentKey`: the first whose partition gives the id with `form.idOf()` of the stored
 *   `_id`. Else the id is `_key`, in the partition of the first document.
 * - A tombstone and a delete are deletes.
 * - `raw` tells a raw write, from the event only (see the module comment). A write of the storage
 *   has the version of its new `_seq`. A raw write has no version.
 *
 * @param change - A change event of the collection, with `fullDocument: "updateLookup"` for the updates
 * @param form - The stored form of the storage, for example `storage.form` (default `DEFAULT_STORED_FORM`)
 */
export function storageChangeOf(change: Document, form: StoredForm = DEFAULT_STORED_FORM): StorageChange | undefined {
  const type = change["operationType"];
  if (type !== "insert" && type !== "replace" && type !== "update" && type !== "delete") return undefined;
  const after = type === "delete" ? undefined : asDocument(change["fullDocument"]);
  const before = asDocument(change["fullDocumentBeforeChange"]);
  const key = asDocument(change["documentKey"]);
  // The partition: of the image before the change, else of the document after it, else of the stored _id (the order of the adoption)
  const places = [before, after, key].filter((doc): doc is Document => doc !== undefined);
  if (places.length === 0) return undefined;
  const storedId = (key ?? places[0]!)["_id"];
  let partition: string | undefined;
  let id: string | undefined;
  for (const doc of places) {
    const place = form.partitionOf(doc);
    const fromId = form.idOf(storedId, place);
    if (typeof fromId === "string") {
      partition = place;
      id = fromId;
      break;
    }
  }
  if (id === undefined) {
    // No partition tells the id through the form: the id is `_key`, in the first partition
    const keyField = (after ?? before)?.[KEY];
    if (typeof keyField !== "string") return undefined;
    partition = form.partitionOf(places[0]!);
    id = keyField;
  }
  if (!after) {
    // An update whose document is gone: the delete event follows. A delete of a tombstone deletes no item.
    if (type !== "delete" || before?.[TOMBSTONE_FIELD] === true) return undefined;
    // The storage deletes an item with a tombstone: a delete of an item is a raw write
    return { id, partition, deleted: true, raw: true };
  }
  const deleted = after[TOMBSTONE_FIELD] === true;
  const written = writtenSeq(type, change, after, before);
  if (written === undefined) {
    const seq = keptSeq(type, change, after, before);
    return { id, partition, deleted, raw: true, ...(seq !== undefined && { seq }) };
  }
  if (deleted) return { id, partition, deleted: true, raw: false, seq: written };
  const version = versionOfStored({ ...after, [SEQ]: written }, form, partition) ?? String(written);
  return { id, partition, deleted: false, raw: false, version, seq: written };
}

/**
 * The delay before try `attempt` (0 for the first) of a backoff. The `backoffDelay` function of
 * `@mark1russell7/service` gives it: its first try is 1.
 */
export function backoffOf(options: ResubscribeBackoff | undefined): (attempt: number) => number {
  const initial = optionalMs(options?.initialDelay, "backoff.initialDelay") ?? 250;
  const max = optionalMs(options?.maxDelay, "backoff.maxDelay") ?? 30_000;
  const factor = options?.backoffMultiplier ?? 2;
  const jitter = options?.jitter ?? 1;
  if (!(initial >= 0) || !(max >= initial)) throw new RangeError("backoff: initialDelay must be 0 or more, and maxDelay must be initialDelay or more");
  if (!(factor >= 1)) throw new RangeError("backoff: backoffMultiplier must be 1 or more");
  if (!(jitter >= 0 && jitter <= 1)) throw new RangeError("backoff: jitter must be from 0 to 1");
  const policy: Backoff = { base: initial, factor, cap: max, jitter: { kind: "subtract", fraction: jitter } };
  return (attempt) => backoffDelay(policy, attempt + 1);
}

/** The message of an error. */
export function messageOf(error: unknown): string {
  return String((error as Error | undefined)?.message ?? error);
}

export function codeOf(error: unknown): number | undefined {
  const code = (error as { code?: unknown } | undefined)?.code;
  return typeof code === "number" ? code : undefined;
}

/** True for a refused access: the user may not write (or read) the collection. */
function isRefused(error: unknown): boolean {
  const code = codeOf(error);
  return code !== undefined && REFUSED_CODES.has(code);
}

/** True for an error of a first open that does not go away: a single server, a refused access, a wrong option. */
export function isPermanent(error: unknown): boolean {
  const code = codeOf(error);
  if (code !== undefined && PERMANENT_CODES.has(code)) return true;
  return error instanceof MongoAPIError || error instanceof MongoParseError;
}

/** A stored `_id` for the log. */
function describeId(storedId: unknown): string {
  try {
    return BSON.EJSON.stringify({ _id: storedId as never }, { relaxed: false });
  } catch {
    return String(storedId);
  }
}

/** The key of a stored `_id` in the sets of the watcher, or undefined without an id. */
function idKey(storedId: unknown): string | undefined {
  return storedId === undefined || storedId === null ? undefined : describeId(storedId);
}

/**
 * This function watches the change stream of the collection of a `MongoDocumentStorage`, and
 * publishes a hint of each change of an item on the topic of the collection procedures (roadmap
 * CLI-77). The writes that do not go through the procedures (a raw write, another process, a
 * script) then reach the subscribers too, and the storage adopts each raw write. See the
 * module comment for the rules.
 *
 * - The storage of a partition (`forPartition()`) publishes only the documents of its partition.
 * - The watcher reads only the collection of the items. The documents of the counters
 *   (`__storage_counters`) are in another collection, and a change there is never a hint.
 * - An error of the publisher goes to the log. It never stops the watcher.
 * - The adoption of raw writes needs write access. A refused adoption goes to the log once, and
 *   the hint of that write goes out without a version: set `rawWrites: "ignore"` for a user that
 *   can only read.
 * - The adoption is exact only with `changeStreamPreAndPostImages` on the collection. Without the
 *   image, a raw update and a later write of the storage can give that write an extra version.
 *
 * @param storage - The storage, for its collection, its database and its stored form
 * @param publish - The function or the bus of the events, for example the bus of the procedures
 * @param options - The topic, the own writes, the raw writes, the gap, the backoff, the clock and the log
 * @returns The handle: `ready` and `stop()`
 *
 * @example
 * ```typescript
 * const notes = new MongoDocumentStorage<Note>({ collection: "notes" });
 * const watch = watchStorageChanges(notes, bus); // the bus of the procedures
 * await watch.ready;
 * // ... a raw write of a note reaches the subscribers of collections.notes.<partition>
 * await watch.stop();
 * ```
 */
export function watchStorageChanges<T>(storage: MongoDocumentStorage<T>, publish: StorageHintPublisher, options: WatchStorageChangesOptions = {}): StorageChangesWatch {
  const source = storageChangeSource(storage);
  const name = options.collection ?? source.collection;
  const topicOf = options.topic ?? ((collection: string, partition: string | undefined): string | undefined => collectionChangeTopic(collection, partition));
  const clock = options.clock ?? realClock;
  const { logger, log: oldLog } = options;
  /** One line: to `logger` with the fields, else to the old `log` with the text, else to the console with the text. */
  const log = (level: "info" | "warn" | "error", message: string, fields: LogFields, text: string): void => {
    if (!logger && oldLog) oldLog(level, text);
    else writeLog(logger, level, message, { component: "storage-hints", ...fields }, `[storage-hints] ${text}`);
  };
  const emit: (topic: string, event: StorageChangeHint) => void | Promise<void> = typeof publish === "function" ? publish : publish.emit.bind(publish);
  // The subscribed topics of the bus name the partitions of a gap. A custom topic rule cannot be read back.
  const channels = typeof publish === "object" && typeof publish.channels === "function" && options.topic === undefined ? publish.channels.bind(publish) : undefined;
  const delayOf = backoffOf(options.backoff);
  if (options.ownWrites !== undefined && options.ownWrites !== "skip" && options.ownWrites !== "publish") throw new TypeError('ownWrites must be "skip" or "publish"');
  if (options.rawWrites !== undefined && options.rawWrites !== "adopt" && options.rawWrites !== "ignore") throw new TypeError('rawWrites must be "adopt" or "ignore"');
  const skipOwn = (options.ownWrites ?? "skip") === "skip";
  const adoptRaw = (options.rawWrites ?? "adopt") === "adopt";
  if (options.sweep !== undefined && typeof options.sweep !== "boolean") throw new TypeError("sweep must be a boolean");
  if (options.sweep === true && !adoptRaw) throw new TypeError('sweep needs rawWrites: "adopt"');
  if (options.sweepAtOpen !== undefined && typeof options.sweepAtOpen !== "boolean") throw new TypeError("sweepAtOpen must be a boolean");
  if (options.sweepAtOpen === true && !adoptRaw) throw new TypeError('sweepAtOpen needs rawWrites: "adopt"');
  const sweepOn = options.sweep ?? adoptRaw;
  const queueLimit = options.adoptQueueLimit ?? MAX_ADOPT_QUEUE;
  if (!Number.isInteger(queueLimit) || queueLimit < 1) throw new RangeError("adoptQueueLimit must be a whole number of 1 or more");
  const redoLimit = options.adoptRedoLimit ?? MAX_ADOPT_REDO;
  if (!Number.isInteger(redoLimit) || redoLimit < 0) throw new RangeError("adoptRedoLimit must be a whole number of 0 or more");
  const untoldLimit = options.untoldRowLimit ?? MAX_UNTOLD_ROWS;
  if (!Number.isInteger(untoldLimit) || untoldLimit < 1) throw new RangeError("untoldRowLimit must be a whole number of 1 or more");
  const sweepPage = Math.min(SWEEP_PAGE, queueLimit);
  const redoChunk = Math.min(ADOPT_BATCH, queueLimit);

  let stopped = false;
  let stream: ChangeStream | undefined;
  let token: unknown;
  const age = tokenAge(clock);
  /** This function sets the token of the watcher, and notes it for `tokenAgeMs`. */
  const setToken = (next: unknown): void => {
    token = next;
    age.note(next);
  };
  /** True after a stream was open: a new stream without a token can then miss changes. */
  let opened = false;
  let attempt = 0;
  let timer: Cancel | undefined;
  let own: OwnNumbers | undefined;
  /** True after the first refused adoption: the log tells it once. */
  let refused = false;
  /** True after the server said that it has change streams. */
  let checked = false;
  /** The raw writes that wait for an adoption, and true while one adoption runs. */
  const queue: AdoptJob[] = [];
  let adopting = false;
  /** True after the queue was full, until it is empty: the log tells it once, and the sweep waits. */
  let full = false;
  /** The timers of the adoptions that try again. */
  const retries = new Map<Cancel, AdoptJob>();
  /** True when a sweep must run when the stream is open and the queue is empty, and true while one runs. */
  let sweepWanted = options.sweepAtOpen ?? false;
  let sweeping = false;
  /** True while a stream is open: it saw its first resume token or change. */
  let live = false;
  /** The raw writes to adopt again when the queue is empty, by the key of the stored id, and true while that runs. */
  const redo = new Map<string, AdoptJob>();
  let redoing = false;
  /** True after the set of the redo was full, until it is empty: the log tells it once. */
  let redoFull = false;
  /**
   * The rows of each document with a raw write that waits for its adoption, by the key of the stored id. The next hint of
   * the document takes them. A hint that goes out before the adoption leaves them for the hint with the version.
   */
  const pastRows = new Map<string, PastRows>();
  /** The keys of the documents that the sweep cannot place: the next sweeps leave them. */
  const unplaced = new Set<string>();
  /** The partitions that got a hint: the topics of a gap. */
  const partitions = new Set<string | undefined>();
  /** True while the pipeline ends with the split stage. A server that does not know the stage sets it to false. */
  let split = options.splitLargeEvents !== false;
  const faults = sameTokenFaults();
  let markReady: () => void = () => undefined;
  let failReady: (error: unknown) => void = () => undefined;
  const ready = new Promise<void>((resolve, reject) => {
    markReady = resolve;
    failReady = reject;
  });
  // A caller that does not wait for `ready` gets no unhandled rejection: the log tells the error
  ready.catch(() => undefined);

  const send = (partition: string | undefined, event: StorageChangeHint): void => {
    let topic: string | undefined;
    try {
      topic = topicOf(name, partition);
      if (topic === undefined) return;
      const result: unknown = emit(topic, event);
      if (result instanceof Promise) result.catch((error: unknown) => log("error", "The publish of a hint failed", { collection: name, topic, partition, error }, `the publish on ${topic} failed: ${messageOf(error)}`));
    } catch (error) {
      log("error", "The publish of a hint failed", { collection: name, topic, partition, error }, `the publish on ${topic ?? name} failed: ${messageOf(error)}`);
    }
  };

  /**
   * This function keeps the row before a change that gets no hint of its own, after the older rows of the document. Over the
   * limit of documents, the old rows end with one reset hint for each partition.
   */
  const keepUntold = (storedId: unknown, before: RowBefore, partition: string | undefined): void => {
    const key = idKey(storedId);
    if (key === undefined) return;
    const past = pastRows.get(key);
    if (past) return addRow(past.rows, before);
    if (pastRows.size >= untoldLimit) {
      const ended = new Set([...pastRows.values()].map((one) => one.partition));
      pastRows.clear();
      // Each subscriber reads the rows again after these writes, so it needs no past row of them
      for (const one of ended) send(one, resetHint());
    }
    pastRows.set(key, { rows: [before], partition });
  };

  /** The image of one row: an empty map for an unknown row. The filter of a subscriber reads it, so a hint with no such subscriber decodes nothing. */
  const imageOf = (item: StorageChange, row: RowBefore): ReadonlyMap<string, HintRowState> => {
    if (row === undefined) return new Map();
    try {
      return new Map([[item.id, row === null ? { found: false } : source.rowOf(row, item.id, item.partition)]]);
    } catch (error) {
      log("warn", "A document of a change cannot be read: its row is unknown", { collection: source.collection, partition: item.partition, error }, `a document of a change of ${source.collection} cannot be read (${messageOf(error)}): its row is unknown`);
      return new Map();
    }
  };

  /** The hint of a change of an item, with its rows. A raw write that the storage does not adopt has no version. With `adoptedLater`, the past rows stay for the hint of the adoption. */
  const publishItem = (item: StorageChange, rows: ChangeRows, adoptedLater = false): void => {
    if (stopped) return;
    if (partitions.size < MAX_GAP_PARTITIONS) partitions.add(item.partition);
    const key = idKey(rows.storedId);
    const past = key === undefined ? undefined : pastRows.get(key);
    const [before, ...later] = past ? [...past.rows, rows.before] : rows.adoption ? [undefined, rows.before] : [rows.before];
    if (key !== undefined && !adoptedLater) pastRows.delete(key);
    let afterImage: ReadonlyMap<string, HintRowState> | undefined;
    let beforeImage: ReadonlyMap<string, HintRowState> | undefined;
    let betweenImages: readonly ReadonlyMap<string, HintRowState>[] | undefined;
    const images: HintImages = {
      get after() {
        return (afterImage ??= imageOf(item, rows.after ?? null));
      },
      get before() {
        return (beforeImage ??= imageOf(item, before));
      },
      get between() {
        return (betweenImages ??= later.map((row) => imageOf(item, row)));
      },
    };
    const event: StorageChangeHint = item.deleted
      ? { changed: [], deleted: [item.id] }
      : { changed: [item.id], deleted: [], ...(item.version !== undefined && { versions: [{ id: item.id, version: item.version }] }) };
    send(item.partition, withHintImages(event, images));
  };

  /** The hint of a raw write that the storage does not adopt now. */
  const publishRaw = ({ item, raw, before }: AdoptJob, adoptedLater = false): void => publishItem(item, { storedId: raw.storedId, after: raw.after, before }, adoptedLater);

  /** The partitions of the subscribed topics of the bus and of `gapPartitions`. */
  const extraPartitions = (into: Set<string | undefined>): void => {
    try {
      for (const topic of channels?.() ?? []) {
        const parsed = collectionTopicPartition(topic);
        if (parsed?.collection === name) into.add(parsed.partition);
      }
    } catch (error) {
      log("warn", "The bus does not tell its channels", { collection: name, error }, `the bus does not tell its channels: ${messageOf(error)}`);
    }
    try {
      for (const partition of options.gapPartitions?.() ?? []) into.add(partition);
    } catch (error) {
      log("warn", "gapPartitions failed", { collection: name, error }, `gapPartitions failed: ${messageOf(error)}`);
    }
  };

  /** The reset hint of a gap: the subscribers read the collection in full. */
  const gap = (reason: string, fields: LogFields): void => {
    log("warn", "A gap in the change stream: the subscribers read the collection in full", { collection: source.collection, reason, ...fields }, `${reason}: the subscribers read the collection in full`);
    // The raw writes of the gap have no event: the sweep adopts the documents without _seq
    if (sweepOn) {
      sweepWanted = true;
      afterQueue();
    }
    if (source.partition !== undefined) return send(source.partition, resetHint());
    const topics = new Set<string | undefined>([undefined, ...partitions]);
    void source
      .partitions()
      .then(
        (known) => {
          for (const partition of known) topics.add(partition);
        },
        (error: unknown) => log("warn", "The counters cannot be read: the gap goes to the partitions of the hints and of the subscribers only", { collection: source.collection, error }, `the counters of ${source.collection} cannot be read (${messageOf(error)}): the gap goes to the partitions of the hints and of the subscribers only`)
      )
      .then(() => {
        if (stopped) return;
        extraPartitions(topics);
        let count = 0;
        for (const partition of topics) {
          if (count++ >= MAX_GAP_PARTITIONS) break;
          send(partition, resetHint());
        }
      });
  };

  /** The reset hint of each partition of the raw writes: their subscribers read the collection in full. */
  const resetPartitions = (jobs: Iterable<AdoptJob>): void => {
    if (stopped) return;
    const done = new Set<string | undefined>();
    for (const job of jobs) {
      if (done.has(job.item.partition)) continue;
      done.add(job.item.partition);
      send(job.item.partition, resetHint());
    }
  };

  /**
   * It keeps a raw write to adopt again when the queue is empty, with the newest write of each
   * document. False when the watcher cannot keep it: no id, or the set is full.
   */
  const remember = (job: AdoptJob): boolean => {
    const key = idKey(job.raw.storedId);
    if (key === undefined) return false;
    if (redo.has(key) || redo.size < redoLimit) {
      redo.set(key, { item: job.item, raw: job.raw, before: job.before, tries: 0 });
      return true;
    }
    if (!redoFull) log("warn", "The set of the raw writes to adopt again is full: the next ones get a reset hint, and a sweep runs", { collection: source.collection, limit: redoLimit }, `more than ${redoLimit} raw writes of ${source.collection} wait to be adopted again: the partitions of the next ones get a reset hint, and a sweep runs`);
    redoFull = true;
    return false;
  };

  /** The count and the first of the documents that the current sweep cannot place. */
  let leftCount = 0;
  let leftFirst = "";
  /** A document that the sweep cannot place: the next sweeps leave it. */
  const leave = (storedId: unknown, why: string): void => {
    const key = idKey(storedId);
    if (key !== undefined && unplaced.size < MAX_UNPLACED) unplaced.add(key);
    if (leftCount++ === 0) leftFirst = `${describeId(storedId)} (${why})`;
  };

  /** The end of one raw write of an adoption. The change event of an adoption is its hint. */
  const settle = (job: AdoptJob, result: RawAdoptionResult, failed: Array<{ readonly job: AdoptJob; readonly error: unknown }>): void => {
    if (typeof result === "string") {
      // `adopted`: the event of the adoption is the hint. `lost`: a newer write won, and its event is the hint.
      if (result === "unknown") {
        if (job.kind === "sweep") leave(job.raw.storedId, "neither its id nor its partition");
        else {
          log("warn", "A raw write tells neither its id nor its partition: the storage leaves it", { collection: source.collection, storedId: describeId(job.raw.storedId) }, `the raw write of ${describeId(job.raw.storedId)} in ${source.collection} tells neither its id nor its partition: the storage leaves it`);
          publishRaw(job);
        }
      }
      return job.done?.();
    }
    const error = result.error;
    if (isRefused(error)) {
      if (!refused) log("error", "The adoption of a raw write was refused: the hints of raw writes go out without a version", { collection: source.collection, error }, `the adoption of a raw write of ${source.collection} was refused (${messageOf(error)}): the watcher needs write access, or set rawWrites: "ignore". The hints of raw writes go out without a version`);
      refused = true;
      publishRaw(job);
      return job.done?.();
    }
    if (isPermanent(error) || job.tries + 1 >= ADOPT_TRIES) {
      failed.push({ job, error });
      return job.done?.();
    }
    // An error that can go away: the adoption tries again after the backoff
    const retry = clock.after(delayOf(job.tries), () => {
      retries.delete(retry);
      enqueue({ ...job, tries: job.tries + 1 });
    });
    retry.unref?.();
    retries.set(retry, job);
  };

  /** One adoption at a time: the raw writes that wait together take one block of numbers for each storage. */
  const work = async (): Promise<void> => {
    adopting = true;
    try {
      while (!stopped && queue.length > 0) {
        const batch = queue.splice(0, ADOPT_BATCH);
        let results: RawAdoptionResult[];
        try {
          results = await source.adoptAll(batch.map((job) => job.raw));
        } catch (error) {
          results = batch.map(() => ({ error }));
        }
        if (stopped) {
          for (const job of batch) job.done?.();
          break;
        }
        const failed: Array<{ readonly job: AdoptJob; readonly error: unknown }> = [];
        batch.forEach((job, index) => settle(job, results[index] ?? "unknown", failed));
        const first = failed[0];
        if (first) {
          // The last try failed: a reset hint for each partition. The redo tries once more; a second failure is for good.
          const names = [...new Set(failed.map(({ job }) => job.item.partition))].map((partition) => (partition === undefined ? "(none)" : JSON.stringify(partition)));
          log("warn", "The adoption of raw writes failed: their partitions get a reset hint", { collection: source.collection, count: failed.length, partitions: names, error: first.error }, `the adoption of ${failed.length} raw writes of ${source.collection} failed (${messageOf(first.error)}): the partitions ${names.join(", ")} get a reset hint`);
          for (const { job } of failed) if (job.kind !== "redo" && !remember(job)) sweepWanted = true;
          resetPartitions(failed.map(({ job }) => job));
        }
      }
      if (queue.length === 0) full = false;
    } finally {
      adopting = false;
    }
    if (stopped) for (const job of queue.splice(0)) job.done?.();
    // The queue is empty: the sweep, then the redo, can start
    else afterQueue();
  };

  const enqueue = (job: AdoptJob): void => {
    if (stopped) return job.done?.();
    if (queue.length >= queueLimit) {
      if (!full) log("warn", "The queue of the adoptions is full: the next raw writes are adopted again when it is empty", { collection: source.collection, limit: queueLimit }, `more than ${queueLimit} raw writes of ${source.collection} wait for an adoption: the next ones are adopted again when the queue is empty`);
      full = true;
      if (remember(job)) {
        // The hint of a raw write of a change event goes out now, without a version. Its adoption gives the version.
        if (job.kind === undefined) publishRaw(job, true);
      } else {
        // The sweep finds the documents without _seq. A write of the sweep had no hint.
        sweepWanted = true;
        if (job.kind !== "sweep") resetPartitions([job]);
      }
      return job.done?.();
    }
    queue.push(job);
    if (!adopting) void work();
  };

  /** The adoption of a raw write, through the queue. */
  const adopt = (item: StorageChange, change: Document, before: Document | undefined): void => {
    const after = change["operationType"] === "delete" ? undefined : asDocument(change["fullDocument"]);
    const storedId = asDocument(change["documentKey"])?.["_id"];
    // A hard delete without the image before the change: the storage cannot write its tombstone
    if (!after && !before) return publishItem(item, { storedId, after, before });
    keepUntold(storedId, rowBefore(change), item.partition);
    enqueue({ item, raw: { storedId, seq: item.seq, after, before }, before: rowBefore(change), tries: 0 });
  };

  /** The sweep: each document without `_seq` goes to the queue of the adoptions, one page at a time. */
  const sweep = async (): Promise<void> => {
    let last: { readonly id: unknown } | undefined;
    let count = 0;
    leftCount = 0;
    try {
      for (;;) {
        if (stopped) return;
        const page = await source.rawDocuments(last, sweepPage);
        const end = page[page.length - 1];
        if (!end) break;
        last = { id: end["_id"] };
        const waits: Array<Promise<void>> = [];
        for (const doc of page) {
          const key = idKey(doc["_id"]);
          if (key !== undefined && unplaced.has(key)) continue;
          let item: StorageChange | undefined;
          try {
            item = storageChangeOf({ operationType: "insert", fullDocument: doc, documentKey: { _id: doc["_id"] } }, source.form);
          } catch (error) {
            leave(doc["_id"], messageOf(error));
            continue;
          }
          if (!item) {
            leave(doc["_id"], "no id");
            continue;
          }
          if (source.partition !== undefined && item.partition !== source.partition) {
            leave(doc["_id"], "another partition");
            continue;
          }
          if (!item.raw) continue;
          count++;
          const job: AdoptJob = { item, raw: { storedId: doc["_id"], seq: undefined, after: doc }, tries: 0, kind: "sweep" };
          waits.push(new Promise<void>((resolve) => enqueue({ ...job, done: resolve })));
        }
        await Promise.all(waits);
        if (page.length < sweepPage) break;
      }
      if (stopped) return;
      if (count > 0) log("info", "The sweep sent the documents without _seq to the adoption", { collection: source.collection, count }, `the sweep of ${source.collection} sent ${count} documents without _seq to the adoption`);
      if (leftCount > 0) log("warn", "The sweep cannot place documents without _seq: the next sweeps leave them", { collection: source.collection, count: leftCount, first: leftFirst }, `the sweep of ${source.collection} cannot place ${leftCount} documents without _seq, for example ${leftFirst}: the next sweeps leave them`);
    } catch (error) {
      if (!stopped) log("warn", "The sweep of the documents without _seq failed", { collection: source.collection, error }, `the sweep of the documents without _seq of ${source.collection} failed: ${messageOf(error)}`);
    }
  };

  /** The redo: each raw write that did not fit or that failed goes to the queue again, with its document now. */
  const adoptAgain = async (): Promise<void> => {
    const jobs = [...redo.values()];
    redo.clear();
    redoFull = false;
    for (const part of chunk(jobs, redoChunk)) {
      if (stopped) return;
      let docs: Document[];
      try {
        docs = await source.storedDocuments(part.map((job) => job.raw.storedId));
      } catch (error) {
        if (stopped) return;
        log("warn", "The documents of raw writes to adopt again cannot be read: their partitions get a reset hint", { collection: source.collection, count: part.length, error }, `the documents of ${part.length} raw writes of ${source.collection} to adopt again cannot be read (${messageOf(error)}): their partitions get a reset hint`);
        resetPartitions(part);
        continue;
      }
      const current = new Map<string | undefined, Document>(docs.map((doc) => [idKey(doc["_id"]), doc]));
      const waits: Array<Promise<void>> = [];
      for (const job of part) {
        const doc = current.get(idKey(job.raw.storedId));
        // A newer write (a write of the storage, or a delete) has its own event: no redo
        let raw: RawStorageWrite | undefined;
        if (!doc) raw = job.raw.after === undefined ? job.raw : undefined;
        else raw = seqOf(doc) === job.raw.seq ? { ...job.raw, after: doc } : undefined;
        if (!raw) continue;
        const again: AdoptJob = { item: job.item, raw, before: job.before, tries: 0, kind: "redo" };
        waits.push(new Promise<void>((resolve) => enqueue({ ...again, done: resolve })));
      }
      await Promise.all(waits);
    }
  };

  /** The work after an empty queue: the sweep when a stream is open, then the redo. */
  const afterQueue = (): void => {
    if (stopped || full || adopting || queue.length > 0 || sweeping || redoing) return;
    if (sweepWanted && live) {
      sweepWanted = false;
      sweeping = true;
      void sweep().finally(() => {
        sweeping = false;
        afterQueue();
      });
      return;
    }
    if (redo.size === 0) return;
    redoing = true;
    void adoptAgain()
      .catch((error: unknown) => log("warn", "The redo of the raw writes failed", { collection: source.collection, error }, `the redo of the raw writes of ${source.collection} failed: ${messageOf(error)}`))
      .finally(() => {
        redoing = false;
        afterQueue();
      });
  };

  /** An update whose document is gone has no hint: the delete event follows. The watcher keeps the row before the update for the hint of that delete. */
  const keepGone = (change: Document, storedId: unknown): void => {
    const before = asDocument(change["fullDocumentBeforeChange"]);
    // The delete of a tombstone is the end of the document: no hint takes its rows
    if (change["operationType"] === "delete") return void pastRows.delete(idKey(storedId) ?? "");
    // A document that is there but has no id is no item, so no hint of it follows
    if (change["operationType"] !== "update" || asDocument(change["fullDocument"])) return;
    if (!before) {
      // No image: only the document that waits for a hint needs to know that one of its rows is unknown
      const waits = pastRows.get(idKey(storedId) ?? "");
      return waits && keepUntold(storedId, undefined, waits.partition);
    }
    const partition = source.form.partitionOf(before);
    if (source.partition === undefined || source.partition === partition) keepUntold(storedId, before, partition);
  };

  const onChange = (change: Document): void => {
    setToken(change["_id"]);
    attempt = 0;
    faults.reset();
    const type = change["operationType"];
    if (type === "drop" || type === "rename" || type === "dropDatabase") return gap(`the collection ${source.collection} had a ${String(type)}`, { operationType: type, resumeToken: true });
    const ns = asDocument(change["ns"]);
    if (ns?.["coll"] === source.counters) return;
    let item: StorageChange | undefined;
    try {
      item = storageChangeOf(change, source.form);
    } catch (error) {
      log("warn", "A change has no item", { collection: source.collection, operationType: type, error }, `a change of ${source.collection} has no item: ${messageOf(error)}`);
      return;
    }
    const storedId = asDocument(change["documentKey"])?.["_id"];
    if (!item) return keepGone(change, storedId);
    if (source.partition !== undefined && item.partition !== source.partition) return;
    const rows: ChangeRows = { storedId, after: type === "delete" ? undefined : asDocument(change["fullDocument"]), before: rowBefore(change), adoption: !item.raw && isAdoption(change, item, source.form) };
    if (!item.raw) {
      // The event of a write of this process: the collection procedures publish it. They do not know the row before a raw write that no hint told.
      const known = skipOwn && own !== undefined && item.seq !== undefined && own.take(item.seq, item.partition);
      if (known && !pastRows.has(idKey(storedId) ?? "")) return;
      return publishItem(item, rows);
    }
    const before = asDocument(change["fullDocumentBeforeChange"]);
    // The delete of a tombstone that this process pruned: no item. With the image, storageChangeOf() tells it.
    if (type === "delete" && !before && own?.takePruned(storedId)) return;
    if (!adoptRaw) return publishItem(item, rows);
    adopt(item, change, before);
  };

  const schedule = (reason: string, error?: unknown): void => {
    if (stopped) return;
    const delay = delayOf(attempt);
    log("warn", "The change stream failed: it opens again after a backoff", { collection: source.collection, reason, ...(error !== undefined && { error }), attempt: attempt + 1, delayMs: Math.round(delay), resumeToken: token !== undefined }, `${reason}: the stream of ${source.collection} opens again in ${Math.round(delay)} ms`);
    attempt++;
    timer = clock.after(delay, () => {
      timer = undefined;
      void open();
    });
    timer.unref?.();
  };

  /** The end of the adoptions that wait: a stopped watcher adopts nothing. */
  const endAdoptions = (): void => {
    for (const [retry, job] of retries) {
      retry();
      job.done?.();
    }
    retries.clear();
    for (const job of queue.splice(0)) job.done?.();
    redo.clear();
    pastRows.clear();
  };

  /** The end of a watcher whose first open failed with an error that does not go away. */
  const fail = (error: unknown): void => {
    log("error", "The change stream cannot open: the watcher stops", { collection: source.collection, error }, `the stream of ${source.collection} cannot open (${messageOf(error)}): the watcher stops`);
    stopped = true;
    endAdoptions();
    own?.close();
    own = undefined;
    failReady(error);
  };

  const open = async (): Promise<void> => {
    if (stopped) return;
    let db: Db;
    try {
      db = await source.db();
    } catch (error) {
      if (!opened && isPermanent(error)) return fail(error);
      return schedule(`the database is not available (${messageOf(error)})`, error);
    }
    if (stopped) return;
    if (!checked) {
      // On a single server, the driver can wait without an error: the watcher asks the server first
      let hello: Document | undefined;
      try {
        hello = await db.command({ hello: 1 });
      } catch (error) {
        // An old server without hello: the stream tells the error
        if (codeOf(error) !== COMMAND_NOT_FOUND) {
          if (!opened && isPermanent(error)) return fail(error);
          return schedule(`the server does not answer hello (${messageOf(error)})`, error);
        }
      }
      if (stopped) return;
      if (hello && typeof hello["setName"] !== "string" && hello["msg"] !== "isdbgrid") {
        return fail(Object.assign(new Error("change streams need a replica set or a sharded cluster, and the server is a single server"), { code: 40573 }));
      }
      checked = true;
    }
    own ??= trackOwnNumbers(db, source.collection, { numbers: skipOwn, clock });
    if (token === undefined && opened) gap(`the stream of ${source.collection} opens again without a resume token`, { resumeToken: false });
    let next: ChangeStream;
    try {
      next = db.collection(source.collection).watch(split ? [SPLIT_LARGE_EVENT_STAGE] : [], {
        fullDocument: "updateLookup",
        fullDocumentBeforeChange: "whenAvailable",
        ...(token !== undefined && { startAfter: token }),
      });
    } catch (error) {
      if (!opened && isPermanent(error)) return fail(error);
      return schedule(`the stream cannot open (${messageOf(error)})`, error);
    }
    stream = next;
    const joiner = eventJoiner();
    /** The token before the document of the last token: the token before the event at fragment 1. */
    let tokenBefore: unknown = token;
    /** The token at the open: a reopen at the same token is no success, so the backoff does not start again. */
    const openToken = JSON.stringify(token ?? null);
    let ended = false;
    const end = (reason: string, error?: unknown): void => {
      if (ended) return;
      ended = true;
      next.close().catch(() => undefined);
      if (stream !== next || stopped) return;
      stream = undefined;
      live = false;
      if (!opened && error !== undefined && isPermanent(error)) return fail(error);
      const code = codeOf(error);
      if (code !== undefined && LOST_TOKEN_CODES.has(code) && token !== undefined) {
        // The next stream starts now, without the token: it publishes a gap
        log("warn", "The server does not know the resume token", { collection: source.collection, code, resumeToken: true }, `the server does not know the resume token of ${source.collection} (code ${code})`);
        token = undefined;
      }
      if (code === UNKNOWN_STAGE_CODE && split) {
        // A server before 6.0.9: the stream opens again without the split stage
        split = false;
        log("warn", "The server does not know the stage $changeStreamSplitLargeEvent", { collection: source.collection, code }, `the server does not know the stage $changeStreamSplitLargeEvent: an event of ${source.collection} over 16 MiB gives a gap`);
      } else if (error !== undefined) {
        const repeats = faults.count(error, token);
        if (repeats >= SAME_TOKEN_LIMIT) {
          // The fault stays at one event: the next stream starts now without the token, and its open gives the gap
          faults.reset();
          token = undefined;
          log("warn", "The stream fails at one token: it opens again without the token", { collection: source.collection, code, repeats }, `the stream of ${source.collection} failed ${repeats} times at one token with the code ${String(code)}: it opens again without the token`);
        }
      }
      schedule(`the stream ${reason}`, error);
    };
    next.on("resumeTokenChanged", (resumeToken: unknown) => {
      if (resumeToken === undefined || resumeToken === null) return;
      // In the middle of a split event, the token stays before the event: a stream that opens again gets all its fragments
      if (!joiner.partial) {
        // The driver gives the token of a document before its change: fragment 1 puts the token back (audit 2026-11-08)
        tokenBefore = token;
        setToken(resumeToken);
      }
      opened = true;
      if (JSON.stringify(resumeToken) !== openToken) attempt = 0;
      markReady();
      live = true;
      afterQueue();
    });
    next.on("change", (change: Document) => {
      opened = true;
      markReady();
      live = true;
      afterQueue();
      const result = joiner.push(change);
      if (result.kind === "part") {
        // The first fragment of a split event: the token goes back to the token before the event
        // The token goes back with no note for `tokenAgeMs`: the age keeps the latest token that moved it
        if ((change["splitEvent"] as { fragment?: unknown } | undefined)?.fragment === 1) token = tokenBefore;
        return;
      }
      if (result.kind === "missing") {
        // The stream started after a fragment: the event cannot be read, so the subscribers read the collection in full
        setToken(result.change["_id"]);
        return gap(`a split event of ${source.collection} came without its first ${result.missing} fragments`, { missing: result.missing, resumeToken: true });
      }
      if (result.change["operationType"] === "invalidate") {
        // The collection was dropped or renamed: the stream starts after the invalidate event
        setToken(result.change["_id"]);
        return end("ended (invalidate)");
      }
      onChange(result.change);
    });
    next.on("error", (error: Error) => end(`failed: ${error.message}`, error));
    // The cursor of the driver tells its close before the error of a failed read. The end waits one turn, so the error comes first and counts
    next.on("close", () => setImmediate(() => end("closed")));
  };

  void open();

  return {
    ready,
    get tokenAgeMs(): number {
      return age.ageMs();
    },
    async stop(): Promise<void> {
      if (stopped) return;
      stopped = true;
      timer?.();
      timer = undefined;
      endAdoptions();
      own?.close();
      own = undefined;
      markReady();
      const current = stream;
      stream = undefined;
      await current?.close().catch(() => undefined);
    },
  };
}
