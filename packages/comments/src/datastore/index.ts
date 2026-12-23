/**
 * The entry `@procedures/comments/datastore`: a store of the comments on a datastore of `@procedures/datastore`. The
 * host opens the datastore with `openDatastore`, and gives the store of this entry to `createCommentsModule`.
 *
 * - One table of the catalog holds the comments and the read marks. Each record is one row of it.
 * - The cells `kind`, `target` and `thread` find the rows. The cell `doc` has the record as JSON.
 * - The id of a row comes from the id of the comment, or from a hash of the target and the reader of the marks.
 * - A commit gives the row version that it read. When a different write changes the row between the read and the write,
 *   the datastore refuses the write, and the commit gives false.
 * - The datastore must do the capabilities `commit` and `version` in the store. The memory, SQLite and MongoDB adapters do.
 */

import { isRecord } from "@mark1russell7/optional/read";
import { canonicalHash, canonicalJson } from "@mark1russell7/rigor-generators";
import type { Catalog, ColumnRecord, TableRecord } from "@procedures/datastore/catalog";
import type { Datastore, DatastoreRow } from "@procedures/datastore/contract";
import type { CommentDoc, ReadMarksDoc, TargetRef } from "../records.js";
import type { CommentStore } from "../store.js";

/** The record of the table of the comments. A host adds it to its catalog with `withCommentTable`. */
export const COMMENT_TABLE: TableRecord = { id: "tbl-comments000", name: "comments", title: "Comments", kind: "table", stored: "comments" };

/** The records of the columns of the table of the comments. A first comment has its own id in the cell `thread`. */
export const COMMENT_COLUMNS: readonly ColumnRecord[] = [
  { id: "col-commkind00", table: COMMENT_TABLE.id, name: "kind", stored: "kind", type: "text", order: 0, required: true },
  { id: "col-commtarget", table: COMMENT_TABLE.id, name: "target", stored: "target", type: "text", order: 1, required: true },
  { id: "col-commthread", table: COMMENT_TABLE.id, name: "thread", stored: "thread", type: "text", order: 2 },
  { id: "col-commdoc000", table: COMMENT_TABLE.id, name: "doc", stored: "doc", type: "json", order: 3, required: true },
];

/** This function gives the catalog with the table of the comments. A catalog that has the table already stays the same. */
export function withCommentTable(catalog: Catalog): Catalog {
  if (catalog.tables.some(({ id }) => id === COMMENT_TABLE.id)) return catalog;
  return { ...catalog, tables: [...catalog.tables, COMMENT_TABLE], columns: [...catalog.columns, ...COMMENT_COLUMNS] };
}

/** This function gives the value of the cell `target`. */
const targetCell = ({ kind, id }: TargetRef): string => canonicalJson([kind, id]);

/** This function gives the id of the row of a comment. */
const commentRowId = (id: string): string => `comment:${id}`;

/** This function gives the id of the row of the read marks of a person on a target. */
const marksRowId = ({ kind, id }: TargetRef, reader: string): string => `marks:${canonicalHash([kind, id, reader])}`;

/** The options of `datastoreCommentStore`. */
export interface DatastoreCommentStoreOptions {
  /**
   * The version of a row of the datastore: the function `versionOf` of its adapter. The default is the canonical hash of
   * the row, as in the memory, SQLite and MongoDB adapters.
   */
  readonly versionOf?: ((row: DatastoreRow) => string | undefined) | undefined;
}

/** The table and its columns in the current catalog. A rename in the catalog changes no stored name. */
interface Columns {
  readonly table: TableRecord;
  readonly kind: ColumnRecord;
  readonly target: ColumnRecord;
  readonly thread: ColumnRecord;
  readonly doc: ColumnRecord;
}

/**
 * This function gives the table of the comments in the catalog of a datastore.
 *
 * @throws RangeError when the catalog has no live table of the comments, or the datastore cannot do the commit
 */
