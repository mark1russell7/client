/**
 * The entry `@procedures/datastore/mongo`: an adapter that keeps the tables of a catalog in one MongoDB database, through
 * `MongoDocumentStorage` of `@procedures/mongo`. It operates in Node.js only.
 *
 * - Each table is one collection. Its documents have the form of `MongoDocumentStorage`, with its change log and its
 *   versions. A row is one flat document with the fields `id` and `values`.
 * - A join table holds a link from many to many. It has a unique index on its pair of `ref` columns. A link from one to
 *   one has a unique index on its `ref` column. A partial filter keeps the tombstones and the empty cells out of the index.
 * - At its start, the adapter asks the server if it is a replica set. The capability list follows the answer. On a
 *   replica set, one transaction writes a batch over many collections. On a single server, a batch has one write.
 * - Each document container is one collection too. The document family gives the validator, the indexes and the steps of
 *   a change, and `definitions.ts` and `documents.ts` hold the calls to the server.
 * - The core does each step of a query. A step in the database waits for a compiler of the pipeline form.
 */

import { canonicalHash } from "@mark1russell7/rigor-generators";
import { context, logs, SeverityNumber, type Attributes } from "@opentelemetry/api";
import type { Logger, LogLevel } from "@procedures/client";
import { StorageListeners } from "@procedures/collections";
import { databaseHasTransactions, MongoDocumentStorage, watchStorageChanges, type StorageChangeHint, type StorageChangesWatch, type StorageTransactionWrite } from "@procedures/mongo";
import type { Db, MongoClient } from "mongodb";
import { changesOfBatch } from "../batch-changes.js";
import type { Catalog } from "../catalog/records.js";
import type { DatastoreRow, StoreAdapter, StoreChange, StoreWrite } from "../contract/adapter.js";
import type { CapabilityLine, CapabilityList } from "../contract/capabilities.js";
import { CORE_DEFINITIONS, NO_CALL, ONE_NAMESPACE, TABLES_ONLY } from "../contract/definition-lines.js";
import { DatastoreRefusal } from "../contract/refusal.js";
import { schemaOf } from "../contract/schema.js";
import { copyOf } from "../copy.js";
import { DATASTORE_ATTRIBUTES, DATASTORE_SCOPE, DATASTORE_WATCH_EVENT, errorTypeOf } from "../telemetry.js";
import { followDefinitions, mongoCollections } from "./definitions.js";
import { mongoDocuments } from "./documents.js";
import { refusalOf } from "./errors.js";

export { mongoIndexes, type MongoCellType, type MongoUniqueIndex } from "./definitions.js";

/** The kind of the store, as `db.system.name` of the semantic conventions. */
export const MONGO_SYSTEM = "mongodb";

/** The setting that the lines of a commit, the keys and the feed need. */
export const REPLICA_SET = "a replica set";

/** This function makes a line that a contract test shows. */
const line = (level: CapabilityLine["level"], how: string, needs?: string): CapabilityLine => ({ level, how, evidence: "contract", ...(needs === undefined ? {} : { needs }) });

/** The reason of a step that the query document does not have. */
const NO_STEP = "The query document has no such step.";

/** The words of a read that the core does. */
const IN_CORE = "The core reads the rows and evaluates the query. The pipeline form is not compiled yet.";

/** The lines of the changes of the definitions on a replica set. */
const DEFINITIONS = {
  "define-container": line("core", "The core writes the record. MongoDB makes a collection at its first write.", REPLICA_SET),
  "define-field": line("core", "The core writes the record. A document keeps a cell of each column.", REPLICA_SET),
  "define-type": line("core", "The core reads the rows, and refuses a type that does not accept a cell.", REPLICA_SET),
  "define-key": line("store", "The adapter makes a unique index. MongoDB refuses it when two rows have one value.", REPLICA_SET),
  "define-link": line("core", "The core reads the two tables before the change and before each write.", REPLICA_SET),
} as const;

