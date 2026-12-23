/** The live tables of a catalog, found by id, by name and by stored name. */

import { isErr } from "@mark1russell7/optional";
import { schemaChecker } from "@mark1russell7/optional/schema";
import { canonicalJson } from "@mark1russell7/rigor-generators";
import { FILE_TYPE, FORMULA_TYPE, isLive, REF_TYPE, VECTOR_TYPE, type Catalog, type CatalogRecord, type ColumnRecord, type LinkRecord, type TableRecord } from "../catalog/records.js";
import { recordsIn, type ContainerRecord, type RuleRecord } from "../catalog/shapes.js";
import { isFileCellValue } from "../file-cell/cell.js";
import { containerTables, type ContainerTables, type TableSource } from "./container-tables.js";
import { keyColumns } from "./key-parts.js";

/** A `ref` column with its link and the id of the table that it points to. */
export interface RefColumn {
  readonly column: ColumnRecord;
  readonly link: LinkRecord;
  readonly target: string;
}

/** One rule of the values of a table. */
export interface TableRule {
  /** The column that the rule checks. Without it, the rule checks the full row, with the ids of the columns as keys. */
  readonly column?: ColumnRecord;
  /** The id of the rule record. */
  readonly id: string;
  /** The text of the rule: two rules with one text refuse the same values. */
  readonly text: string;
  readonly permits: (value: unknown) => boolean;
}

/** One live table with rows: a table, or the join table of a link. */
export interface TableView {
  readonly record: TableRecord;
  /** The live columns, in their order. */
  readonly columns: readonly ColumnRecord[];
  /** The live and dropped columns by stored name. A row can have a cell of a dropped column. */
  readonly stored: ReadonlyMap<string, ColumnRecord>;
  readonly refs: readonly RefColumn[];
  /** The sets of columns whose cells are in the table one time. A link from one to one, a join table and each key have one. */
  readonly unique: readonly (readonly ColumnRecord[])[];
  /** The rules of the values that the catalog defines. The type of a column is not one of them. */
  readonly rules: readonly TableRule[];
  /** The container of keys that a query reads as this table. No write and no collection uses such a table. */
  readonly container?: ContainerRecord;
  /** For a table that a container gives: the source of its rows. A table of the catalog has none. */
  readonly source?: TableSource;
}

/** The tables of a catalog. */
export interface Schema {
  readonly byId: ReadonlyMap<string, TableView>;
  readonly byName: ReadonlyMap<string, TableView>;
  readonly byStored: ReadonlyMap<string, TableView>;
  /** The containers of keys that a query can read, by name. A name of a table or of two containers is not here. */
  readonly keysByName: ReadonlyMap<string, TableView>;
  /** The `ref` columns that point to each table, with their tables. The key is the id of the table that they point to. */
  readonly incoming: ReadonlyMap<string, readonly { readonly from: TableView; readonly ref: RefColumn }[]>;
}

/** This function gives the live records of a part of the containers, by the id of the container. */
function byContainer<T extends CatalogRecord & { readonly container: string }>(records: readonly T[]): ReadonlyMap<string, readonly T[]> {
  const result = new Map<string, T[]>();
  for (const record of records) if (isLive(record)) result.set(record.container, [...(result.get(record.container) ?? []), record]);
  return result;
}

/** This function gives the lists of columns, each one time. Two keys can have the same columns. */
const distinct = (lists: readonly (readonly ColumnRecord[])[]): (readonly ColumnRecord[])[] => [...new Map(lists.map((list) => [list.map(({ id }) => id).join(" "), list])).values()];

/** This function gives the test of a JSON Schema. The rules of a catalog refuse a schema with a problem, and such a schema permits no value. */
export function testOf(schema: unknown): (value: unknown) => boolean {
  const checker = schemaChecker(schema);
  return (value) => !isErr(checker) && !isErr(checker.value(value));
}

