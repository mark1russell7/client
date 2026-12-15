/**
 * Random valid catalogs, and the breaks of each rule. A catalog comes from a plan: fast-check draws the plan, and
 * `catalogOf` makes the records from it. Thus a smaller plan gives a smaller catalog.
 */

import fc from "fast-check";
import type { CatalogRule } from "../src/catalog/check.js";
import { isLive, type Cardinality, type Catalog, type CatalogRecord, type ColumnRecord, type DeleteRule, type LinkRecord, type TableRecord } from "../src/catalog/records.js";

interface ColumnPlan {
  readonly type: string;
  readonly required: boolean;
  readonly dropped: boolean;
  readonly renamed: boolean;
}
interface TablePlan {
  readonly dropped: boolean;
  readonly renamed: boolean;
  readonly stamped: boolean;
  readonly columns: readonly ColumnPlan[];
}
interface LinkPlan {
  readonly cardinality: Cardinality;
  readonly left: number;
  readonly right: number;
  readonly onDelete: DeleteRule;
  readonly required: boolean;
  readonly dropped: boolean;
}
interface ViewPlan {
  readonly table: number;
  readonly kept: boolean;
  readonly dropped: boolean;
}
interface FormulaPlan {
  readonly table: number;
  readonly reads: readonly number[];
  readonly dropped: boolean;
}
interface Plan {
  readonly tables: readonly TablePlan[];
  readonly links: readonly LinkPlan[];
  readonly views: readonly ViewPlan[];
  readonly formulas: readonly FormulaPlan[];
}

const PLAIN_TYPES = ["text", "number", "yes-no", "json"];

const columnPlans: fc.Arbitrary<ColumnPlan> = fc.record({ type: fc.constantFrom(...PLAIN_TYPES), required: fc.boolean(), dropped: fc.boolean(), renamed: fc.boolean() });
const tablePlans: fc.Arbitrary<TablePlan> = fc.record({ dropped: fc.boolean(), renamed: fc.boolean(), stamped: fc.boolean(), columns: fc.array(columnPlans, { maxLength: 4 }) });
const linkPlans: fc.Arbitrary<LinkPlan> = fc.record({
  cardinality: fc.constantFrom<Cardinality>("one-to-one", "one-to-many", "many-to-many"),
  left: fc.nat(9),
  right: fc.nat(9),
  onDelete: fc.constantFrom<DeleteRule>("refuse", "cascade", "clear"),
  required: fc.boolean(),
  dropped: fc.boolean(),
});
const viewPlans: fc.Arbitrary<ViewPlan> = fc.record({ table: fc.nat(9), kept: fc.boolean(), dropped: fc.boolean() });
const formulaPlans: fc.Arbitrary<FormulaPlan> = fc.record({ table: fc.nat(9), reads: fc.array(fc.nat(9), { maxLength: 3 }), dropped: fc.boolean() });

const plans: fc.Arbitrary<Plan> = fc.record({
  tables: fc.array(tablePlans, { maxLength: 5 }),
  links: fc.array(linkPlans, { maxLength: 4 }),
  views: fc.array(viewPlans, { maxLength: 2 }),
  formulas: fc.array(formulaPlans, { maxLength: 3 }),
});

/** This function makes a name that no other call makes. The counter starts at 0 for each catalog. */
const counter = () => {
  let count = 0;
  return () => (count += 1);
};
const tail = (n: number): string => String(n).padStart(10, "0");