function columnsOf(datastore: Datastore<unknown>): Columns {
  const { catalog, capabilities } = datastore;
  for (const capability of ["commit", "version"] as const) {
    if (capabilities[capability].level !== "store") {
      throw new RangeError(`A store of the comments needs a datastore that does the capability ${capability} in the store, and the store "${datastore.system}" does not`);
    }
  }
  const table = catalog.tables.find(({ id }) => id === COMMENT_TABLE.id);
  if (table === undefined || table.dropped === true) throw new RangeError(`The catalog has no live table ${COMMENT_TABLE.id}: add it with withCommentTable`);
  const [kind, target, thread, doc] = COMMENT_COLUMNS.map(({ id }) => {
    const record = catalog.columns.find((column) => column.id === id);
    if (record === undefined || record.dropped === true || record.table !== table.id) throw new RangeError(`The catalog has no live column ${id} in the table ${table.id}: add it with withCommentTable`);
    return record;
  }) as [ColumnRecord, ColumnRecord, ColumnRecord, ColumnRecord];
  return { table, kind, target, thread, doc };
}

/** This function gives the row of a record. */
function rowOf(columns: Columns, doc: CommentDoc | ReadMarksDoc): DatastoreRow {
  const comment = doc.kind === "comment";
  const values = { [columns.kind.stored]: doc.kind, [columns.target.stored]: targetCell(doc.target), [columns.doc.stored]: doc };
  return comment ? { id: commentRowId(doc.id), values: { ...values, [columns.thread.stored]: doc.thread ?? doc.id } } : { id: marksRowId(doc.target, doc.reader), values };
}

/** This function tells if an error is the refusal of a write over a row with a different version. */
const isConflict = (error: unknown): boolean => isRecord(error) && error["code"] === "VERSION_CONFLICT";

/**
 * This function gives a store of the comments on a datastore. The catalog of the datastore must have the table of
 * `withCommentTable`.
 *
 * @throws RangeError when the catalog has no table of the comments, or the datastore does not do the capabilities
 *   `commit` and `version` in the store
 */
export function datastoreCommentStore(datastore: Datastore<unknown>, options: DatastoreCommentStoreOptions = {}): CommentStore {
  const versionOf = options.versionOf ?? canonicalHash;
  columnsOf(datastore);
  return {
    comments: async (target, thread) => {
      // The names come from the current catalog at each call, because a change of the catalog can rename the table
      const columns = columnsOf(datastore);
      const name = (column: ColumnRecord): string => `${columns.table.name}.${column.name}`;
      const where = { [name(columns.kind)]: "comment", [name(columns.target)]: targetCell(target), ...(thread === undefined ? {} : { [name(columns.thread)]: thread }) };
      const result = await datastore.query({ format: "query/1", from: { table: columns.table.name }, select: [{ column: `${columns.table.name}._id`, as: "id" }], where });
      if (!result.ok) throw new Error(`The datastore did not find the comments of a target: ${result.problems.map(({ problem }) => problem).join(". ")}`);
      const rows = await datastore.collection(columns.table.id).getBatch(result.rows.map((row) => String(row["id"])));
      return [...rows.values()].map((row) => row.values[columns.doc.stored]);
    },
    comment: async (target, id) => {
      const columns = columnsOf(datastore);
      const row = await datastore.collection(columns.table.id).get(commentRowId(id));
      return row?.values[columns.target.stored] === targetCell(target) ? row.values[columns.doc.stored] : undefined;
    },
    marks: async (target, reader) => {
      const columns = columnsOf(datastore);
      return (await datastore.collection(columns.table.id).get(marksRowId(target, reader)))?.values[columns.doc.stored];
    },
    commit: async ({ doc, before }) => {
      const columns = columnsOf(datastore);
      const row = rowOf(columns, doc);
      const stored = await datastore.collection(columns.table.id).get(row.id);
      const storedDoc = stored?.values[columns.doc.stored];
      if ((isRecord(storedDoc) ? storedDoc["revision"] : null) !== before) return false;
      try {
        await datastore.write([{ type: "set", table: columns.table.id, id: row.id, row, expectedVersion: stored === undefined ? null : (versionOf(stored) ?? null) }]);
      } catch (error) {
        if (isConflict(error)) return false;
        throw error;
      }
      return true;
    },
  };
}
