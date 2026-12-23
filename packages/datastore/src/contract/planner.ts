/**
 * The planner of a query. It reads the capability list of a store, and it splits a `query/1` document.
 *
 * - The steps of a query have the order of the evaluator of coeval: `from`, `joins`, `compute`, `where`, `group`, `order`,
 *   `limit` and `select`.
 * - The store does the first steps, while the level of each one is `store`.
 * - The core does each later step, on `CORE_ROWS` rows at most.
 * - A step with the level `none` refuses the query before a read, with the name of its capability.
 *
 * The planner is pure: it reads no row.
 */

import {
  checkQuery,
  evaluateQuery,
  parseQuery,
  QUERY_SCHEMA,
  tablesOfQuery,
  type QueryColumn,
  type QueryDocument,
  type QueryExpression,
  type QueryField,
  type QueryFilter,
  type QueryProblem,
  type QueryResult,
  type QueryRow,
} from "@mark1russell7/coeval/query";
import * as filters from "@procedures/client/query";
import type { Catalog } from "../catalog/records.js";
import type { StoreCondition } from "./adapter.js";
import { CORE_ROWS, type CapabilityId, type CapabilityLevel, type CapabilityList } from "./capabilities.js";
import { DATA } from "./definitions.js";
import { DatastoreRefusal } from "./refusal.js";
import { querySchemaOf, type Schema, type TableView } from "./schema.js";

/** The steps of a query, in the order of the work. Each one has the name of a part of the `query/1` document. */
export const PLAN_STEPS = ["from", "joins", "compute", "where", "group", "order", "limit", "select"] as const;

/** A step of a query. */
export type PlanStepName = (typeof PLAN_STEPS)[number];

/** One step of a plan: its name, the program that does it, and the capability that it needs. */
export interface PlanStep {
  readonly step: PlanStepName;
  readonly by: "store" | "core";
  /** The steps `from` and `select` need no capability. */
  readonly capability?: CapabilityId;
}

/** One simple condition of a query on rows that the store gives in pages: the program that filters with it first. */
export interface PlanCondition {
  /** The names of the table and of the column in the query. */
  readonly table: string;
  readonly column: string;
  readonly operator: StoreCondition["operator"];
  readonly by: "store" | "core";
  /** The reason why the store does not take the condition. */
  readonly why?: string;
}

/** The plan of a query as data, or the problems of a bad query. */
export type QueryExplanation =
  | { readonly ok: true; readonly columns: readonly QueryColumn[]; readonly steps: readonly PlanStep[]; readonly conditions?: readonly PlanCondition[] }
  | { readonly ok: false; readonly problems: readonly QueryProblem[] };

/** The capability of each step that needs one. A computed column goes with the filter of its rows. */
const STEP_CAPABILITIES = { joins: "link", compute: "filter", where: "filter", group: "totals", order: "filter", limit: "filter" } as const;

type WorkStep = keyof typeof STEP_CAPABILITIES;

/** The most columns of a `select` of `query/1`. The entry of coeval gives it in the JSON Schema only. */
const MAX_SELECT = (QUERY_SCHEMA as { readonly properties: { readonly select: { readonly maxItems: number } } }).properties.select.maxItems;

/** A query that passed the checks, with the tables that it reads and their fields by name. */
export interface PreparedQuery {
  readonly ok: true;
  readonly query: QueryDocument;
  readonly columns: readonly QueryColumn[];
  readonly tables: readonly (readonly [name: string, table: TableView])[];
  readonly fields: ReadonlyMap<string, readonly QueryField[]>;
}

/** This function gives the fields of a table for a query. A `ref` column has the name of the table that it points to. */
function fieldsOf(schema: Schema, { columns, refs }: TableView): QueryField[] {
  const targets = new Map(refs.map(({ column, target }) => [column.id, schema.byId.get(target)!.record.name]));
  return columns.map(({ id, name, type }) => ({ name, type, ...(targets.has(id) ? { table: targets.get(id)! } : {}) }));
}

/** This function checks a query document with the names of a person against the tables of a catalog. */
export function prepareQuery(value: unknown, schema: Schema): PreparedQuery | { readonly ok: false; readonly problems: readonly QueryProblem[] } {
  const parsed = parseQuery(value);
  if (!parsed.ok) return parsed;
  const tables = tablesOfQuery(parsed.query).flatMap((name) => {
    const table = schema.byName.get(name);
    return table === undefined ? [] : [[name, table] as const];
  });
  const fields = new Map(tables.map(([name, table]) => [name, fieldsOf(schema, table)]));
  const checked = checkQuery(parsed.query, fields, filters);
  return checked.ok ? { ok: true, query: checked.query, columns: checked.columns, tables, fields } : checked;
}

