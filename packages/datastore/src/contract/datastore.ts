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
import { COLLECTION_NAMES, recordsIn, type ContainerRecord } from "../catalog/shapes.js";
import type { StoreDefinitions } from "../import/definitions.js";
import { serial } from "../serial.js";
import { DATASTORE_ATTRIBUTES, datastoreTelemetry, planAttributes, type StoreCallOptions } from "../telemetry.js";
import { adapterProblems, type DatastoreRow, type StoreAdapter, type StoreContainer, type StorePlan, type StoreWrite } from "./adapter.js";
import { bucketOf, type Bucket } from "./bucket.js";
import { CORE_ROWS, type CapabilityId, type CapabilityList } from "./capabilities.js";
import { DatastoreClosedError } from "./closed.js";
import { catalogHash, changeNeeds, shapesWithNoData } from "./definitions.js";
import { withFaults, type StoreFault, type StoreWork } from "./faults.js";
import { keySpaceOf, type ContainerHost, type KeySpace } from "./key-space.js";
import { finishInCore, planQuery, prepareQuery, type CoreWork, type PlanStep, type PreparedQuery, type QueryExplanation } from "./planner.js";
import { DatastoreRefusal, isDatastoreRefusal, type RowProblem } from "./refusal.js";
import { changedRowProblems, checkWrites, type CoreRules } from "./rows.js";
import { schemaOf, type Schema, type TableView } from "./schema.js";

/** The language of the typed changes of a catalog: the part of a `ChangeAlgebra` of coeval that the datastore uses. */
export type CatalogChanges<C, P = unknown> = Pick<ChangeAlgebra<Catalog, C, P>, "apply" | "problemText">;

/** The options of `openDatastore`. */
export interface DatastoreOptions<C = never, P = unknown> {
  readonly catalog: Catalog;
  readonly adapter: StoreAdapter;
  /** The language of `change`. Without it, `change` is refused. */
  readonly changes?: CatalogChanges<C, P>;
}

/** One write of `write`. `table` is the id or the name of a table. */
export type DatastoreWrite =
  | { readonly type: "set"; readonly table: string; readonly id: string; readonly row: DatastoreRow; readonly expectedVersion?: string | null | undefined }
  | { readonly type: "delete"; readonly table: string; readonly id: string; readonly expectedVersion?: string | null | undefined }
  | { readonly type: "clear"; readonly table: string };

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
  /** The capability list of the store. */
  readonly capabilities: CapabilityList;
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

