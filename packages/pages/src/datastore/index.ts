/**
 * The entry `@procedures/pages/datastore`: a store of the pages on a datastore of `@procedures/datastore`. The host
 * opens the datastore with `openDatastore`, and gives the store of this entry to the page procedures.
 *
 * - One table of the catalog holds the documents of the pages. Each page, each version document and each proposal
 *   document is one row of it. The datastore keeps no second store.
 * - The cell `kind` has the kind of the document, and the cell `page` has the id of the page. The cell `doc` has the
 *   document as JSON. The id of a row is the kind and the id of the document, for example `version:garden-v2`.
 * - A commit is one write of the datastore. Each row of the write has the row version that the commit read. When a
 *   different write changes a row between the read and the write, the datastore refuses the write, and the commit gives false.
 * - The datastore must do the capabilities `commit` and `version` in the store. The memory, SQLite and MongoDB adapters do.
 *
 * The page procedures give each call of this store a span `pages.store`. The datastore gives each of its operations a
 * child span with the semantic conventions of a database.
 */

import { isRecord } from "@mark1russell7/optional/read";
import { canonicalHash } from "@mark1russell7/rigor-generators";
import type { StoredPage } from "@mark1russell7/render-page";
import type { Catalog, ColumnRecord, TableRecord } from "@procedures/datastore/catalog";
import type { Datastore, DatastoreRow, DatastoreWrite } from "@procedures/datastore/contract";
import type { PageStore, PageVersion, PageWrite } from "../page-store.js";

/** The record of the table of the page documents. A host adds it to its catalog with `withPageTable`. */
export const PAGE_TABLE: TableRecord = { id: "tbl-pagedocs00", name: "page-documents", title: "Page documents", kind: "table", stored: "page_documents" };

/** The records of the columns of the table of the page documents. */
export const PAGE_COLUMNS: readonly ColumnRecord[] = [
  { id: "col-pagedkind0", table: PAGE_TABLE.id, name: "kind", stored: "kind", type: "text", order: 0, required: true },
  { id: "col-pagedpage0", table: PAGE_TABLE.id, name: "page", stored: "page", type: "text", order: 1, required: true },
  { id: "col-pageddoc00", table: PAGE_TABLE.id, name: "doc", stored: "doc", type: "json", order: 2, required: true },
];

/** The kinds of the documents of a page. */
export const PAGE_DOCUMENT_KINDS = ["page", "version", "proposal"] as const;

/** The kind of a document of a page. */
export type PageDocumentKind = (typeof PAGE_DOCUMENT_KINDS)[number];

/** This function gives the catalog with the table of the page documents. A catalog that has the table already stays the same. */
export function withPageTable(catalog: Catalog): Catalog {
  if (catalog.tables.some(({ id }) => id === PAGE_TABLE.id)) return catalog;
  return { ...catalog, tables: [...catalog.tables, PAGE_TABLE], columns: [...catalog.columns, ...PAGE_COLUMNS] };
}

/** This function gives the id of the row of a document. */
export const pageRowId = (kind: PageDocumentKind, id: string): string => `${kind}:${id}`;

/** The options of `datastorePageStore`. */
export interface DatastorePageStoreOptions {
  /**
   * The version of a row of the datastore: the function `versionOf` of its adapter. The default is the canonical hash of
   * the row, as in the memory, SQLite and MongoDB adapters.
   */
  readonly versionOf?: (row: DatastoreRow) => string | undefined;
}

/** The stored names of the table and its cells, from the current catalog. A rename in the catalog changes no stored name. */
interface Names {
  readonly table: string;
  readonly kind: string;
  readonly page: string;
  readonly doc: string;
}

/**
 * This function gives the names of the table of the page documents in the catalog of a datastore.
 *
 * @throws RangeError when the catalog has no live table of the page documents, or the datastore cannot do the commit
 */
function namesOf(datastore: Datastore<unknown>): Names {
  const { catalog, capabilities } = datastore;
  for (const capability of ["commit", "version"] as const) {
    if (capabilities[capability].level !== "store") {
      throw new RangeError(`A store of the pages needs a datastore that does the capability ${capability} in the store, and the store "${datastore.system}" does not`);
    }
  }
  const table = catalog.tables.find(({ id }) => id === PAGE_TABLE.id);
  if (table === undefined || table.dropped === true) throw new RangeError(`The catalog has no live table ${PAGE_TABLE.id}: add it with withPageTable`);
  const stored = (column: ColumnRecord): string => {
    const record = catalog.columns.find(({ id }) => id === column.id);
    if (record === undefined || record.dropped === true || record.table !== table.id) throw new RangeError(`The catalog has no live column ${column.id} in the table ${table.id}: add it with withPageTable`);
    return record.stored;
  };
  const [kind, page, doc] = PAGE_COLUMNS.map(stored) as [string, string, string];
  return { table: table.id, kind, page, doc };
}

