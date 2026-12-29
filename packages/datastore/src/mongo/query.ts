/**
 * The aggregation pipeline of a plan of a query over documents. The server must give the rows of the reference `finishDocuments`.
 *
 * - The pipeline has the stored names of the fields only in `$literal`. Thus no name and no value of a query is a word of the
 *   language of the server.
 * - The first steps open the document to flat rows. The document is the field `d`. The item of the list step `n` is `i<n>`, and its
 *   place is `p<n>`. A flat row has a field `_c<n>` for each cell of the plan. The columns of a person start with a letter.
 * - A cell of a flat row is `null` or a value of its type. So each later step reads one kind of empty cell.
 * - `null` comes first in the order of MongoDB, as an empty cell does in the reference.
 *
 * Two parts differ from the reference by design. The server sorts texts by their code points. It adds numbers with a smaller
 * error of rounding.
 */

import type { QueryCell, QueryCompute, QueryExpression, QueryFilter, QueryGroup, QueryOrder, QueryTotal } from "@mark1russell7/coeval/query";
import type { Document } from "mongodb";
import { STORE_ROWS_TABLE } from "../contract/planner.js";
import type { DocumentPlan, DocumentPlanCell } from "../document/query.js";

/** One row of the answer. Its cells are in the order of the columns of the plan. */
export interface PipelineRow {
  readonly row: readonly (QueryCell | null)[];
}

/** An expression of the server: the text `$name` of a field, or an operator. */
type Expression = string | Document;

/** The names of the types of BSON for each type of a cell that is no number. */
const BSON_TYPES = { "text": "string", "yes-no": "bool" } as const;

/** This function gives the field of a column of the work of a plan. A cell has `_c<n>`, and a computed column or a total has its own name. */
const fieldOfColumn = (column: string): string => (column.startsWith(`${STORE_ROWS_TABLE}.`) ? `_${column.slice(STORE_ROWS_TABLE.length + 1)}` : column);

/** This function gives a name to the value of an expression, so the server computes it one time. */
const withValue = (value: Expression, use: (name: string) => Expression): Document => ({ $let: { vars: { v: value }, in: use("$$v") } });

/** This function gives the value at a path. A list or a value on the way gives `null`, because the server must not look into each item. */
const valueAt = (item: Expression, path: readonly string[]): Expression =>
  path.reduce<Expression>((from, name) => withValue(from, (value) => ({ $cond: [{ $eq: [{ $type: value }, "object"] }, { $getField: { field: { $literal: name }, input: value } }, null] })), item);

/** This function gives a number, or `null` for a value that is not a finite number. */
const finite = (value: Expression): Document => withValue(value, (v) => ({ $cond: [{ $and: [{ $gte: [v, -Number.MAX_VALUE] }, { $lte: [v, Number.MAX_VALUE] }] }, v, null] }));

/** This function gives the cell of a type from a value, or `null`. Each number is a double, so no step has the limits of an integer. */
function typedCell(type: DocumentPlanCell["type"], value: Expression): Document {
  if (type !== "number") return withValue(value, (v) => ({ $cond: [{ $eq: [{ $type: v }, BSON_TYPES[type]] }, v, null] }));
  return finite(withValue(value, (v) => ({ $cond: [{ $isNumber: v }, { $convert: { input: v, to: "double", onError: null } }, null] })));
}

/** The operators of the server for the operations of a computed column. An empty part gives `null` in each one. */
const OPERATORS = { add: "$add", subtract: "$subtract", multiply: "$multiply", divide: "$divide" } as const;

/** This function gives the expression of a computed column. */
function expressionOf(expression: QueryExpression): Expression {
  if ("column" in expression) return `$${fieldOfColumn(expression.column)}`;
  if ("value" in expression) return { $literal: expression.value };
  const { op } = expression;
  const parts = expression.args.map(expressionOf);
  if (op === "concat") return { $concat: parts };
  // `storeKnows` gives a query with this operation to the core.
  if (op === "bucket") throw new TypeError("The server does not get the operation bucket.");
  // The server stops at a division by zero, so the zero becomes an empty part.
  const divisor = (part: Expression): Expression => (op === "divide" ? withValue(part, (v) => ({ $cond: [{ $eq: [v, 0] }, null, v] })) : part);
  return parts.reduce((left, right) => finite({ [OPERATORS[op]]: [left, divisor(right)] }));
}

/** This function gives one step for each computed column, because a column can read an earlier one. */
const computeSteps = (columns: readonly QueryCompute[] = []): Document[] => columns.map(({ as, value }) => ({ $set: { [as]: expressionOf(value) } }));

