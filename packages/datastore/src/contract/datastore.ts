/**
 * `openDatastore` opens a store with its catalog and its adapter. The caller gets the collections of the client, the
 * commit of many tables, the query document and the changes of the catalog.
 *
 * The capability list of the adapter decides who does each part: the store, the core, or no program. A call that needs
 * a capability with the level `none` is refused before a read.
 */

import { evaluateQuery, type QueryResult, type QueryTableData } from "@mark1russell7/coeval/query";
import type { ChangeAlgebra } from "@mark1russell7/coeval/versions";
import { isErr } from "@mark1russell7/optional";
import { isRecord } from "@mark1russell7/optional/read";
import { canonicalJson } from "@mark1russell7/rigor-generators";
import * as filters from "@procedures/client/query";
import type { CollectionStorage, StorageItemWriteOptions, StorageWriteOptions } from "@procedures/collections";
import { checkCatalog } from "../catalog/check.js";
import { CATALOG_PREFIX, isLive, type Catalog } from "../catalog/records.js";
import { catalogRows } from "../catalog/self.js";
import { COLLECTION_NAMES, recordsIn, type ContainerRecord, type FeatureRecord } from "../catalog/shapes.js";
import { documentProblems, keyText } from "../document/check.js";
import { finishDocuments, prepareDocumentQuery, resultOfRows, stepsOfPlan } from "../document/query.js";
import { documentFormProblems, documentForms, permitsAll, type DocumentForm } from "../document/form.js";
import { graphFormProblems, graphForms, onceOf, permitsKind, type GraphForm, type GraphKind } from "../graph/form.js";
import type { StoreDefinitions } from "../import/definitions.js";
import { serial } from "../serial.js";
import { DATASTORE_ATTRIBUTES, datastoreTelemetry, planAttributes, type CallReport, type StoreCallOptions } from "../telemetry.js";
import { adapterProblems, type DatastoreRow, type StoreAdapter, type StoreCondition, type StoreContainer, type StorePlan, type StoreWrite } from "./adapter.js";
import { bucketOf, type Bucket } from "./bucket.js";
import { CORE_ROWS, type CapabilityId, type CapabilityList } from "./capabilities.js";
import { DatastoreClosedError } from "./closed.js";
import { conditionsOf } from "./conditions.js";
import { catalogHash, changeNeeds, formProblems } from "./definitions.js";
import { documentsOf, type DocumentEntry, type Documents, type StoreDocuments } from "./documents.js";
import { explainPrepared, type ConditionTakers, type QueryExplanation } from "./explain.js";
import { featureRecords } from "./features.js";
import { withFaults, type StoreFault, type StoreWork } from "./faults.js";
import { storeTables } from "./file-tables.js";
import { entryProblems, graphOf, NO_PAIR, type GraphData } from "./graphs.js";
import { keyParts, VALUE_COLUMN } from "./key-parts.js";
import { keySpaceOf, PAGE_LIMIT, refuseEntry, type ContainerHost, type KeySpace, type NamedKeyEntry, type StorePage } from "./key-space.js";
import { nativeOf, type Native, type NativeOptions } from "./native.js";
import { type DatastoreWrite, cellsOf, checkLevel, documentData, fileData, keyData, tableData, type ContainerData, type DataWrite, type TransactionLevel } from "./operations.js";
import { finishInCore, noCapability, planQuery, prepareQuery, sourceNeeds, tooManyRows, type CoreWork, type PlanStep, type PreparedQuery } from "./planner.js";
import { storeKnows } from "./query-parts.js";
import { DatastoreRefusal, isDatastoreRefusal, type RowProblem } from "./refusal.js";
import { changedRowProblems, checkWrites, type CoreRules } from "./rows.js";
import { querySchemaOf, type Schema, type TableView } from "./schema.js";
import { searchRows, searchTarget, type SearchRequest, type SearchResult } from "./search.js";

/** The language of the typed changes of a catalog: the part of a `ChangeAlgebra` of coeval that the datastore uses. */
export type CatalogChanges<C, P = unknown> = Pick<ChangeAlgebra<Catalog, C, P>, "apply" | "problemText">;

/** The options of `openDatastore`. */
export interface DatastoreOptions<C = never, P = unknown> {
  readonly catalog: Catalog;
  readonly adapter: StoreAdapter;
  /** The language of `change`. Without it, `change` is refused. */
  readonly changes?: CatalogChanges<C, P>;
  /**
   * True: `change` can make the features of an SQL store. A feature holds text of the store, for example the body of a trigger, so
   * the right is not a part of `changes`. Without it, such a change is refused.
   */
  readonly features?: boolean;
  /** The right to use texts in the language of the store. Without it, each text is refused. */
  readonly native?: NativeOptions;
}

/**
 * The result of `change`: the new catalog with the number of its written records, or the problems in words. `rows` has
 * the rows of the store that break a rule of the new catalog. `unchecked` tells that a dry run did not read a table,
 * because it has too many rows for the core. The store does that check in the commit of the change.
 */
export type CatalogChange =
  | { readonly ok: true; readonly catalog: Catalog; readonly records: number; readonly unchecked?: true }
  | { readonly ok: false; readonly problems: readonly string[]; readonly rows?: readonly RowProblem[] };

/** The options of `change`. */
export interface ChangeOptions {
  /** The hash of the catalog that the changes are for, from `catalogHash`. A datastore with a different catalog refuses them. */
  readonly base?: string | undefined;
  /**
   * With `true`, the call does each check and changes nothing. `records` is then the count of the records that a change writes.
   * The core also does the checks that the store does in its commit, on `CORE_ROWS` rows at most. For a larger table the
   * answer has `unchecked: true`.
   */
  readonly dryRun?: boolean | undefined;
}

