/**
 * Random typed changes. fast-check draws the steps, and `changeOf` makes a change from a step and the catalog at that
 * time. Thus most changes fit, and a smaller list of steps gives a smaller walk.
 */

import fc from "fast-check";
import { applyChanges, FORMULA_TYPE, isLive, REF_TYPE, type Catalog, type CatalogRecord, type ChangeProblem, type ColumnRecord, type SchemaChange, type Stamp } from "../src/catalog/index.js";
import { SchemaChangeSchema } from "../src/types.js";

/** The kinds of a change. A change of a new kind fails the typecheck until the list has it. */
export const OPS = Object.keys({
  "add-table": 0,
  "rename-table": 0,
  "drop-table": 0,
  "add-view": 0,
  "set-view": 0,
  "add-column": 0,
  "rename-column": 0,
  "set-column": 0,
  "move-column": 0,
  "drop-column": 0,
  "add-link": 0,
  "add-many-link": 0,
  "rename-end": 0,
  "set-link": 0,
  "drop-link": 0,
  restore: 0,
  "set-records": 0,
} satisfies Record<SchemaChange["op"], 0>) as SchemaChange["op"][];

/** One step of a walk: the kind of the change, and the numbers that select its records and its fields. */
export interface Step {
  readonly op: SchemaChange["op"];
  readonly a: number;
  readonly b: number;
  readonly c: number;
  readonly stamped: boolean;
}

export const steps: fc.Arbitrary<readonly Step[]> = fc.array(fc.record({ op: fc.constantFrom(...OPS), a: fc.nat(99), b: fc.nat(99), c: fc.nat(99), stamped: fc.boolean() }), { maxLength: 14, size: "max" });

const NONE = "none000000";
const NAMES = ["Tasks", "people", "Owner", "due date", "état"];

