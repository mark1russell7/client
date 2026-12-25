/**
 * Random `query/1` documents over a catalog: each step of the language, each operator of a filter, each total and each
 * operation of a computed column, different rows only, and the sets of the rows of two queries. fast-check draws numbers, and `queryOf` makes the document from them. The order of a query with
 * a limit has no ties, because the order of ties is not a rule of the language.
 */

import fc from "fast-check";
import type { Catalog } from "../src/catalog/records.js";
import { cellOf, pick, QUERY_TYPES, usedOf } from "./cases.js";
import { schemaOf, type TableView } from "../src/contract/schema.js";

/** The numbers of a query. Each one picks a part of the document. */
export interface QueryNumbers {
  readonly table: number;
  /** The kind of the join: none, a join through a link, or a join of the table with itself. */
  readonly join: "none" | "link" | "self";
  readonly left: boolean;
  readonly compute: boolean;
  readonly where: readonly number[];
  readonly group: "none" | "all" | "one" | "two";
  readonly having: boolean;
  /** True: the result has each different row one time. */
  readonly distinct: boolean;
  /** The operation on the rows of the query and of a second query with its own filter. It has no effect on a query with a group. */
  readonly set: "none" | "union" | "union-all" | "intersect" | "except";
  /** The filter of the second query. */
  readonly setWhere: readonly number[];
  readonly order: readonly number[];
  readonly limit: number;
  readonly picks: readonly number[];
}

/** This arbitrary draws the numbers of one query. */
export const queryNumbers: fc.Arbitrary<QueryNumbers> = fc.record({
  table: fc.nat(99),
  join: fc.constantFrom("none", "link", "self"),
  left: fc.boolean(),
  compute: fc.boolean(),
  where: fc.array(fc.nat(9999), { maxLength: 3 }),
  group: fc.constantFrom("none", "none", "all", "one", "two"),
  having: fc.boolean(),
  distinct: fc.nat(3).map((n) => n === 0),
  set: fc.constantFrom("none", "none", "none", "none", "union", "union-all", "intersect", "except"),
  setWhere: fc.array(fc.nat(9999), { maxLength: 2 }),
  order: fc.array(fc.nat(99), { maxLength: 2 }),
  limit: fc.nat(6),
  picks: fc.array(fc.nat(99), { minLength: 6, maxLength: 6 }),
});

/** One column that a query can name. */
interface Readable {
  readonly path: string;
  readonly type: string;
  readonly target: string;
}

/** This function gives the columns of a table that a query can read, with the short name of the table before each one. */
const readableOf = ({ columns, refs }: TableView, as: string): Readable[] =>
  columns.filter(({ type }) => QUERY_TYPES.has(type)).map(({ id, name, type }) => ({ path: `${as}.${name}`, type, target: refs.find((ref) => ref.column.id === id)?.target ?? "" }));

/** This function gives the condition of a column from a number: each operator of the filter language has its place. */
function conditionOf({ path, type, target }: Readable, n: number): object {
  const value = cellOf(type, n, target);
  const other = cellOf(type, n >> 3, target);
  const compared = [{ $gt: value }, { $gte: value }, { $lt: value }, { $lte: value }, { $gte: value, $lt: other }];
  // An order of yes and no has no use for a person, and an id has no order.
  const orders = type === "text" || type === "number" ? compared : [];
  return { [path]: pick<unknown>([value, { $eq: value }, { $ne: value }, { $in: [value, other] }, { $nin: [value, other] }, { $exists: n % 2 === 0 }, { $not: { $eq: value } }, { $eq: null }, ...orders], n >> 1) };
}

/** This function gives the filter of a list of numbers: one condition, or conditions in `$and`, `$or` or `$nor`. */
function filterOf(columns: readonly Readable[], numbers: readonly number[]): object | undefined {
  const conditions = numbers.map((n) => conditionOf(pick(columns, n >> 5), n));
  if (conditions.length === 0) return undefined;
  if (conditions.length === 1) return conditions[0];
  return { [pick(["$and", "$or", "$nor"], numbers[0]!)]: conditions };
}

