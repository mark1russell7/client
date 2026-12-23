/**
 * The entry `@procedures/apps/datastore`: a store of the apps on a datastore of `@procedures/datastore`. The host
 * opens the datastore with `openDatastore`, and gives the store of this entry to the engine.
 *
 * - One table of the catalog holds the documents of the apps. Each app record, each version document and each proposal
 *   document is one row of it. The datastore keeps no second store.
 * - The cells `kind`, `workspace` and `app` find the documents of an app. The cell `doc` has the document as JSON.
 * - A commit is one write of the datastore. Each row of the write has the row version that the commit read. When a
 *   different write changes a row between the read and the write, the datastore refuses the write, and the commit gives false.
 * - The datastore must do the capabilities `commit` and `version` in the store. The memory, SQLite and MongoDB adapters do.
 *
 * The engine gives each call of this store a span `apps.store`. The datastore gives each of its operations a
 * child span with the semantic conventions of a database.
 */

import { isRecord } from "@mark1russell7/optional/read";
import { canonicalHash } from "@mark1russell7/rigor-generators";
import type { Catalog, ColumnRecord, TableRecord } from "@procedures/datastore/catalog";
import type { Datastore, DatastoreRow, DatastoreWrite } from "@procedures/datastore/contract";
import type { AppStore, AppWrite } from "../engine/store.js";

/** The record of the table of the app documents. A host adds it to its catalog with `withAppTable`. */
export const APP_TABLE: TableRecord = { id: "tbl-appdocs000", name: "app-documents", title: "App documents", kind: "table", stored: "app_documents" };

/** The records of the columns of the table of the app documents. */
export const APP_COLUMNS: readonly ColumnRecord[] = [
  { id: "col-appkind000", table: APP_TABLE.id, name: "kind", stored: "kind", type: "text", order: 0, required: true },
  { id: "col-appspace00", table: APP_TABLE.id, name: "workspace", stored: "workspace", type: "text", order: 1, required: true },
  { id: "col-appname000", table: APP_TABLE.id, name: "app", stored: "app", type: "text", order: 2, required: true },
  { id: "col-appdoc0000", table: APP_TABLE.id, name: "doc", stored: "doc", type: "json", order: 3, required: true },
];

/** The kinds of the documents of an app. */
export const APP_DOCUMENT_KINDS = ["app", "version", "proposal"] as const;

/** The kind of a document of an app. */
export type AppDocumentKind = (typeof APP_DOCUMENT_KINDS)[number];

/** This function gives the catalog with the table of the app documents. A catalog that has the table already stays the same. */
export function withAppTable(catalog: Catalog): Catalog {
  if (catalog.tables.some(({ id }) => id === APP_TABLE.id)) return catalog;
  return { ...catalog, tables: [...catalog.tables, APP_TABLE], columns: [...catalog.columns, ...APP_COLUMNS] };
}

/**
 * This function gives the id of the row of a document, for example `version:garden/stock/2`. The app record has no number.
 * The marks of an id in the workspace or in the name are escaped, so two apps never have one row.
 */
export const appRowId = (kind: AppDocumentKind, workspace: string, name: string, number?: number): string =>
  `${kind}:${[workspace, name].map(encodeURIComponent).join("/")}${number === undefined ? "" : `/${number}`}`;

/** The options of `datastoreAppStore`. */
export interface DatastoreAppStoreOptions {
  /**
   * The version of a row of the datastore: the function `versionOf` of its adapter. The default is the canonical hash of
   * the row, as in the memory, SQLite and MongoDB adapters.
   */
  readonly versionOf?: (row: DatastoreRow) => string | undefined;
}

/** The names of a cell: `asked` for a query, and `stored` for a row. */
interface Cell {
  readonly asked: string;
  readonly stored: string;
}

/** The names of the table and its cells, from the current catalog. A rename in the catalog changes no stored name. */
interface Names {
  readonly id: string;
  readonly table: string;
  readonly kind: Cell;
  readonly workspace: Cell;
  readonly app: Cell;
  readonly doc: Cell;
}

/**
 * This function gives the names of the table of the app documents in the catalog of a datastore.
 *
 * @throws RangeError when the catalog has no live table of the app documents, or the datastore cannot do the commit
 */