/** An open store. */
export interface Datastore<C = never> {
  /** The current catalog. */
  readonly catalog: Catalog;
  /** The kind of the store, for example `sqlite`. */
  readonly system: string;
  /**
   * This method does the calls of one save or one delete of entries as one operation of the telemetry. `entries` is the count of the
   * entries, and `isRefusal` tells a refusal from a failure. `saveEntries` and `deleteEntries` of the entry `./entries` use it, so a page
   * loads no telemetry.
   */
  readonly observed: <T>(operation: "save-entries" | "delete-entries", entries: number, run: () => Promise<T>, isRefusal: (error: unknown) => boolean) => Promise<T>;
  /** The capability list of the store. */
  readonly capabilities: CapabilityList;
  /** The reason why the store is open for reads only. Without it, the store takes writes. */
  readonly readOnly?: string;
  /**
   * This method gives the records of a container of any shape: a table, keys or files. The operations are the same for
   * each shape, so a tool that works with any container does not read the shape first.
   *
   * @throws DatastoreRefusal when no live container or two of them have the name
   */
  data(container: string): ContainerData;
  /**
   * This method does many operations as one step, with a stated level. The store does all of them or none.
   *
   * @param level - The capability that the step needs: `one-record`, `one-container`, `commit`, `snapshot` or `serial`.
   * @returns For each operation, `true` when it changed the store.
   * @throws DatastoreRefusal before the first write, when the store does not have the level. The message has the reason.
   */
  transact(level: TransactionLevel, writes: readonly DataWrite[]): Promise<readonly boolean[]>;
  /** This method gives the collection of a table, by its id or its name. A rename of the table does not change the collection. */
  collection(table: string): CollectionStorage<DatastoreRow>;
  /**
   * This method gives the keys of a container of the shape `key`, by its id or its name. A rename or a move of the
   * container does not change them.
   *
   * @throws DatastoreRefusal when the store keeps no keys, or when no live container or two of them have the name
   */
  keySpace(container: string): KeySpace;
  /**
   * This method gives the files of a container of the shape `file`, by its id or its name.
   *
   * @throws DatastoreRefusal when the store keeps no files, or when no live container or two of them have the name
   */
  bucket(container: string): Bucket;
  /**
   * This method gives the documents of a container of the shape `document`, by its id or its name.
   *
   * @throws DatastoreRefusal when the store keeps no documents, or when no live container or two of them have the name
   */
  documents(container: string): Documents;
  /**
   * This method gives the nodes and the edges of a container of the shape `graph`, by its id or its name.
   *
   * @throws DatastoreRefusal when the store keeps no graph, or when no live container or two of them have the name
   */
  graph(container: string): GraphData;
  /**
   * This method writes rows of many tables in one commit. The delete rules of the links add their writes.
   *
   * @returns For each write of the batch, `true` when it changed the store.
   * @throws DatastoreRefusal when a row breaks a rule, and VersionConflictError when a row has a newer version
   */
  write(batch: readonly DatastoreWrite[], options?: StorageWriteOptions): Promise<readonly boolean[]>;
  /**
   * This method gives the result of a `query/1` document with the names of a person. A bad document gives its problems.
   * A `ref` column joins the `_id` of its table, or a `ref` column of the same table.
   * The store does the first steps of the query, and the core does each later step on `CORE_ROWS` rows at most.
   *
   * @throws DatastoreRefusal when no program does a part of the query
   */
  query(query: unknown): Promise<QueryResult>;
  /**
   * This method gives the plan of a `query/1` document: the program that does each step. It reads no row.
   *
   * @throws DatastoreRefusal when no program does a part of the query
   */
  explain(query: unknown): Promise<QueryExplanation>;
  /**
   * This function tells if the store filters a table with a plain condition: `true`, or the reason why not. It takes the
   * stored name of the table. A store that does not read its rows in pages gives nothing.
   */
  readonly takesOf: ConditionTakers;
  /**
   * This method gives the best rows of an index: by the words of its texts, or by the nearest vectors. An equal score keeps
   * the order of the ids.
   *
   * @throws DatastoreRefusal with the code `WRONG_MODEL` when the vector is not from the model of the index
   */
  search(request: SearchRequest): Promise<SearchResult>;
  /**
   * This method changes the catalog with typed changes. It writes the changed records of the catalog in one commit, and no
   * row. A change that makes a rule stricter gives problems when a row in the store breaks the new rule.
   *
   * @throws DatastoreRefusal with the code `NO_CAPABILITY` when no program does a part of the change. The code is
   *   `TOO_MANY_ROWS` when the core cannot read the rows of a stricter rule, and `OLD_DEFINITIONS` for a different `base`.
   */
  change(changes: readonly C[], options?: ChangeOptions): Promise<CatalogChange>;
  /** This field is `true` when the adapter has a reader of the definitions of its store. */
  readonly readsDefinitions: boolean;
  /**
   * This method reads the definitions that the store has at this time, for an import or for a drift check. The names in them are the
   * names of the store.
   *
   * @throws DatastoreRefusal with the code `NO_DEFINITIONS` when the adapter has no reader
   */
  definitions(): Promise<StoreDefinitions>;
  /**
   * This method reads the features of the store, for example its views, checks and triggers. It also gives the tables that the
   * catalog does not have. A feature that the catalog has keeps its id and its name.
   *
   * @throws DatastoreRefusal with the code `NO_CAPABILITY` when the store has no features
   */
  features(): Promise<readonly FeatureRecord[]>;
  /** The texts in the language of the store. */
  readonly native: Native;
  /** This method closes the datastore and its adapter. After it, each call fails with a `DatastoreClosedError`. */
  close(): Promise<void>;
}

/** The fields of a record that do not change. A link has no stored name. */
interface KeptFields {
  readonly id: string;
  readonly stored?: string;
}

/** This function gives each problem of a new catalog that the rules of a catalog do not find, because they read one catalog. */
function historyProblems(before: Catalog, after: Catalog): string[] {
  return COLLECTION_NAMES.flatMap((kind) => {
    const next = new Map((recordsIn(after, kind) as readonly KeptFields[]).map((record) => [record.id, record]));
    return (recordsIn(before, kind) as readonly KeptFields[]).flatMap(({ id, stored }) => {
      const record = next.get(id);
      if (record === undefined) return [`The record ${id} is not in the new catalog. A drop keeps the record`];
      return record.stored === stored ? [] : [`The stored name of the record ${id} changed. A stored name does not change`];
    });
  });
}

/** This function gives the rows of a catalog by collection, in the form of the rows of a store. */
const recordRows = (catalog: Catalog): [collection: string, rows: DatastoreRow[]][] => Object.entries(catalogRows(catalog)).map(([collection, rows]) => [collection, rows.map(({ id, cells }) => ({ id, values: cells }))]);

/** This function gives the problem of the form of a row, or nothing. A patch can give a row with more fields. */
function formProblem(row: DatastoreRow, id: string): string | undefined {
  if (row.id !== id) return "the id of the row is not the id of the write";
  if (!isRecord(row.values)) return "the row has no object of cells in values";
  return Object.keys(row).every((key) => key === "id" || key === "values") ? undefined : "the row has a field that is not id or values";
}

/** This function gives the words of the row problems of a change. Each column or field and each kind of problem has one text, with the count of its rows. */
function rowWords(rows: readonly RowProblem[], catalog: Catalog): string[] {
  const documents = new Set(recordsIn(catalog, "containers").map(({ id }) => id));
  const names = new Map([...catalog.tables, ...catalog.columns, ...recordsIn(catalog, "containers"), ...recordsIn(catalog, "fields"), ...recordsIn(catalog, "rules")].map(({ id, name }) => [id, name]));
  const counts = new Map<string, number>();
  for (const { table, column, rule, problem } of rows) {
    const [part, whole] = documents.has(table) ? ["field", "container"] : ["column", "table"];
    const words = `${column === undefined ? "" : `The ${part} "${names.get(column)}" of `}${column === undefined ? "The" : "the"} ${whole} "${names.get(table)}": ${problem}${rule === undefined ? "" : ` "${names.get(rule)}"`}`;
    counts.set(words, (counts.get(words) ?? 0) + 1);
  }
  return [...counts].map(([words, count]) => `${words} (${count} ${count === 1 ? "row" : "rows"})`);
}