/** This function reads one rule of a table. */
function ruleOf({ id, field, schema }: RuleRecord, columns: readonly ColumnRecord[]): TableRule {
  const permits = testOf(schema);
  // The columns are in the text of a rule of the full row, because a new column can break the rule.
  if (field === undefined) return { id, permits, text: canonicalJson([schema, ...columns.map((column) => column.id)]) };
  return { column: columns.find((column) => column.id === field)!, id, permits, text: canonicalJson([field, schema]) };
}

/** This function gives the containers of keys as tables for a query. A name that two of them have finds none. */
function keyTables(catalog: Catalog, tables: ReadonlyMap<string, TableView>): ReadonlyMap<string, TableView> {
  const live = recordsIn(catalog, "containers").filter((record) => isLive(record) && record.shape === "key");
  const own = live.filter(({ name }) => !tables.has(name) && live.filter((other) => other.name === name).length === 1);
  return new Map(
    own.map((container): [string, TableView] => {
      const { id, name, title, stored } = container;
      return [name, { record: { id, name, title, stored, kind: "table" }, columns: keyColumns(container), stored: new Map(), refs: [], unique: [], rules: [], container }];
    }),
  );
}

/** The derived tables of a catalog with no containers. */
const NO_CONTAINERS: ContainerTables = { tables: [], columns: [], links: [], sources: new Map() };

/** This function reads the live tables of a good catalog. An adapter makes its collections from them. */
export function schemaOf(catalog: Catalog, derived: ContainerTables = NO_CONTAINERS): Schema {
  const keys = byContainer(recordsIn(catalog, "keys"));
  const rules = byContainer(recordsIn(catalog, "rules"));
  const allColumns = [...catalog.columns, ...derived.columns];
  const links = new Map([...catalog.links, ...derived.links].filter(isLive).map((link) => [link.id, link]));
  const byId = new Map<string, TableView>();
  const byName = new Map<string, TableView>();
  const byStored = new Map<string, TableView>();
  const incoming = new Map<string, { from: TableView; ref: RefColumn }[]>();
  for (const record of [...catalog.tables, ...derived.tables]) {
    if (!isLive(record) || (record.kind !== "table" && record.kind !== "join")) continue;
    const source = derived.sources.get(record.id);
    const own = allColumns.filter(({ table }) => table === record.id);
    const columns = own.filter(isLive).sort((a, b) => a.order - b.order);
    // The rule C5 gives each live `ref` column a live link and a side.
    const refs = columns
      .filter(({ type }) => type === REF_TYPE)
      .map((column): RefColumn => {
        const link = links.get(column.link!)!;
        return { column, link, target: link[column.side!].table };
      });
    const linked = record.kind === "join" ? [refs.map(({ column }) => column)] : refs.filter(({ link }) => link.cardinality === "one-to-one").map(({ column }) => [column]);
    // The rules S4 and S6 give each live key and rule live columns of its table.
    const keyed = (keys.get(record.id) ?? []).map(({ fields }) => fields.map((id) => columns.find((column) => column.id === id)!));
    const view: TableView = {
      record,
      columns,
      stored: new Map(own.map((column) => [column.stored, column])),
      refs,
      unique: distinct([...linked, ...keyed]),
      rules: (rules.get(record.id) ?? []).map((rule) => ruleOf(rule, columns)),
      ...(source === undefined ? {} : { source }),
    };
    byId.set(record.id, view);
    byName.set(record.name, view);
    byStored.set(record.stored, view);
    for (const ref of refs) incoming.set(ref.target, [...(incoming.get(ref.target) ?? []), { from: view, ref }]);
  }
  return { byId, byName, byStored, incoming, keysByName: keyTables(catalog, byName) };
}

/** This function reads the tables of a good catalog that a query can read: its live tables, and the tables that its containers give. */
export const querySchemaOf = (catalog: Catalog): Schema => schemaOf(catalog, containerTables(catalog));

/** This function tells if a cell has no value. */
export const isEmpty = (value: unknown): value is null | undefined => value === undefined || value === null;