/** This function makes a valid catalog from a plan. A plan whose tables are all dropped has no live link, view or formula. */
export function catalogOf(plan: Plan): Catalog {
  const next = counter();
  const tables: TableRecord[] = [];
  const columns: ColumnRecord[] = [];
  const links: LinkRecord[] = [];
  const drop = (dropped: boolean): Pick<CatalogRecord, "dropped"> => (dropped ? { dropped } : {});
  const addTable = (fields: Partial<TableRecord>, renamed = false): TableRecord => {
    const n = next();
    const table: TableRecord = { id: `tbl-${tail(n)}`, name: renamed ? `table${n}new` : `table${n}`, title: `Table ${n}`, kind: "table", stored: `table${n}`, ...fields };
    tables.push(table);
    return table;
  };
  const addColumn = (table: string, fields: Partial<ColumnRecord>, renamed = false): ColumnRecord => {
    const n = next();
    const column: ColumnRecord = { id: `col-${tail(n)}`, table, name: renamed ? `column${n}new` : `column${n}`, stored: `column${n}`, type: "text", order: n, ...fields };
    columns.push(column);
    return column;
  };

  for (const { dropped, renamed, stamped, columns: own } of plan.tables) {
    const stamps = stamped ? { by: "a", at: "2026-01-02T03:04:05Z", changed: { by: "b", at: "2026-02-03T04:05:06Z" } } : {};
    const table = addTable({ ...drop(dropped), ...stamps }, renamed);
    for (const column of own) addColumn(table.id, { type: column.type, ...(column.required ? { required: true } : {}), ...drop(dropped || column.dropped) }, column.renamed);
  }
  // A dropped column can have the name of a live column, because only the live names are different.
  const live = tables.filter(isLive);
  if (live.length === 0) return { workspace: "w", tables, columns, links };
  const at = (n: number): TableRecord => live[n % live.length] as TableRecord;
  for (const table of live) {
    const own = columns.find((column) => column.table === table.id && isLive(column));
    if (own !== undefined) addColumn(table.id, { name: own.name, dropped: true });
  }

  for (const { cardinality, left, right, onDelete, required, dropped } of plan.links) {
    const n = next();
    const id = `lnk-${tail(n)}`;
    const many = cardinality === "many-to-many";
    const clears = onDelete === "clear";
    links.push({
      id,
      cardinality,
      left: { table: at(left).id, name: `left${n}` },
      right: { table: at(right).id, ...(many ? { name: `right${n}` } : {}) },
      onDelete: many && onDelete === "cascade" ? "refuse" : onDelete,
      ...drop(dropped),
    });
    if (many) {
      const join = addTable({ kind: "join", link: id, ...drop(dropped) });
      for (const side of ["left", "right"] as const) addColumn(join.id, { type: "ref", link: id, side, required: true, ...drop(dropped) });
    } else {
      addColumn(at(right).id, { type: "ref", link: id, side: "left", ...(required && !clears ? { required: true } : {}), ...drop(dropped) });
    }
  }
  for (const { table, reads, dropped } of plan.formulas) {
    const own = columns.filter((column) => column.table === at(table).id && isLive(column));
    const refs = own.length === 0 ? [] : reads.map((n) => ({ tag: "ref", path: [(own[n % own.length] as ColumnRecord).id] }));
    addColumn(at(table).id, { type: "formula", result: "number", program: { tag: "call", op: "sum", args: [{ tag: "lit", value: { tag: "ref", path: ["no id"] } }, ...refs] }, ...drop(dropped) });
  }
  for (const { table, kept, dropped } of plan.views) {
    const own = columns.filter((column) => column.table === at(table).id && isLive(column));
    const link = links.find((one) => isLive(one) && one.left.table === at(table).id);
    addTable({
      kind: kept ? "kept-view" : "view",
      query: {
        format: "query/1",
        from: { table: at(table).id, as: "a" },
        ...(link === undefined ? {} : { joins: [{ table: link.right.table, as: "b", via: link.id }] }),
        select: [{ column: "a._id", as: "id" }, ...own.map(({ id }) => ({ column: `a.${id}`, as: id }))],
      },
      ...drop(dropped),
    });
  }
  return { workspace: "w", tables, columns, links };
}

/** Random valid catalogs. Each part can be empty. */
export const catalogs: fc.Arbitrary<Catalog> = plans.map(catalogOf);

