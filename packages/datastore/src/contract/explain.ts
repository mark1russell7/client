/** The plan of a query as data: its steps, and the program that filters with each plain condition. It reads no row. */

import type { QueryColumn, QueryProblem } from "@mark1russell7/coeval/query";
import type { Catalog } from "../catalog/records.js";
import type { StoreCondition } from "./adapter.js";
import type { CapabilityList } from "./capabilities.js";
import { conditionsOf } from "./conditions.js";
import { planQuery, prepareQuery, type PlanStep, type PreparedQuery } from "./planner.js";
import { querySchemaOf } from "./schema.js";

/** One plain condition of a query on rows that the store gives in pages: the program that filters with it first. */
export interface PlanCondition {
  /** The names of the table and of the column in the query. */
  readonly table: string;
  readonly column: string;
  readonly operator: StoreCondition["operator"];
  readonly by: "store" | "core";
  /** The reason why the store does not take the condition. */
  readonly why?: string;
}

/** This function gives the function that tells if the store takes a condition on a table, by the stored name of the table. */
export type ConditionTakers = (stored: string) => ((condition: StoreCondition) => true | string) | undefined;

/** The plan of a query as data, or the problems of a bad query. */
export type QueryExplanation =
  | { readonly ok: true; readonly columns: readonly QueryColumn[]; readonly steps: readonly PlanStep[]; readonly conditions?: readonly PlanCondition[] }
  | { readonly ok: false; readonly problems: readonly QueryProblem[] };

/** This function gives the program that filters first with each plain condition. A store with no narrowed reads has no such list. */
function conditionPlan(prepared: PreparedQuery, takesOf: ConditionTakers): readonly PlanCondition[] {
  const found = conditionsOf(prepared);
  return prepared.tables.flatMap(([table, { record }]) => {
    const takes = takesOf(record.stored);
    if (takes === undefined) return [];
    return (found.get(table) ?? []).map(({ column, condition }): PlanCondition => {
      const answer = takes(condition);
      return { table, column, operator: condition.operator, ...(answer === true ? { by: "store" } : { by: "core", why: answer }) };
    });
  });
}

/** This function gives the plan of a good query as data: its steps, and the program that filters with each plain condition. */
export function explainPrepared(prepared: PreparedQuery, capabilities: CapabilityList, takesOf: ConditionTakers): QueryExplanation {
  const { steps } = planQuery(prepared, capabilities);
  const conditions = conditionPlan(prepared, takesOf);
  return { ok: true, columns: prepared.columns, steps, ...(conditions.length === 0 ? {} : { conditions }) };
}

/**
 * This function gives the plan of a query for a store with a catalog and a capability list. It reads no row.
 *
 * @param value - A `query/1` document with the names of a person.
 * @param takesOf - The function `takesOf` of the open store. Without it, the plan has no `conditions`.
 * @throws DatastoreRefusal with the code `NO_CAPABILITY` when no program does a step
 */
export function explainQuery(value: unknown, catalog: Catalog, capabilities: CapabilityList, takesOf: ConditionTakers = () => undefined): QueryExplanation {
  const prepared = prepareQuery(value, querySchemaOf(catalog));
  return prepared.ok ? explainPrepared(prepared, capabilities, takesOf) : prepared;
}
