/**
 * The ids that a stored query and a formula read, each with its path. The check C9 compares them with the live records.
 *
 * - A stored query is a `query/1` document with ids: `from.table` and `joins[].table` are tables, and `joins[].via` is a link.
 *   A column is `<short name>.<column id>`. A name with no dot is a calculated column, thus it is not an id.
 * - A formula is a Vex program as JSON data. A node `{ tag: "ref", path: [id] }` reads a column.
 *
 * These functions do not check the form of a query or of a program. The owners of the two languages do that.
 */

import { isRecord, type Path } from "@mark1russell7/optional/read";
import { copyOf } from "../copy.js";

/** The collection of the record that a read names. */
export type ReadKind = "tables" | "columns" | "links";

/** One read: the id, the collection of its record, and the path from the root of the document. */
export interface Read {
  readonly kind: ReadKind;
  readonly id: string;
  readonly path: Path;
}

/** The column with the id of a row. It is in each table, and it has no record. */
const ROW_ID = "_id";

/** The operators that hold a list of filters. */
const FILTER_LISTS: ReadonlySet<string> = new Set(["$and", "$or", "$nor"]);

/** This function gives the items of a list with their paths. A value that is not a list has no item. */
function* itemsOf(value: unknown, path: Path): Generator<readonly [item: unknown, path: Path]> {
  if (Array.isArray(value)) for (const [index, item] of value.entries()) yield [item, [...path, index]];
}

/** This function gives the read of a table or a link. */
function* idRead(kind: ReadKind, value: unknown, path: Path): Generator<Read> {
  if (typeof value === "string") yield { kind, id: value, path };
}

/** This function gives the read of a column name `<short name>.<column id>`. */
function* columnRead(value: unknown, path: Path): Generator<Read> {
  if (typeof value !== "string") return;
  const dot = value.indexOf(".");
  const id = value.slice(dot + 1);
  if (dot !== -1 && id !== ROW_ID) yield { kind: "columns", id, path };
}

/** This function gives the reads of the field `column` of each item of a list. */
function* columnReads(list: unknown, path: Path): Generator<Read> {
  for (const [item, at] of itemsOf(list, path)) if (isRecord(item)) yield* columnRead(item["column"], [...at, "column"]);
}

/** This function gives the reads of a filter. A key is a column, or an operator with a list of filters. */
function* filterReads(filter: unknown, path: Path): Generator<Read> {
  if (!isRecord(filter)) return;
  for (const [key, value] of Object.entries(filter)) {
    if (FILTER_LISTS.has(key)) for (const [item, at] of itemsOf(value, [...path, key])) yield* filterReads(item, at);
    else yield* columnRead(key, [...path, key]);
  }
}

/** This function gives the reads of an expression: a column, a fixed value, or an operation with its arguments. */
function* expressionReads(expression: unknown, path: Path): Generator<Read> {
  if (!isRecord(expression)) return;
  yield* columnRead(expression["column"], [...path, "column"]);
  for (const [item, at] of itemsOf(expression["args"], [...path, "args"])) yield* expressionReads(item, at);
}

/** This function gives the reads of a list of calculated columns. */
function* computeReads(list: unknown, path: Path): Generator<Read> {
  for (const [item, at] of itemsOf(list, path)) if (isRecord(item)) yield* expressionReads(item["value"], [...at, "value"]);
}

/** This function gives each id that a stored query reads, in the order of the parts of a query. */
export function* queryReads(query: Readonly<Record<string, unknown>>): Generator<Read> {
  if (isRecord(query["from"])) yield* idRead("tables", query["from"]["table"], ["from", "table"]);
  for (const [join, at] of itemsOf(query["joins"], ["joins"])) {
    if (!isRecord(join)) continue;
    yield* idRead("tables", join["table"], [...at, "table"]);
    yield* idRead("links", join["via"], [...at, "via"]);
    for (const [pair, pairAt] of itemsOf(join["on"], [...at, "on"])) {
      if (!isRecord(pair)) continue;
      yield* columnRead(pair["left"], [...pairAt, "left"]);
      yield* columnRead(pair["right"], [...pairAt, "right"]);
    }
  }
  yield* computeReads(query["compute"], ["compute"]);
  yield* filterReads(query["where"], ["where"]);
  if (isRecord(query["group"])) {
    const group = query["group"];
    for (const [name, at] of itemsOf(group["by"], ["group", "by"])) yield* columnRead(name, at);
    yield* columnReads(group["totals"], ["group", "totals"]);
    yield* computeReads(group["compute"], ["group", "compute"]);
    yield* filterReads(group["having"], ["group", "having"]);
  }
  yield* columnReads(query["order"], ["order"]);
  yield* columnReads(query["select"], ["select"]);
}

/** This function gives each column that a program reads, in the order of the document. */
export function* programReads(program: unknown, path: Path = []): Generator<Read> {
  if (Array.isArray(program)) {
    for (const [item, at] of itemsOf(program, path)) yield* programReads(item, at);
  } else if (isRecord(program) && program["tag"] !== "lit") {
    // A literal is data of a person, and it can have the form of a node.
    if (program["tag"] === "ref" && Array.isArray(program["path"])) yield* idRead("columns", program["path"][0], [...path, "path", 0]);
    for (const [key, value] of Object.entries(program)) yield* programReads(value, [...path, key]);
  }
}

/** This function gives a copy of a program with a different id for each column that it reads. Each other part stays the same. */
export function withReads(program: Readonly<Record<string, unknown>>, idOf: (id: string) => string): Readonly<Record<string, unknown>> {
  const copy = copyOf(program) as Record<string, unknown>;
  for (const { id, path } of programReads(program)) {
    const parent = path.slice(0, -1).reduce<unknown>((node, key) => (node as Record<string | number, unknown>)[key], copy);
    (parent as Record<string | number, unknown>)[path.at(-1) as string | number] = idOf(id);
  }
  return copy;
}