/** The work of the core over the rows that the store gives. */
export interface CoreWork {
  /** The later steps of the query, over one table of the rows of the store. It has no `select`. */
  readonly query: QueryDocument;
  /** The fields of that table: the columns of the query of the store. */
  readonly fields: readonly QueryField[];
  /** For each column of the result, in order: its name, and its name in the result of `query`. */
  readonly result: readonly (readonly [name: string, source: string])[];
}

/** A plan with the documents of the work. */
export interface QuerySplit {
  readonly steps: readonly PlanStep[];
  /** The query of the store. With none, the core reads the rows of each table and does each step. */
  readonly store?: QueryDocument;
  /** The work of the core after the store. With none, one program does each step. */
  readonly core?: CoreWork;
}

/** The id of the table of the rows of the store in the query of the core. No name of a column or a total can have a `-`. */
export const STORE_ROWS_TABLE = "of-store";

/** This function gives an expression with new names of its columns. */
function renamedExpression(expression: QueryExpression, rename: (column: string) => string): QueryExpression {
  if ("column" in expression) return { column: rename(expression.column) };
  if ("value" in expression) return expression;
  return { op: expression.op, args: expression.args.map((arg) => renamedExpression(arg, rename)) };
}

/** This function gives a filter with new names of its columns. */
function renamedFilter(filter: QueryFilter, rename: (column: string) => string): QueryFilter {
  return Object.fromEntries(
    Object.entries(filter).map(([key, condition]) =>
      key === "$and" || key === "$or" || key === "$nor" ? [key, (condition as readonly QueryFilter[]).map((one) => renamedFilter(one, rename))] : [rename(key), condition],
    ),
  );
}

/** This function gives the steps of the core of a query, with new names of their columns. It has no `from`, `joins` or `select`. */
function renamedSteps({ compute, where, group, order, limit }: Partial<QueryDocument>, rename: (column: string) => string): Partial<QueryDocument> {
  const computed = (columns: NonNullable<QueryDocument["compute"]>) => columns.map(({ as, value }) => ({ as, value: renamedExpression(value, rename) }));
  return {
    ...(compute && { compute: computed(compute) }),
    ...(where && { where: renamedFilter(where, rename) }),
    ...(group && {
      group: {
        ...(group.by && { by: group.by.map(rename) }),
        ...(group.totals && { totals: group.totals.map(({ column, ...total }) => ({ ...total, ...(column === undefined ? {} : { column: rename(column) }) })) }),
        ...(group.compute && { compute: computed(group.compute) }),
        ...(group.having && { having: renamedFilter(group.having, rename) }),
      },
    }),
    ...(order && { order: order.map(({ column, ...one }) => ({ ...one, column: rename(column) })) }),
    ...(limit !== undefined && { limit }),
  };
}

/** This function gives each column that the steps of the core read, and that these steps do not make. */
function readsOfSteps(steps: Partial<QueryDocument>, sources: readonly string[]): string[] {
  const reads: string[] = [];
  renamedSteps(steps, (column) => {
    reads.push(column);
    return column;
  });
  const made = new Set([...(steps.compute ?? []), ...(steps.group?.totals ?? []), ...(steps.group?.compute ?? [])].map(({ as }) => as));
  return [...new Set([...reads, ...sources])].filter((column) => !made.has(column));
}

/** This function makes the two documents of a query whose first steps are for the store. */
function divide(prepared: PreparedQuery, ofStore: ReadonlySet<PlanStepName>): Required<Pick<QuerySplit, "store" | "core">> | undefined {
  const { query, columns, fields } = prepared;
  const { format, from, joins, compute, where, group, order, limit, select } = query;
  const parts = Object.entries({ compute, where, group, order, limit }).filter(([, part]) => part !== undefined);
  const mine: Partial<QueryDocument> = Object.fromEntries(parts.filter(([step]) => ofStore.has(step as PlanStepName)));
  const later: Partial<QueryDocument> = Object.fromEntries(parts.filter(([step]) => !ofStore.has(step as PlanStepName)));
  const sources = select?.map(({ column }) => column) ?? columns.map(({ name }) => name);
  const reads = readsOfSteps(later, sources);
  // The rows must have a column, also when the core only counts them.
  if (reads.length === 0) reads.push(`${from.as ?? from.table}._id`);
  // A `select` of query/1 has a limit. Above it, the store cannot give the rows in one query.
  if (reads.length > MAX_SELECT) return undefined;
  const store: QueryDocument = { format, from, ...(joins && { joins }), ...mine, select: reads.map((column, index) => ({ column, as: `c${index}` })) };
  const checked = checkQuery(store, fields, filters);
  if (!checked.ok) throw new Error(`The planner made a bad query for the store: ${checked.problems.map(({ problem }) => problem).join(" ")}`);
  const names = new Map(reads.map((column, index) => [column, `${STORE_ROWS_TABLE}.c${index}`]));
  const rename = (column: string): string => names.get(column) ?? column;
  return {
    store,
    core: {
      query: { format, from: { table: STORE_ROWS_TABLE }, ...renamedSteps(later, rename) },
      fields: checked.columns,
      result: columns.map(({ name }, index) => [name, rename(sources[index]!)] as const),
    },
  };
}