/** This function gives the row of a document. */
const rowOf = (names: Names, kind: PageDocumentKind, page: string, id: string, doc: unknown): DatastoreRow => ({
  id: pageRowId(kind, id),
  values: { [names.kind]: kind, [names.page]: page, [names.doc]: doc },
});

/** This function tells if an error is the refusal of a write over a row with a different version. */
const isConflict = (error: unknown): boolean => isRecord(error) && error["code"] === "VERSION_CONFLICT";

/**
 * This function gives a store of the pages on a datastore. The catalog of the datastore must have the table of
 * `withPageTable`.
 *
 * @throws RangeError when the catalog has no table of the page documents, or the datastore does not do the capabilities
 *   `commit` and `version` in the store
 */
export function datastorePageStore(datastore: Datastore<unknown>, options: DatastorePageStoreOptions = {}): PageStore {
  const versionOf = options.versionOf ?? canonicalHash;
  namesOf(datastore);
  // The names come from the current catalog at each call, because a change of the catalog can rename the table.
  const names = (): Names => namesOf(datastore);
  const docOf = (row: DatastoreRow | undefined, cell: string): unknown => (row === undefined ? undefined : row.values[cell]);

  /** This function gives the documents of one kind of a page. The datastore finds the rows with a query. */
  const documents = async (kind: Exclude<PageDocumentKind, "page">, page: string): Promise<unknown[]> => {
    const now = names();
    const table = datastore.catalog.tables.find(({ id }) => id === now.table)!.name;
    const column = (id: string): string => `${table}.${datastore.catalog.columns.find((record) => record.id === id)!.name}`;
    const [kindColumn, pageColumn] = [column(PAGE_COLUMNS[0]!.id), column(PAGE_COLUMNS[1]!.id)];
    const result = await datastore.query({ format: "query/1", from: { table }, select: [{ column: `${table}._id`, as: "id" }], where: { [kindColumn]: kind, [pageColumn]: page } });
    if (!result.ok) throw new Error(`The datastore did not find the ${kind} documents of a page: ${result.problems.map(({ problem }) => problem).join(". ")}`);
    const ids = result.rows.map((row) => String(row["id"]));
    const rows = await datastore.collection(now.table).getBatch(ids);
    return ids.flatMap((id) => {
      const row = rows.get(id);
      return row === undefined ? [] : [docOf(row, now.doc)];
    });
  };

  const commit = async (write: PageWrite): Promise<boolean> => {
    const now = names();
    const table = datastore.collection(now.table);
    const pageRow = await table.get(pageRowId("page", write.id));
    const stored = docOf(pageRow, now.doc);
    if (pageRow === undefined || !isRecord(stored) || stored["version"] !== write.head) return false;
    // The write of the page row holds the head: a proposal with no page writes the same row with the version that it read.
    const nextPage = write.page === undefined ? { id: pageRow.id, values: pageRow.values } : rowOf(now, "page", write.id, write.id, write.page);
    const batch: DatastoreWrite[] = [{ type: "set", table: now.table, id: nextPage.id, row: nextPage, expectedVersion: versionOf(pageRow) ?? null }];
    if (write.proposal !== undefined) {
      const { before, doc } = write.proposal;
      const kept = await table.get(pageRowId("proposal", doc.id));
      const keptDoc = docOf(kept, now.doc);
      const open = isRecord(keptDoc) && keptDoc["decided"] === undefined;
      if (before === "absent" ? kept !== undefined : !open) return false;
      const row = rowOf(now, "proposal", write.id, doc.id, doc);
      batch.push({ type: "set", table: now.table, id: row.id, row, expectedVersion: kept === undefined ? null : (versionOf(kept) ?? null) });
    }
    if (write.version !== undefined) {
      const row = rowOf(now, "version", write.id, write.version.id, write.version);
      batch.push({ type: "set", table: now.table, id: row.id, row, expectedVersion: null });
    }
    try {
      await datastore.write(batch);
    } catch (error) {
      if (isConflict(error)) return false;
      throw error;
    }
    return true;
  };

  return {
    page: async (id) => {
      const now = names();
      return docOf(await datastore.collection(now.table).get(pageRowId("page", id)), now.doc);
    },
    versions: (id) => documents("version", id),
    proposals: (id) => documents("proposal", id),
    commit,
  };
}

/**
 * This function writes a new page and the document of its first version in one commit. The page procedures make no
 * page, so the host makes each page with this function.
 *
 * @returns false, with no write, when the datastore has a page with the id or a version document with the id
 */
export async function addPage(datastore: Datastore<unknown>, page: StoredPage, version: PageVersion): Promise<boolean> {
  if (version.page !== page.id || version.version !== page.version) throw new RangeError("The version document is not the document of the version of the page");
  const names = namesOf(datastore);
  const rows = [rowOf(names, "page", page.id, page.id, page), rowOf(names, "version", page.id, version.id, version)];
  try {
    await datastore.write(rows.map((row) => ({ type: "set", table: names.table, id: row.id, row, expectedVersion: null })));
  } catch (error) {
    if (isConflict(error)) return false;
    throw error;
  }
  return true;
}
