/**
 * The SQL text of a `query/1` document in a dialect. The store gives the result of the reference evaluator for the text.
 *
 * - The text has no value of the document. Each value is a parameter, in the order of the list `parameters`.
 * - The text has no name of the document. Each table and each column has its stored name. The computed columns and the totals get new names.
 * - Each part of the document is one layer of a `WITH` clause, in the order of the evaluator.
 *
 * For the dialect of SQLite, the text is the text of `compileSqlite` of `@mark1russell7/coeval/query`, and a test compares the
 * two. The comment of that module lists the parts that differ from the evaluator by design. Each dialect has the same list.
 */

import { checkQuery, QUERY_COLUMN_TYPES, ROW_ID_COLUMN, type QueryCell, type QueryColumn, type QueryCompute, type QueryDocument, type QueryExpression, type QueryField, type QueryFilter, type QueryTable, type QueryTotal } from "@mark1russell7/coeval/query";
import * as filters from "@procedures/client/query";
import type { StorePlan, StorePlanTable } from "../contract/adapter.js";
import { storeKnows } from "../contract/query-parts.js";
import { kindOf, quotedName, tableName, type SqlDialect } from "./dialect.js";
import { read, type SqlCell, type SqlProgram } from "./program.js";
import { ID_COLUMN, readCell } from "./tables.js";

/** The SQL text of a query. */
export interface SqlQuery {
  readonly text: string;
  readonly parameters: readonly SqlCell[];
  /** The columns of the result in the order of the query, and the name of each one in the answer of the store. */
  readonly columns: readonly (QueryColumn & { readonly source: string })[];
}

/** The signs of the operations on numbers, and the signs of the order operators of a filter. */
const SIGNS: Readonly<Record<string, string>> = { add: "+", subtract: "-", multiply: "*", divide: "/" };
const ORDER_SIGNS: Readonly<Record<string, string>> = { $gt: ">", $gte: ">=", $lt: "<", $lte: "<=" };

/** The names of the columns of a layer, by the name in the query. */
type Scope = ReadonlyMap<string, string>;

/** The parts of one compile. The text grows from left to right, thus `parameters` keeps the order of the marks. */
class SqlCompile {
  readonly parameters: SqlCell[] = [];
  private readonly dialect: SqlDialect;
  private readonly layers: string[] = [];
  private columns = 0;

  constructor(dialect: SqlDialect) {
    this.dialect = dialect;
  }

  /** This function adds a value as a parameter, and gives its mark with its type. */
  private value(cell: QueryCell): string {
    this.parameters.push(typeof cell === "boolean" ? Number(cell) : cell);
    const kind = typeof cell === "boolean" ? "yes-no" : typeof cell === "number" ? "number" : "text";
    return this.dialect.expressions.typed(this.dialect.mark(this.parameters.length), kind);
  }

  /** This function gives a new name of a column. */
  private fresh(): string {
    return `c${this.columns++}`;
  }

  /** This function adds a layer, and gives its name. */
  private layer(body: string): string {
    this.layers.push(`s${this.layers.length} AS (${body})`);
    return `s${this.layers.length - 1}`;
  }

  /** The first layer: the tables with their joins. Each column of each table gets a new name. */
  private tables(query: QueryDocument, tables: StorePlan["tables"], scope: Map<string, string>): string {
    const joins = query.joins ?? [];
    const stored = new Map<string, string>();
    const items: string[] = [];
    for (const [i, ref] of [query.from, ...joins].entries()) {
      for (const [name, column] of columnsOf(tables[ref.table]!)) {
        const source = `t${i}.${quotedName(this.dialect, column)}`;
        const fresh = this.fresh();
        const full = `${(ref as QueryTable).as ?? ref.table}.${name}`;
        stored.set(full, source);
        scope.set(full, fresh);
        items.push(`${source} AS ${fresh}`);
      }
    }
    let from = `${tableName(this.dialect, tables[query.from.table]!.collection)} AS t0`;
    for (const [i, join] of joins.entries()) {
      const on = join.on.map((pair) => `${stored.get(pair.left)!} = ${stored.get(pair.right)!}`);
      from += ` ${join.kind === "left" ? "LEFT JOIN" : "JOIN"} ${tableName(this.dialect, tables[join.table]!.collection)} AS t${i + 1} ON ${on.join(" AND ")}`;
    }
    return this.layer(`SELECT ${items.join(", ")} FROM ${from}`);
  }