/** This function gives the filter of one column. The operators of the query language are operators of the server, with the same answer for `null`. */
function conditionOf(field: string, condition: unknown): Document {
  if (typeof condition !== "object" || condition === null) return { [field]: { $eq: condition } };
  return {
    $and: Object.entries(condition).map(([operator, operand]): Document => {
      // A flat row has each field, so an empty cell is a `null` and not a missing field.
      if (operator === "$exists") return { [field]: { [operand === true ? "$ne" : "$eq"]: null } };
      return operator === "$not" ? { $nor: [conditionOf(field, operand)] } : { [field]: { [operator]: operand as unknown } };
    }),
  };
}

/** This function gives the filter of the rows. */
function filterOf(filter: QueryFilter): Document {
  const parts = Object.entries(filter).map(([key, condition]) => (key.startsWith("$") ? { [key]: (condition as readonly QueryFilter[]).map(filterOf) } : conditionOf(fieldOfColumn(key), condition)));
  return parts.length === 0 ? {} : { $and: parts };
}

const whereSteps = (filter: QueryFilter | undefined): Document[] => (filter === undefined ? [] : [{ $match: filterOf(filter) }]);

/** This function counts the rows, or the rows with a value in a column. */
const countOf = (column: string | undefined): Document => ({ $sum: column === undefined ? 1 : { $cond: [{ $eq: [`$${fieldOfColumn(column)}`, null] }, 0, 1] } });

/** The operators of the server for the totals with a value. Each one leaves out an empty cell, and only the sum of no value is not `null`. */
const TOTALS = { sum: "$sum", mean: "$avg", min: "$min", max: "$max" } as const;

/** This function gives the steps of a group. */
function groupSteps({ by = [], totals = [], compute, having }: QueryGroup): Document[] {
  const made = Object.fromEntries(totals.flatMap(({ fn, column }: QueryTotal, index) => [[`n${index}`, countOf(column)], ...(fn === "count" ? [] : [[`t${index}`, { [TOTALS[fn as keyof typeof TOTALS]]: `$${fieldOfColumn(column!)}` }]])]));
  const group: Document = { $group: { _id: by.length === 0 ? null : Object.fromEntries(by.map((column, index) => [`k${index}`, `$${fieldOfColumn(column)}`])), ...made } };
  const totalOf = ({ fn }: QueryTotal, index: number): Expression => {
    if (fn === "count") return `$n${index}`;
    const total = fn === "min" || fn === "max" ? `$t${index}` : finite(`$t${index}`);
    return { $cond: [{ $eq: [`$n${index}`, 0] }, null, total] };
  };
  // No row gives no group. A query with no column of a group has one row also then, and each of its counts is 0.
  const none = { $literal: Object.fromEntries(totals.map((_total, index) => [`n${index}`, 0])) };
  return [
    ...(by.length === 0 ? [{ $facet: { rows: [group] } }, { $replaceWith: { $ifNull: [{ $arrayElemAt: ["$rows", 0] }, none] } }] : [group]),
    { $replaceWith: Object.fromEntries([...by.map((column, index) => [fieldOfColumn(column), `$_id.k${index}`] as const), ...totals.map((total, index) => [total.as, totalOf(total, index)] as const)]) },
    ...computeSteps(compute),
    ...whereSteps(having),
  ];
}

/** This function gives the sort of an order. A column that is there a second time has no effect, so its first place decides. */
function sortOf(order: readonly QueryOrder[]): Document {
  const sort: Record<string, 1 | -1> = {};
  for (const { column, direction } of order) sort[fieldOfColumn(column)] ??= direction === "desc" ? -1 : 1;
  return sort;
}

/** This function gives the pipeline of a plan. Each document of the answer has one field: the row. */
export function pipelineOf({ lists, cells, work }: DocumentPlan): Document[] {
  const item = (source: number): string => (source === 0 ? "$d" : `$i${source}`);
  const { compute, where, group, order, limit } = work.query;
  return [
    { $replaceWith: { d: "$$ROOT" } },
    ...lists.flatMap(({ source, path, kind }, index): Document[] => [
      // The server reads a value that is no list as one item, so the step before makes an empty list from it.
      { $set: { [`i${index + 1}`]: withValue(valueAt(item(source), path), (v) => ({ $cond: [{ $isArray: [v] }, v, []] })) } },
      { $unwind: { path: `$i${index + 1}`, includeArrayIndex: `p${index + 1}`, preserveNullAndEmptyArrays: kind === "left" } },
    ]),
    {
      $replaceWith: Object.fromEntries(
        cells.map(({ source, holds, path, type }, index) => [`_c${index}`, holds === "id" ? "$d._id" : typedCell(type, holds === "place" ? `$p${source}` : valueAt(item(source), path))]),
      ),
    },
    ...computeSteps(compute),
    ...whereSteps(where),
    ...(group === undefined ? [] : groupSteps(group)),
    ...(order === undefined ? [] : [{ $sort: sortOf(order) }]),
    ...(limit === undefined ? [] : [{ $limit: limit }]),
    { $replaceWith: { row: work.result.map(([, column]) => `$${fieldOfColumn(column)}`) } },
  ];
}