const LIVE_TABLE: TablePlan = { dropped: false, renamed: false, stamped: false, columns: [{ type: "text", required: false, dropped: false, renamed: false }] };

/** Random valid catalogs with a live record of each kind: two tables, a link of each form, a view and a formula that reads a column. */
export const fullCatalogs: fc.Arbitrary<Catalog> = fc.tuple(plans, linkPlans, linkPlans, viewPlans, formulaPlans).map(([plan, one, many, view, formula]) =>
  catalogOf({
    tables: [LIVE_TABLE, LIVE_TABLE, ...plan.tables],
    links: [
      { ...one, cardinality: one.cardinality === "many-to-many" ? "one-to-many" : one.cardinality, dropped: false },
      { ...many, cardinality: "many-to-many", dropped: false },
      ...plan.links,
    ],
    views: [{ ...view, dropped: false }, ...plan.views],
    formulas: [{ ...formula, reads: [0, ...formula.reads], dropped: false }, ...plan.formulas],
  }),
);

/** A broken catalog, and the JSON Pointer of the field that is bad. */
export interface Broken {
  readonly catalog: Catalog;
  readonly pointer: string;
}

/** This function takes one item of a list by the number that fast-check draws. */
type Choose = <T>(items: readonly T[]) => T;

/** One way to break one rule. */
export interface Break {
  readonly rule: CatalogRule;
  readonly name: string;
  readonly change: (catalog: Catalog, pick: Choose) => Broken;
}

type Collection = "tables" | "columns" | "links";
type RecordOf<C extends Collection> = Catalog[C][number];

/** The records that match a test, with their places. */
const placesOf = <C extends Collection>(catalog: Catalog, collection: C, test: (record: RecordOf<C>) => boolean): number[] =>
  (catalog[collection] as readonly RecordOf<C>[]).flatMap((record, index) => (test(record) ? [index] : []));

/** This function adds a record at the end of a collection, and gives its place. */
const add = <C extends Collection>(catalog: Catalog, collection: C, record: RecordOf<C>): [catalog: Catalog, at: number] => [
  { ...catalog, [collection]: [...catalog[collection], record] },
  catalog[collection].length,
];

/** This function changes one record. A field with the value `undefined` goes away. */
const edit = <C extends Collection>(catalog: Catalog, collection: C, at: number, fields: { readonly [K in keyof RecordOf<C>]?: RecordOf<C>[K] | undefined }): Catalog => ({
  ...catalog,
  [collection]: catalog[collection].map((record, index) => (index === at ? Object.fromEntries(Object.entries({ ...record, ...fields }).filter(([, value]) => value !== undefined)) : record)),
});

/** A new column that breaks nothing. */
const freshColumn = (table: string, fields: Partial<ColumnRecord> = {}): ColumnRecord => ({ id: "col-fresh00000", table, name: "fresh", stored: "fresh", type: "text", order: 0, ...fields });
/** A new table that breaks nothing. */
const freshTable = (fields: Partial<TableRecord> = {}): TableRecord => ({ id: "tbl-fresh00000", name: "freshTable", title: "Fresh", kind: "table", stored: "freshTable", ...fields });

const liveTable = (table: TableRecord): boolean => isLive(table) && table.kind === "table";
const liveView = (table: TableRecord): boolean => isLive(table) && (table.kind === "view" || table.kind === "kept-view");
const liveJoin = (table: TableRecord): boolean => isLive(table) && table.kind === "join";
const liveFormula = (column: ColumnRecord): boolean => isLive(column) && column.type === "formula";
const liveOne = (link: LinkRecord): boolean => isLive(link) && link.cardinality !== "many-to-many";
const liveMany = (link: LinkRecord): boolean => isLive(link) && link.cardinality === "many-to-many";
const refOf = (catalog: Catalog, link: LinkRecord, side: string): number => catalog.columns.findIndex((column) => column.link === link.id && column.side === side);

