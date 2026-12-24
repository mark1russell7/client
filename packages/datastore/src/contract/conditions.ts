/** The plain conditions of a query on one table: one column, one operator and one value. A store can use them to give fewer rows to the core. */

import type { QueryFilter } from "@mark1russell7/coeval/query";
import { isRecord } from "@mark1russell7/optional/read";
import { CONDITION_OPERATORS, type StoreCondition } from "./adapter.js";
import type { PreparedQuery } from "./planner.js";
import { canNarrow, rowQueriesOf } from "./query-parts.js";

/** One plain condition of a query: its column by its name in the query, and its form for the store. */
export interface QueryCondition {
  readonly column: string;
  readonly condition: StoreCondition;
}

/** This function gives the parts of a filter that each row of the result follows: its keys, and the parts of each `$and`. */
const partsOf = (filter: QueryFilter): [string, unknown][] =>
  Object.entries(filter).flatMap(([key, value]) => (key === "$and" ? (value as readonly QueryFilter[]).flatMap(partsOf) : key.startsWith("$") ? [] : [[key, value] as [string, unknown]]));

/** This function gives the operators of one condition. A plain value is `$eq`. An operator with no such form is not here. */
function operatorsOf(value: unknown): [StoreCondition["operator"], unknown][] {
  const pairs = isRecord(value) ? Object.entries(value) : [["$eq", value] as const];
  return pairs.flatMap(([name, operand]) => {
    const operator = CONDITION_OPERATORS.find((one) => one === name);
    // An empty cell follows a condition with `null`, and a store has its own rule for it.
    const hasNull = Array.isArray(operand) ? operand.includes(null) : operand === null;
    return operator === undefined || hasNull ? [] : [[operator, operand] as [StoreCondition["operator"], unknown]];
  });
}

/**
 * This function gives the plain conditions of a query for each table, by its name. A table that a query reads two times
 * has none, because one read gives the rows of the two. Each query of `sets` has its own `where`.
 */
export function conditionsOf({ query, tables, fields }: PreparedQuery): ReadonlyMap<string, readonly QueryCondition[]> {
  const result = new Map<string, QueryCondition[]>();
  if (!canNarrow(query)) return result;
  const uses = rowQueriesOf(query).flatMap(({ from, joins = [], where = {} }) => [from, ...joins].map(({ table, as }) => ({ table, alias: as ?? table, where })));
  for (const [name, { columns }] of tables) {
    const own = uses.filter(({ table }) => table === name);
    if (own.length !== 1) continue;
    const start = `${own[0]!.alias}.`;
    const found = partsOf(own[0]!.where).flatMap(([key, value]) => {
      if (!key.startsWith(start)) return [];
      const column = key.slice(start.length);
      const index = fields.get(name)!.findIndex((field) => field.name === column);
      const stored = index < 0 ? "_id" : columns[index]!.stored;
      const type = index < 0 ? "text" : columns[index]!.type;
      return operatorsOf(value).map(([operator, operand]) => ({ column, condition: { column: stored, type, operator, value: operand } }));
    });
    if (found.length > 0) result.set(name, found);
  }
  return result;
}