/** This function gives the query document of the numbers, or nothing when the table has no column for a query. */
export function queryOf(catalog: Catalog, numbers: QueryNumbers): object | undefined {
  const { byId } = schemaOf(catalog);
  const table = pick(usedOf(catalog), numbers.table);
  const own = readableOf(table, "a");
  if (own.length === 0) return undefined;
  const { picks } = numbers;
  const direction = (n: number): "asc" | "desc" => (n % 2 === 0 ? "asc" : "desc");

  const ref = table.refs[picks[0]! % Math.max(1, table.refs.length)];
  const joined = numbers.join === "self" ? table : numbers.join === "link" && ref !== undefined ? byId.get(ref.target)! : undefined;
  const pair = pick(own, picks[1]!);
  const on = numbers.join === "self" ? { left: pair.path, right: `b${pair.path.slice(1)}` } : { left: `a.${ref?.column.name}`, right: "b._id" };
  const joins = joined === undefined ? undefined : [{ table: joined.record.name, as: "b", on: [on], kind: numbers.left ? "left" : "inner" }];
  const all = [...own, ...(joined === undefined ? [] : readableOf(joined, "b"))];

  const numeric = all.find(({ type }) => type === "number");
  const textual = all.find(({ type }) => type === "text");
  const compute = !numbers.compute
    ? []
    : [
        ...(numeric === undefined ? [] : [{ as: "made", type: "number", value: { op: pick(["add", "subtract", "multiply"], picks[2]!), args: [{ column: numeric.path }, { value: (picks[3]! % 5) - 2 }] } }]),
        ...(textual === undefined ? [] : [{ as: "joined", type: "text", value: { op: "concat", args: [{ column: textual.path }, { value: "-" }] } }]),
      ];
  const columns: Readable[] = [...all, ...compute.map(({ as, type }) => ({ path: as, type, target: "" }))];
  const where = filterOf(columns, numbers.where);
  const base = {
    format: "query/1",
    from: { table: table.record.name, as: "a" },
    ...(joins && { joins }),
    ...(compute.length > 0 && { compute: compute.map(({ as, value }) => ({ as, value })) }),
    ...(where && { where }),
  };
  const limit = numbers.limit === 0 ? {} : { limit: numbers.limit };
  const ordered = (paths: readonly string[]): { order: object[] } => ({ order: [...new Set(paths)].map((column, index) => ({ column, direction: direction(picks[4]! + index) })) });

  if (numbers.group !== "none") {
    const by = numbers.group === "all" ? [] : [...new Set([pick(columns, picks[2]!).path, ...(numbers.group === "two" ? [pick(columns, picks[3]!).path] : [])])];
    const counted = pick(columns, picks[5]!);
    const totals = [
      { as: "rows", fn: "count" },
      { as: "filled", fn: "count", column: counted.path },
      ...(numeric === undefined ? [] : ["sum", "min", "max", "mean"].map((fn) => ({ as: `the_${fn}`, fn, column: numeric.path }))),
      ...(textual === undefined ? [] : [{ as: "first", fn: "min", column: textual.path }]),
    ];
    const group = {
      ...(by.length > 0 && { by }),
      totals,
      ...(numbers.compute && { compute: [{ as: "twice", value: { op: "multiply", args: [{ column: "rows" }, { value: 2 }] } }] }),
      ...(numbers.having && { having: { rows: { $gte: 1 + (picks[4]! % 2) } } }),
    };
    if (numbers.distinct) {
      // Groups with the same counts give the same row, and the query keeps one of them.
      const named = ["rows", "filled"];
      return { ...base, group, select: named.map((column, index) => ({ column, as: `c${index}` })), distinct: true, ...ordered(named), ...limit };
    }
    // The columns of the group together have no ties.
    return { ...base, group, ...(by.length > 0 && { ...ordered(by), ...limit }) };
  }
  if (numbers.distinct || numbers.set !== "none") {
    // Few columns and no id, so rows can be equal. The order has each column of the result, so a tie is between equal rows.
    const named = [...new Set([pick(columns, picks[2]!).path, pick(columns, picks[3]!).path])];
    const select = named.map((column, index) => ({ column, as: `c${index}` }));
    const { format: _format, where: _where, ...rows } = base;
    const second = filterOf(columns, numbers.setWhere);
    return {
      ...base,
      select,
      ...(numbers.distinct && { distinct: true }),
      ...(numbers.set !== "none" && { sets: [{ op: numbers.set, query: { ...rows, ...(second && { where: second }), select } }] }),
      ...ordered(named),
      ...limit,
    };
  }
  const order = ordered([...numbers.order.map((n) => pick(columns, n).path), "a._id", ...(joined === undefined ? [] : ["b._id"])]);
  const select = [...new Set(["a._id", ...(joined === undefined ? [] : ["b._id"]), ...columns.map(({ path }) => path)])].map((column, index) => ({ column, as: `c${index}` }));
  return { ...base, ...order, ...limit, select };
}