/** A break that adds a column to a live table. */
const addsColumn = (rule: CatalogRule, name: string, field: string, fields: (catalog: Catalog, pick: Choose) => Partial<ColumnRecord>): Break => ({
  rule,
  name,
  change: (catalog, pick) => {
    const table = pick(catalog.tables.filter(liveTable)).id;
    const [broken, at] = add(catalog, "columns", freshColumn(table, fields(catalog, pick)));
    return { catalog: broken, pointer: `/columns/${at}${field}` };
  },
});

/** A break that changes one live record. */
const edits = <C extends Collection>(
  rule: CatalogRule,
  name: string,
  collection: C,
  test: (record: RecordOf<C>) => boolean,
  field: string,
  fields: (record: RecordOf<C>, catalog: Catalog) => { readonly [K in keyof RecordOf<C>]?: RecordOf<C>[K] | undefined },
): Break => ({
  rule,
  name,
  change: (catalog, pick) => {
    const at = pick(placesOf(catalog, collection, test));
    return { catalog: edit(catalog, collection, at, fields(catalog[collection][at] as RecordOf<C>, catalog)), pointer: `/${collection}/${at}${field}` };
  },
});

/** This function removes the columns that the views and the formulas read. Then a break of a column does not also break C9. */
const withoutReads = (catalog: Catalog): Catalog => ({
  ...catalog,
  tables: catalog.tables.map((table) => (table.query === undefined ? table : { ...table, query: { from: table.query["from"] } })),
  columns: catalog.columns.map((column) => (column.program === undefined ? column : { ...column, program: { tag: "lit", value: 1 } })),
});

/** A break that changes the `ref` column of one side of a live link. */
const editsRef = (rule: CatalogRule, name: string, test: (link: LinkRecord) => boolean, side: string, field: string, fields: (catalog: Catalog, link: LinkRecord) => { readonly [K in keyof ColumnRecord]?: ColumnRecord[K] | undefined }): Break => ({
  rule,
  name,
  change: (catalog, pick) => {
    const link = pick(catalog.links.filter(test));
    const at = refOf(catalog, link, side);
    return { catalog: edit(withoutReads(catalog), "columns", at, fields(catalog, link)), pointer: `/columns/${at}${field}` };
  },
});

const NO_TABLE = "tbl-none000000";
const NO_COLUMN = "col-none000000";
const NO_LINK = "lnk-none000000";

