/**
 * The entry `@procedures/datastore/query-text`: the plan of a query in words for a person.
 *
 * - The planner gives the steps, and the program that does each one. This entry gives each step its words and its reason.
 * - The reason comes from the capability list of the store, so the plan and the list say the same.
 * - The functions are plain and operate in a browser. They read no row, and they load no planner.
 */

import type { QueryDocument } from "@mark1russell7/coeval/query";
import { countOf, listOf } from "@mark1russell7/text/english";
import type { CapabilityId, CapabilityList } from "../contract/capabilities.js";
import type { PlanStep, PlanStepName } from "../contract/planner.js";

/** One line of a plan for a person. A step of the planner has one line or more. */
export interface PlanLine {
  readonly step: PlanStepName;
  /** The words of the line, with the names of the query. */
  readonly words: string;
  /** The program that does the work. The store gives the rows of each table, so a read has `store`. */
  readonly by: "store" | "core";
  /** How the program does it, or why it is the core. */
  readonly how: string;
  /** The capability that the line needs. A line of the step `select` needs none. */
  readonly capability?: CapabilityId;
  /** The count of the rows of the table that a line reads, when the caller knows it. */
  readonly rows?: number;
}

/** The plan of a query in words. */
export interface PlanText {
  readonly lines: readonly PlanLine[];
  /** The rows that the query reads from all its tables. A plan with a table of an unknown count has none. */
  readonly read?: number;
  /** Each table that the query reads with no filter and no link, so with each of its rows. */
  readonly whole: readonly string[];
}

/** The options of `planText`. */
export interface PlanTextOptions {
  /** This function gives the count of the rows of a table by its name in the query. It gives nothing for an unknown count. */
  readonly rowsOf?: ((table: string) => number | undefined) | undefined;
  /** The capability whose line tells how the store gives the rows. The default is `index`. */
  readonly reads?: CapabilityId | undefined;
}

/** One query of rows: the document, or a query of its `sets`. */
type Rows = Pick<QueryDocument, "from" | "joins" | "where">;
type SetPart = NonNullable<QueryDocument["sets"]>[number];

const SET_WORDS: Readonly<Record<SetPart["op"], string>> = {
  "union": "Add the rows of",
  "union-all": "Add each row, also an equal one, of",
  "intersect": "Keep only the rows that are also in",
  "except": "Remove the rows that are in",
};

const IN_CORE = "The core does this step on the rows that the store gives.";

/** This function tells if a query of rows takes each row of its table: it has no condition and no link. */
export const isOpenQuery = ({ where, joins }: Omit<Rows, "from">): boolean => (where === undefined || Object.keys(where).length === 0) && (joins ?? []).length === 0;

/** This function gives the tables that a query reads with no filter and no link. A set that takes rows away can use them, so it gives none. */
export function wholeTables(query: QueryDocument): readonly string[] {
  const sets = query.sets ?? [];
  if (sets.some(({ op }) => op === "intersect" || op === "except")) return [];
  return [...new Set([query, ...sets.map((one) => one.query)].filter(isOpenQuery).map(({ from }) => from.table))];
}

/**
 * This function gives the plan of a query in words.
 *
 * @param query - A correct `query/1` document with the names of a person.
 * @param steps - The steps of its plan, for example from `explainQuery` or from the procedure `datastore.explain`.
 * @param capabilities - The capability list of the store.
 */
export function planText(query: QueryDocument, steps: readonly PlanStep[], capabilities: CapabilityList, { rowsOf = () => undefined, reads = "index" }: PlanTextOptions = {}): PlanText {
  const counts: (number | undefined)[] = [];
  const read = (step: PlanStepName, table: string): PlanLine => {
    const rows = rowsOf(table);
    counts.push(rows);
    return { step, words: `Read ${rows === undefined ? "the rows" : countOf(rows, "row")} of ${table}`, by: "store", how: capabilities[reads].how, capability: reads, ...(rows === undefined ? {} : { rows }) };
  };
  const work = ({ step, by, capability }: PlanStep, words: string, needs = capability): PlanLine => {
    if (needs === undefined) return { step, words, by, how: `The ${by} gives the columns.` };
    // The core also does a step that the store can do, for example after a step that the store cannot do.
    const { level, how } = capabilities[needs];
    return { step, words, by, how: level === by ? how : IN_CORE, capability: needs };
  };
  const readsOf = (step: PlanStepName, { from, joins = [] }: Rows): PlanLine[] => [from, ...joins].map(({ table }) => read(step, table));
  const linesOf = (plan: PlanStep): readonly PlanLine[] => {
    switch (plan.step) {
      case "from":
        return [read("from", query.from.table)];
      case "joins":
        return (query.joins ?? []).flatMap(({ table, as = table, kind }) => [read("joins", table), work(plan, `Link ${as}`, kind === "right" || kind === "full" ? "full-join" : "link")]);
      case "compute":
        return [work(plan, `Calculate ${listOf((query.compute ?? []).map(({ as }) => as))}`)];
      case "where":
        return [work(plan, "Keep the rows that match the filter")];
      case "group":
        return [work(plan, query.group?.by === undefined ? "Make one total of all the rows" : `Make a group for each ${listOf(query.group.by)}`)];
      case "distinct":
        return [work(plan, "Keep one of each group of equal rows")];
      case "sets":
        return (query.sets ?? []).flatMap(({ op, query: rows }) => [...readsOf("sets", rows), work(plan, `${SET_WORDS[op]} the query of ${rows.from.table}`)]);
      case "order":
        return [work(plan, `Put the rows in the order of ${listOf((query.order ?? []).map(({ column }) => column))}`)];
      case "limit":
        return [work(plan, `Keep the first ${countOf(query.limit ?? 0, "row")}`)];
      case "select":
        return [work(plan, query.select === undefined ? "Give each column" : `Give ${countOf(query.select.length, "column")}`)];
    }
  };
  const lines = steps.flatMap(linesOf);
  return { lines, ...(counts.includes(undefined) ? {} : { read: counts.reduce<number>((sum, one) => sum + (one ?? 0), 0) }), whole: wholeTables(query) };
}
