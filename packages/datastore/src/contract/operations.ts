/**
 * One set of operations for the records of each shape: the rows of a table, the values under keys, documents and files. A
 * tool that works with any container uses it, and it does not read the shape first.
 *
 * | Shape | The value of a record | The value in a list |
 * | --- | --- | --- |
 * | `table` | The cells of the row, by the stored name of each column. | The same. |
 * | `key` | The value under the key. | The same. |
 * | `document` | The fields of the document, by their stored names. | The same. |
 * | `file` | The type and the bytes: `{ type, bytes }`. | The metadata of the file, with no bytes. |
 */

import { isRecord } from "@mark1russell7/optional/read";
import * as filters from "@procedures/client/query";
import type { CollectionStorage } from "@procedures/collections";
import type { DatastoreRow } from "./adapter.js";
import type { Bucket } from "./bucket.js";
import type { CapabilityId } from "./capabilities.js";
import type { Documents } from "./documents.js";
import { pageOf, refuseEntry, type ExpectedOptions, type KeySpace, type PageOptions } from "./key-space.js";
import { compareNames } from "./order.js";

/** One record of a container of any shape. */
export interface DataRecord {
  /** The id of a row or a document, a key, or the name of a file. */
  readonly id: string;
  readonly value: unknown;
  /** The version of the record. A store with no versions of rows gives none. */
  readonly version?: string;
}

/** The options of `writeMany`. */
export interface WriteManyOptions {
  /** This function gets the count of the written records after each batch. After a refusal, the last count is the number of records that stay. */
  readonly onWritten?: ((count: number) => void) | undefined;
}

/** The records of one container, with the same operations for each shape. */
export interface ContainerData {
  readonly shape: "table" | "key" | "document" | "file";
  /** This method gives a record, or nothing. */
  get(id: string): Promise<DataRecord | undefined>;
  /** This method gives a page of records, in the order of their names. */
  list(page?: PageOptions): Promise<readonly DataRecord[]>;
  /** This method writes one record. The new value replaces the full old one. */
  write(id: string, value: unknown, options?: ExpectedOptions): Promise<void>;
  /**
   * This method changes some fields of a record, and gives the new record. It gives nothing when the record is not there.
   *
   * @throws VersionConflictError when a different write changes the record between the read and the write
   */
  patch(id: string, fields: Readonly<Record<string, unknown>>): Promise<DataRecord | undefined>;
  /** This method removes a record, and tells if it was there. */
  delete(id: string, options?: ExpectedOptions): Promise<boolean>;
  /**
   * This method writes many records, and gives their count. It is not one transaction: a record that is refused stops the
   * work, and the records before it stay. `Datastore.transact` writes all or none.
   */
  writeMany(records: Iterable<Pick<DataRecord, "id" | "value">> | AsyncIterable<Pick<DataRecord, "id" | "value">>, options?: WriteManyOptions): Promise<number>;
  /** This method gives each record, page by page, in the order of their names. */
  stream(page?: Pick<PageOptions, "prefix" | "after">): AsyncIterable<DataRecord>;
}

/** The levels of a transaction, from the smallest to the largest. Each one is the id of a capability. */
export const TRANSACTION_LEVELS = ["one-record", "one-container", "commit", "snapshot", "serial"] as const;

/** A level of a transaction. */
export type TransactionLevel = (typeof TRANSACTION_LEVELS)[number];

/** One operation of a transaction. `container` is the id or the name of a container of any shape. */
export type DataWrite = { readonly container: string; readonly id: string } & ExpectedOptions &
  ({ readonly type: "set"; readonly value: unknown } | { readonly type: "patch"; readonly fields: Readonly<Record<string, unknown>> } | { readonly type: "delete" });

/** The most rows of one batch of `writeMany`. */
const BULK_ROWS = 500;

/** The parts of a container that differ for each shape. */
type Shape = Pick<ContainerData, "shape" | "get" | "list" | "write" | "delete"> & {
  /** This function gives a value with some new fields. */
  readonly changed: (id: string, value: unknown, fields: Readonly<Record<string, unknown>>) => unknown;
  /** This function tells if a write can have the version of its record. */
  readonly swaps: () => boolean;
  /** The number of records that one call of `writeAll` writes. */
  readonly bulk: number;
  readonly writeAll: (records: readonly Pick<DataRecord, "id" | "value">[]) => Promise<unknown>;
};

/** This function makes the operations of a container from the parts of its shape. */
function dataOf({ changed, swaps, bulk, writeAll, ...own }: Shape): ContainerData {
  return {
    ...own,
    patch: async (id, fields) => {
      const found = await own.get(id);
      if (found === undefined) return undefined;
      const version = swaps() ? found.version : undefined;
      await own.write(id, changed(id, found.value, fields), version === undefined ? {} : { expectedVersion: version });
      return own.get(id);
    },
    writeMany: async (records, { onWritten } = {}) => {
      let count = 0;
      let batch: Pick<DataRecord, "id" | "value">[] = [];
      const flush = async (): Promise<void> => {
        if (batch.length === 0) return;
        await writeAll(batch);
        count += batch.length;
        batch = [];
        onWritten?.(count);
      };
      for await (const record of records) {
        batch.push(record);
        if (batch.length >= bulk) await flush();
      }
      await flush();
      return count;
    },
    stream: async function* ({ prefix, after } = {}) {
      for (let last = after; ; ) {
        const page = await own.list({ prefix, after: last });
        yield* page;
        const next = page.at(-1)?.id;
        if (next === undefined) return;
        last = next;
      }
    },
  };
}

/** This function gives the cells of a value of a row. */
export function cellsOf(container: string, id: string, value: unknown): Readonly<Record<string, unknown>> {
  return isRecord(value) ? value : refuseEntry(container, id, "the value of a row is not an object of cells");
}