/** The lines of the documents. The document family and the collections of MongoDB do them on each topology. */
const DOCUMENTS = {
  "document-value": line("store", "One collection keeps the documents of a container. A write of a document is one step."),
  "document-list": line("store", "The unique index of the ids gives the order and the page."),
  "document-swap": line("store", "Each write gives a new version. The filter of the write has the expected version."),
  "document-key": line("store", "A unique index holds each key. Its filter leaves out a document with an empty value."),
  "document-guard": line("store", "The validator of the collection is a JSON Schema from the fields and the rules of the catalog."),
  "document-index": line("store", "The adapter makes each index of the catalog, also on the fields of a list, and drops the others."),
  "document-search": line("store", "One text index holds the words of its fields. It has no language, so each word counts."),
  "document-expiry": line("store", "Each document has its end time, and an index of the end times removes it. A read leaves out an ended document."),
  "document-size": line("store", "A capped collection keeps the newest documents."),
  "document-time": line("store", "A time series collection keeps the documents in the order of their times."),
} as const;

/** The reason of each change of the definitions on a single server. */
const NO_DEFINITION = line("none", "A change of the catalog writes many records, and a single server has no transaction for them. A replica set gives the change.");

/** This function gives the lines of the definitions of a topology. */
const definitions = (replicaSet: boolean): Pick<CapabilityList, keyof typeof DEFINITIONS | keyof typeof CORE_DEFINITIONS> => {
  const lines = { ...DEFINITIONS, ...Object.fromEntries(Object.entries(CORE_DEFINITIONS).map(([id, one]) => [id, { ...one, needs: REPLICA_SET }])) as unknown as typeof CORE_DEFINITIONS };
  return replicaSet ? lines : (Object.fromEntries(Object.keys(lines).map((id) => [id, NO_DEFINITION])) as unknown as typeof lines);
};

/**
 * This function gives the capability list of the adapter. The lines `commit`, `one-container`, `keys`, `feed` and the
 * changes of the definitions change with the topology. Each one needs a replica set.
 */
export function mongoCapabilities(replicaSet: boolean): CapabilityList {
  return {
    "filter": line("core", IN_CORE),
    "totals": line("core", IN_CORE),
    "link": line("core", "The core reads the rows of each table and joins them."),
    "full-join": line("none", NO_STEP),
    "sets": line("none", NO_STEP),
    "path": line("none", NO_STEP),
    "nested": line("none", NO_STEP),
    "search": line("none", NO_STEP),
    "commit": replicaSet
      ? line("store", "One transaction writes the batch over many collections.", REPLICA_SET)
      : line("none", "A single server has no transaction over many collections. A batch has one write. A replica set gives the commit."),
    "version": line("store", "The version is a hash of the row. The test of the version and the write are one step of the storage."),
    "values": line("core", "The core reads the types of the catalog before the write."),
    "unique": line("store", "A unique index holds each key, each link from one to one and each pair of a join collection."),
    "keys": replicaSet
      ? line("core", "The core reads the other table before the write. One transaction does the writes of the delete rules.", REPLICA_SET)
      : line("none", "A delete rule writes many rows, and a single server has no transaction for them. A replica set gives the check."),
    "feed": replicaSet
      ? line("store", "The adapter tells each commit of its process. A change stream of each table tells the writes of other programs.", REPLICA_SET)
      : line("none", "A single server has no change stream, so the writes of other programs stay unknown. A replica set gives the feed."),
    "kept": line("none", "No program keeps the result of a view."),
    "index": line("none", "The datastore has no call that indexes a column. The adapter indexes each key, unique link and pair."),
    "explain": line("none", "The adapter does not explain its own work. The datastore gives the plan of a query."),
    "one-record": line("store", "MongoDB writes one document in one step."),
    "one-container": replicaSet
      ? line("store", "One transaction writes the batch.", REPLICA_SET)
      : line("none", "A single server has no transaction over many documents. A batch has one write. A replica set gives the batch."),
    ...definitions(replicaSet),
    ...NO_CALL,
    ...ONE_NAMESPACE,
    ...TABLES_ONLY,
    ...DOCUMENTS,
  };
}

/** The capability list on a replica set. */
export const MONGO_REPLICA_CAPABILITIES: CapabilityList = /* @__PURE__ */ mongoCapabilities(true);

/** The capability list on a single server. */
export const MONGO_SINGLE_CAPABILITIES: CapabilityList = /* @__PURE__ */ mongoCapabilities(false);

