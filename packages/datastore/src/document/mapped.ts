/**
 * The documents of a container in a store with tables. The mapping gives the tables, and this module gives the calls of a
 * container of documents over them. It uses only the calls of an open datastore, so each store with tables can do it.
 *
 * - One commit writes each row of a document. It also removes the rows that the document does not have after the write.
 * - A query is one `query/1` over the tables. When the mapping keeps a part of the query in a JSON cell, the core reads the documents.
 * - The version of a document is the version of its row in the table of the documents. This row has the hash of the full
 *   document, so each change of a list also changes the version.
 */

import type { QueryResult } from "@mark1russell7/coeval/query";
import { CORE_ROWS } from "../contract/capabilities.js";
import type { Datastore } from "../contract/datastore.js";
import { refuseBadDocument, type DocumentEntry, type Documents, type DocumentValue } from "../contract/documents.js";
import type { ExpectedOptions } from "../contract/key-space.js";
import type { DataRecord, DatastoreWrite } from "../contract/operations.js";
import { tooManyRows } from "../contract/planner.js";
import { DatastoreRefusal } from "../contract/refusal.js";
import { documentConflict } from "./family.js";
import { documentForms, type DocumentForm } from "./form.js";
import { MAPPING_CASES, MAPPING_COLUMNS, ownColumnId, type DocumentMapping, type MappedTable } from "./mapping.js";
import { finishDocuments, mappedQuery, prepareDocumentQuery, resultOfRows } from "./query.js";
import { documentOfRows, MappedRowsError, rowsOfDocument, type MappedRows } from "./table-rows.js";

/** The documents of a container in the tables of a mapping. */
export interface MappedDocuments extends Pick<Documents, "get" | "delete" | "list" | "query"> {
  readonly mapping: DocumentMapping;
  /**
   * This method writes a document. One commit writes the rows of each table.
   *
   * @throws DatastoreRefusal when the document breaks a rule of the container, and VersionConflictError when the document
   *   has a newer version
   */
  set(id: string, value: DocumentValue, options?: ExpectedOptions): Promise<void>;
}

/** The number of times that a call starts again after a write of a different program. */
const TRIES = 5;

/** This function does a call again when a different write changed the document in the middle of it. */
async function again<T>(run: () => Promise<T>, isOther: (error: unknown) => boolean): Promise<T> {
  for (let left = TRIES - 1; ; left -= 1) {
    try {
      return await run();
    } catch (error) {
      if (left === 0 || !isOther(error)) throw error;
    }
  }
}

const isConflict = (error: unknown): boolean => (error as { code?: unknown }).code === "VERSION_CONFLICT";
const isMixed = (error: unknown): boolean => error instanceof MappedRowsError;

/**
 * This function gives the documents of a container in the tables of a mapping.
 *
 * @param store - An open store. Its catalog has the container and the tables of the mapping: `withMappedTables` makes it.
 * @throws DatastoreRefusal when the container needs a limit or an order that no table has. The catalog of the store
 *   must have the container, or the function throws too
 */