/** The breaks of the rules. Each break gives a catalog that breaks its rule and no other rule. */
export const BREAKS: readonly Break[] = [
  addsColumn("C1", "two columns have one id", "/id", (catalog, pick) => ({ id: pick(catalog.columns).id, dropped: true })),
  addsColumn("C1", "a column has the id of a table", "/id", (catalog, pick) => ({ id: pick(catalog.tables).id })),
  {
    rule: "C1",
    name: "a live table and a dropped table have one id",
    change: (catalog, pick) => {
      const [broken, at] = add(catalog, "tables", freshTable({ id: pick(catalog.tables).id, dropped: true }));
      return { catalog: broken, pointer: `/tables/${at}/id` };
    },
  },
  {
    rule: "C2",
    name: "two live columns have one name, and one has capital letters",
    change: (catalog, pick) => {
      const { table, name } = pick(catalog.columns.filter(isLive));
      const [broken, at] = add(catalog, "columns", freshColumn(table, { name: name.toUpperCase() }));
      return { catalog: broken, pointer: `/columns/${at}/name` };
    },
  },
  {
    rule: "C2",
    name: "two live tables have one name",
    change: (catalog, pick) => {
      const [broken, at] = add(catalog, "tables", freshTable({ name: pick(catalog.tables.filter(isLive)).name }));
      return { catalog: broken, pointer: `/tables/${at}/name` };
    },
  },
  {
    rule: "C2",
    name: "a link side has the name of a live column",
    change: (catalog, pick) => {
      const at = pick(placesOf(catalog, "links", isLive));
      const link = catalog.links[at] as LinkRecord;
      const [more] = add(catalog, "columns", freshColumn(link.left.table));
      return { catalog: edit(more, "links", at, { left: { ...link.left, name: "fresh" } }), pointer: `/links/${at}/left/name` };
    },
  },
  {
    rule: "C3",
    name: "a new column has the stored name of a live column",
    change: (catalog, pick) => {
      const { table, stored } = pick(catalog.columns.filter(isLive));
      const [broken, at] = add(catalog, "columns", freshColumn(table, { stored }));
      return { catalog: broken, pointer: `/columns/${at}/stored` };
    },
  },
  {
    rule: "C3",
    name: "a new column has the stored name of a dropped column",
    change: (catalog, pick) => {
      const at = pick(placesOf(catalog, "columns", (column) => column.dropped === true));
      const old = catalog.columns[at] as ColumnRecord;
      const table = catalog.tables.find((one) => one.id === old.table && isLive(one));
      const [broken, place] = add(catalog, "columns", freshColumn(old.table, { stored: old.stored, ...(table === undefined ? { dropped: true } : {}) }));
      return { catalog: broken, pointer: `/columns/${place}/stored` };
    },
  },
  {
    rule: "C3",
    name: "a new table has the stored name of a table, and it has capital letters",
    change: (catalog, pick) => {
      const [broken, at] = add(catalog, "tables", freshTable({ stored: pick(catalog.tables).stored.toUpperCase() }));
      return { catalog: broken, pointer: `/tables/${at}/stored` };
    },
  },
  addsColumn("C4", "a live column names a table that the catalog does not have", "/table", () => ({ table: NO_TABLE })),
  {
    rule: "C4",
    name: "a live column stays in a dropped table",
    change: (catalog) => {
      const [more] = add(catalog, "tables", freshTable({ dropped: true }));
      const [broken, at] = add(more, "columns", freshColumn("tbl-fresh00000"));
      return { catalog: broken, pointer: `/columns/${at}/table` };
    },
  },
  addsColumn("C5", "a ref column names no link", "", () => ({ type: "ref", side: "left" })),
  addsColumn("C5", "a ref column names a link that is not live", "/link", () => ({ type: "ref", link: NO_LINK, side: "left" })),
  addsColumn("C5", "a text column names a link", "/link", (catalog, pick) => ({ link: pick(catalog.links).id })),
  addsColumn("C5", "a text column names a side", "/side", () => ({ side: "right" })),
  editsRef("C5", "a ref column names no side", liveOne, "left", "", () => ({ side: undefined })),
  edits("C6", "the left table of a live link is not in the catalog", "links", isLive, "/left/table", (link) => ({ left: { ...link.left, table: NO_TABLE } })),
  edits("C6", "the right table of a live link is a view", "links", liveMany, "/right/table", (link, catalog) => ({ right: { ...link.right, table: (catalog.tables.find(liveView) as TableRecord).id } })),
  {
    rule: "C7",
    name: "the ref column of a live link is dropped",
    change: (catalog, pick) => {
      const at = pick(placesOf(catalog, "links", liveOne));
      return { catalog: edit(withoutReads(catalog), "columns", refOf(catalog, catalog.links[at] as LinkRecord, "left"), { dropped: true }), pointer: `/links/${at}` };
    },
  },
  {
    rule: "C7",
    name: "a link to one row has two ref columns",
    change: (catalog, pick) => {
      const at = pick(placesOf(catalog, "links", liveOne));
      const link = catalog.links[at] as LinkRecord;
      return { catalog: add(catalog, "columns", freshColumn(link.right.table, { type: "ref", link: link.id, side: "left" }))[0], pointer: `/links/${at}` };
    },
  },
  editsRef("C7", "the ref column points to the right side", liveOne, "left", "/side", () => ({ side: "right" })),
  editsRef("C7", "the ref column is not in the right table", liveOne, "left", "/table", (catalog, link) => ({ table: (catalog.tables.find((table) => liveTable(table) && table.id !== link.right.table) as TableRecord).id })),
  edits("C7", "the left side has no name", "links", isLive, "/left", (link) => ({ left: { table: link.left.table } })),
  edits("C7", "the right side of a link to one row has a name", "links", liveOne, "/right/name", (link) => ({ right: { ...link.right, name: "fresh" } })),
  edits("C7", "the right side of a link from many to many has no name", "links", liveMany, "/right", (link) => ({ right: { table: link.right.table } })),
  editsRef("C7", "a ref column of a join table is not required", liveMany, "right", "", () => ({ required: undefined })),
  editsRef("C7", "a ref column of a link from many to many is not in the join table", liveMany, "right", "/table", (catalog) => ({ table: (catalog.tables.find(liveTable) as TableRecord).id })),
  {
    rule: "C7",
    name: "a link from many to many has two join tables",
    change: (catalog, pick) => {
      const at = pick(placesOf(catalog, "links", liveMany));
      return { catalog: add(catalog, "tables", freshTable({ kind: "join", link: (catalog.links[at] as LinkRecord).id }))[0], pointer: `/links/${at}` };
    },
  },
  edits("C7", "a join table names no link", "tables", liveJoin, "", () => ({ link: undefined })),
  edits("C7", "a join table names a link to one row", "tables", liveJoin, "/link", (_table, catalog) => ({ link: (catalog.links.find(liveOne) as LinkRecord).id })),
  edits("C7", "a table that is not a join table names a link", "tables", liveTable, "/link", (_table, catalog) => ({ link: (catalog.links.find(liveMany) as LinkRecord).id })),
  edits("C8", "a link from many to many has the rule cascade", "links", liveMany, "/onDelete", () => ({ onDelete: "cascade" as const })),
  {
    rule: "C8",
    name: "a link with a required column has the rule clear",
    change: (catalog, pick) => {
      const at = pick(placesOf(catalog, "links", liveOne));
      const link = catalog.links[at] as LinkRecord;
      return { catalog: edit(edit(catalog, "columns", refOf(catalog, link, "left"), { required: true }), "links", at, { onDelete: "clear" }), pointer: `/links/${at}/onDelete` };
    },
  },
  edits("C9", "a view has no query", "tables", liveView, "", () => ({ query: undefined })),
  edits("C9", "a query has no first table", "tables", liveView, "/query", () => ({ query: { select: [] } })),
  edits("C9", "a view reads a table that is not live", "tables", liveView, "/query/from/table", () => ({ query: { from: { table: NO_TABLE, as: "a" } } })),
  edits("C9", "a view reads a column that is not live", "tables", liveView, "/query/where/a.col-none000000", (table) => ({ query: { ...table.query, where: { [`a.${NO_COLUMN}`]: 1 } } })),
  edits("C9", "a view joins over a link that is not live", "tables", liveView, "/query/joins/0/via", (table, catalog) => ({ query: { ...table.query, joins: [{ table: (catalog.tables.find(liveTable) as TableRecord).id, via: NO_LINK }] } })),
  edits("C9", "a formula has no program", "columns", liveFormula, "", () => ({ program: undefined })),
  edits("C9", "a formula reads a column that is not live", "columns", liveFormula, "/program/path/0", () => ({ program: { tag: "ref", path: [NO_COLUMN] } })),
  edits("C9", "a formula reads a column of a different table", "columns", liveFormula, "/program/args/0/path/0", (column, catalog) => ({
    program: { tag: "call", args: [{ tag: "ref", path: [(catalog.columns.find((one) => isLive(one) && one.table !== column.table) as ColumnRecord).id] }] },
  })),
];