/** The options of `mongoAdapter`. */
export interface MongoAdapterOptions {
  /** The client of the server. The adapter does not close it. */
  readonly client: MongoClient;
  /** The name of the database. */
  readonly database: string;
  /** The catalog of the store. The adapter makes the unique indexes of the catalog when it opens. */
  readonly catalog: Catalog;
  /** The start of the name of each collection. The default is no prefix. */
  readonly prefix?: string;
  /** The collection of the counters of the change log. The default is the default of `MongoDocumentStorage`. */
  readonly counters?: string;
  /**
   * The topology. The default `auto` asks the server. `single-server` gives the list of a single server, also on a replica
   * set, for example for a test.
   */
  readonly topology?: "auto" | "single-server";
  /** The clock of the end times in milliseconds. The default is the clock of this computer. */
  readonly now?: () => number;
}

/** The severity of each level of the logger of a change watcher. */
const SEVERITY: Readonly<Record<LogLevel, SeverityNumber>> = { debug: SeverityNumber.DEBUG, info: SeverityNumber.INFO, warn: SeverityNumber.WARN, error: SeverityNumber.ERROR };

/**
 * This function gives the logger of a change watcher: a log record of OpenTelemetry for each line, in the context of the
 * caller. The record has the level, the count of tries and the class of an error. It has no text of the watcher, because that text names the collection.
 */
export function watchLogger(): Logger {
  return {
    log: (level, _message, fields) => {
      const attributes: Attributes = { [DATASTORE_ATTRIBUTES.system]: MONGO_SYSTEM, "procedures.datastore.watch.level": level };
      if (typeof fields["attempt"] === "number") attributes["procedures.datastore.watch.attempt"] = fields["attempt"];
      if (typeof fields["operationType"] === "string") attributes["procedures.datastore.watch.operation"] = fields["operationType"];
      if (fields["error"] !== undefined) attributes[DATASTORE_ATTRIBUTES.errorType] = errorTypeOf(fields["error"]);
      logs.getLogger(DATASTORE_SCOPE).emit({
        eventName: DATASTORE_WATCH_EVENT,
        severityNumber: SEVERITY[level],
        severityText: level.toUpperCase(),
        body: "The change watcher of a table logged a line.",
        attributes,
        context: context.active(),
      });
    },
  };
}

/** The writes of one collection in a batch, with the place of each write in the batch. */
interface Group {
  readonly writes: StorageTransactionWrite<DatastoreRow>[];
  readonly expected: [string, string | null][];
  readonly at: number[];
}

/** This function gives the writes of a batch by collection, in the order of their first write. */
function groupsOf(batch: readonly StoreWrite[]): Map<string, Group> {
  const groups = new Map<string, Group>();
  batch.forEach((write, index) => {
    const group = groups.get(write.collection) ?? { writes: [], expected: [], at: [] };
    groups.set(write.collection, group);
    group.at.push(index);
    group.writes.push(write.type === "set" ? { type: "set", id: write.id, value: write.row } : write.type === "delete" ? { type: "delete", id: write.id } : { type: "clear" });
    // Each expected version is for the row before the batch. Thus the storage checks each one, also two of one row.
    if (write.type !== "clear" && write.expectedVersion !== undefined) group.expected.push([write.id, write.expectedVersion]);
  });
  return groups;
}

/**
 * This function opens an adapter of a MongoDB database with the tables of a catalog. It asks the server for its topology,
 * and it makes the unique indexes and the document collections of the catalog.
 *
 * @throws DatastoreRefusal with the code `BAD_ROWS` when the rows of the database break a unique index of the catalog
 */