export function mappedDocuments(store: Datastore, mapping: DocumentMapping): MappedDocuments {
  const { container, notes } = mapping;
  const [root, ...children] = mapping.tables as readonly [MappedTable, ...MappedTable[]];
  if (notes.some((note) => note.case === "end")) throw new DatastoreRefusal("NO_CAPABILITY", MAPPING_CASES.end);
  const form = (): DocumentForm => {
    const found = documentForms(store.catalog).get(container);
    if (found === undefined) throw new DatastoreRefusal("NO_TABLE", `The catalog has no live container of documents ${container}`);
    return found;
  };
  form();
  const roots = store.data(root.id);

  /** This function gives the ids of the rows of the lists of some documents, for each table of a list. */
  const childIds = (documents: readonly string[]): Promise<readonly string[][]> =>
    Promise.all(
      children.map(async ({ id }) => {
        const nameOf = (records: readonly { readonly id: string; readonly name: string }[], one: string): string => records.find((record) => record.id === one)!.name;
        const [table, owner] = [nameOf(store.catalog.tables, id), nameOf(store.catalog.columns, ownColumnId(id, "document"))];
        const found = await store.query({ format: "query/1", from: { table }, where: { [`${table}.${owner}`]: { $in: documents } }, select: [{ column: `${table}._id`, as: "id" }] });
        if (!found.ok) throw new DatastoreRefusal("TOO_MANY_ROWS", found.problems.map(({ problem }) => problem).join(". "), { capability: "filter" });
        return found.rows.map((row) => String(row["id"]));
      }),
    );

  /** This function gives the rows of some documents, by the id of the document. */
  const childRows = async (documents: readonly string[]): Promise<(document: string) => MappedRows[]> => {
    const ids = documents.length === 0 ? children.map(() => []) : await childIds(documents);
    const rows = await Promise.all(children.map(async ({ id }, index) => (ids[index]!.length === 0 ? [] : [...(await store.collection(id).getBatch(ids[index]!)).values()])));
    const byDocument = rows.map((some) => Map.groupBy(some, ({ values }) => values[MAPPING_COLUMNS.document]));
    return (document) => children.map(({ id }, index) => ({ table: id, rows: byDocument[index]!.get(document) ?? [] }));
  };

  /** This function makes a document from its row and the rows of its lists. */
  const entryOf = ({ id, value, version }: DataRecord, rows: readonly MappedRows[]): DocumentEntry => {
    const own = { table: root.id, rows: [{ id, values: value as DocumentValue }] };
    // A store with no versions of rows still has the hash of the document.
    return { id, value: documentOfRows(mapping, [own, ...rows])!, version: version ?? String((value as DocumentValue)[MAPPING_COLUMNS.digest]) };
  };

  const get = (id: string): Promise<DocumentEntry | undefined> =>
    again(async () => {
      const found = await roots.get(id);
      return found && entryOf(found, (await childRows([id]))(id));
    }, isMixed);

  /** This function writes a document one time. The version of its row makes sure that the removed rows are the rows of this version. */
  const setOnce = async (id: string, value: DocumentValue, expected: string | null | undefined): Promise<void> => {
    const before = await roots.get(id);
    const old = before === undefined ? children.map(() => []) : await childIds([id]);
    const next = rowsOfDocument(mapping, id, value).tables;
    const version = expected === undefined && store.capabilities.version.level !== "none" ? (before?.version ?? null) : expected;
    const [first, ...others] = next.flatMap(({ table, rows }) => rows.map((row): DatastoreWrite => ({ type: "set", table, id: row.id, row })));
    const removed = children.flatMap(({ id: table }, index): DatastoreWrite[] => {
      const kept = new Set(next[index + 1]!.rows.map((row) => row.id));
      return old[index]!.filter((row) => !kept.has(row)).map((row) => ({ type: "delete", table, id: row }));
    });
    // The rows of an inner list go before the row of their outer item.
    await store.write([{ ...first!, ...(version === undefined ? {} : { expectedVersion: version }) } as DatastoreWrite, ...removed.reverse(), ...others]);
  };

  /** This function does a write with an expected version. The conflict of the store has a row, and a caller of documents gets the document. */
  const swap = async <T>(id: string, expected: string | null, run: () => Promise<T>): Promise<T> => {
    try {
      return await run();
    } catch (error) {
      if (!isConflict(error)) throw error;
      return documentConflict(id, expected, await get(id));
    }
  };

  /** This function gives each document of the container, or nothing when they are more than the core reads. */
  const all = (): Promise<readonly DocumentEntry[] | undefined> =>
    again(async () => {
      const tables = mapping.tables.map(({ id }) => ({ id, rows: store.collection(id) }));
      let count = 0;
      for (const { rows } of tables) count += await rows.size();
      if (count > CORE_ROWS) return undefined;
      const [own, ...lists] = await Promise.all(tables.map(async ({ id, rows }) => ({ id, rows: Map.groupBy(await rows.getAll(), (row) => (id === root.id ? row.id : row.values[MAPPING_COLUMNS.document])) })));
      return [...own!.rows.values()].map(([row]) => entryOf({ id: row!.id, value: row!.values }, lists.map(({ id, rows }) => ({ table: id, rows: rows.get(row!.id) ?? [] }))));
    }, isMixed);

  return {
    mapping,
    get,
    set: async (id, value, { expectedVersion } = {}) => {
      refuseBadDocument(form(), id, value);
      if (expectedVersion === undefined) return again(() => setOnce(id, value, undefined), isConflict);
      return swap(id, expectedVersion, () => setOnce(id, value, expectedVersion));
    },
    delete: async (id, { expectedVersion } = {}) => {
      const run = async (expected: ExpectedOptions): Promise<boolean> => (await store.write([{ type: "delete", table: root.id, id, ...expected }]))[0]!;
      return expectedVersion === undefined ? run({}) : swap(id, expectedVersion, () => run({ expectedVersion }));
    },
    list: async (page) => {
      const found = await roots.list(page);
      const rowsOf = await childRows(found.map(({ id }) => id));
      const entries = await Promise.all(
        found.map(async (record) => {
          try {
            return entryOf(record, rowsOf(record.id));
          } catch {
            // A different write changed this document after the first read, so the document is read again. A fault comes again.
            return get(record.id);
          }
        }),
      );
      return entries.filter((entry) => entry !== undefined);
    },
    query: async (value): Promise<QueryResult> => {
      const plan = prepareDocumentQuery(value, store.catalog, container);
      if (!plan.ok) return plan;
      const mapped = mappedQuery(plan, mapping, store.catalog);
      if (mapped.ok) {
        const found = await store.query(mapped.query);
        return found.ok ? resultOfRows(plan, found.rows.map((row) => mapped.result.map((name) => row[name] ?? null))) : found;
      }
      const documents = await all();
      return documents === undefined ? tooManyRows("the tables of the documents have more") : finishDocuments(plan, documents);
    },
  };
}
