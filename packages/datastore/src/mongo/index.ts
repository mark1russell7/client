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
 * - The core does each step of a query. A step in the database waits for a compiler of the pipeline form.
 */

import { canonicalHash } from "@mark1russell7/rigor-generators";
import { context, logs, SeverityNumber, type Attributes } from "@opentelemetry/api";
import type { Logger, LogLevel } from "@procedures/client";
import { StorageListeners } from "@procedures/collections";
import { databaseHasTransactions, MongoDocumentStorage, watchStorageChanges, type StorageChangeHint, type StorageChangesWatch, type StorageTransactionWrite } from "@procedures/mongo";
import type { Db, Document, MongoClient } from "mongodb";
import { changesOfBatch } from "../batch-changes.js";
import { REF_TYPE, type Catalog } from "../catalog/records.js";
import type { DatastoreRow, StoreAdapter, StoreChange, StoreWrite } from "../contract/adapter.js";
import type { CapabilityLine, CapabilityList } from "../contract/capabilities.js";
import { CORE_DEFINITIONS, NO_CALL, ONE_NAMESPACE, TABLES_ONLY } from "../contract/definition-lines.js";
import { DatastoreRefusal } from "../contract/refusal.js";
import { schemaOf } from "../contract/schema.js";
import { copyOf } from "../copy.js";
import { DATASTORE_ATTRIBUTES, DATASTORE_SCOPE, DATASTORE_WATCH_EVENT, errorTypeOf } from "../telemetry.js";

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
  };
}

/** The capability list on a replica set. */
export const MONGO_REPLICA_CAPABILITIES: CapabilityList = /* @__PURE__ */ mongoCapabilities(true);

/** The capability list on a single server. */
export const MONGO_SINGLE_CAPABILITIES: CapabilityList = /* @__PURE__ */ mongoCapabilities(false);

/** One unique index of a collection. */
export interface MongoUniqueIndex {
  /** The MongoDB collection: the prefix and the stored name of the table. */
  readonly collection: string;
  /** The name of the index. The adapter owns each index whose name starts with `ux:`. */
  readonly name: string;
  readonly key: Readonly<Record<string, 1>>;
  /** The filter of the documents in the index: each column of the index holds a cell of its type. */
  readonly partialFilterExpression: Readonly<Record<string, { readonly $type: MongoCellType }>>;
}

/** A type of a cell in a filter of MongoDB. */
export type MongoCellType = "string" | "number" | "bool";

/** The type of MongoDB of each type of a column that a unique index can hold. A list and a document are not one cell of an index. */
const CELL_TYPES: ReadonlyMap<string, MongoCellType> = new Map<string, MongoCellType>([
  ...["text", "link", "date", REF_TYPE].map((type): [string, MongoCellType] => [type, "string"]),
  ["number", "number"],
  ["yes-no", "bool"],
]);

/** The start of the name of each index of the adapter. */
const INDEX_PREFIX = "ux:";

/**
 * This function gives the unique indexes of a catalog: one for each key, each join table and each link from one to one.
 *
 * @throws DatastoreRefusal with the code `BAD_CATALOG` for a stored name of a column that a path of MongoDB cannot hold.
 *   A key over a column whose cells are lists or documents has the same code.
 */
export function mongoIndexes(catalog: Catalog, prefix = ""): MongoUniqueIndex[] {
  return [...schemaOf(catalog).byId.values()].flatMap((view) =>
    view.unique.map((set): MongoUniqueIndex => {
      const types = set.map(({ type }) => {
        const found = CELL_TYPES.get(type);
        if (found === undefined) throw new DatastoreRefusal("BAD_CATALOG", `A key has a column of the type ${type}. A unique index of MongoDB cannot hold a list or a document`);
        return found;
      });
      for (const { stored } of set) {
        if (stored.includes(".") || stored.startsWith("$")) throw new DatastoreRefusal("BAD_CATALOG", "The stored name of a unique column has a dot or starts with $, so a path of MongoDB cannot hold it");
      }
      const paths = set.map(({ stored }) => `values.${stored}`);
      return {
        collection: `${prefix}${view.record.stored}`,
        // The type is in the name, so a change of the type makes a new index.
        name: `${INDEX_PREFIX}${set.map(({ stored }, index) => (types[index] === "string" ? stored : `${stored}(${types[index]})`)).join(":")}`,
        key: Object.fromEntries(paths.map((path) => [path, 1 as const])),
        partialFilterExpression: Object.fromEntries(paths.map((path, index) => [path, { $type: types[index]! }])),
      };
    }),
  );
}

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
}

/** The code of MongoDB for a duplicate key, and for a namespace that does not exist. */
const DUPLICATE_KEY = 11000;
const NO_NAMESPACE = 26;

/** This function tells if an error is a duplicate key of a unique index. */
function isDuplicateKey(error: unknown): boolean {
  const { code, writeErrors } = (error ?? {}) as { code?: unknown; writeErrors?: unknown };
  return code === DUPLICATE_KEY || [writeErrors].flat().some((entry) => (entry as { code?: unknown } | null)?.code === DUPLICATE_KEY);
}

/** This function gives a broken unique index as a refusal, or the error itself. */
function refusalOf(error: unknown): unknown {
  if (isDuplicateKey(error)) return new DatastoreRefusal("BAD_ROWS", "A row breaks a rule of the catalog: a value of a key, a unique link or a pair is in the table two times");
  return error;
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
 * and it makes the unique indexes of the catalog.
 *
 * @throws DatastoreRefusal with the code `BAD_ROWS` when the rows of the database break a unique index of the catalog
 */
export async function mongoAdapter({ client, database, catalog: first, prefix = "", counters, topology = "auto" }: MongoAdapterOptions): Promise<StoreAdapter> {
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

  /** This function makes the indexes of a catalog, and drops each other index of the adapter on its collections. */
  const follow = async (next: Catalog): Promise<void> => {
    const wanted = mongoIndexes(next, prefix);
    const collections = new Set([...schemaOf(next).byId.values()].map(({ record }) => `${prefix}${record.stored}`));
    for (const name of collections) {
      const own = wanted.filter(({ collection }) => collection === name);
      const have = await db
        .collection(name)
        .listIndexes()
        .toArray()
        .catch((error: unknown) => {
          if ((error as { code?: unknown } | null)?.code === NO_NAMESPACE) return [] as Document[];
          throw error;
        });
      const names = new Set(have.map(({ name: index }) => String(index)).filter((index) => index.startsWith(INDEX_PREFIX)));
      for (const index of names) if (!own.some(({ name: kept }) => kept === index)) await db.collection(name).dropIndex(index);
      const missing = own.filter(({ name: index }) => !names.has(index));
      if (missing.length > 0) {
        await db.collection(name).createIndexes(missing.map(({ name: index, key, partialFilterExpression }) => ({ name: index, key: { ...key }, unique: true, partialFilterExpression: { ...partialFilterExpression } })));
      }
    }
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