/** This function makes a change for a catalog. `n` is the number of the step, so the ids and most names of new records are new. */
export function changeOf(catalog: Catalog, { op, a, b, c, stamped }: Step, n: number): SchemaChange {
  const stamp: { stamp?: Stamp } = stamped ? { stamp: { by: "carol", at: `2026-05-01T00:00:${String(n % 60).padStart(2, "0")}Z` } } : {};
  const id = (prefix: string, part = 0): string => `${prefix}-new${String(n).padStart(5, "0")}${String(part).padStart(2, "0")}`;
  // One name in five is short and can come two times, so that some changes break the rule C2.
  const name = c % 5 === 0 ? NAMES[b % NAMES.length]! : `new ${n} ${b}`;
  const pick = <T extends CatalogRecord>(records: readonly T[], at: number, prefix: string): string => (records.length === 0 ? `${prefix}-${NONE}` : records[at % records.length]!.id);
  const tables = catalog.tables.filter((table) => isLive(table) && table.kind === "table");
  const views = catalog.tables.filter((table) => isLive(table) && table.query !== undefined);
  const columns = catalog.columns.filter((column) => isLive(column));
  const plain = columns.filter(({ type }) => type !== REF_TYPE);
  const links = catalog.links.filter(isLive);
  const dropped = [...catalog.tables, ...catalog.columns, ...catalog.links].filter((record) => !isLive(record));
  const table = pick(tables, a, "tbl");
  const other = pick(tables, b, "tbl");
  const onDelete = (["refuse", "clear", "cascade"] as const)[c % 3]!;
  const cardinality = b % 2 === 0 ? ("one-to-one" as const) : ("one-to-many" as const);
  const query = (of: string) => ({ from: { table: of, as: "a" }, select: columns.filter((column) => column.table === of).slice(0, b % 3).map((column) => ({ column: `a.${column.id}`, as: column.id })) });
  /** A formula that reads one column of its table, or no column. */
  const formula = (of: string, self?: string) => {
    const read: ColumnRecord | undefined = plain.filter((column) => column.table === of && column.id !== self)[0];
    return { result: "number", program: { tag: "call", op: "sum", args: read === undefined ? [] : [{ tag: "ref", path: [read.id] }] } };
  };
  switch (op) {
    case "add-table":
      return { op, id: id("tbl"), name, title: "A new table", ...stamp };
    case "rename-table":
      return { op, table: pick([...tables, ...catalog.tables.filter(isLive)], a, "tbl"), name, ...(b % 2 === 0 ? { title: `Title ${n}` } : {}), ...stamp };
    case "drop-table":
      return { op, table: pick(c % 2 === 0 ? tables : catalog.tables.filter(isLive), a, "tbl"), ...stamp };
    case "add-view":
      return { op, id: id("tbl"), name, title: "A new view", query: query(table), ...(c % 2 === 0 ? { kept: true } : {}), ...stamp };
    case "set-view":
      return { op, view: pick(views, a, "tbl"), ...(b % 2 === 0 ? { query: query(table) } : {}), ...(c % 2 === 0 ? { kept: b % 3 === 0 } : {}), ...stamp };
    case "add-column":
      return { op, id: id("col"), table, name, ...(a % 4 === 0 ? { type: FORMULA_TYPE, ...formula(table) } : { type: "text" }), ...(b % 2 === 0 ? { required: true } : {}), ...(c % 2 === 0 ? { order: c } : {}), ...stamp };
    case "rename-column":
      return { op, column: pick(columns, a, "col"), name, ...stamp };
    case "set-column": {
      const column = plain[a % Math.max(1, plain.length)];
      const type = column === undefined || b % 3 === 0 ? {} : b % 3 === 1 ? { type: "number" } : { type: FORMULA_TYPE, ...formula(column.table, column.id) };
      return { op, column: column?.id ?? `col-${NONE}`, ...type, ...(c % 3 === 0 ? {} : { required: c % 3 === 1 }), ...stamp };
    }
    case "move-column":
      return { op, column: pick(columns, a, "col"), order: b - c / 2, ...stamp };
    case "drop-column":
      return { op, column: pick(c % 8 === 0 ? columns : plain, a, "col"), ...stamp };
    case "add-link":
      return { op, id: id("lnk"), cardinality, left: { table, name }, right: { table: other, column: { id: id("col"), name: `back ${n}` } }, onDelete, ...stamp };
    case "add-many-link":
      return {
        op,
        id: id("lnk"),
        join: { id: id("tbl"), name: `join ${n}` },
        left: { table, name, column: { id: id("col", 1), name: "one" } },
        right: { table: other, name: `back ${n}`, column: { id: id("col", 2), name: "two" } },
        onDelete: onDelete === "cascade" ? "clear" : onDelete,
        ...stamp,
      };
    case "rename-end":
      return { op, link: pick(links, a, "lnk"), side: b % 4 === 0 ? "right" : "left", name, ...stamp };
    case "set-link":
      return { op, link: pick(links, a, "lnk"), ...(b % 3 === 0 ? {} : { cardinality }), ...(c % 4 === 0 ? {} : { onDelete }), ...stamp };
    case "drop-link":
      return { op, link: pick(links, a, "lnk"), ...stamp };
    case "restore": {
      const record = pick(dropped, a, "tbl");
      const joins = catalog.tables.filter((one) => one.dropped && one.link === record).map((one) => one.id);
      const parts = catalog.columns.filter((column) => column.dropped && column.id !== record && (column.link === record || column.table === record || joins.includes(column.table)));
      // A link comes back with each part. A table comes back with some of its plain columns.
      return { op, record, parts: record.startsWith("lnk") ? [...joins, ...parts.map((part) => part.id)] : parts.filter((part, at) => part.type !== REF_TYPE && at % 3 !== b % 3).map((part) => part.id), ...stamp };
    }
    case "set-records": {
      const column = plain[a % Math.max(1, plain.length)];
      const fresh: ColumnRecord = { id: id("col"), table, name: `whole ${n}`, stored: `whole ${n}`, type: "text", order: b, ...(c % 2 === 0 ? { required: false } : {}) };
      return { op, columns: [...(column === undefined ? [] : [{ ...column, order: c, ...(b % 2 === 0 ? { required: false } : {}) }]), ...(c % 3 === 0 ? [] : [fresh])] };
    }
  }
}

/** A walk over a catalog: the changes that fit, the catalog after each one, and the problems of the others. */
export interface Walk {
  readonly changes: readonly SchemaChange[];
  readonly catalogs: readonly Catalog[];
  readonly after: Catalog;
  readonly refused: readonly { readonly change: SchemaChange; readonly problems: readonly ChangeProblem[] }[];
}

/** This function does the steps that fit. Each change has the correct form, so a refusal comes from a rule. */
export function walk(before: Catalog, list: readonly Step[], first = 0): Walk {
  const changes: SchemaChange[] = [];
  const catalogs: Catalog[] = [];
  const refused: { change: SchemaChange; problems: readonly ChangeProblem[] }[] = [];
  let after = before;
  for (const [n, step] of list.entries()) {
    const change = SchemaChangeSchema.parse(changeOf(after, step, first + n));
    const applied = applyChanges(after, [change]);
    if (applied.tag === "err") refused.push({ change, problems: applied.error });
    else {
      changes.push(change);
      after = applied.value;
      catalogs.push(after);
    }
  }
  return { changes, catalogs, after, refused };
}