/**
 * This function opens a store.
 *
 * @throws DatastoreRefusal with the code `BAD_CATALOG` or `BAD_ADAPTER`
 */
export function openDatastore<C = never, P = unknown>(options: DatastoreOptions<C, P>): Datastore<C> {
  const { adapter, changes: language } = options;
  const { capabilities, system } = adapter;
  const wrong = checkCatalog(options.catalog).problems;
  if (wrong.length > 0) throw new DatastoreRefusal("BAD_CATALOG", `The catalog breaks a rule: ${wrong.map(({ message }) => message).join(". ")}`);
  const badForms = [...documentFormProblems(options.catalog), ...graphFormProblems(options.catalog)];
  if (badForms.length > 0) throw new DatastoreRefusal("BAD_CATALOG", `The catalog has a container that no store can hold: ${badForms.join(" ")}`);
  const bad = adapterProblems(adapter);
  if (bad.length > 0) throw new DatastoreRefusal("BAD_ADAPTER", `The capability list of the adapter is not correct: ${bad.map(({ capability, problem }) => `${capability}: ${problem}`).join(". ")}`);

  const telemetry = datastoreTelemetry(system, isDatastoreRefusal);
  /** This function does one call to the store: its span, and its fault in the form of `StoreFault`. */
  const inStore = <T>(work: StoreWork, operation: string, run: () => Promise<T>, more?: StoreCallOptions): Promise<T> => telemetry.store(operation, () => withFaults(work, run), more);
  // One write at a time: the rules of the core read the rows, and no other write changes them before the commit.
  const inOrder = serial();
  const level = (id: CapabilityId) => capabilities[id].level;
  const need = (id: CapabilityId): void => {
    if (level(id) === "none") throw noCapability(id, capabilities);
  };
  /** This function refuses a batch that the store cannot do in one step: of one record, of one container, or of many of them. */
  const needBatch = (writes: readonly StoreWrite[]): void => {
    if (new Set(writes.map((write) => write.collection)).size > 1) need("commit");
    else need(writes.length > 1 ? "one-container" : "one-record");
  };
  /** This function refuses a write to a store that is open for reads only. */
  const needWrites = (): void => {
    if (adapter.readOnly !== undefined) throw new DatastoreRefusal("READ_ONLY", `The store is open for reads only. ${adapter.readOnly}`);
  };
  let catalog = options.catalog;
  let schema = querySchemaOf(catalog);
  // The rows of the files come from the buckets, and each other collection is a collection of the store.
  const store = storeTables(adapter, (stored) => schema.byStored.get(stored));
  let isClosed = false;
  const checkOpen = (): void => {
    if (isClosed) throw new DatastoreClosedError("datastore", { system });
  };
  /**
   * This function gives the name of a table in the telemetry: its id. The stored name is the first name that a person gave,
   * so it is not in a signal. The names of the tables of the catalog are the same in each store.
   */
  const signalName = (stored: string): string | undefined => schema.byStored.get(stored)?.record.id ?? (stored.startsWith(CATALOG_PREFIX) ? stored : undefined);

  const tableOf = (name: string): TableView => {
    const table = schema.byId.get(name) ?? schema.byName.get(name);
    if (table === undefined) throw new DatastoreRefusal("NO_TABLE", `The catalog has no live table ${name}`);
    return table;
  };

  /**
   * This function reads the rows of collections for the core, and refuses more than `CORE_ROWS` rows. A store with narrowed
   * reads gets the conditions of the query. `others` is the count of the records that the core has for the query already.
   */
  const readForCore = async (collections: readonly string[], conditions: ReadonlyMap<string, readonly StoreCondition[]> = new Map(), others = 0): Promise<Map<string, readonly DatastoreRow[]> | undefined> => {
    let total = others;
    const rows = new Map<string, readonly DatastoreRow[]>();
    const whole: string[] = [];
    for (const name of collections) {
      const select = store.selectOf(name);
      if (select === undefined) {
        whole.push(name);
        continue;
      }
      const read = { collection: name, where: conditions.get(name) ?? [], maxRows: CORE_ROWS - total };
      const some = await inStore("read", "select", () => select(read), { table: signalName(name) });
      rows.set(name, some);
      total += some.length;
      if (total > CORE_ROWS) return undefined;
    }
    for (const name of whole) total += await inStore("read", "size", () => store.collection(name).size(), { table: signalName(name) });
    if (total > CORE_ROWS) return undefined;
    for (const name of whole) rows.set(name, await inStore("read", "getAll", () => store.collection(name).getAll(), { table: signalName(name) }));
    telemetry.coreRows([...rows.values()].reduce((count, some) => count + some.length, 0));
    return rows;
  };

  const reads = {
    all: async (collection: string, capability: "values" | "unique" | "keys") => {
      const rows = await readForCore([collection]);
      if (rows === undefined) throw new DatastoreRefusal("TOO_MANY_ROWS", `The core checks ${capability} on ${CORE_ROWS} rows at most, and the table has more`, { capability });
      return rows.get(collection)!;
    },
    some: async (collection: string, ids: readonly string[]) => {
      const rows = await inStore("read", "getBatch", () => store.collection(collection).getBatch([...ids]), { table: signalName(collection) });
      telemetry.coreRows(rows.size);
      return rows;
    },
  };

  /** This function gives a batch to the store. The span has the name of the table when all the writes are for one table. */
  const send = (work: StoreWork, writes: readonly StoreWrite[], origin?: StorageWriteOptions): Promise<readonly boolean[]> => {
    const [first, ...others] = new Set(writes.map((write) => write.collection));
    return inStore(work, "write", () => adapter.write(writes, origin), { batch: writes.length, table: others.length > 0 ? undefined : signalName(first!) });
  };

  /** The rules that the core holds for this store. */
  const coreRules: CoreRules = { values: level("values") === "core", rules: level("define-rule") === "core", unique: level("unique") === "core", keys: level("keys") === "core" };

  /** The rules that the core holds for the rows of a change of the catalog. */
  const changeRules: CoreRules = { values: level("define-type") === "core", rules: level("define-rule") === "core", unique: level("define-key") === "core", keys: level("define-link") === "core" };

  /** The rules of a dry run. The store does no commit, so the core holds the rules of the store too. */
  const dryRules: CoreRules = { values: level("define-type") !== "none", rules: level("define-rule") !== "none", unique: level("define-key") !== "none", keys: level("define-link") !== "none" };

  /** This function finds the rows that break a rule of the next catalog. A dry run leaves a table that is too large for the core to the store. */
  const rowsAgainst = async (next: Schema, dryRun: boolean): Promise<{ readonly rows: readonly RowProblem[]; readonly unchecked: boolean }> => {
    const problems = async (rules: CoreRules): Promise<readonly RowProblem[]> => (Object.values(rules).some(Boolean) ? changedRowProblems(schema, next, new Set(catalog.tables.map(({ id }) => id)), rules, reads) : []);
    if (!dryRun) return { rows: await problems(changeRules), unchecked: false };
    try {
      return { rows: await problems(dryRules), unchecked: false };
    } catch (error) {
      if (!(error instanceof DatastoreRefusal) || error.code !== "TOO_MANY_ROWS") throw error;
      return { rows: await problems(changeRules), unchecked: true };
    }
  };

  /** This function does a batch. The caller is in the queue of the writes. */
  const writeNow = async (batch: readonly DatastoreWrite[], origin: StorageWriteOptions | undefined): Promise<readonly boolean[]> => {
    checkOpen();
    needWrites();
    const own = batch.map((write) => {
      const table = tableOf(write.table);
      const { table: _name, ...rest } = write;
      if (table.source?.readOnly !== undefined) throw new DatastoreRefusal("READ_ONLY", `The table takes no write. ${table.source.readOnly}`);
      if (write.type !== "clear" && write.expectedVersion !== undefined) need("version");
      if (write.type === "set") {
        const problem = formProblem(write.row, write.id);
        if (problem !== undefined) throw new DatastoreRefusal("BAD_ROWS", `A row has a wrong form: ${problem}`, { problems: [{ capability: "values", table: table.record.id, row: write.id, problem }] });
      }
      return { table, write: { ...rest, collection: table.record.stored } as StoreWrite };
    });
    if (own.length === 0) return [];
    needBatch(own.map(({ write }) => write));
    const checked = await checkWrites(schema, coreRules, reads, own);
    if (!checked.ok) {
      throw new DatastoreRefusal("BAD_ROWS", `A row breaks a rule of the catalog: ${[...new Set(checked.problems.map(({ problem }) => problem))].join(". ")}`, { problems: checked.problems });
    }
    needBatch(checked.writes);
    const done = await send("write", checked.writes, origin);
    return done.slice(0, own.length);
  };

  /** This function observes a write and puts it in the queue. */
  const inWrite = <T>(run: () => Promise<T>, rowsOf: (value: T) => number): Promise<T> =>
    telemetry.operation("write", () => inOrder(run), (value) => ({ outcome: "ok", spanAttributes: { [DATASTORE_ATTRIBUTES.rows]: rowsOf(value) } }));
  const changedRows = (done: readonly boolean[]): number => done.filter(Boolean).length;
  const write = (batch: readonly DatastoreWrite[], origin?: StorageWriteOptions) => inWrite(() => writeNow(batch, origin), changedRows);

  const collection = (name: string): CollectionStorage<DatastoreRow> => {
    checkOpen();
    const view = tableOf(name);
    sourceNeeds([view]).forEach(need);
    const { id: table, stored } = view.record;
    const source = store.collection(stored);
    let ended = false;
    const open = (): void => {
      checkOpen();
      if (ended) throw new DatastoreClosedError("collection", { system, table });
    };
    /** This function makes a read of the collection: one call to the store. */
    const read =
      <A extends unknown[], R>(operation: string, run: (...args: A) => Promise<R>) =>
      async (...args: A): Promise<R> => {
        open();
        tableOf(table);
        return inStore("read", operation, () => run(...args), { alone: true, table });
      };
    const save = async (batch: readonly DatastoreWrite[], origin?: StorageWriteOptions): Promise<readonly boolean[]> => {
      open();
      return write(batch, origin);
    };
    const expected = (writeOptions: StorageItemWriteOptions | undefined) => (writeOptions?.expectedVersion === undefined ? {} : { expectedVersion: writeOptions.expectedVersion });
    const { getEntries, getIds, getChangesSince, query: select, getMetadata } = source;
    return {
      get: read("get", (id) => source.get(id)),
      getAll: read("getAll", () => source.getAll()),
      getBatch: read("getBatch", (ids) => source.getBatch(ids)),
      find: read("find", (predicate) => source.find(predicate)),
      has: read("has", (id) => source.has(id)),
      size: read("size", () => source.size()),
      ...(getEntries && { getEntries: read("getEntries", () => getEntries.call(source)) }),
      ...(getIds && { getIds: read("getIds", () => getIds.call(source)) }),
      ...(getChangesSince && { getChangesSince: read("getChangesSince", (since?: string) => getChangesSince.call(source, since)) }),
      ...(select && { query: read("query", (...args: Parameters<typeof select>) => select.apply(source, args)) }),
      ...(getMetadata && { getMetadata: read("getMetadata", () => getMetadata.call(source)) }),
      ...(level("feed") === "store" && view.source?.shape !== "file" && {
        observe: (observer) => {
          open();
          return adapter.observe!((changes) => {
            const own = changes.filter((change) => change.collection === stored).map(({ collection: _stored, ...change }) => change);
            if (own.length > 0) observer(own);
          });
        },
      }),
      set: async (id, row, writeOptions) => {
        await save([{ type: "set", table, id, row, ...expected(writeOptions) }], writeOptions);
      },
      delete: async (id, writeOptions) => (await save([{ type: "delete", table, id, ...expected(writeOptions) }], writeOptions))[0]!,
      clear: async (writeOptions) => {
        await save([{ type: "clear", table }], writeOptions);
      },
      setBatch: async (items, writeOptions) => {
        // The last row of an id wins, and an expected version is for the row before the batch.
        const rows = new Map(items);
        const versions = new Map(writeOptions?.expectedVersions);
        await save([...rows].map(([id, row]) => ({ type: "set", table, id, row, ...(versions.has(id) ? { expectedVersion: versions.get(id)! } : {}) })), writeOptions);
      },
      deleteBatch: async (ids, writeOptions) => changedRows(await save([...new Set(ids)].map((id) => ({ type: "delete", table, id })), writeOptions)),
      patch: async (id, fields, writeOptions) => {
        open();
        return inWrite(
          async () => {
            checkOpen();
            const row = await inStore("read", "get", () => source.get(id), { table });
            const next = filters.applyPatch(row ?? {}, fields) as unknown as DatastoreRow;
            if (row === undefined) return undefined;
            await writeNow([{ type: "set", table, id, row: next }], writeOptions);
            // The write is in the store at this point, so a fault of this read does not tell that nothing changed.
            return withFaults("write", () => source.get(id));
          },
          (row) => (row === undefined ? 0 : 1),
        );
      },
      close: async () => {
        ended = true;
      },
    };
  };

  /** This function gives the live containers of the catalog. */
  const liveContainers = (): ContainerRecord[] => recordsIn(catalog, "containers").filter(isLive);
  const twoNames = (name: string) => new DatastoreRefusal("NO_TABLE", `The catalog has two live containers with the name ${name}. Use the id of the container`);

  /** This function gives a container of a shape to the functions of its keys, its files, its documents or its graph. */
  const containerHost = <S>(name: string, shape: "key" | "file" | "document" | "graph", source: (container: StoreContainer, record: () => ContainerRecord) => S): ContainerHost<S> => {
    checkOpen();
    need(`${shape}-value`);
    const live = (): ContainerRecord[] => liveContainers().filter((record) => record.shape === shape);
    const byId = live().find((record) => record.id === name);
    const found = byId === undefined ? live().filter((record) => record.name === name) : [byId];
    if (found.length > 1) throw twoNames(name);
    const first = found[0];
    if (first === undefined) throw new DatastoreRefusal("NO_TABLE", `The catalog has no live container of the shape ${shape} with the name ${name}`);
    const { id, stored } = first;
    const record = (): ContainerRecord => {
      checkOpen();
      const now = live().find((one) => one.id === id);
      if (now === undefined) throw new DatastoreRefusal("NO_TABLE", `The catalog has no live container ${id}`);
      return now;
    };
    return {
      source: source({ id, stored }, record),
      need,
      level,
      record,
      read: (operation, run) => inStore("read", `${shape}.${operation}`, run, { alone: true, table: id }),
      write: (operation, check) =>
        telemetry.operation(
          "write",
          async () => {
            const run = check();
            needWrites();
            return inStore("write", `${shape}.${operation}`, run, { table: id });
          },
          // A delete of a record that is not there changes nothing.
          (value) => ({ outcome: "ok", spanAttributes: { [DATASTORE_ATTRIBUTES.rows]: Number(value !== false) } }),
        ),
    };
  };

  /** This function gives the documents of a container. */
  const documents = (name: string): Documents => {
    const formOf = (record: () => ContainerRecord) => (): DocumentForm => documentForms(catalog).get(record().id)!;
    const host = containerHost(name, "document", (container, record) => adapter.documents!(container, formOf(record)));
    return documentsOf({ ...host, form: formOf(host.record), query: (value) => queryDocuments(host, value) });
  };

  /**
   * This function reads the records of a container for the steps of a query, page by page. It gives one record more than
   * `CORE_ROWS` at most, and the caller then stops the query.
   */
  const readForQuery = async <E>(table: string, operation: string, list: (page: StorePage) => Promise<readonly E[]>, nameOf: (entry: E) => string): Promise<readonly E[]> => {
    const entries: E[] = [];
    for (;;) {
      const limit = Math.min(PAGE_LIMIT, CORE_ROWS + 1 - entries.length);
      const page = await inStore("read", operation, () => list({ limit, ...(entries.length === 0 ? {} : { after: nameOf(entries.at(-1)!) }) }), { table });
      entries.push(...page);
      if (page.length < limit || entries.length > CORE_ROWS) break;
    }
    telemetry.coreRows(entries.length);
    return entries;
  };

  /** This function does a query over the documents of a container. The store does each step, or the core reads the documents and does each step. */
  const queryDocuments = ({ record, source }: ContainerHost<StoreDocuments>, value: unknown): Promise<QueryResult> => {
    let steps: readonly PlanStep[] = [];
    return telemetry.operation(
      "query",
      async (): Promise<QueryResult> => {
        const { id } = record();
        need("nested");
        const plan = prepareDocumentQuery(value, catalog, id);
        if (!plan.ok) return plan;
        // A total that no store knows is for the core, as in a query over tables.
        const byStore = level("nested") === "store" && storeKnows(plan.work.query);
        steps = stepsOfPlan(plan, byStore ? "store" : "core");
        if (byStore) return resultOfRows(plan, await inStore("read", "document.query", () => source.query!(plan), { table: id }));
        return finishDocuments(plan, await readForQuery(id, "document.list", (page) => source.list!(page), (entry) => entry.id));
      },
      reportOf(() => steps),
    );
  };

  /** This function gives the nodes and the edges of a container. */
  const graph = (name: string): GraphData => {
    const formOf = (record: () => ContainerRecord) => (): GraphForm => graphForms(catalog).get(record().id)!;
    const host = containerHost(name, "graph", (container, record) => adapter.graph!(container, formOf(record)));
    return graphOf({ ...host, form: formOf(host.record), catalog: () => catalog });
  };

  /** This function reads the records of a changed container page by page, and refuses more than `CORE_ROWS` of them. */
  const eachForCore = async <E extends DocumentEntry>(table: string, operation: string, what: string, list: (page: { readonly limit: number; readonly after?: string }) => Promise<readonly E[]>, check: (entry: E) => void): Promise<void> => {
    let after: string | undefined;
    for (let count = 0; ; ) {
      const page = await inStore("read", operation, () => list({ limit: PAGE_LIMIT, ...(after === undefined ? {} : { after }) }), { table });
      count += page.length;
      if (count > CORE_ROWS) throw new DatastoreRefusal("TOO_MANY_ROWS", `The core checks the ${what} of a changed container on ${CORE_ROWS} ${what} at most, and the container has more`, { capability: "define-rule" });
      telemetry.coreRows(page.length);
      page.forEach(check);
      after = page.at(-1)?.id;
      if (page.length < PAGE_LIMIT) return;
    }
  };

  /** This function gives the documents of the store that break a stricter container of a new catalog. A new container has no documents. */
  const documentChangeProblems = async (next: Catalog): Promise<RowProblem[]> => {
    const problems: RowProblem[] = [];
    const [known, kept] = [documentForms(catalog), new Set(recordsIn(catalog, "containers").map(({ id }) => id))];
    for (const [id, form] of documentForms(next)) {
      const old = known.get(id);
      // A restored container can have documents of its old form, so the core reads them.
      if (!kept.has(id) || (old !== undefined && permitsAll(old, form))) continue;
      need("document-list");
      const source = adapter.documents!({ id, stored: form.stored }, () => form);
      const keys = form.keys.map((key) => ({ key, seen: new Set<string>() }));
      const check = ({ id: row, value }: DocumentEntry): void => {
        problems.push(...documentProblems(form, value).map((problem): RowProblem => ({ capability: "values", table: id, row, ...problem })));
        for (const { key, seen } of keys) {
          const text = keyText(key.fields, value);
          if (text === undefined) continue;
          if (seen.has(text)) problems.push({ capability: "unique", table: id, row, problem: "two documents have the values of a key" });
          seen.add(text);
        }
      };
      await eachForCore(id, "document.list", "documents", (page) => source.list!(page), check);
    }
    return problems;
  };

  /** This function gives the nodes and the edges of the store that break a stricter kind of a new catalog. A new kind has none. */
  const graphChangeProblems = async (next: Catalog): Promise<RowProblem[]> => {
    const problems: RowProblem[] = [];
    const known = new Map([...graphForms(catalog).values()].flatMap(({ kinds }) => kinds.map((kind) => [kind.id, kind])));
    const [fields, relations] = (["fields", "relations"] as const).map((collection) => new Set(recordsIn(catalog, collection).map(({ id }) => id))) as [Set<string>, Set<string>];
    for (const [id, form] of graphForms(next)) {
      for (const kind of form.kinds) {
        const old = known.get(kind.id);
        // A restored kind can have nodes and edges of its old form, so the core reads them.
        if (!fields.has(kind.id) || (old !== undefined && permitsKind(old, kind, relations))) continue;
        need("graph-list");
        // The edges of a dropped relation are in the store until the change, so the read has the old pairs too.
        const pairs = new Map([...(old?.pairs ?? []), ...kind.pairs].map((pair) => [pair.id, pair]));
        const both: GraphKind = { ...kind, pairs: [...pairs.values()] };
        const source = adapter.graph!({ id, stored: form.stored }, () => ({ ...form, kinds: [both] }));
        const seen = new Set<string>();
        await eachForCore(
          id,
          "graph.list",
          `${kind.kind}s`,
          (page) => source.list!(kind.id, page),
          ({ id: row, value, ends }) => {
            const twice = (text: string, problem: string): void => {
              if (seen.has(text)) problems.push({ capability: "unique", table: id, row, column: kind.id, problem });
              seen.add(text);
            };
            problems.push(...entryProblems(id, kind, row, value));
            for (const key of kind.form.keys) {
              const text = keyText(key.fields, value);
              if (text !== undefined) twice(canonicalJson([key.id, text]), `two ${kind.kind}s have the values of a key`);
            }
            if (ends === undefined) return;
            const pair = kind.pairs.find((one) => one.id === ends.relation);
            if (pair === undefined) problems.push({ capability: "keys", table: id, row, column: kind.id, problem: NO_PAIR });
            else for (const end of onceOf(pair)) twice(canonicalJson([pair.id, end, ends[end]]), "two edges have one node, and the relation permits one edge");
          },
        );
      }
    }
    return problems;
  };

  /** This function gives a query to the store, with the stored names of its tables. */
  const runInStore = ({ tables, fields }: PreparedQuery, plan: Pick<StorePlan, "query" | "maxRows">) => {
    const names = Object.fromEntries(
      tables.map(([name, { record, columns }]) => [
        name,
        { collection: record.stored, columns: Object.fromEntries(fields.get(name)!.map(({ name: field, ...type }, index) => [field, { stored: columns[index]!.stored, ...type }])) },
      ]),
    );
    const only = tables.length === 1 ? tables[0]![1].record.id : undefined;
    return inStore("read", "query", () => adapter.run!({ ...plan, tables: names }), { table: only });
  };

  /** This function reads the entries of a container of keys for the core. */
  const readKeys = ({ id, stored }: ContainerRecord): Promise<readonly NamedKeyEntry[]> => {
    const source = adapter.keySpace!({ id, stored });
    return readForQuery(id, "key.entries", (page) => source.entries!(page), ({ key }) => key);
  };

  /** This function reads the rows of the tables of a query, and does each step in the core. */
  const runInCore = async (prepared: PreparedQuery): Promise<QueryResult> => {
    const { query: document, tables, fields } = prepared;
    const found = conditionsOf(prepared);
    const conditions = new Map(tables.map(([name, { record }]) => [record.stored, (found.get(name) ?? []).map(({ condition }) => condition)]));
    const keyed = new Map<string, readonly NamedKeyEntry[]>();
    const load = async (): ReturnType<typeof readForCore> => {
      let count = 0;
      for (const [name, { container }] of tables) {
        if (container === undefined) continue;
        const entries = await readKeys(container);
        keyed.set(name, entries);
        count += entries.length;
      }
      return count > CORE_ROWS ? undefined : readForCore(tables.flatMap(([, { record, container }]) => (container === undefined ? [record.stored] : [])), conditions, count);
    };
    // Two reads can have a commit between them, so a query over many tables waits for its place in the queue.
    const stored = await (tables.length > 1 ? inOrder(load) : load());
    if (stored === undefined) return tooManyRows("the tables of the query have more");
    const data = new Map(
      tables.map(([name, { record, columns, container }]): [string, QueryTableData] => [
        name,
        container !== undefined
          ? { fields: fields.get(name)!, rows: keyed.get(name)!.map(({ key, value }) => ({ id: key, values: { ...keyParts(container.keyPattern, key), [VALUE_COLUMN]: value } })) }
          : { fields: fields.get(name)!, rows: stored.get(record.stored)!.map(({ id, values }) => ({ id, values: Object.fromEntries(columns.map((column) => [column.name, values[column.stored]])) })) },
      ]),
    );
    return evaluateQuery(document, data, filters, { rows: CORE_ROWS });
  };

  /** This function does the later steps of a query in the core, over the rows that the store gives. */
  const runAfterStore = async (prepared: PreparedQuery, first: StorePlan["query"], later: CoreWork): Promise<QueryResult> => {
    const rows = await runInStore(prepared, { query: first, maxRows: CORE_ROWS });
    if (rows.length <= CORE_ROWS) telemetry.coreRows(rows.length);
    return finishInCore(prepared.columns, later, rows);
  };

  /** This function gives the report of a query, with the steps of its plan. */
  const reportOf =
    (steps: () => readonly PlanStep[]) =>
    (result: QueryResult): CallReport => ({ outcome: result.ok ? "ok" : "problems", spanAttributes: { ...planAttributes(steps()), ...(result.ok ? { [DATASTORE_ATTRIBUTES.rows]: result.rows.length } : {}) } });

  const query = (value: unknown): Promise<QueryResult> => {
    let steps: readonly PlanStep[] = [];
    return telemetry.operation(
      "query",
      async (): Promise<QueryResult> => {
        checkOpen();
        const prepared = prepareQuery(value, schema);
        if (!prepared.ok) return prepared;
        const plan = planQuery(prepared, capabilities);
        steps = plan.steps;
        if (plan.store === undefined) return runInCore(prepared);
        if (plan.core !== undefined) return runAfterStore(prepared, plan.store, plan.core);
        return { ok: true, columns: prepared.columns, rows: await runInStore(prepared, { query: plan.store }) };
      },
      reportOf(() => steps),
    );
  };

  const explain = (value: unknown): Promise<QueryExplanation> =>
    telemetry.operation(
      "explain",
      async (): Promise<QueryExplanation> => {
        checkOpen();
        const prepared = prepareQuery(value, schema);
        return prepared.ok ? explainPrepared(prepared, capabilities, store.takesOf) : prepared;
      },
      (answer) => (answer.ok ? { outcome: "ok", spanAttributes: planAttributes(answer.steps) } : { outcome: "problems" }),
    );

  const search = (request: SearchRequest): Promise<SearchResult> =>
    telemetry.operation(
      "search",
      async () => {
        checkOpen();
        const target = searchTarget(catalog, tableOf(request.table), request);
        need(target.capability);
        const { stored } = target.table.record;
        const rows = await readForCore([stored]);
        if (rows === undefined) throw new DatastoreRefusal("TOO_MANY_ROWS", `The core ranks ${CORE_ROWS} rows at most, and the table has more`, { capability: target.capability });
        return searchRows(target, rows.get(stored)!, request);
      },
      ({ rows }) => ({ outcome: "ok", spanAttributes: { [DATASTORE_ATTRIBUTES.rows]: rows.length } }),
    );

  /** This function reads the records of the catalog that the store has: for each collection, its rows by id. */
  const storedRecords = async (name: string): Promise<Map<string, DatastoreRow>> => new Map((await inStore("read", "getAll", () => adapter.collection(name).getAll(), { table: name })).map((row) => [row.id, row]));

  /**
   * This function gives the writes of the records that the store does not have. It finds a catalog that another program
   * changed. A record that already has its new form is no conflict, so the same change can start again after a fault.
   */
  const recordWrites = async (next: Catalog): Promise<StoreWrite[]> => {
    const writes: StoreWrite[] = [];
    const conflicts: filters.VersionConflict[] = [];
    const before = new Map(recordRows(catalog));
    for (const [name, rows] of recordRows(next)) {
      const known = new Map(before.get(name)!.map((row) => [row.id, canonicalJson(row)]));
      const wanted = new Map(rows.map((row) => [row.id, canonicalJson(row)]));
      const stored = await storedRecords(name);
      for (const [id, row] of stored) {
        if (![known.get(id), wanted.get(id)].includes(canonicalJson(row))) conflicts.push({ id, expected: null, found: true, value: row });
      }
      for (const row of rows) {
        const current = stored.get(row.id);
        if (current !== undefined && canonicalJson(current) === wanted.get(row.id)) continue;
        const version = current === undefined ? null : adapter.versionOf?.(current);
        writes.push({ type: "set", collection: name, id: row.id, row, ...(level("version") === "store" && version !== undefined ? { expectedVersion: version } : {}) });
      }
    }
    if (conflicts.length > 0) throw new filters.VersionConflictError(conflicts);
    return writes;
  };

  /** This function tells if the store has each record of a catalog. A read that fails tells nothing. */
  const hasRecords = async (next: Catalog): Promise<boolean> => {
    try {
      for (const [name, rows] of recordRows(next)) {
        const stored = await storedRecords(name);
        if (!rows.every((row) => canonicalJson(stored.get(row.id) ?? null) === canonicalJson(row))) return false;
      }
      return true;
    } catch {
      return false;
    }
  };

  /**
   * This function commits the records of the next catalog. When the store lost only its answer, a read finds the commit, and
   * the change is done. A read that does not find it proves nothing, because the store can do the commit later.
   */
  const sendRecords = async (writes: readonly StoreWrite[], next: Catalog): Promise<void> => {
    try {
      await send("definitions", writes);
    } catch (error) {
      if ((error as Partial<StoreFault>).changed !== "unknown" || !(await hasRecords(next))) throw error;
    }
  };

  /** This function changes the store for a new catalog. It gives the refusal of a store whose rows break the new rules. The store then stays as it was. */
  const reshape = async (next: Catalog): Promise<DatastoreRefusal | undefined> => {
    if (adapter.reshape === undefined) return undefined;
    try {
      await inStore("definitions", "reshape", () => adapter.reshape!({ before: catalog, after: next }));
    } catch (error) {
      if (error instanceof DatastoreRefusal && error.code === "BAD_ROWS") return error;
      throw error;
    }
    return undefined;
  };

  const change = (changes: readonly C[], { base, dryRun = false }: ChangeOptions = {}): Promise<CatalogChange> =>
    telemetry.operation(
      dryRun ? "check" : "change",
      () =>
        inOrder(async (): Promise<CatalogChange> => {
          checkOpen();
          needWrites();
          if (language === undefined) throw new DatastoreRefusal("NO_CHANGE_LANGUAGE", "The datastore is open without a language of changes: give openDatastore the option changes");
          if (base !== undefined && base !== catalogHash(catalog)) throw new DatastoreRefusal("OLD_DEFINITIONS", "The catalog of the store is not the catalog that the changes are for. Read the catalog again");
          const applied = language.apply(catalog, changes);
          if (isErr(applied)) return { ok: false, problems: applied.error.map((problem) => language.problemText(problem)) };
          const next = applied.value;
          const problems = [...historyProblems(catalog, next), ...checkCatalog(next).problems.map(({ message }) => message)];
          if (problems.length > 0) return { ok: false, problems };
          const forms = formProblems(catalog, next);
          if (forms.length > 0) return { ok: false, problems: forms };
          const needs = changeNeeds(catalog, next);
          needs.forEach(need);
          const feature = needs.find((id) => id.startsWith("feature-"));
          if (feature !== undefined && options.features !== true) throw new DatastoreRefusal("NO_RIGHT", "The host gives no right to change the features of the store: give openDatastore the option features", { capability: feature });
          const nextSchema = querySchemaOf(next);
          const { rows: tableRows, unchecked } = await rowsAgainst(nextSchema, dryRun);
          const rows = [...tableRows, ...(await documentChangeProblems(next)), ...(await graphChangeProblems(next))];
          if (rows.length > 0) return { ok: false, problems: rowWords(rows, next), rows };
          const writes = await recordWrites(next);
          if (dryRun) return { ok: true, catalog: next, records: writes.length, ...(unchecked && { unchecked }) };
          const bad = await reshape(next);
          if (bad !== undefined) return { ok: false, problems: [bad.message], ...(bad.problems.length === 0 ? {} : { rows: bad.problems }) };
          if (writes.length > 0) await sendRecords(writes, next);
          catalog = next;
          schema = nextSchema;
          telemetry.changed(writes.length);
          return { ok: true, catalog, records: writes.length };
        }),
      (result) => ({ outcome: result.ok ? "ok" : "problems", spanAttributes: result.ok ? { [DATASTORE_ATTRIBUTES.rows]: result.records } : { [DATASTORE_ATTRIBUTES.problems]: result.problems.length } }),
    );

  /** The features that an SQL store has. A store with no such line has no features. */
  const features = (): Promise<readonly FeatureRecord[]> =>
    telemetry.operation(
      "features",
      async () => {
        checkOpen();
        need("feature-table");
        return featureRecords(catalog, system, await inStore("read", "features", () => adapter.features!()));
      },
      (found) => ({ outcome: "ok", spanAttributes: { [DATASTORE_ATTRIBUTES.rows]: found.length } }),
    );

  const native = nativeOf({
    system: adapter.system,
    send: (mode, ...call) => inStore(mode, `native-${mode}`, () => adapter.native![mode](...call)),
    options: options.native,
    check: (mode) => {
      checkOpen();
      need(`native-${mode}`);
      if (mode === "write") needWrites();
    },
    observe: (mode, run, rows) =>
      // A write waits for its place in the queue, because the rules of the core read the rows.
      telemetry.operation(`native-${mode}`, () => (mode === "write" ? inOrder(run) : run()), (value) => ({ outcome: "ok", spanAttributes: { [DATASTORE_ATTRIBUTES.rows]: rows(value) } })),
    isRefusal: isDatastoreRefusal,
    now: Date.now,
  });

  const keySpace = (name: string): KeySpace => keySpaceOf(containerHost(name, "key", (container) => adapter.keySpace!(container)));
  const bucket = (name: string): Bucket => bucketOf(containerHost(name, "file", (container) => adapter.bucket!(container)));

  /** This function finds a container of any shape, by its id or its name. */
  const placeOf = (name: string): { readonly id: string; readonly shape: ContainerData["shape"] } => {
    checkOpen();
    // The rows of the files are a table only for a query, so the data of such a container is its files.
    const all = [...[...schema.byId.values()].filter(({ source }) => source?.shape !== "file").map(({ record }) => ({ id: record.id, name: record.name, shape: "table" as const })), ...liveContainers().flatMap(({ id, name: other, shape }) => (shape === "key" || shape === "document" || shape === "file" ? [{ id, name: other, shape }] : []))];
    const byId = all.find(({ id }) => id === name);
    const found = byId === undefined ? all.filter((one) => one.name === name) : [byId];
    if (found.length > 1) throw twoNames(name);
    if (found[0] === undefined) throw new DatastoreRefusal("NO_TABLE", `The catalog has no live container ${name}`);
    return found[0];
  };

  const data = (name: string): ContainerData => {
    const { id, shape } = placeOf(name);
    if (shape === "key") return keyData(id, keySpace(id), level);
    if (shape === "document") return documentData(id, documents(id), level);
    if (shape === "file") return fileData(id, bucket(id), level);
    return tableData({ table: id, rows: collection(id), write: (batch) => write(batch), versionOf: (row) => adapter.versionOf?.(row), level });
  };

  /**
   * This function gives the write of a row for one operation of a transaction. A patch reads its row, and the write then has
   * the version of that row. A row that the transaction wrote before is in `written`.
   */
  const rowWrite = async (table: string, one: DataWrite, written: Pick<DatastoreWrite & { type: "set" }, "row"> | undefined): Promise<DatastoreWrite> => {
    const { id, expectedVersion } = one;
    const expected = expectedVersion === undefined ? {} : { expectedVersion };
    if (one.type === "delete") return { type: "delete", table, id, ...expected };
    if (one.type === "set") return { type: "set", table, id, row: { id, values: cellsOf(table, id, one.value) }, ...expected };
    if (written !== undefined) return { type: "set", table, id, row: { id, values: filters.applyPatch(written.row.values, one.fields) }, ...expected };
    const row = await inStore("read", "get", () => store.collection(schema.byId.get(table)!.record.stored).get(id), { table });
    if (row === undefined) return refuseEntry(table, id, "the row of a patch is not there");
    const version = level("version") === "none" ? undefined : adapter.versionOf?.(row);
    return { type: "set", table, id, row: { id, values: filters.applyPatch(row.values, one.fields) }, ...(version === undefined ? {} : { expectedVersion: version }), ...expected };
  };

  const transact = async (atLevel: TransactionLevel, writes: readonly DataWrite[]): Promise<readonly boolean[]> => {
    const places = writes.map(({ container }) => placeOf(container));
    checkLevel(atLevel, writes.length, new Set(places.map(({ id }) => id)).size);
    const other = places.find(({ shape }) => shape !== "table");
    if (other === undefined) {
      return inWrite(async () => {
        need(atLevel);
        const batch: DatastoreWrite[] = [];
        for (const [n, one] of writes.entries()) {
          const table = places[n]!.id;
          const before = batch.findLast((write) => write.table === table && write.type !== "clear" && write.id === one.id);
          if (before?.type === "delete" && one.type === "patch") return refuseEntry(table, one.id, "the row of a patch is not there");
          batch.push(await rowWrite(table, one, before?.type === "set" ? before : undefined));
        }
        return writeNow(batch, undefined);
      }, changedRows);
    }
    // A store writes one key, one document or one file as one step. No store of this contract writes two of them as one step.
    if (atLevel !== "one-record") throw new DatastoreRefusal("NO_CAPABILITY", `The store cannot do this: ${atLevel}. Each write of a ${other.shape} is its own commit.`, { capability: atLevel });
    const [one] = writes as readonly [DataWrite];
    const own = data(other.id);
    const expected = { expectedVersion: one.expectedVersion };
    if (one.type === "delete") return [await own.delete(one.id, expected)];
    if (one.type === "set") await own.write(one.id, one.value, expected);
    else if ((await own.patch(one.id, one.fields)) === undefined) return refuseEntry(other.id, one.id, "the record of a patch is not there");
    return [true];
  };

  const definitions = (): Promise<StoreDefinitions> =>
    telemetry.operation(
      "definitions",
      async () => {
        checkOpen();
        if (adapter.definitions === undefined) throw new DatastoreRefusal("NO_DEFINITIONS", "The adapter of the store has no reader of definitions: give it one with withDefinitions");
        return inStore("read", "definitions", () => adapter.definitions!());
      },
      ({ containers }) => ({ outcome: "ok", spanAttributes: { [DATASTORE_ATTRIBUTES.containers]: containers.length } }),
    );

  return {
    get catalog() {
      return catalog;
    },
    system,
    observed: (operation, entries, run, isRefusal) =>
      datastoreTelemetry(system, isRefusal).operation(operation, run, () => ({ outcome: "ok", spanAttributes: { [DATASTORE_ATTRIBUTES.batchSize]: entries } })),
    capabilities,
    ...(adapter.readOnly !== undefined && { readOnly: adapter.readOnly }),
    readsDefinitions: adapter.definitions !== undefined,
    data,
    transact,
    collection,
    keySpace,
    bucket,
    documents,
    features,
    native,
    graph,
    write,
    query,
    explain,
    takesOf: store.takesOf,
    search,
    change,
    definitions,
    close: async () => {
      if (isClosed) return;
      isClosed = true;
      await inOrder(() => adapter.close());
    },
  };
}
