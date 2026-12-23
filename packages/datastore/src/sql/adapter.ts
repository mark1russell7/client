/** The store adapter on the SQL layer. It has the reads, the writes, the queries and the feed. A driver does the programs on a connection. */

import { StorageListeners } from "@procedures/collections";
import type { Catalog } from "../catalog/records.js";
import type { DatastoreRow, StoreAdapter, StoreChange, StoreCollection } from "../contract/adapter.js";
import type { CapabilityList } from "../contract/capabilities.js";
import { NO_NATIVE_LINES } from "../contract/definition-lines.js";
import type { NativeValue } from "../contract/native.js";
import { DatastoreRefusal } from "../contract/refusal.js";
import { watchLogged } from "../telemetry.js";
import type { SqlDialect } from "./dialect.js";
import { readFeatures } from "./features/plan.js";
import type { SqlAnswer, SqlCell, SqlProgram } from "./program.js";
import { runPlan } from "./query.js";
import { allIds, allRows, countRows, rowsById, versionOf, writeRows } from "./rows.js";
import { sqlSchema, type SqlSchema, type SqlTable } from "./tables.js";

/** One row that a different program changed. */
export interface SqlNote {
  readonly kind: "set" | "delete";
  /** The stored name of the table. */
  readonly collection: string;
  readonly id: string;
}

/** The driver of a store: it does the programs of the layer on a connection. */
export interface SqlDriver {
  /** This function does a program that only reads. */
  readonly read: <T>(program: () => SqlProgram<T>) => Promise<T>;
  /** This function does a program in one transaction. After a conflict with a different transaction, it can start the program again. */
  readonly write: <T>(program: () => SqlProgram<T>) => Promise<T>;
  /** This function makes the store follow the tables of a catalog. `before` has the current tables of the store. */
  readonly follow: (next: SqlSchema, before: SqlSchema) => Promise<void>;
  /** This function does a text of a person in a session of its own. A session of reads holds each write back, and gives `most` rows at most. */
  readonly text?: (mode: "read" | "write", sql: string, values: readonly SqlCell[], most: number) => Promise<SqlAnswer>;
  /** This function tells the changes of other programs until the call of its result. A store with no messages does not have it. */
  readonly watch?: (tell: (notes: readonly SqlNote[]) => void) => () => void;
  readonly close: () => Promise<void>;
}

/** The options of `sqlAdapter`. */
export interface SqlAdapterOptions {
  readonly dialect: SqlDialect;
  readonly driver: SqlDriver;
  /** The current tables of the store. */
  readonly schema: SqlSchema;
  readonly capabilities: CapabilityList;
}

/** The words of each fault that is a refusal. */
const REFUSALS = {
  link: "A row breaks a rule of the catalog: a link points to a missing row, or a delete leaves a link to a missing row",
  unique: "A row breaks a rule of the catalog: a value of a key, a unique link or a pair is in the table two times",
  value: "A row has a value that the store has no form for. For example, a text is too long",
  range: "The arithmetic of the query left the range of a number, and the store stops such a query",
} as const;

/** This function gives an error of a store as a refusal, when the rules of the store give it again. It gives each other error back. */
export function refusalOf({ faultOf }: Pick<SqlDialect, "faultOf">, error: unknown): unknown {
  const fault = faultOf(error);
  return fault === undefined || fault === "retry" ? error : new DatastoreRefusal("BAD_ROWS", REFUSALS[fault]);
}

