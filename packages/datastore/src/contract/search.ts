/**
 * The search of a table by an index of its catalog. An index of the kind `text` ranks the rows by words, and an index of the
 * kind `vector` ranks them by the nearest vectors. The core does the rank over the rows of a table, so each store gives the
 * same result.
 */

import { bm25Index, bm25Rank } from "@mark1russell7/text/bm25";
import { searchWords } from "@mark1russell7/text/search";
import { vectorIndex, vectorRank } from "@mark1russell7/text/vector";
import { isLive, type Catalog, type ColumnRecord } from "../catalog/records.js";
import { recordsIn, type IndexRecord, type VectorModel } from "../catalog/shapes.js";
import type { DatastoreRow } from "./adapter.js";
import type { CapabilityId } from "./capabilities.js";
import { PAGE_LIMIT } from "./key-space.js";
import { DatastoreRefusal } from "./refusal.js";
import type { TableView } from "./schema.js";

/** A search of a table: with words for an index of texts, or with a vector for an index of vectors. */
export interface SearchRequest {
  /** The id or the name of the table. */
  readonly table: string;
  /** The id or the name of the index. */
  readonly index: string;
  /** The words of a person. A row with one of the words is a result. */
  readonly words?: string | undefined;
  /** The vector to compare, with the name of the model that made it. */
  readonly vector?: { readonly model: string; readonly values: readonly number[] } | undefined;
  /** The most rows of the result, from 1 to 1000. The default is 10. */
  readonly limit?: number | undefined;
}

/** One row of a search: its id, its score, and its cells by the name of each column. */
export interface SearchRow {
  readonly id: string;
  /** A higher score is a better row. Compare only the scores of one search. */
  readonly score: number;
  readonly values: Readonly<Record<string, unknown>>;
}

/** The result of a search, the best row first. */
export interface SearchResult {
  readonly rows: readonly SearchRow[];
}

/** The parts of the catalog that a search reads. */
export interface SearchTarget {
  readonly table: TableView;
  readonly columns: readonly ColumnRecord[];
  readonly capability: Extract<CapabilityId, "search" | "vector">;
  readonly model?: VectorModel;
}

/** The count of the rows with no `limit`. */
const DEFAULT_LIMIT = 10;

const wrongModel = (problem: string): never => {
  throw new DatastoreRefusal("WRONG_MODEL", `A vector of a different model gives a wrong rank: ${problem}`);
};

/**
 * This function finds the index of a search, and checks the request against it.
 *
 * @throws DatastoreRefusal when the table has no such index, when the index is of the other kind, or when the vector is not from its model
 */
export function searchTarget(catalog: Catalog, table: TableView, { index, words, vector, limit = DEFAULT_LIMIT }: SearchRequest): SearchTarget {
  if (!Number.isInteger(limit) || limit < 1 || limit > PAGE_LIMIT) throw new RangeError(`The limit of a search is a whole number from 1 to ${PAGE_LIMIT}`);
  const own = recordsIn(catalog, "indexes").filter((record) => isLive(record) && record.container === table.record.id && record.kind !== "value");
  const found: IndexRecord | undefined = own.find(({ id }) => id === index) ?? own.find(({ name }) => name === index);
  if (found === undefined) throw new DatastoreRefusal("NO_TABLE", `The table has no live index of words or vectors with the name ${index}`);
  const columns = found.fields.map((id) => table.columns.find((column) => column.id === id)!);
  if (found.model === undefined) {
    if (words === undefined || vector !== undefined) throw new DatastoreRefusal("WRONG_INDEX", "A search of an index of words has the field words, and no vector");
    return { table, columns, capability: "search" };
  }
  if (vector === undefined || words !== undefined) throw new DatastoreRefusal("WRONG_INDEX", "A search of an index of vectors has the field vector, and no words");
  const { name, dimensions } = found.model;
  if (vector.model !== name) wrongModel(`the index has the model ${name}, and the vector has the model ${vector.model}`);
  if (vector.values.length !== dimensions) wrongModel(`the model ${name} gives ${dimensions} numbers, and the vector has ${vector.values.length}`);
  return { table, columns, capability: "vector", model: found.model };
}

/** This function ranks the rows by the words. A row with no word of the search has the score 0, and it is not a result. */
function byWords(rows: readonly DatastoreRow[], columns: readonly ColumnRecord[], words: string): readonly (readonly [DatastoreRow, number])[] {
  const texts = rows.map(({ values }) => searchWords(columns.map(({ stored }) => values[stored]).filter((value) => typeof value === "string").join("\n")));
  return bm25Rank(bm25Index(texts), searchWords(words)).flatMap(({ index, score }) => (score > 0 ? [[rows[index]!, score] as const] : []));
}

/** This function ranks the rows by the cosine with a vector. A row with no vector is not a result. */
function byVector(rows: readonly DatastoreRow[], { table, columns, model }: SearchTarget, vector: readonly number[]): readonly (readonly [DatastoreRow, number])[] {
  const { id: column, stored } = columns[0]!;
  const own = rows.flatMap((row) => (Array.isArray(row.values[stored]) ? [{ row, values: row.values[stored] as number[] }] : []));
  const problems = own.filter(({ values }) => values.length !== model!.dimensions).map(({ row }) => ({ capability: "values" as const, table: table.record.id, row: row.id, column, problem: "the vector is not of the length of the model" }));
  if (problems.length > 0) throw new DatastoreRefusal("BAD_ROWS", `A stored vector is not of the model of its index: ${problems.length} of ${own.length} rows have a different length`, { problems });
  if (own.length === 0) return [];
  return vectorRank(vectorIndex(own.map(({ values }) => values)), vector).map(({ index, score }) => [own[index]!.row, score] as const);
}

/** This function gives the best rows of a table for a search. The rows can have each order. */
export function searchRows(target: SearchTarget, rows: readonly DatastoreRow[], { words, vector, limit = DEFAULT_LIMIT }: SearchRequest): SearchResult {
  const { table, columns } = target;
  const ranked = target.capability === "search" ? byWords(rows, columns, words!) : byVector(rows, target, vector!.values);
  const best = [...ranked].sort(([a, one], [b, two]) => two - one || (a.id < b.id ? -1 : 1)).slice(0, limit);
  return { rows: best.map(([{ id, values }, score]) => ({ id, score, values: Object.fromEntries(table.columns.map(({ name, stored }) => [name, values[stored] ?? null])) })) };
}