export async function mongoAdapter({ client, database, catalog: first, prefix = "", counters, topology = "auto", now = Date.now }: MongoAdapterOptions): Promise<StoreAdapter> {
  const db: Db = client.db(database);
  const replicaSet = topology === "auto" && (await databaseHasTransactions(db));
  const versionOf = (row: DatastoreRow): string => canonicalHash(row);
  const storages = new Map<string, MongoDocumentStorage<DatastoreRow>>();
  const storageOf = (stored: string): MongoDocumentStorage<DatastoreRow> => {
    const known = storages.get(stored);
    if (known !== undefined) return known;
    const made = new MongoDocumentStorage<DatastoreRow>({
      collection: `${prefix}${stored}`,
      db: () => db,
      versionOf,
      ...(counters === undefined ? {} : { counters }),
    });
    storages.set(stored, made);
    return made;
  };
  const listeners = new StorageListeners<readonly StoreChange[]>();
  const watches: StorageChangesWatch[] = [];
  let catalog = first;
  let isClosed = false;

  /** This function gives the collections of a catalog to the server. */
  const follow = async (next: Catalog): Promise<void> => {
    await followDefinitions(db, mongoCollections(next, prefix));
    catalog = next;
  };
  try {
    await follow(first);
  } catch (error) {
    throw refusalOf(error);
  }

  /** This function writes a batch in one transaction. */
  const writeInTransaction = async (batch: readonly StoreWrite[]): Promise<boolean[]> => {
    const groups = groupsOf(batch);
    const done = batch.map(() => false);
    const session = client.startSession();
    try {
      await session.withTransaction(async () => {
        for (const [stored, { writes, expected, at }] of groups) {
          const result = await storageOf(stored).writeInTransaction(session, writes, { expectedVersions: expected });
          result.forEach((changed, index) => {
            done[at[index]!] = changed;
          });
        }
      });
    } finally {
      await session.endSession();
    }
    return done;
  };

  /** This function writes a batch of one write through the storage, with no transaction over collections. */
  const writeAlone = async (batch: readonly StoreWrite[]): Promise<boolean[]> => {
    if (batch.length > 1) throw new DatastoreRefusal("NO_CAPABILITY", "The store cannot do this: commit. A single server has no transaction over many collections", { capability: "commit" });
    const [write] = batch;
    if (write === undefined) return [];
    const storage = storageOf(write.collection);
    if (write.type === "clear") {
      const had = (await storage.size()) > 0;
      await storage.clear();
      return [had];
    }
    const expected = write.expectedVersion === undefined ? undefined : { expectedVersion: write.expectedVersion };
    if (write.type === "delete") return [await storage.delete(write.id, expected)];
    await storage.set(write.id, write.row, expected);
    return [true];
  };

  /** This function tells the change of a different program, from the hint of a change stream. */
  const tell = async (stored: string, hint: StorageChangeHint): Promise<void> => {
    if (hint.reset === true) {
      watchLogger().log("warn", "", { operationType: "reset" });
      return;
    }
    const storage = storageOf(stored);
    const rows = await storage.getBatch([...hint.changed]);
    const changes: StoreChange[] = [
      ...hint.changed.map((id): StoreChange => {
        const value = rows.get(id);
        return value === undefined ? { type: "delete", collection: stored, id } : { type: "set", collection: stored, id, value };
      }),
      ...hint.deleted.map((id): StoreChange => ({ type: "delete", collection: stored, id })),
    ];
    if (changes.length > 0 && !isClosed) listeners.emit(changes);
  };

  /** This function starts one change watcher for each table, at the first listener. */
  const watch = (): void => {
    // A listener that comes after the close must not start a watcher, because nothing stops it.
    if (isClosed || watches.length > 0) return;
    for (const { record } of schemaOf(catalog).byId.values()) {
      const stored = record.stored;
      const one = watchStorageChanges(storageOf(stored), (_topic, hint) => tell(stored, hint), { ownWrites: "skip", rawWrites: "ignore", logger: watchLogger() });
      // A first open that fails stops the watcher, and the logger has its record.
      watches.push(one);
    }
  };

  return {
    system: MONGO_SYSTEM,
    capabilities: replicaSet ? MONGO_REPLICA_CAPABILITIES : MONGO_SINGLE_CAPABILITIES,
    versionOf,
    collection: storageOf,
    documents: (_container, form) => mongoDocuments(db, form, prefix, now),
    write: async (input, { origin } = {}) => {
      // A row that has no copy throws here, before the first write.
      const batch = copyOf(input);
      let done: boolean[];
      try {
        done = replicaSet ? await writeInTransaction(batch) : await writeAlone(batch);
      } catch (error) {
        throw refusalOf(error);
      }
      if (replicaSet) {
        const changes = changesOfBatch(batch, done, origin);
        if (changes.length > 0) listeners.emit(changes);
      }
      return done;
    },
    reshape: async ({ after }) => {
      try {
        await follow(after);
      } catch (error) {
        throw refusalOf(error);
      }
    },
    ...(replicaSet && {
      observe: (listener: (changes: readonly StoreChange[]) => void) => {
        const stop = listeners.add(listener);
        watch();
        return stop;
      },
    }),
    close: async () => {
      if (isClosed) return;
      isClosed = true;
      listeners.clear();
      await Promise.all(watches.splice(0).map((one) => one.stop()));
      await Promise.all([...storages.values()].map((storage) => storage.close()));
    },
  };
}