// `isDay` and `CELLS` are a copy of `isCellOf` in the file `query-document.ts` of `@mark1russell7/coeval`. The entry
// `@mark1russell7/coeval/query` does not export `isCellOf` in 0.39.6. After a release that exports it, use it here and remove the copy.

/** This function tells if a text is a day of the calendar, for example `2026-02-28`. */
export function isDay(text: string): boolean {
  const time = /^\d{4}-\d{2}-\d{2}$/.test(text) ? Date.parse(`${text}T00:00:00Z`) : Number.NaN;
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(text);
}

const isText = (value: unknown): boolean => typeof value === "string";

/** The test of a cell of each type that a query reads, and of a file cell. A cell of a different type can have each JSON value. */
const CELLS: ReadonlyMap<string, (value: unknown) => boolean> = new Map([
  ["text", isText],
  ["link", isText],
  [REF_TYPE, isText],
  ["number", (value: unknown) => Number.isFinite(value)],
  ["yes-no", (value: unknown) => typeof value === "boolean"],
  ["date", (value: unknown) => typeof value === "string" && isDay(value)],
  [FILE_TYPE, isFileCellValue],
  [VECTOR_TYPE, (value: unknown) => Array.isArray(value) && value.length > 0 && value.every(Number.isFinite) && value.some((one) => one !== 0)],
]);

/** The types whose cells are texts. A day is a text too, but not each text is a day. */
const TEXT_TYPES: ReadonlySet<string> = new Set(["text", "link", REF_TYPE, "date"]);

/**
 * This function tells if a column of the type `to` accepts each cell of a column of the type `from`. Then a change of the
 * type needs no read of the rows. A number is not a text: a cell with the number 5 is not a correct cell of a text column.
 */
export function acceptsType(from: string, to: string): boolean {
  // No row can hold a cell of a formula, so each type accepts the cells of a column that was a formula.
  if (from === to || from === FORMULA_TYPE) return true;
  if (to === FORMULA_TYPE) return false;
  const test = CELLS.get(to);
  return test === undefined || (test === isText && TEXT_TYPES.has(from));
}

/** This function gives the problems of the cells of a row. These are a cell with no column, a value of a wrong type, and a missing value. */
export function cellProblems(table: TableView, values: Readonly<Record<string, unknown>>): { readonly column?: string; readonly problem: string }[] {
  const problems: { column?: string; problem: string }[] = [];
  for (const [stored, value] of Object.entries(values)) {
    const column = table.stored.get(stored);
    if (isEmpty(value) || column?.dropped) continue;
    if (column === undefined) problems.push({ problem: "a cell has no column in the catalog" });
    else if (column.type === FORMULA_TYPE) problems.push({ column: column.id, problem: "a formula gives this value, so a row cannot hold it" });
    else if (CELLS.get(column.type)?.(value) === false) problems.push({ column: column.id, problem: `the value is not of the type ${column.type}` });
  }
  for (const column of table.columns) if (column.required && isEmpty(values[column.stored])) problems.push({ column: column.id, problem: "the value is missing, and the column is required" });
  return problems;
}

/** This function gives the problems of a row with the rules of its table. An empty cell follows each rule of a column: `required` refuses it. */
export function ruleProblems(table: TableView, values: Readonly<Record<string, unknown>>, rules: readonly TableRule[] = table.rules): { readonly column?: string; readonly rule: string; readonly problem: string }[] {
  if (rules.length === 0) return [];
  const byId = Object.fromEntries(table.columns.flatMap(({ id, stored }) => (isEmpty(values[stored]) ? [] : [[id, values[stored]]])));
  return rules.flatMap(({ id: rule, column, permits }) => {
    if (column === undefined) return permits(byId) ? [] : [{ rule, problem: "the row breaks a rule" }];
    const value = values[column.stored];
    return isEmpty(value) || permits(value) ? [] : [{ column: column.id, rule, problem: "the value breaks a rule" }];
  });
}
