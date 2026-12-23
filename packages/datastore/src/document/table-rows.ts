/**
 * The rows of a document, and the document of its rows. The two functions read only the data of a mapping.
 *
 * - `rowsOfDocument` gives the rows of each table. A list gives a row for each item, with the place of the item.
 * - `documentOfRows` gives the document again. The place gives the order of a list, so the order of the rows has no effect.
 * - A value that no cell can hold goes to the cell `rest` with its path. Examples are `null`, an empty list, a value of a different type
 *   and a value with no column. Thus no value is lost.
 *
 * The order of the names in an object is not a part of a JSON value, and the rows do not keep it. The number -0 becomes 0.
 */

import { isRecord } from "@mark1russell7/optional/read";
import { canonicalHash } from "@mark1russell7/rigor-generators";
import type { DatastoreRow } from "../contract/adapter.js";
import type { DocumentValue } from "../contract/documents.js";
import { isJson } from "./check.js";
import { MAPPING_COLUMNS, type DocumentMapping, type MappedColumn, type MappedTable, type MappedType } from "./mapping.js";

/** The rows of one table of a mapping. */
export interface MappedRows {
  /** The id of the table. */
  readonly table: string;
  readonly rows: readonly DatastoreRow[];
}

/** The reasons of a value in the cell `rest`: it is empty, it has a different type, or it has no column. */
export type AsideReason = "empty" | "type" | "no-column";

/** One value in the cell `rest` of a row. */
export interface AsideValue {
  readonly table: string;
  readonly row: string;
  /** The stored names from the item of the table to the value. */
  readonly path: readonly string[];
  readonly reason: AsideReason;
}

/** The rows of a document, and the list of the values that are in the cells `rest`. */
export interface DocumentRows {
  /** The rows by table, in the order of the mapping. The rows of a parent are before the rows of its lists. */
  readonly tables: readonly MappedRows[];
  readonly aside: readonly AsideValue[];
}

/** One part of an item: a column, a list with a table, or an object with more parts. */
interface Part {
  readonly column?: MappedColumn;
  readonly list?: MappedTable;
  readonly parts: ReadonlyMap<string, Part>;
}

const EMPTY: Part = { parts: new Map() };

/** This function gives the parts of each table of a mapping by its id. */
function partsOf({ tables }: DocumentMapping): ReadonlyMap<string, Part> {
  type Open = { column?: MappedColumn; list?: MappedTable; parts: Map<string, Open> };
  const roots = new Map(tables.map(({ id }): [string, Open] => [id, { parts: new Map() }]));
  const at = (table: string, path: readonly string[]): Open => {
    let part = roots.get(table)!;
    for (const name of path) {
      const next: Open = part.parts.get(name) ?? { parts: new Map() };
      part.parts.set(name, next);
      part = next;
    }
    return part;
  };
  for (const table of tables) {
    for (const column of table.columns) at(table.id, column.path).column = column;
    if (table.parent !== undefined) at(table.parent, table.path).list = table;
  }
  return roots;
}

/** The test of a value for each type of a cell. */
const HOLDS: Readonly<Record<MappedType, (value: unknown) => boolean>> = {
  "text": (value) => typeof value === "string",
  "number": (value) => Number.isFinite(value),
  "yes-no": (value) => typeof value === "boolean",
  "json": () => true,
};

/** A value with its path in the cell `rest`. */
type Patch = readonly [path: readonly string[], value: unknown];

/** This function gives the id of the row of an item. It has the places of the item and of the outer items, and the id of the document. */
const rowId = (places: readonly number[], id: string): string => (places.length === 0 ? id : `${places.join("-")}:${id}`);

/** This function gives the rows of a document of a mapping. */
export function rowsOfDocument(mapping: DocumentMapping, id: string, document: DocumentValue): DocumentRows {
  const parts = partsOf(mapping);
  const found = new Map(mapping.tables.map((table): [string, DatastoreRow[]] => [table.id, []]));
  const aside: AsideValue[] = [];

  /** This function adds the row of one item, and the rows of the lists in it. `values` has the own cells of the row. */
  const addItem = (table: MappedTable, item: unknown, places: readonly number[], values: Record<string, unknown>): void => {
    const row = rowId(places, id);
    const rest: Patch[] = [];
    found.get(table.id)!.push({ id: row, values });
    const put = (path: readonly string[], value: unknown, reason: AsideReason): void => {
      rest.push([path, value]);
      aside.push({ table: table.id, row, path, reason });
    };
    const add = ({ column, list, parts: inner }: Part, value: unknown, path: readonly string[]): void => {
      if (value === null) put(path, value, "empty");
      else if (column !== undefined) {
        if (HOLDS[column.type](value)) values[column.stored] = value;
        else put(path, value, "type");
      } else if (list !== undefined) {
        if (!Array.isArray(value)) put(path, value, "type");
        else if (value.length === 0) put(path, value, "empty");
        else value.forEach((one: unknown, place) => addItem(list, one, [...places, place], { [MAPPING_COLUMNS.document]: id, ...(places.length === 0 ? {} : { [MAPPING_COLUMNS.parent]: row }), [MAPPING_COLUMNS.place]: place }));
      } else if (inner.size === 0) put(path, value, "no-column");
      else if (!isRecord(value)) put(path, value, "type");
      else {
        const entries = Object.entries(value);
        if (entries.length === 0) put(path, {}, "empty");
        for (const [name, one] of entries) add(inner.get(name) ?? EMPTY, one, [...path, name]);
      }
    };
    add(parts.get(table.id)!, item, []);
    if (rest.length > 0) values[MAPPING_COLUMNS.rest] = rest;
  };

  addItem(mapping.tables[0]!, document, [], { [MAPPING_COLUMNS.digest]: digestOf(document) });
  return { tables: [...found].map(([table, rows]) => ({ table, rows })), aside };
}

