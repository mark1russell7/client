/**
 * The entry `@procedures/datastore/duckdb`: an adapter that keeps the tables of a catalog in a DuckDB database. It also reads Parquet,
 * CSV and JSON files as tables. The SQL layer of the entry `@procedures/datastore/sql` does the work, and this adapter has the dialect
 * of DuckDB, its connections and its file tables.
 *
 * ```ts
 * import { DuckDBInstance } from "@duckdb/node-api";
 *
 * const instance = await DuckDBInstance.create("sales.duckdb");
 * const adapter = await duckdbAdapter({ catalog, instance, files: { "s-visits": { format: "parquet", paths: ["visits/*.parquet"], id: "visit" } } });
 * ```
 *
 * - Install the package `@duckdb/node-api` next to this one. The caller makes the instance, and closes it after the adapter. The
 *   adapter does not import the package.
 * - One process can open a database file for writes. The adapters of one instance write one after the other.
 * - A file table is a view on its files. A query reads the files with no import, and a write to the table is a refusal.
 * - The core holds the links and the unique values. DuckDB has no delete rule, and an upsert cannot change an indexed column.
 *   The core reads the rows of a table for this. Thus a table with a key and more than 10,000 rows takes no write.
 * - A query can read each file that the process can read. Before a person gets a right to native texts, set `allowed_directories`
 *   on the instance, and then `enable_external_access` to `false`.
 */

import type { Catalog } from "../catalog/records.js";
import type { StoreAdapter } from "../contract/adapter.js";
import type { CapabilityList } from "../contract/capabilities.js";
import type { FeatureLine } from "../contract/definition-lines.js";
import { DatastoreRefusal } from "../contract/refusal.js";
import { serial } from "../serial.js";
import { openSqlAdapter, type SqlDriver } from "../sql/adapter.js";
import { contractLine, dialectWords, sqlCapabilities } from "../sql/capabilities.js";
import { define, type SqlProgram } from "../sql/program.js";
import { serverDriver } from "../sql/server.js";
import type { SqlSchema } from "../sql/tables.js";
import { DUCKDB_DIALECT } from "./dialect.js";
import { fileView, type DuckdbFiles } from "./files.js";
import { connectionOf, type DuckdbInstance } from "./pool.js";

export { DUCKDB_DIALECT } from "./dialect.js";
export { bucketFiles, type BucketFilesOptions, type DuckdbFiles } from "./files.js";
export type { DuckdbConnection, DuckdbInstance, DuckdbReader, DuckdbStatement } from "./pool.js";

const NOT_THERE = "DuckDB has no definition of this kind.";
const NOT_READ = "DuckDB has this definition, but the adapter keeps tables only.";

/** The reason for each kind of a feature. */
const WITHOUT: Readonly<Record<FeatureLine, string>> = {
  "feature-table": NOT_READ,
  "feature-view": NOT_READ,
  "feature-kept-view": NOT_THERE,
  "feature-check": NOT_READ,
  "feature-generated": NOT_READ,
  "feature-sequence": NOT_READ,
  "feature-index": NOT_READ,
  "feature-partial-index": NOT_THERE,
  "feature-partition": NOT_THERE,
  "feature-trigger": NOT_THERE,
  "feature-routine": NOT_READ,
  "feature-type": NOT_READ,
};

/** The capability list of the DuckDB adapter. */
export const DUCKDB_CAPABILITIES: CapabilityList = {
  ...sqlCapabilities({
    product: "DuckDB",
    values: "The typed columns refuse a value with no form in their type.",
    container: "The adapter makes a table in one transaction.",
    type: "The adapter changes the type of the column in one transaction.",
    ...dialectWords(DUCKDB_DIALECT),
    without: WITHOUT,
    feed: contractLine("none", "DuckDB has no message for a write on a different connection."),
  }),
  index: contractLine("none", "The datastore has no call that indexes a column. DuckDB keeps the smallest and the largest value of each part of a column."),
};

/** The options of `duckdbAdapter`. */
export interface DuckdbAdapterOptions {
  /** The catalog of the store. The adapter makes or changes the tables of the database for it when it opens. */
  readonly catalog: Catalog;
  /** An instance of the package `@duckdb/node-api`. */
  readonly instance: DuckdbInstance;
  /** The files of each file table, by the stored name of the table. */
  readonly files?: Readonly<Record<string, DuckdbFiles>>;
}

/** The queues of the writes. DuckDB refuses a write that meets a different one, and all writers of a database file are in one process. */
const queues = new WeakMap<DuckdbInstance, ReturnType<typeof serial>>();

/** This function makes an adapter of a DuckDB instance with the tables of a catalog. */
export async function duckdbAdapter({ catalog, instance, files = {} }: DuckdbAdapterOptions): Promise<StoreAdapter> {
  const inTurn = queues.get(instance) ?? serial();
  queues.set(instance, inTurn);
  const { read, write, follow, text } = serverDriver(DUCKDB_DIALECT, () => connectionOf(instance));
  const own = (schema: SqlSchema): SqlSchema => ({ ...schema, tables: new Map([...schema.tables].filter(([stored]) => !(stored in files))) });
  function* views({ tables }: SqlSchema): SqlProgram<void> {
    for (const [stored, source] of Object.entries(files)) {
      const table = tables.get(stored);
      if (table === undefined) throw new DatastoreRefusal("BAD_CATALOG", `The catalog has no table with the stored name "${stored}" for its files`);
      yield define(fileView(table, source));
    }
  }
  const driver: SqlDriver = {
    read,
    write: (program) => inTurn(() => write(program)),
    text: (mode, ...rest) => (mode === "read" ? text!(mode, ...rest) : inTurn(() => text!(mode, ...rest))),
    follow: (next, before) =>
      inTurn(async () => {
        await follow(own(next), own(before));
        await write(() => views(next));
      }),
    close: async () => undefined,
  };
  const adapter = await openSqlAdapter({ dialect: DUCKDB_DIALECT, catalog, capabilities: DUCKDB_CAPABILITIES, driver });
  return {
    ...adapter,
    write: async (batch, options) => {
      const file = batch.find(({ collection }) => collection in files);
      if (file !== undefined) throw new DatastoreRefusal("READ_ONLY", `The table "${file.collection}" reads its rows from files, so the store takes no write to it`);
      return adapter.write(batch, options);
    },
  };
}
