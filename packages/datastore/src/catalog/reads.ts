/**
 * The parts of a stored query that the function `readsOfQuery` of `@mark1russell7/coeval/query` does not read. The check C9 refuses a view
 * with such a part, because the reads of the view are not complete.
 *
 * These functions do not check the form of a query. The owner of the language does that.
 */

import { isRecord, type Path } from "@mark1russell7/optional/read";

/** This function gives the items of a list with their paths. A value that is not a list has no item. */
function* itemsOf(value: unknown, path: Path): Generator<readonly [item: unknown, path: Path]> {
  if (Array.isArray(value)) for (const [index, item] of value.entries()) yield [item, [...path, index]];
}

/** The parts of a query that `readsOfQuery` knows. A mark or a limit has no read. */
const KNOWN_PARTS: ReadonlySet<string> = new Set(["format", "bound", "from", "joins", "compute", "where", "group", "order", "limit", "select", "distinct", "sets"]);

/** This function gives the path of each query in a part of a query, at each depth. A name `query` of a computed column has no `from`. */
function* innerQueries(part: unknown, path: Path): Generator<Path> {
  if (Array.isArray(part)) for (const [item, at] of itemsOf(part, path)) yield* innerQueries(item, at);
  else if (isRecord(part)) {
    for (const [key, value] of Object.entries(part)) {
      if (key === "query" && isRecord(value) && isRecord(value["from"])) yield [...path, key];
      else yield* innerQueries(value, [...path, key]);
    }
  }
}

/**
 * This function gives the path of each part that `readsOfQuery` does not read. Such a part comes from a newer version of the
 * language, or it is a query in a different place than `sets`. The reads of a query with such a part are not complete.
 */
export function* unreadParts(query: Readonly<Record<string, unknown>>, path: Path = []): Generator<Path> {
  for (const [part, value] of Object.entries(query)) {
    if (part === "sets") {
      for (const [set, at] of itemsOf(value, [...path, part])) if (isRecord(set) && isRecord(set["query"])) yield* unreadParts(set["query"], [...at, "query"]);
    } else if (KNOWN_PARTS.has(part)) yield* innerQueries(value, [...path, part]);
    // A mark that is off is not a part.
    else if (value !== undefined && value !== false) yield [...path, part];
  }
}