/** This function gives the hash of a document. Two documents with the same values have one hash, in each order of the names. */
export const digestOf = (document: DocumentValue): string => canonicalHash(document);

/** This function tells that a value is the content of a cell `rest`. A different program can write each value to the cell. */
const isRest = (value: unknown): value is readonly Patch[] => Array.isArray(value) && value.every((patch) => Array.isArray(patch) && patch.length === 2 && Array.isArray(patch[0]) && patch[0].every((name) => typeof name === "string"));

/** This function gives a value with a new value at a path. It makes each object on the way. Each name is a plain name, for example `__proto__`. */
function withValue(target: unknown, path: readonly string[], value: unknown): unknown {
  const [name, ...next] = path;
  if (name === undefined) return value;
  const owner = target ?? {};
  if (!isRecord(owner)) throw new MappedRowsError("A cell of the rest has a path through a value that is not an object");
  Object.defineProperty(owner, name, { value: withValue(Object.hasOwn(owner, name) ? owner[name] : undefined, next, value), enumerable: true, configurable: true, writable: true });
  return owner;
}

/** The rows of the tables of a mapping are not the rows of one document. */
export class MappedRowsError extends Error {
  readonly code = "BAD_MAPPED_ROWS";

  constructor(message: string) {
    super(message);
    this.name = "MappedRowsError";
  }
}

/** This function gives the words of an error of the rows. A different error is a fault, and the function throws it again. */
export function mappedRowsProblem(error: unknown): string {
  if (error instanceof MappedRowsError) return error.message;
  throw error;
}

/**
 * This function gives the document of its rows. The rows of a table can have each order.
 *
 * @returns Nothing, when the table of the documents has no row.
 * @throws MappedRowsError when the rows are not the rows of one document, for example after a write of a different program
 */
export function documentOfRows(mapping: DocumentMapping, tables: readonly MappedRows[]): DocumentValue | undefined {
  const rowsOf = (table: MappedTable): readonly DatastoreRow[] => tables.find((one) => one.table === table.id)?.rows ?? [];
  const [root] = mapping.tables as readonly [MappedTable];
  const [first, ...others] = rowsOf(root);
  if (first === undefined) return undefined;
  if (others.length > 0) throw new MappedRowsError("The table of the documents gives more than one row for a document");
  // The lists of an item are found by the id of the row that owns them.
  const lists = new Map<string, Map<string, DatastoreRow[]>>();
  for (const table of mapping.tables.slice(1)) {
    const byOwner = Map.groupBy(rowsOf(table), ({ values }) => String(values[MAPPING_COLUMNS.parent] ?? values[MAPPING_COLUMNS.document]));
    lists.set(table.id, byOwner);
  }

  const itemOf = (table: MappedTable, { id, values }: DatastoreRow): unknown => {
    let item: unknown;
    for (const { stored, path } of table.columns) if (values[stored] !== undefined && values[stored] !== null) item = withValue(item, path, values[stored]);
    for (const child of mapping.tables) {
      if (child.parent !== table.id) continue;
      const rows = lists.get(child.id)!.get(id);
      if (rows === undefined) continue;
      const sorted = rows.toSorted((a, b) => Number(a.values[MAPPING_COLUMNS.place]) - Number(b.values[MAPPING_COLUMNS.place]));
      item = withValue(item, child.path, sorted.map((row) => itemOf(child, row)));
    }
    const rest = values[MAPPING_COLUMNS.rest] ?? [];
    if (!isRest(rest)) throw new MappedRowsError("A cell of the rest does not have the form of the mapping");
    for (const [path, value] of rest) item = withValue(item, path, value);
    return item;
  };
  const document = itemOf(root, first);
  if (!isRecord(document) || !isJson(document) || digestOf(document) !== first.values[MAPPING_COLUMNS.digest]) throw new MappedRowsError("The rows of the tables are not the rows of one version of the document");
  return document;
}
