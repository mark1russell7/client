/**
 * The ids that a stored query and a formula read, each with its path. The check C9 compares them with the live records.
 *
 * - A stored query is a `query/1` document with ids: `from.table` and `joins[].table` are tables, and `joins[].via` is a link.
 *   A column is `<short name>.<column id>`. A name with no dot is a calculated column, thus it is not an id.
 * - A formula is a Vex program as JSON data. A node `{ tag: "ref", path: [id] }` reads a column.
 *
 * These functions do not check the form of a query or of a program. The owners of the two languages do that.
 *
 * The change of the names of a formula to ids, and back, is `bindProgram` and `nameProgram` of `@mark1russell7/coeval/query`.
 * That entry also exports the reads of a stored document: `readsOfQuery` and `readsOfProgram`. The two functions here have the same
 * answers, and a test compares them on generated documents. They stay because a browser loads the entries `./catalog` and
 * `./define`, and these entries do not load coeval. An entry that loads coeval uses its functions.
 */

import { isRecord, type Path } from "@mark1russell7/optional/read";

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

/** The parts of a query that `queryReads` knows. A mark or a limit has no read. */
const KNOWN_PARTS: ReadonlySet<string> = new Set(["format", "bound", "from", "joins", "compute", "where", "group", "order", "limit", "select", "distinct", "sets"]);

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

/** This function gives each id that a stored query reads, in the order of the parts of a query. The queries of `sets` come last. */
export function* queryReads(query: Readonly<Record<string, unknown>>, path: Path = []): Generator<Read> {
  if (isRecord(query["from"])) yield* idRead("tables", query["from"]["table"], [...path, "from", "table"]);
  for (const [join, at] of itemsOf(query["joins"], [...path, "joins"])) {
    if (!isRecord(join)) continue;
    yield* idRead("tables", join["table"], [...at, "table"]);
    yield* idRead("links", join["via"], [...at, "via"]);
    for (const [pair, pairAt] of itemsOf(join["on"], [...at, "on"])) {
      if (!isRecord(pair)) continue;
      yield* columnRead(pair["left"], [...pairAt, "left"]);
      yield* columnRead(pair["right"], [...pairAt, "right"]);
    }
  }
  yield* computeReads(query["compute"], [...path, "compute"]);
  yield* filterReads(query["where"], [...path, "where"]);
  if (isRecord(query["group"])) {
    const group = query["group"];
    for (const [name, at] of itemsOf(group["by"], [...path, "group", "by"])) yield* columnRead(name, at);
    yield* columnReads(group["totals"], [...path, "group", "totals"]);
    yield* computeReads(group["compute"], [...path, "group", "compute"]);
    yield* filterReads(group["having"], [...path, "group", "having"]);
  }
  yield* columnReads(query["order"], [...path, "order"]);
  yield* columnReads(query["select"], [...path, "select"]);
  for (const [set, at] of itemsOf(query["sets"], [...path, "sets"])) if (isRecord(set) && isRecord(set["query"])) yield* queryReads(set["query"], [...at, "query"]);
}

/** This function gives the path of each query in a filter. Only `$in` and `$nin` can have one, also below `$not`. */
function* filterQueries(filter: unknown, path: Path): Generator<Path> {
  if (Array.isArray(filter)) for (const [item, at] of itemsOf(filter, path)) yield* filterQueries(item, at);
  else if (isRecord(filter)) {
    for (const [key, value] of Object.entries(filter)) {
      if ((key === "$in" || key === "$nin") && isRecord(value)) yield [...path, key];
      else yield* filterQueries(value, [...path, key]);
    }
  }
}

/**
 * This function gives the path of each part that `queryReads` does not read. Such a part comes from a newer version of the
 * language, or it is a query in a different place than `sets`. The reads of a query with such a part are not complete.
 */
export function* unreadParts(query: Readonly<Record<string, unknown>>, path: Path = []): Generator<Path> {
  // A mark that is off is not a part.
  for (const [part, value] of Object.entries(query)) if (value !== undefined && value !== false && !KNOWN_PARTS.has(part)) yield [...path, part];
  for (const [table, at] of [[query["from"], [...path, "from"]] as const, ...itemsOf(query["joins"], [...path, "joins"])]) {
    if (isRecord(table) && table["query"] !== undefined) yield [...at, "query"];
  }
  yield* filterQueries(query["where"], [...path, "where"]);
  if (isRecord(query["group"])) yield* filterQueries(query["group"]["having"], [...path, "group", "having"]);
  for (const [set, at] of itemsOf(query["sets"], [...path, "sets"])) if (isRecord(set) && isRecord(set["query"])) yield* unreadParts(set["query"], [...at, "query"]);
}

/** This function gives each column that a program reads, in the order of the document. It uses a stack, so a program of each depth has an answer. */
export function* programReads(program: unknown): Generator<Read> {
  const todo: { readonly value: unknown; readonly path: Path }[] = [{ value: program, path: [] }];
  for (let next = todo.pop(); next !== undefined; next = todo.pop()) {
    const { value, path } = next;
    // A literal is data of a person, and it can have the form of a node.
    if (!Array.isArray(value) && (!isRecord(value) || value["tag"] === "lit")) continue;
    if (!Array.isArray(value) && value["tag"] === "ref" && Array.isArray(value["path"])) yield* idRead("columns", value["path"][0], [...path, "path", 0]);
    const parts = Array.isArray(value) ? Array.from(itemsOf(value, path), ([item, at]) => ({ value: item, path: at })) : Object.entries(value).map(([key, item]) => ({ value: item, path: [...path, key] }));
    // The last part goes on the stack first, so the reads keep the order of the document.
    for (const part of parts.reverse()) todo.push(part);
  }
}
