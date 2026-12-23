/** The files of a container as rows. The bucket of a store gives them, so each store with files answers a query. */

import type { DatastoreRow, StoreAdapter, StoreCollection, StoreCondition, StoreRead } from "./adapter.js";
import type { FileInfo, StoreBucket } from "./bucket.js";
import { PAGE_LIMIT } from "./key-space.js";
import { pagedCollection, selectRows, takesCondition, type PageSource } from "./page-source.js";
import type { TableView } from "./schema.js";

/** This function gives the value of a column from the text of the metadata. A text that is not of the type stays a text. */
function valueOf(type: string, text: string | undefined): unknown {
  if (text === undefined) return undefined;
  if (type === "number" && text.trim() !== "" && Number.isFinite(Number(text))) return Number(text);
  return type === "yes-no" && (text === "true" || text === "false") ? text === "true" : text;
}

/** This function gives the row of a file. The folder is the part of the name before the last `/`. */
export function fileRow({ columns }: TableView, { name, type, size, time, metadata }: FileInfo): DatastoreRow {
  const own = columns.filter(({ stored }) => !stored.startsWith("$")).flatMap(({ stored, type: kind }) => {
    const value = valueOf(kind, metadata?.[stored]);
    return value === undefined ? [] : [[stored, value]];
  });
  const fixed = { $name: name, $folder: name.slice(0, Math.max(0, name.lastIndexOf("/"))), $type: type, $size: size, ...(time === undefined ? {} : { $time: time }), ...(metadata === undefined ? {} : { $metadata: metadata }) };
  return { id: name, values: { ...Object.fromEntries(own), ...fixed } };
}

/** This function gives the start of the names that a condition permits, or nothing. */
function prefixOf({ column, operator, value }: StoreCondition): string | undefined {
  if (operator !== "$eq" || typeof value !== "string") return undefined;
  if (column === "_id" || column === "$name") return value;
  return column === "$folder" ? (value === "" ? "" : `${value}/`) : undefined;
}

/** This function makes the source of the rows of one bucket. */
const bucketSource = (table: TableView, bucket: StoreBucket): PageSource => ({
  takes: (_collection, condition) => (prefixOf(condition) === undefined ? "A bucket lists its files by the start of the name only." : true),
  async *pages(_collection, where) {
    // Each prefix is the start of the same names, so the longest one gives the fewest files.
    const prefix = where.map((condition) => prefixOf(condition)!).reduce((a, b) => (b.length > a.length ? b : a), "");
    let after: string | undefined;
    for (;;) {
      const page = await bucket.list!({ prefix, limit: PAGE_LIMIT, ...(after === undefined ? {} : { after }) });
      yield page.map((info) => fileRow(table, info));
      if (page.length < PAGE_LIMIT) return;
      after = page.at(-1)!.name;
    }
  },
});

/** The reads of the collections of an open datastore: the collections of the store, and the files of its containers. */
export interface StoreTables {
  /** This function gives the reads of one collection. */
  collection(stored: string): StoreCollection;
  /** This function gives the narrowed read of a collection, or nothing when the store reads each row. */
  selectOf(stored: string): ((read: StoreRead) => Promise<readonly DatastoreRow[]>) | undefined;
  /** This function gives the test of the conditions of a collection, or nothing when the store takes no condition. */
  takesOf(stored: string): ((condition: StoreCondition) => true | string) | undefined;
}

/** This function gives the reads of the collections of a store, and of the files of its containers. */
export function storeTables(adapter: StoreAdapter, tableOf: (stored: string) => TableView | undefined): StoreTables {
  const sourceOf = (stored: string): PageSource | undefined => {
    const table = tableOf(stored);
    return table?.source?.shape === "file" ? bucketSource(table, adapter.bucket!({ id: table.source.container, stored: table.source.stored })) : undefined;
  };
  return {
    collection: (stored) => {
      const source = sourceOf(stored);
      return source === undefined ? adapter.collection(stored) : pagedCollection(source, stored);
    },
    selectOf: (stored) => {
      const source = sourceOf(stored);
      if (source !== undefined) return (read) => selectRows(source, read);
      return adapter.select === undefined ? undefined : (read) => adapter.select!(read);
    },
    takesOf: (stored) => {
      const source = sourceOf(stored);
      if (source !== undefined) return (condition) => takesCondition(source, stored, condition);
      return adapter.takes === undefined ? undefined : (condition) => adapter.takes!(stored, condition);
    },
  };
}