function namesOf(datastore: Datastore<unknown>): Names {
  const { catalog, capabilities } = datastore;
  for (const capability of ["commit", "version"] as const) {
    if (capabilities[capability].level !== "store") {
      throw new RangeError(`A store of the apps needs a datastore that does the capability ${capability} in the store, and the store "${datastore.system}" does not`);
    }
  }
  const table = catalog.tables.find(({ id }) => id === APP_TABLE.id);
  if (table === undefined || table.dropped === true) throw new RangeError(`The catalog has no live table ${APP_TABLE.id}: add it with withAppTable`);
  const [kind, workspace, app, doc] = APP_COLUMNS.map((column): Cell => {
    const record = catalog.columns.find(({ id }) => id === column.id);
    if (record === undefined || record.dropped === true || record.table !== table.id) throw new RangeError(`The catalog has no live column ${column.id} in the table ${table.id}: add it with withAppTable`);
    return { asked: `${table.name}.${record.name}`, stored: record.stored };
  }) as [Cell, Cell, Cell, Cell];
  return { id: table.id, table: table.name, kind, workspace, app, doc };
}

/** This function tells if an error is the refusal of a write over a row with a different version. */
const isConflict = (error: unknown): boolean => isRecord(error) && error["code"] === "VERSION_CONFLICT";

/**
 * This function gives a store of the apps on a datastore. The catalog of the datastore must have the table of
 * `withAppTable`.
 *
 * @throws RangeError when the catalog has no table of the app documents, or the datastore does not do the capabilities
 *   `commit` and `version` in the store
 */
export function datastoreAppStore(datastore: Datastore<unknown>, options: DatastoreAppStoreOptions = {}): AppStore {
  const versionOf = options.versionOf ?? canonicalHash;
  namesOf(datastore);

  /** This function gives the documents of one kind in a workspace, or of one app of it. The datastore finds the rows with a query. */
  const documents = async (kind: AppDocumentKind, workspace: string, name?: string): Promise<unknown[]> => {
    // The names come from the current catalog at each call, because a change of the catalog can rename the table
    const names = namesOf(datastore);
    const where = { [names.kind.asked]: kind, [names.workspace.asked]: workspace, ...(name === undefined ? {} : { [names.app.asked]: name }) };
    const result = await datastore.query({ format: "query/1", from: { table: names.table }, select: [{ column: `${names.table}._id`, as: "id" }], where });
    if (!result.ok) throw new Error(`The datastore did not find the ${kind} documents: ${result.problems.map(({ problem }) => problem).join(". ")}`);
    const rows = await datastore.collection(names.id).getBatch(result.rows.map((row) => String(row["id"])));
    return [...rows.values()].map((row) => row.values[names.doc.stored]);
  };

  const commit = async ({ workspace, name, seq, record, versions, proposal }: AppWrite): Promise<boolean> => {
    const names = namesOf(datastore);
    const table = datastore.collection(names.id);
    /** This function gives the write of a document over the row that the commit read, or over no row. */
    const set = (kind: AppDocumentKind, doc: unknown, number?: number, before?: DatastoreRow): DatastoreWrite => {
      const id = appRowId(kind, workspace, name, number);
      const values = { [names.kind.stored]: kind, [names.workspace.stored]: workspace, [names.app.stored]: name, [names.doc.stored]: doc };
      return { type: "set", table: names.id, id, row: { id, values }, expectedVersion: before === undefined ? null : (versionOf(before) ?? null) };
    };
    const kept = await table.get(appRowId("app", workspace, name));
    const stored = kept?.values[names.doc.stored];
    if ((isRecord(stored) ? stored["seq"] : 0) !== seq) return false;
    const batch = [set("app", record, undefined, kept), ...versions.map((doc) => set("version", doc, doc.version))];
    if (proposal !== undefined) batch.push(set("proposal", proposal, proposal.number, await table.get(appRowId("proposal", workspace, name, proposal.number))));
    try {
      await datastore.write(batch);
    } catch (error) {
      if (isConflict(error)) return false;
      throw error;
    }
    return true;
  };

  return {
    app: async (workspace, name) => {
      const names = namesOf(datastore);
      return (await datastore.collection(names.id).get(appRowId("app", workspace, name)))?.values[names.doc.stored];
    },
    apps: (workspace) => documents("app", workspace),
    versions: (workspace, name) => documents("version", workspace, name),
    proposals: (workspace, name) => documents("proposal", workspace, name),
    commit,
  };
}