  private expression(value: QueryExpression, scope: Scope): string {
    if ("column" in value) return scope.get(value.column)!;
    if ("value" in value) return this.value(value.value);
    const { expressions } = this.dialect;
    const { op } = value;
    const parts = value.args.map((arg) => this.expression(arg, scope));
    if (op === "concat") return expressions.concat(parts);
    return expressions.finite(parts.map(expressions.real).reduce((left, right) => `(${left} ${SIGNS[op]!} ${op === "divide" ? expressions.divisor(right) : right})`));
  }

  /** This function adds one layer for each computed column. */
  private compute(from: string, columns: readonly QueryCompute[], scope: Map<string, string>): string {
    let last = from;
    for (const column of columns) {
      const value = this.expression(column.value, scope);
      const fresh = this.fresh();
      scope.set(column.as, fresh);
      last = this.layer(`SELECT *, ${value} AS ${fresh} FROM ${last}`);
    }
    return last;
  }

  /** This function gives the SQL of the equality of a cell and a value. */
  private equal(column: string, value: unknown): string {
    return value === null ? `(${column} IS NULL)` : this.dialect.expressions.same(column, this.value(value as QueryCell));
  }

  /** This function gives the SQL that keeps the rows with one of some values. A store finds the rows of an `IN` in one step of an index. */
  private oneOf(column: string, list: readonly unknown[]): string {
    const values = list.filter((one) => one !== null);
    const parts: string[] = [];
    if (values.length > 0) parts.push(`${column} IN (${values.map((one) => this.value(one as QueryCell)).join(", ")})`);
    // An `IN` finds no row with `NULL`, so a null in the list is a part of its own.
    if (values.length < list.length) parts.push(`${column} IS NULL`);
    return parts.length === 0 ? this.dialect.expressions.no : `(${parts.join(" OR ")})`;
  }

  /**
   * This function gives the SQL of the condition of one column. With `exact`, the SQL is true or false, and not `NULL`.
   * Without it, a comparison with no value can be `NULL`. `WHERE` drops that row too, and a store can use an index for the comparison.
   */
  private condition(column: string, condition: unknown, exact: boolean): string {
    if (typeof condition !== "object" || condition === null) return this.equal(column, condition);
    const { no } = this.dialect.expressions;
    const parts = Object.entries(condition).map(([operator, operand]) => {
      switch (operator) {
        case "$eq":
          return this.equal(column, operand);
        case "$ne":
          return `(NOT ${this.equal(column, operand)})`;
        case "$in":
        case "$nin": {
          const list = operand as readonly unknown[];
          if (operator === "$in" && !exact) return this.oneOf(column, list);
          const any = list.length === 0 ? no : `(${list.map((one) => this.equal(column, one)).join(" OR ")})`;
          return operator === "$in" ? any : `(NOT ${any})`;
        }
        case "$exists":
          return `(${column} IS ${operand === true ? "NOT NULL" : "NULL"})`;
        case "$not":
          return `(NOT ${this.condition(column, operand, true)})`;
        default: {
          const compare = `${column} ${ORDER_SIGNS[operator]!} ${this.value(operand as QueryCell)}`;
          return exact ? `COALESCE(${compare}, ${no})` : `(${compare})`;
        }
      }
    });
    return `(${parts.join(" AND ")})`;
  }

  /** This function gives the SQL of a filter. With `exact`, the SQL is true or false and not `NULL`, because a `NOT` reads it. */
  private filter(filter: QueryFilter, scope: Scope, exact = false): string {
    const parts = Object.entries(filter).map(([key, condition]) => {
      if (key !== "$and" && key !== "$or" && key !== "$nor") return this.condition(scope.get(key)!, condition, exact);
      const list = (condition as readonly QueryFilter[]).map((one) => this.filter(one, scope, exact || key === "$nor"));
      if (key === "$and") return `(${list.join(" AND ")})`;
      const any = `(${list.join(" OR ")})`;
      return key === "$or" ? any : `(NOT ${any})`;
    });
    return parts.length === 0 ? this.dialect.expressions.yes : `(${parts.join(" AND ")})`;
  }

  private total({ fn, column }: QueryTotal, scope: Scope): string {
    if (column === undefined) return "COUNT(*)";
    const cell = scope.get(column)!;
    const { finite, real } = this.dialect.expressions;
    if (fn === "sum") return finite(`SUM(${real(cell)})`);
    if (fn === "mean") return finite(`AVG(${real(cell)})`);
    return `${fn.toUpperCase()}(${cell})`;
  }

