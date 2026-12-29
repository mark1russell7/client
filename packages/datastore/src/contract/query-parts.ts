/**
 * The parts of a `query/1` document that a store can get. A newer version of the language can add a part. A store that does not
 * know the part gives wrong rows with no error. So the list here is closed: a query with a different part is for the core. The
 * evaluator of the core comes from the same package as the check of the document.
 */

import type { QueryDocument, QueryExpression } from "@mark1russell7/coeval/query";
import { unreadParts } from "../catalog/reads.js";

/** The parts that give the rows of one query: the document, or one query of its `sets`. */
export type QueryRows = Omit<QueryDocument, "format" | "order" | "limit" | "sets">;

/** The parts of one query that a store can get, and the parts of the document. */
const ROW_PARTS = ["from", "joins", "compute", "where", "group", "select"];
const STORE_PARTS = ["format", ...ROW_PARTS, "order", "limit"];

const STORE_JOINS: readonly unknown[] = [undefined, "inner", "left"];
const STORE_TOTALS: readonly unknown[] = ["count", "sum", "min", "max", "mean"];
const STORE_OPERATIONS: readonly unknown[] = ["add", "subtract", "multiply", "divide", "concat"];

/** This function tells if a part has only the names of a list. A name with no value is not a part, and `false` is the default of a mark. */
const hasOnly = (part: object, names: readonly string[]): boolean => Object.entries(part).every(([name, value]) => value === undefined || value === false || names.includes(name));

/** This function tells if no part of a query holds a query, other than `sets`. The rows of an inner query come from the core. */
const hasNoInnerQuery = (query: QueryDocument): boolean => unreadParts({ ...query }).next().done === true;

/** This function tells if a store knows each operation of an expression. */
const knowsExpression = (value: QueryExpression): boolean => !("op" in value) || (STORE_OPERATIONS.includes(value.op) && value.args.every(knowsExpression));

/** This function tells if a store can get a query. Each part, kind of a join, total and operation of the query is in the lists here. */
export function storeKnows(query: QueryDocument): boolean {
  const { joins = [], compute = [], group } = query;
  const { totals = [], compute: later = [] } = group ?? {};
  return (
    hasOnly(query, STORE_PARTS) &&
    hasNoInnerQuery(query) &&
    joins.every((join) => hasOnly(join, ["table", "as", "kind", "on"]) && STORE_JOINS.includes(join.kind)) &&
    hasOnly(group ?? {}, ["by", "totals", "compute", "having"]) &&
    totals.every((total) => hasOnly(total, ["as", "fn", "column"]) && STORE_TOTALS.includes(total.fn)) &&
    [...compute, ...later].every(({ value }) => knowsExpression(value))
  );
}

/** This function gives each query of a document whose rows come from tables: the document, and each query of its `sets`. */
export const rowQueriesOf = (query: QueryDocument): readonly QueryRows[] => [query, ...(query.sets ?? []).map((set) => set.query)];

/** This function tells if a join keeps the rows of its new table that have no match. */
export const keepsRight = ({ joins = [] }: QueryRows): boolean => joins.some(({ kind }) => !STORE_JOINS.includes(kind));

/**
 * This function tells if the core can read fewer rows by the conditions of each `where`. A condition of a store refuses an empty
 * cell, so a row that it drops has no effect on a join of each kind. The effect of a part that is not known here is not known.
 * An inner query can read the same table, and it needs the rows that the condition of the outer query drops.
 */
export const canNarrow = (query: QueryDocument): boolean => hasOnly(query, [...STORE_PARTS, "distinct", "sets"]) && hasNoInnerQuery(query) && (query.sets ?? []).every((set) => hasOnly(set.query, [...ROW_PARTS, "distinct"]));