/** One write of `write`. `table` is the id or the name of a table. */
export type DatastoreWrite =
  | { readonly type: "set"; readonly table: string; readonly id: string; readonly row: DatastoreRow; readonly expectedVersion?: string | null | undefined }
  | { readonly type: "delete"; readonly table: string; readonly id: string; readonly expectedVersion?: string | null | undefined }
  | { readonly type: "clear"; readonly table: string };

/** What the operations of a table need from the open datastore. */
export interface TableParts {
  readonly table: string;
  readonly rows: CollectionStorage<DatastoreRow>;
  readonly write: (batch: readonly DatastoreWrite[]) => Promise<readonly boolean[]>;
  readonly versionOf: (row: DatastoreRow) => string | undefined;
  readonly level: (id: CapabilityId) => string;
}

/** This function makes the operations of a table. */
export function tableData({ table, rows, write, versionOf, level }: TableParts): ContainerData {
  const rowRecord = (row: DatastoreRow): DataRecord => {
    const version = versionOf(row);
    return { id: row.id, value: row.values, ...(version === undefined ? {} : { version }) };
  };
  const setOf = (id: string, value: unknown, options: ExpectedOptions = {}): DatastoreWrite => ({ type: "set", table, id, row: { id, values: cellsOf(table, id, value) }, ...options });
  return dataOf({
    shape: "table",
    get: async (id) => {
      const row = await rows.get(id);
      return row && rowRecord(row);
    },
    list: async (page = {}) => {
      const { prefix = "", after, limit } = pageOf(page);
      const own = (await rows.getAll()).filter(({ id }) => id.startsWith(prefix) && (after === undefined || compareNames(id, after) > 0));
      return own.sort((a, b) => compareNames(a.id, b.id)).slice(0, limit).map(rowRecord);
    },
    write: async (id, value, options) => void (await write([setOf(id, value, options)])),
    delete: async (id, options) => (await write([{ type: "delete", table, id, ...options }]))[0]!,
    changed: (_id, value, fields) => filters.applyPatch(value as Record<string, unknown>, fields),
    swaps: () => level("version") !== "none",
    bulk: level("one-container") === "none" ? 1 : BULK_ROWS,
    writeAll: (records) => write(records.map(({ id, value }) => setOf(id, value))),
  });
}

/** This function makes the operations of the keys of a container. */
export function keyData(container: string, keys: KeySpace, level: TableParts["level"]): ContainerData {
  return dataOf({
    shape: "key",
    get: async (id) => {
      const entry = await keys.get(id);
      return entry && { id, ...entry };
    },
    list: async (page) => (await keys.entries(page)).map(({ key, value, version }) => ({ id: key, value, version })),
    write: (id, value, options) => keys.set(id, value, options),
    delete: (id, options) => keys.delete(id, options),
    changed: (id, value, fields) => (isRecord(value) ? filters.applyPatch(value, fields) : refuseEntry(container, id, "the value of the key is not an object, so it has no fields")),
    swaps: () => level("key-swap") !== "none",
    bulk: 1,
    writeAll: ([one]) => keys.set(one!.id, one!.value),
  });
}

/** This function makes the operations of the documents of a container. The names of the fields are their stored names. */
export function documentData(container: string, documents: Documents, level: TableParts["level"]): ContainerData {
  const write = async (id: string, value: unknown, options?: ExpectedOptions): Promise<void> => documents.set(id, isRecord(value) ? value : refuseEntry(container, id, "the value of a document is not an object of fields"), options);
  return dataOf({
    shape: "document",
    get: (id) => documents.get(id),
    list: (page) => documents.list(page),
    write,
    delete: (id, options) => documents.delete(id, options),
    changed: (_id, value, fields) => filters.applyPatch(value as Record<string, unknown>, fields),
    swaps: () => level("document-swap") !== "none",
    bulk: 1,
    writeAll: ([one]) => write(one!.id, one!.value),
  });
}

/** This function makes the operations of the files of a container. */
export function fileData(container: string, files: Bucket, level: TableParts["level"]): ContainerData {
  const write = async (id: string, value: unknown, options: ExpectedOptions = {}): Promise<void> => {
    if (!isRecord(value) || typeof value["type"] !== "string" || !(value["bytes"] instanceof Uint8Array)) return refuseEntry(container, id, "the value of a file is not a type and its bytes");
    await files.put(id, value["bytes"], { type: value["type"], ...options });
  };
  return dataOf({
    shape: "file",
    get: async (id) => {
      const file = await files.get(id);
      return file && { id, value: { type: file.info.type, bytes: file.bytes }, version: file.info.version };
    },
    list: async (page) => (await files.list(page)).map((info) => ({ id: info.name, value: info, version: info.version })),
    write,
    delete: (id, options) => files.delete(id, options),
    changed: (_id, value, fields) => ({ ...(value as object), ...fields }),
    swaps: () => level("file-swap") !== "none",
    bulk: 1,
    writeAll: ([one]) => write(one!.id, one!.value),
  });
}

/**
 * This function refuses a transaction that its level cannot hold. For example, the level `one-record` has one write.
 *
 * @throws RangeError with the words of the level
 */
export function checkLevel(level: TransactionLevel, writes: number, containers: number): void {
  if (!TRANSACTION_LEVELS.includes(level)) throw new RangeError(`The level of a transaction is one of ${TRANSACTION_LEVELS.join(", ")}`);
  if (level === "one-record" && writes > 1) throw new RangeError(`A transaction of the level one-record has one write, and this one has ${writes}`);
  if (level === "one-container" && containers > 1) throw new RangeError(`A transaction of the level one-container has the writes of one container, and this one has ${containers}`);
}