  /** This function gives the SQL text of a good document whose tables each have their stored names. */
  run(query: QueryDocument, columns: readonly QueryColumn[], tables: StorePlan["tables"]): SqlQuery {
    const { asc, desc, limit } = this.dialect.expressions;
    let scope = new Map<string, string>();
    let last = this.tables(query, tables, scope);
    last = this.compute(last, query.compute ?? [], scope);
    if (query.where !== undefined) last = this.layer(`SELECT * FROM ${last} WHERE ${this.filter(query.where, scope)}`);
    const { group } = query;
    if (group !== undefined) {
      const by = (group.by ?? []).map((name) => [name, scope.get(name)!] as const);
      const after = new Map<string, string>(by);
      const totals = (group.totals ?? []).map((total) => {
        const sql = this.total(total, scope);
        const fresh = this.fresh();
        after.set(total.as, fresh);
        return `${sql} AS ${fresh}`;
      });
      const keys = by.map(([, name]) => name);
      last = this.layer(`SELECT ${[...keys, ...totals].join(", ")} FROM ${last}${keys.length > 0 ? ` GROUP BY ${keys.join(", ")}` : ""}`);
      scope = after;
      last = this.compute(last, group.compute ?? [], scope);
      if (group.having !== undefined) last = this.layer(`SELECT * FROM ${last} WHERE ${this.filter(group.having, scope)}`);
    }
    const names = query.select?.map((one) => one.column) ?? columns.map((column) => column.name);
    const sources = names.map((name) => scope.get(name)!);
    let text = `WITH ${this.layers.join(", ")} SELECT ${sources.join(", ")} FROM ${last}`;
    if (query.order !== undefined) text += ` ORDER BY ${query.order.map(({ column, direction }) => `${scope.get(column)!} ${direction === "desc" ? desc : asc}`).join(", ")}`;
    if (query.limit !== undefined) {
      // The check of the document lets only an integer be a limit, so its text is safe.
      if (limit === "mark") this.parameters.push(query.limit);
      text += ` LIMIT ${limit === "mark" ? this.dialect.mark(this.parameters.length) : String(query.limit)}`;
    }
    return { text, parameters: this.parameters, columns: columns.map((column, index) => ({ ...column, source: sources[index]! })) };
  }
}

/** This function gives the columns of a table that a query can read: the name in the query and the stored name. The id of the row is the first one. */
function columnsOf({ columns }: StorePlanTable): (readonly [name: string, stored: string])[] {
  return [[ROW_ID_COLUMN, ID_COLUMN], ...Object.entries(columns).flatMap(([name, { stored, type }]) => (QUERY_COLUMN_TYPES.some((one) => one === type) ? [[name, stored] as const] : []))];
}

/**
 * This function gives the SQL text of a plan. The core checked the document, and the function checks it again, because a text of a
 * document with an error can read a wrong column. The text stops at one row more than `maxRows`, so the core sees that there are more.
 *
 * @throws Error when the document has a problem, or a part that this file does not write
 */
export function compileSql(dialect: SqlDialect, { query, tables, maxRows }: StorePlan): SqlQuery {
  const fields = new Map(Object.entries(tables).map(([name, { columns }]) => [name, Object.entries(columns).map(([field, { type, table }]): QueryField => ({ name: field, type, ...(table === undefined ? {} : { table }) }))]));
  const checked = checkQuery(query, fields, filters);
  if (!checked.ok) throw new Error(`The query has no SQL text: ${checked.problems.map(({ problem }) => problem).join(". ")}`);
  if (!storeKnows(query)) throw new Error("The query has no SQL text: it has a part that only the core does");
  // The limit comes after the check, because one row more than the most rows of a query is no good limit of a document
  const limited = maxRows === undefined ? checked.query : { ...checked.query, limit: Math.min(checked.query.limit ?? Infinity, maxRows + 1) };
  return new SqlCompile(dialect).run(limited, checked.columns, tables);
}

/** This function does the query of a plan, and gives its rows with the names of the query. */
export function* runPlan(dialect: SqlDialect, plan: StorePlan): SqlProgram<Readonly<Record<string, QueryCell | null>>[]> {
  const { text, parameters, columns } = compileSql(dialect, plan);
  const { rows } = yield read(text, parameters);
  return rows.map((row) =>
    Object.fromEntries(
      columns.map(({ name, type, source }) => {
        const cell = row[source];
        // Each type of a column of a query has a kind that is not JSON.
        return [name, cell === null || cell === undefined ? null : readCell(kindOf(type) as "text", cell)];
      }),
    ),
  );
}