/**
 * This function does the work of the core over the rows that the store gives. It gives the columns of the query of the
 * person. More than `CORE_ROWS` rows stop the query.
 */
export function finishInCore(columns: readonly QueryColumn[], { query, fields, result }: CoreWork, rows: readonly QueryRow["values"][]): QueryResult {
  if (rows.length > CORE_ROWS) return { ok: false, problems: [{ path: "", problem: `the core reads ${CORE_ROWS} rows at most, and the store gives more rows for the steps of the core` }], stopped: "rows" };
  const table = { fields, rows: rows.map((values, index) => ({ id: String(index), values })) };
  const done = evaluateQuery(query, new Map([[STORE_ROWS_TABLE, table]]), filters, { rows: CORE_ROWS });
  if (!done.ok) return done;
  return { ok: true, columns, rows: done.rows.map((row) => Object.fromEntries(result.map(([name, source]) => [name, row[source] ?? null]))) };
}

/** This function makes the refusal of a call that needs a capability with the level `none`. */
export const noCapability = (capability: CapabilityId, capabilities: CapabilityList): DatastoreRefusal => new DatastoreRefusal("NO_CAPABILITY", `The store cannot do this: ${capability}. ${capabilities[capability].how}`, { capability });

/** This function gives the capabilities that the rows of the containers need, each one time. */
export function sourceNeeds(tables: readonly TableView[]): readonly CapabilityId[] {
  const needs = tables.flatMap(({ source }): CapabilityId[] => (source === undefined ? [] : [DATA[source.shape]!, ...(source.shape === "file" ? (["file-list"] as const) : [])]));
  return [...new Set(needs)];
}

/**
 * This function plans a good query for the capability list of a store.
 *
 * @throws DatastoreRefusal with the code `NO_CAPABILITY` when no program does a step
 */
export function planQuery(prepared: PreparedQuery, capabilities: CapabilityList): QuerySplit {
  const { query } = prepared;
  for (const capability of sourceNeeds(prepared.tables.map(([, table]) => table))) if (capabilities[capability].level === "none") throw noCapability(capability, capabilities);
  // The store has no table for the rows that a container gives, so the core does the steps.
  const hasSource = prepared.tables.some(([, { source }]) => source !== undefined);
  const levelOf = (capability: CapabilityId): CapabilityLevel => (hasSource && capabilities[capability].level === "store" ? "core" : capabilities[capability].level);
  const work = (Object.keys(STEP_CAPABILITIES) as WorkStep[]).filter((step) => (step === "joins" ? Boolean(query.joins?.length) : step === "order" ? Boolean(query.order?.length) : query[step] !== undefined));
  for (const step of work) {
    const capability = STEP_CAPABILITIES[step];
    // The core computes a column also for a store with no filter.
    if (step !== "compute" && levelOf(capability) === "none") throw noCapability(capability, capabilities);
  }
  const firstOfCore = work.findIndex((step) => levelOf(STEP_CAPABILITIES[step]) !== "store");
  let count = firstOfCore < 0 ? work.length : firstOfCore;
  // With no step of work, a store that filters gives the rows.
  let reads = count > 0 || (work.length === 0 && levelOf("filter") === "store");
  const parts = reads && count < work.length ? divide(prepared, new Set(work.slice(0, count))) : undefined;
  if (reads && count < work.length && parts === undefined) [count, reads] = [0, false];
  const by = (ofStore: boolean): PlanStep["by"] => (ofStore ? "store" : "core");
  const steps: PlanStep[] = [
    { step: "from", by: by(reads) },
    ...work.map((step, index): PlanStep => ({ step, by: by(index < count), capability: STEP_CAPABILITIES[step] })),
    { step: "select", by: by(reads && count === work.length) },
  ];
  if (!reads) return { steps };
  return parts === undefined ? { steps, store: query } : { steps, ...parts };
}

/**
 * This function gives the plan of a query for a store with a catalog and a capability list. It reads no row.
 *
 * @param value - A `query/1` document with the names of a person.
 * @throws DatastoreRefusal with the code `NO_CAPABILITY` when no program does a step
 */
export function explainQuery(value: unknown, catalog: Catalog, capabilities: CapabilityList): QueryExplanation {
  const prepared = prepareQuery(value, querySchemaOf(catalog));
  return prepared.ok ? { ok: true, columns: prepared.columns, steps: planQuery(prepared, capabilities).steps } : prepared;
}