/** This function gives the words of the row problems of a change. Each column and kind of problem has one text, with the count of its rows. */
function rowWords(rows: readonly RowProblem[], catalog: Catalog): string[] {
  const names = new Map([...catalog.tables, ...catalog.columns, ...recordsIn(catalog, "rules")].map(({ id, name }) => [id, name]));
  const counts = new Map<string, number>();
  for (const { table, column, rule, problem } of rows) {
    const words = `${column === undefined ? "" : `The column "${names.get(column)}" of `}${column === undefined ? "The table" : "the table"} "${names.get(table)}": ${problem}${rule === undefined ? "" : ` "${names.get(rule)}"`}`;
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
  const bad = adapterProblems(adapter);
  if (bad.length > 0) throw new DatastoreRefusal("BAD_ADAPTER", `The capability list of the adapter is not correct: ${bad.map(({ capability, problem }) => `${capability}: ${problem}`).join(". ")}`);

  const telemetry = datastoreTelemetry(system, isDatastoreRefusal);
  /** This function does one call to the store: its span, and its fault in the form of `StoreFault`. */
  const inStore = <T>(work: StoreWork, operation: string, run: () => Promise<T>, more?: StoreCallOptions): Promise<T> => telemetry.store(operation, () => withFaults(work, run), more);
  // One write at a time: the rules of the core read the rows, and no other write changes them before the commit.
  const inOrder = serial();
  const level = (id: CapabilityId) => capabilities[id].level;
  const need = (id: CapabilityId): void => {
    if (level(id) === "none") throw new DatastoreRefusal("NO_CAPABILITY", `The store cannot do this: ${id}. ${capabilities[id].how}`, { capability: id });
  };
  /** This function refuses a batch that the store cannot do in one step: of one record, of one container, or of many of them. */
  const needBatch = (writes: readonly StoreWrite[]): void => {
    if (new Set(writes.map((write) => write.collection)).size > 1) need("commit");
    else need(writes.length > 1 ? "one-container" : "one-record");
  };
  let catalog = options.catalog;
  let schema = schemaOf(catalog);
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

  /** This function reads the rows of collections for the core, and refuses more than `CORE_ROWS` rows. */
  const readForCore = async (collections: readonly string[]): Promise<Map<string, DatastoreRow[]> | undefined> => {
    let total = 0;
    for (const name of collections) total += await inStore("read", "size", () => adapter.collection(name).size(), { table: signalName(name) });
    if (total > CORE_ROWS) return undefined;
    const rows = new Map<string, DatastoreRow[]>();
    for (const name of collections) rows.set(name, await inStore("read", "getAll", () => adapter.collection(name).getAll(), { table: signalName(name) }));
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
      const rows = await inStore("read", "getBatch", () => adapter.collection(collection).getBatch([...ids]), { table: signalName(collection) });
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
    const own = batch.map((write) => {
      const table = tableOf(write.table);
      const { table: _name, ...rest } = write;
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
    const { id: table, stored } = tableOf(name).record;
    const source = adapter.collection(stored);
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
      ...(level("feed") === "store" && {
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

  /** This function gives a container of a shape to the functions of its keys or its files. */
  const containerHost = <S>(name: string, shape: "key" | "file", source: (container: StoreContainer) => S): ContainerHost<S> => {
    checkOpen();
    need(shape === "key" ? "key-value" : "file-value");
    const live = (): ContainerRecord[] => recordsIn(catalog, "containers").filter((record) => isLive(record) && record.shape === shape);
    const byId = live().find((record) => record.id === name);
    const found = byId === undefined ? live().filter((record) => record.name === name) : [byId];
    if (found.length > 1) throw new DatastoreRefusal("NO_TABLE", `The catalog has two live containers with the name ${name}. Use the id of the container`);
    const first = found[0];
    if (first === undefined) throw new DatastoreRefusal("NO_TABLE", `The catalog has no live container of the shape ${shape} with the name ${name}`);
    const { id, stored } = first;
    return {
      source: source({ id, stored }),
      need,
      record: () => {
        checkOpen();
        const now = live().find((record) => record.id === id);
        if (now === undefined) throw new DatastoreRefusal("NO_TABLE", `The catalog has no live container ${id}`);
        return now;
      },
      read: (operation, run) => inStore("read", `${shape}.${operation}`, run, { alone: true, table: id }),
      write: (operation, check) =>
        telemetry.operation(
          "write",
          async () => inStore("write", `${shape}.${operation}`, check(), { table: id }),
          // A delete of a record that is not there changes nothing.
          (value) => ({ outcome: "ok", spanAttributes: { [DATASTORE_ATTRIBUTES.rows]: Number(value !== false) } }),
        ),
    };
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

  /** This function reads the rows of the tables of a query, and does each step in the core. */
  const runInCore = async ({ query: document, tables, fields }: PreparedQuery): Promise<QueryResult> => {
    const load = (): ReturnType<typeof readForCore> => readForCore(tables.map(([, { record }]) => record.stored));
    // Two reads can have a commit between them, so a query over many tables waits for its place in the queue.
    const stored = await (tables.length > 1 ? inOrder(load) : load());
    if (stored === undefined) return { ok: false, problems: [{ path: "", problem: `the core reads ${CORE_ROWS} rows at most, and the tables of the query have more` }], stopped: "rows" };
    const data = new Map(
      tables.map(([name, { record, columns }]): [string, QueryTableData] => [
        name,
        { fields: fields.get(name)!, rows: stored.get(record.stored)!.map(({ id, values }) => ({ id, values: Object.fromEntries(columns.map((column) => [column.name, values[column.stored]])) })) },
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
      (result) => ({ outcome: result.ok ? "ok" : "problems", spanAttributes: { ...planAttributes(steps), ...(result.ok ? { [DATASTORE_ATTRIBUTES.rows]: result.rows.length } : {}) } }),
    );
  };

  const explain = (value: unknown): Promise<QueryExplanation> =>
    telemetry.operation(
      "explain",
      async (): Promise<QueryExplanation> => {
        checkOpen();
        const prepared = prepareQuery(value, schema);
        return prepared.ok ? { ok: true, columns: prepared.columns, steps: planQuery(prepared, capabilities).steps } : prepared;
      },
      (answer) => (answer.ok ? { outcome: "ok", spanAttributes: planAttributes(answer.steps) } : { outcome: "problems" }),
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

  const change = (changes: readonly C[], { base, dryRun = false }: ChangeOptions = {}): Promise<CatalogChange> =>
    telemetry.operation(
      dryRun ? "check" : "change",
      () =>
        inOrder(async (): Promise<CatalogChange> => {
          checkOpen();
          if (language === undefined) throw new DatastoreRefusal("NO_CHANGE_LANGUAGE", "The datastore is open without a language of changes: give openDatastore the option changes");
          if (base !== undefined && base !== catalogHash(catalog)) throw new DatastoreRefusal("OLD_DEFINITIONS", "The catalog of the store is not the catalog that the changes are for. Read the catalog again");
          const applied = language.apply(catalog, changes);
          if (isErr(applied)) return { ok: false, problems: applied.error.map((problem) => language.problemText(problem)) };
          const next = applied.value;
          const problems = [...historyProblems(catalog, next), ...checkCatalog(next).problems.map(({ message }) => message)];
          if (problems.length > 0) return { ok: false, problems };
          const [shape] = shapesWithNoData(catalog, next);
          if (shape !== undefined) throw new DatastoreRefusal("NO_CAPABILITY", `The store cannot do this: define-container. The datastore keeps no data of the shape ${shape}.`, { capability: "define-container" });
          changeNeeds(catalog, next).forEach(need);
          const nextSchema = schemaOf(next);
          const { rows, unchecked } = await rowsAgainst(nextSchema, dryRun);
          if (rows.length > 0) return { ok: false, problems: rowWords(rows, next), rows };
          const writes = await recordWrites(next);
          if (dryRun) return { ok: true, catalog: next, records: writes.length, ...(unchecked && { unchecked }) };
          if (adapter.reshape !== undefined) await inStore("definitions", "reshape", () => adapter.reshape!({ before: catalog, after: next }));
          if (writes.length > 0) await sendRecords(writes, next);
          catalog = next;
          schema = nextSchema;
          telemetry.changed(writes.length);
          return { ok: true, catalog, records: writes.length };
        }),
      (result) => ({ outcome: result.ok ? "ok" : "problems", spanAttributes: result.ok ? { [DATASTORE_ATTRIBUTES.rows]: result.records } : { [DATASTORE_ATTRIBUTES.problems]: result.problems.length } }),
    );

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
    capabilities,
    readsDefinitions: adapter.definitions !== undefined,
    collection,
    keySpace: (name) => keySpaceOf(containerHost(name, "key", (container) => adapter.keySpace!(container))),
    bucket: (name) => bucketOf(containerHost(name, "file", (container) => adapter.bucket!(container))),
    write,
    query,
    explain,
    change,
    definitions,
    close: async () => {
      if (isClosed) return;
      isClosed = true;
      await inOrder(() => adapter.close());
    },
  };
}