/** This function makes the store adapter of a driver whose store follows the tables of a catalog. */
export function sqlAdapter({ dialect, driver, schema: first, capabilities }: SqlAdapterOptions): StoreAdapter {
  const listeners = new StorageListeners<readonly StoreChange[]>();
  let schema = first;
  let stopWatch: (() => void) | undefined;
  let isClosed = false;
  /** The tells stay in the order of the messages. */
  let turn = Promise.resolve();

  /** This function does a piece of work, and gives an error of a rule as a refusal. */
  const checked = async <T,>(work: () => Promise<T>): Promise<T> => {
    try {
      return await work();
    } catch (error) {
      throw refusalOf(dialect, error);
    }
  };

  const collection = (stored: string): StoreCollection => {
    /** This function reads a table. A table that the catalog does not have is empty. */
    const from = async <T,>(empty: T, program: (table: SqlTable) => SqlProgram<T>): Promise<T> => {
      const table = schema.tables.get(stored);
      return table === undefined ? empty : driver.read(() => program(table));
    };
    const byId = (ids: readonly string[]): Promise<Map<string, DatastoreRow>> => from(new Map(), (table) => rowsById(dialect, table, ids));
    const rows = (): Promise<DatastoreRow[]> => from([], (table) => allRows(dialect, table));
    return {
      get: async (id) => (await byId([id])).get(id),
      getAll: rows,
      getBatch: async (ids) => {
        const found = await byId(ids);
        return new Map(ids.flatMap((id) => (found.has(id) ? [[id, found.get(id)!] as const] : [])));
      },
      getEntries: async () => (await rows()).map((one): [string, DatastoreRow] => [one.id, one]),
      getIds: () => from([], (table) => allIds(dialect, table)),
      find: async (predicate) => (await rows()).filter(predicate),
      has: async (id) => (await byId([id])).has(id),
      size: () => from(0, (table) => countRows(dialect, table)),
    };
  };

  /** This function tells the changes of a different program, with the current rows. */
  const tell = async (notes: readonly SqlNote[]): Promise<void> => {
    const last = new Map(notes.filter((note) => schema.tables.has(note.collection)).map((note) => [JSON.stringify([note.collection, note.id]), note]));
    const changes: StoreChange[] = [];
    for (const { kind, collection: name, id } of last.values()) {
      const value = kind === "set" ? await collection(name).get(id) : undefined;
      changes.push(value === undefined ? { type: "delete", collection: name, id } : { type: "set", collection: name, id, value });
    }
    if (changes.length > 0 && !isClosed) listeners.emit(changes);
  };

  /** This function does a text of a person. A write in a session of reads is a refusal. */
  const text = (mode: "read" | "write") => (sql: string, values: readonly NativeValue[], most: number): Promise<SqlAnswer> =>
    checked(() => driver.text!(mode, sql, values.map((value) => (typeof value === "boolean" ? Number(value) : value)), most)).catch((error: unknown) => {
      if (mode === "read" && dialect.native!.isWrite(error)) throw new DatastoreRefusal("READ_ONLY", "The store refused a write in a text that reads", { capability: "native-read" });
      throw error;
    });

  return {
    system: dialect.system,
    // A driver with no session for the texts of a person takes none, whatever the list of its product says.
    capabilities: driver.text === undefined ? { ...capabilities, ...NO_NATIVE_LINES } : capabilities,
    versionOf,
    collection,
    write: async (batch, { origin } = {}) => {
      // The changes read the rows of the delete rules, so a store with no listener does not find them.
      const { done, changes } = await checked(() => driver.write(() => writeRows(dialect, schema, batch, { origin, told: listeners.size > 0 })));
      if (changes.length > 0) listeners.emit(changes);
      return done;
    },
    run: (plan) => checked(() => driver.read(() => runPlan(dialect, plan))),
    reshape: ({ after }: { readonly after: Catalog }) =>
      checked(async () => {
        const next = sqlSchema(dialect, after);
        await driver.follow(next, schema);
        schema = next;
      }),
    ...(dialect.features !== undefined && {
      // The place of the texts is for one transaction.
      features: () => (dialect.features!.place.length === 0 ? driver.read : driver.write)(() => readFeatures(dialect, new Set(schema.tables.keys()))),
    }),
    ...(driver.text !== undefined && { native: { read: text("read"), write: text("write") } }),
    ...(capabilities.feed.level === "store" && {
      observe: (listener: (changes: readonly StoreChange[]) => void) => {
        const stop = listeners.add(listener);
        if (!isClosed) stopWatch ??= driver.watch?.((notes) => (turn = turn.then(() => tell(notes)).catch((error: unknown) => watchLogged(dialect.system, "error", { operationType: "read", error }))));
        return stop;
      },
    }),
    close: async () => {
      if (isClosed) return;
      isClosed = true;
      listeners.clear();
      stopWatch?.();
      await driver.close();
    },
  };
}

/** This function makes a store follow the tables of a catalog, and gives its adapter. */
export async function openSqlAdapter({ catalog, ...options }: Omit<SqlAdapterOptions, "schema"> & { readonly catalog: Catalog }): Promise<StoreAdapter> {
  const schema = sqlSchema(options.dialect, catalog);
  try {
    await options.driver.follow(schema, schema);
  } catch (error) {
    await options.driver.close();
    throw refusalOf(options.dialect, error);
  }
  return sqlAdapter({ ...options, schema });
}
