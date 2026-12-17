/**
 * The typed changes of a catalog, as plain functions. A change is data with a kind in the field `op`.
 *
 * - A change that makes a record carries its id. Thus a replay of the same changes gives the same catalog.
 * - Each change gives a catalog that follows the rules C1 to C9, or it gives its problems and changes nothing.
 * - A rename writes one record. No change reads or writes a row.
 * - A drop sets the mark `dropped`. The record and its cells stay, and `restore` gives them back.
 * - No change removes a record or changes a stored name.
 */

import { err, ok, type Result } from "@mark1russell7/optional";
import { pointerText } from "@mark1russell7/optional/schema";
import { canonicalJson } from "@mark1russell7/rigor-generators";
import type { Formula, NewManySide, SchemaChange } from "./change.js";
import { checkCatalog, type CatalogProblem } from "./check.js";
import { readersOf, type Reader } from "./readers.js";
import { CATALOG_PREFIX, FORMULA_TYPE, REF_TYPE, SIDES, isLive, type Catalog, type CatalogRecord, type ColumnRecord, type LinkRecord, type Side, type Stamp, type TableRecord } from "./records.js";
import { SchemaChangeSchema } from "./schema.js";

/** The codes of the problems of a change. */
export const CHANGE_PROBLEM_CODES = ["BAD_CHANGE", "BAD_CATALOG", "NO_RECORD", "PART_OF_LINK", "HAS_LINKS", "HAS_READERS", "RESERVED_NAME", "KEPT_FIELD", "BROKEN_RULE"] as const;

/**
 * The code of a refused change.
 *
 * - `BAD_CHANGE`: the change has a wrong form, or its fields do not agree.
 * - `BAD_CATALOG`: a stored catalog has a wrong form, or it is of a different workspace.
 * - `NO_RECORD`: no record with the id can have this change.
 * - `PART_OF_LINK`: the record is a part of a link. The link has the change.
 * - `HAS_LINKS`: the table has live links. Drop them first.
 * - `HAS_READERS`: a view or a formula reads the record. The field `readers` names each one.
 * - `RESERVED_NAME`: the name of a table starts with `CATALOG_PREFIX`.
 * - `KEPT_FIELD`: the change gives a record a new value for a field that does not change.
 * - `BROKEN_RULE`: the catalog after the change breaks one of the rules C1 to C9.
 */
export type ChangeProblemCode = (typeof CHANGE_PROBLEM_CODES)[number];

/** One problem of a change. */
export interface ChangeProblem {
  readonly code: ChangeProblemCode;
  /** The problem in words, with the fix. It can hold a name of a person's data. */
  readonly message: string;
  /** The place of the change in the list of changes. */
  readonly change?: number;
  /** The id of the record with the problem. */
  readonly record?: string;
  /** The views and the formulas that read the record, for `HAS_READERS`. */
  readonly readers?: readonly Reader[];
  /** The problem of the catalog after the change, for `BROKEN_RULE`. */
  readonly problem?: CatalogProblem;
}

/** A catalog after one change, before the rules C1 to C9 check it. */
type Step = Result<Catalog, ChangeProblem>;
type ChangeOf<O extends SchemaChange["op"]> = Extract<SchemaChange, { readonly op: O }>;

const refuse = (code: ChangeProblemCode, message: string, more: Pick<ChangeProblem, "record" | "readers"> = {}): { readonly tag: "err"; readonly error: ChangeProblem } => err({ code, message, ...more });
const noRecord = (what: string, record: string): ReturnType<typeof refuse> => refuse("NO_RECORD", `No live ${what} has the id "${record}".`, { record });

/** This function gives a record with no field of the value `undefined`. */
const compact = <T extends object>(record: T): T => Object.fromEntries(Object.entries(record).filter(([, value]) => value !== undefined)) as T;

const made = <T extends CatalogRecord>(record: T, stamp: Stamp | undefined): T => compact({ ...record, by: stamp?.by, at: stamp?.at });
const edited = <T extends CatalogRecord>(record: T, stamp: Stamp | undefined): T => compact(stamp === undefined ? record : { ...record, changed: stamp });

/** This function gives the live record with an id. */
const liveOf = <T extends CatalogRecord>(records: readonly T[], id: string): T | undefined => records.find((record) => record.id === id && isLive(record));

/** This function gives the records with one changed record. */
const withOne = <T extends CatalogRecord>(records: readonly T[], next: T): T[] => records.map((record) => (record.id === next.id ? next : record));

/** This function tells if a name is reserved for the tables of the catalog. */
const isReserved = (name: string): boolean => name.toLowerCase().startsWith(CATALOG_PREFIX);
const reserved = (record: string): ReturnType<typeof refuse> => refuse("RESERVED_NAME", `A name that starts with "${CATALOG_PREFIX}" is reserved for the catalog. Use a different name.`, { record });

/** This function gives the stored name of a new record: its first name, or its id when a record had that stored name before. */
const storedName = (records: readonly { readonly stored: string }[], name: string, id: string): string => (records.some(({ stored }) => stored.toLowerCase() === name.toLowerCase()) ? id : name);

const newTable = (catalog: Catalog, fields: Omit<TableRecord, "stored">, stamp: Stamp | undefined): TableRecord => made({ ...fields, stored: storedName(catalog.tables, fields.name, fields.id) }, stamp);

/** This function makes a column. With no `order`, the column is the last one of its table. */
function newColumn(catalog: Catalog, fields: Omit<ColumnRecord, "stored" | "order"> & { readonly order?: number | undefined }, stamp: Stamp | undefined): ColumnRecord {
  const own = catalog.columns.filter(({ table }) => table === fields.table);
  const order = fields.order ?? own.reduce((last, column) => Math.max(last, column.order), -1) + 1;
  return made({ ...fields, stored: storedName(own, fields.name, fields.id), order }, stamp);
}

const addTables = (catalog: Catalog, ...tables: readonly TableRecord[]): Catalog => ({ ...catalog, tables: [...catalog.tables, ...tables] });
const addColumns = (catalog: Catalog, ...columns: readonly ColumnRecord[]): Catalog => ({ ...catalog, columns: [...catalog.columns, ...columns] });
const addLink = (catalog: Catalog, link: LinkRecord): Catalog => ({ ...catalog, links: [...catalog.links, link] });

function renameTable(catalog: Catalog, { table: id, name, title, stamp }: ChangeOf<"rename-table">): Step {
  const table = liveOf(catalog.tables, id);
  if (table === undefined) return noRecord("table", id);
  return ok({ ...catalog, tables: withOne(catalog.tables, edited({ ...table, name, title: title ?? table.title }, stamp)) });
}

function setView(catalog: Catalog, { view: id, query, kept, stamp }: ChangeOf<"set-view">): Step {
  const view = liveOf(catalog.tables, id);
  if (view?.kind !== "view" && view?.kind !== "kept-view") return noRecord("view", id);
  const kind = kept === undefined ? view.kind : kept ? "kept-view" : "view";
  return ok({ ...catalog, tables: withOne(catalog.tables, edited({ ...view, kind, query: query ?? view.query! }, stamp)) });
}

/** This function gives the problem of the type and the program of a change, or nothing. */
function typeProblem(type: string, { result, program }: Formula, record: string): ReturnType<typeof refuse> | undefined {
  if (type !== FORMULA_TYPE && (program !== undefined || result !== undefined)) return refuse("BAD_CHANGE", "Only a formula has a program and a result.", { record });
  if (result !== undefined && program === undefined) return refuse("BAD_CHANGE", "The type of a result comes with its program.", { record });
  return undefined;
}

function addColumn(catalog: Catalog, { op: _op, stamp, required, ...fields }: ChangeOf<"add-column">): Step {
  const table = liveOf(catalog.tables, fields.table);
  if (table === undefined) return noRecord("table", fields.table);
  if (table.kind !== "table" && table.kind !== "join") return refuse("BAD_CHANGE", "The columns of a view come from its query.", { record: table.id });
  if (fields.type === REF_TYPE) return refuse("PART_OF_LINK", "Add a link. The link makes its ref column.", { record: fields.id });
  const { result, program, ...column } = fields;
  return typeProblem(fields.type, fields, fields.id) ?? ok(addColumns(catalog, newColumn(catalog, { ...column, ...(required ? { required } : {}), ...(program === undefined ? {} : compact({ result, program }) as Pick<ColumnRecord, "result" | "program">) }, stamp)));
}

/** This function gives the live column of a change of one column. */
function editColumn(catalog: Catalog, id: string, stamp: Stamp | undefined, edit: (column: ColumnRecord) => Result<ColumnRecord, ChangeProblem>): Step {
  const column = liveOf(catalog.columns, id);
  if (column === undefined) return noRecord("column", id);
  const next = edit(column);
  return next.tag === "err" ? next : ok({ ...catalog, columns: withOne(catalog.columns, edited(next.value, stamp)) });
}

/** This function gives a column after `set-column`. A new type that is not a formula removes the program and the result. */
function setColumn(column: ColumnRecord, change: ChangeOf<"set-column">): Result<ColumnRecord, ChangeProblem> {
  const { type = column.type, required, result, program } = change;
  if ((type === REF_TYPE) !== (column.type === REF_TYPE)) return refuse("PART_OF_LINK", "The type ref comes from a link. Add or drop the link.", { record: column.id });
  const problem = typeProblem(type, change, column.id);
  if (problem !== undefined) return problem;
  const { required: before, result: oldResult, program: oldProgram, ...rest } = column;
  const formula = program !== undefined ? { result, program } : change.type === undefined || type === FORMULA_TYPE ? { result: oldResult, program: oldProgram } : {};
  return ok(compact({ ...rest, type, required: required === undefined ? before : required || undefined, ...formula }) as ColumnRecord);
}

/** This function gives the live links of a table, with the name of each one for a person. */
const linksOf = (catalog: Catalog, table: string): LinkRecord[] => catalog.links.filter((link) => isLive(link) && SIDES.some((side) => link[side].table === table));

function addOneLink(catalog: Catalog, { id, cardinality, left, right, onDelete, stamp }: ChangeOf<"add-link">): Step {
  const { table, column } = right;
  const link: LinkRecord = { id, cardinality, left, right: { table }, onDelete };
  return ok(addColumns(addLink(catalog, made(link, stamp)), newColumn(catalog, { ...column, table, type: REF_TYPE, link: id, side: "left" }, stamp)));
}

function addManyLink(catalog: Catalog, { id, join, left, right, onDelete, stamp }: ChangeOf<"add-many-link">): Step {
  if (isReserved(join.name)) return reserved(join.id);
  const sideOf = ({ table, name }: NewManySide) => ({ table, name });
  const link: LinkRecord = { id, cardinality: "many-to-many", left: sideOf(left), right: sideOf(right), onDelete };
  const table = newTable(catalog, { id: join.id, name: join.name, title: join.title ?? `${left.name} and ${right.name}`, kind: "join", link: id }, stamp);
  const columnOf = (doc: Catalog, side: Side, { column }: NewManySide): Catalog => addColumns(doc, newColumn(doc, { ...column, table: join.id, type: REF_TYPE, link: id, side, required: true }, stamp));
  return ok(columnOf(columnOf(addTables(addLink(catalog, made(link, stamp)), table), "left", left), "right", right));
}

function editLink(catalog: Catalog, id: string, stamp: Stamp | undefined, edit: (link: LinkRecord) => Result<LinkRecord, ChangeProblem>): Step {
  const link = liveOf(catalog.links, id);
  if (link === undefined) return noRecord("link", id);
  const next = edit(link);
  return next.tag === "err" ? next : ok({ ...catalog, links: withOne(catalog.links, edited(next.value, stamp)) });
}

function renameEnd(link: LinkRecord, { side, name }: ChangeOf<"rename-end">): Result<LinkRecord, ChangeProblem> {
  if (link[side].name === undefined) return refuse("PART_OF_LINK", "This side has the name of its ref column. Rename the column.", { record: link.id });
  return ok({ ...link, [side]: { ...link[side], name } });
}

function setLink(link: LinkRecord, { cardinality, onDelete }: ChangeOf<"set-link">): Result<LinkRecord, ChangeProblem> {
  if (cardinality !== undefined && link.cardinality === "many-to-many") return refuse("BAD_CHANGE", "A link from many to many keeps its pairs in a join table. Add a new link and drop this one.", { record: link.id });
  return ok({ ...link, cardinality: cardinality ?? link.cardinality, onDelete: onDelete ?? link.onDelete });
}

/** This function gives the live parts of a record. A drop takes them too. A link has a join table and columns, and a table has columns. */
function livePartsOf(catalog: Catalog, root: string): Set<string> {
  const tables = catalog.tables.filter((table) => isLive(table) && table.link === root).map(({ id }) => id);
  const owners = new Set([root, ...tables]);
  return new Set([...tables, ...catalog.columns.filter((column) => isLive(column) && (column.link === root || owners.has(column.table))).map(({ id }) => id)]);
}

/** This function changes the records with the ids in each collection. */
function editAll(catalog: Catalog, ids: ReadonlySet<string>, edit: <T extends CatalogRecord>(record: T) => T): Catalog {
  const each = <T extends CatalogRecord>(records: readonly T[]): T[] => records.map((record) => (ids.has(record.id) ? edit(record) : record));
  return { ...catalog, tables: each(catalog.tables), columns: each(catalog.columns), links: each(catalog.links) };
}

/** This function drops a live record with its live parts. It refuses a drop of a record that a view or a formula reads, and names each reader. */
function drop(catalog: Catalog, root: string, stamp: Stamp | undefined): Step {
  const gone = new Set([root, ...livePartsOf(catalog, root)]);
  const readers = readersOf(catalog, gone);
  if (readers.length > 0) return refuse("HAS_READERS", `Change or drop ${readers.map(({ words }) => words).join(" and ")} first, because the drop takes a record that it reads.`, { record: root, readers });
  return ok(editAll(catalog, gone, (record) => edited({ ...record, dropped: true as const }, stamp)));
}

function dropTable(catalog: Catalog, { table: id, stamp }: ChangeOf<"drop-table">): Step {
  const table = liveOf(catalog.tables, id);
  if (table === undefined) return noRecord("table", id);
  if (table.kind === "join") return refuse("PART_OF_LINK", "This table is a part of a link. Drop the link.", { record: id });
  const links = linksOf(catalog, id);
  if (links.length > 0) return refuse("HAS_LINKS", `Drop the links of this table first: ${links.map(({ id: link, left }) => `"${left.name ?? link}"`).join(", ")}.`, { record: id });
  return drop(catalog, id, stamp);
}

function dropColumn(catalog: Catalog, { column: id, stamp }: ChangeOf<"drop-column">): Step {
  const column = liveOf(catalog.columns, id);
  if (column === undefined) return noRecord("column", id);
  if (column.type === REF_TYPE) return refuse("PART_OF_LINK", "This column is a part of a link. Drop the link.", { record: id });
  return drop(catalog, id, stamp);
}

/** This function gives a dropped record back, with the named parts that the drop took. */
function restore(catalog: Catalog, { record: root, parts, stamp }: ChangeOf<"restore">): Step {
  const dropped = <T extends CatalogRecord>(records: readonly T[]): T[] => records.filter((record) => !isLive(record));
  if (!dropped<CatalogRecord>([...catalog.tables, ...catalog.columns, ...catalog.links]).some(({ id }) => id === root)) return refuse("NO_RECORD", `No dropped record has the id "${root}".`, { record: root });
  const tables = dropped(catalog.tables).filter(({ link }) => link === root);
  const owners = new Set([root, ...tables.map(({ id }) => id)]);
  const own = new Set([...tables, ...dropped(catalog.columns).filter(({ link, table }) => link === root || owners.has(table))].map(({ id }) => id));
  const strange = parts.find((id) => !own.has(id));
  if (strange !== undefined) return refuse("NO_RECORD", `The record "${strange}" is not a dropped part of the record "${root}".`, { record: strange });
  return ok(
    editAll(catalog, new Set([root, ...parts]), (record) => {
      const { dropped: _dropped, ...live } = record;
      return edited(live as typeof record, stamp);
    }),
  );
}

/** The fields of a record that no change can change, in the words of a person. */
const KEPT: { readonly [K in "tables" | "columns" | "links"]: (record: Catalog[K][number]) => Readonly<Record<string, string>> } = {
  tables: ({ stored, kind }) => ({ "stored name": stored, "kind": kind === "kept-view" ? "view" : kind }),
  columns: ({ stored, table }) => ({ "stored name": stored, "table": table }),
  links: ({ left, right }) => ({ "left table": left.table, "right table": right.table }),
};

/** This function writes whole records of one collection. It keeps the place of each record that is there. */
function setIn<K extends "tables" | "columns" | "links">(records: readonly Catalog[K][number][], next: readonly Catalog[K][number][], kind: K): Result<Catalog[K][number][], ChangeProblem> {
  const byId = new Map(next.map((record) => [record.id, record]));
  for (const record of records) {
    const after = byId.get(record.id);
    if (after === undefined) continue;
    const kept = KEPT[kind](after);
    const field = Object.entries(KEPT[kind](record)).find(([name, value]) => kept[name] !== value)?.[0];
    if (field !== undefined) return refuse("KEPT_FIELD", `The ${field} of a record does not change.`, { record: record.id });
  }
  const known = new Set(records.map(({ id }) => id));
  return ok([...records.map((record) => byId.get(record.id) ?? record), ...next.filter(({ id }) => !known.has(id))]);
}

function setRecords(catalog: Catalog, change: ChangeOf<"set-records">): Step {
  const bad = change.tables?.find(({ name }) => isReserved(name));
  if (bad !== undefined) return reserved(bad.id);
  const tables = setIn<"tables">(catalog.tables, change.tables ?? [], "tables");
  if (tables.tag === "err") return tables;
  const columns = setIn<"columns">(catalog.columns, change.columns ?? [], "columns");
  if (columns.tag === "err") return columns;
  const links = setIn<"links">(catalog.links, change.links ?? [], "links");
  return links.tag === "err" ? links : ok({ ...catalog, tables: tables.value, columns: columns.value, links: links.value });
}

/** This function does one change, and does not check the rules C1 to C9. */
function stepOf(catalog: Catalog, change: SchemaChange): Step {
  switch (change.op) {
    case "add-table":
      return isReserved(change.name) ? reserved(change.id) : ok(addTables(catalog, newTable(catalog, { id: change.id, name: change.name, title: change.title, kind: "table" }, change.stamp)));
    case "add-view": {
      const { id, name, title, query, kept, stamp } = change;
      return isReserved(name) ? reserved(id) : ok(addTables(catalog, newTable(catalog, { id, name, title, kind: kept ? "kept-view" : "view", query }, stamp)));
    }
    case "rename-table":
      return isReserved(change.name) ? reserved(change.table) : renameTable(catalog, change);
    case "set-view":
      return setView(catalog, change);
    case "drop-table":
      return dropTable(catalog, change);
    case "add-column":
      return addColumn(catalog, change);
    case "rename-column":
      return editColumn(catalog, change.column, change.stamp, (column) => ok({ ...column, name: change.name }));
    case "set-column":
      return editColumn(catalog, change.column, change.stamp, (column) => setColumn(column, change));
    case "move-column":
      return editColumn(catalog, change.column, change.stamp, (column) => ok({ ...column, order: change.order }));
    case "drop-column":
      return dropColumn(catalog, change);
    case "add-link":
      return addOneLink(catalog, change);
    case "add-many-link":
      return addManyLink(catalog, change);
    case "rename-end":
      return editLink(catalog, change.link, change.stamp, (link) => renameEnd(link, change));
    case "set-link":
      return editLink(catalog, change.link, change.stamp, (link) => setLink(link, change));
    case "drop-link":
      return liveOf(catalog.links, change.link) === undefined ? noRecord("link", change.link) : drop(catalog, change.link, change.stamp);
    case "restore":
      return restore(catalog, change);
    case "set-records":
      return setRecords(catalog, change);
  }
}

/** This function gives the catalog after one change, or the problems. The index is the place of the change in its list. */
function applyOne(catalog: Catalog, change: SchemaChange, index: number): Result<Catalog, readonly ChangeProblem[]> {
  const form = SchemaChangeSchema.safeParse(change);
  if (!form.success) {
    return err(form.error.issues.map(({ path, message }): ChangeProblem => ({ code: "BAD_CHANGE", message: `The change has a wrong form at "${pointerText(path as (string | number)[])}": ${message}`, change: index })));
  }
  const step = stepOf(catalog, change);
  if (step.tag === "err") return err([{ ...step.error, change: index }]);
  const { problems } = checkCatalog(step.value);
  return problems.length === 0 ? step : err(problems.map((problem): ChangeProblem => ({ code: "BROKEN_RULE", message: `${problem.message} (${problem.rule})`, change: index, record: problem.record, problem })));
}

/**
 * This function applies typed changes in order, and gives each change that fits to `each`, with the catalog before and
 * after it. Thus one pass over the list can give the catalog, the undo and the words.
 *
 * @returns The catalog after the changes, or the problems of the first change that does not fit
 */
export function applyEach(catalog: Catalog, changes: readonly SchemaChange[], each: (before: Catalog, change: SchemaChange, after: Catalog) => void): Result<Catalog, readonly ChangeProblem[]> {
  let doc = catalog;
  for (const [index, change] of changes.entries()) {
    const next = applyOne(doc, change, index);
    if (next.tag === "err") return next;
    each(doc, change, next.value);
    doc = next.value;
  }
  return ok(doc);
}

/**
 * This function applies typed changes in order. Each change gives a catalog that follows the rules C1 to C9.
 *
 * @returns The catalog after the changes, or the problems of the first change that does not fit. Then no change applies.
 */
export function applyChanges(catalog: Catalog, changes: readonly SchemaChange[]): Result<Catalog, readonly ChangeProblem[]> {
  return applyEach(catalog, changes, () => undefined);
}

/** This function tells if two records have the same fields. The stamps do not count. */
function sameRecord(a: CatalogRecord, b: CatalogRecord): boolean {
  const plain = ({ by: _by, at: _at, changed: _changed, ...fields }: CatalogRecord): string => canonicalJson(fields);
  return plain(a) === plain(b);
}

/** This function gives the undo of `set-records`: the records before it, and a drop of each record that it made. */
function undoRecords(before: Catalog, change: ChangeOf<"set-records">, stamp: Stamp | undefined): SchemaChange {
  const old = <T extends CatalogRecord>(records: readonly T[], written: readonly T[] | undefined): readonly T[] | undefined => {
    const byId = new Map(records.map((record) => [record.id, record]));
    return written?.map((record) => edited(byId.get(record.id) ?? { ...record, dropped: true as const }, stamp));
  };
  return compact({ op: "set-records" as const, tables: old(before.tables, change.tables), columns: old(before.columns, change.columns), links: old(before.links, change.links) });
}

/** This function gives the undo of one change that fits. `after` is the catalog after the change. */
export function undoOne(before: Catalog, change: SchemaChange, after: Catalog, stamp?: Stamp): SchemaChange {
  const by = stamp === undefined ? {} : { stamp };
  const table = (id: string): TableRecord => before.tables.find((record) => record.id === id)!;
  const column = (id: string): ColumnRecord => before.columns.find((record) => record.id === id)!;
  const link = (id: string): LinkRecord => before.links.find((record) => record.id === id)!;
  const back = (record: string): SchemaChange => {
    const live = new Set([...before.tables, ...before.columns].filter(isLive).map(({ id }) => id));
    return { op: "restore", record, parts: [...after.tables, ...after.columns].filter((one) => !isLive(one) && one.id !== record && live.has(one.id)).map(({ id }) => id), ...by };
  };
  switch (change.op) {
    case "add-table":
    case "add-view":
      return { op: "drop-table", table: change.id, ...by };
    case "add-column":
      return { op: "drop-column", column: change.id, ...by };
    case "add-link":
    case "add-many-link":
      return { op: "drop-link", link: change.id, ...by };
    case "rename-table": {
      const { name, title } = table(change.table);
      return { op: "rename-table", table: change.table, name, ...(change.title === undefined ? {} : { title }), ...by };
    }
    case "set-view": {
      const { query, kind } = table(change.view);
      return { op: "set-view", view: change.view, ...(change.query === undefined ? {} : { query }), ...(change.kept === undefined ? {} : { kept: kind === "kept-view" }), ...by };
    }
    case "rename-column":
      return { op: "rename-column", column: change.column, name: column(change.column).name, ...by };
    case "move-column":
      return { op: "move-column", column: change.column, order: column(change.column).order, ...by };
    case "set-column": {
      const old = column(change.column);
      const { type, required, result, program } = old;
      const typed = compact({
        op: "set-column" as const,
        column: change.column,
        type: change.type === undefined ? undefined : type,
        required: change.required === undefined ? undefined : required === true,
        ...(type === FORMULA_TYPE && (change.type !== undefined || change.program !== undefined) ? { result, program } : {}),
        ...by,
      });
      // A record can say `required: false`, or have a program and no type formula. Only the whole record gives these back.
      const undone = setColumn(after.columns.find(({ id }) => id === change.column)!, typed);
      return undone.tag === "ok" && sameRecord(undone.value, old) ? typed : { op: "set-records", columns: [edited(old, stamp)] };
    }
    case "rename-end":
      return { op: "rename-end", link: change.link, side: change.side, name: link(change.link)[change.side].name!, ...by };
    case "set-link": {
      const { cardinality, onDelete } = link(change.link);
      return compact({ op: "set-link" as const, link: change.link, cardinality: change.cardinality === undefined || cardinality === "many-to-many" ? undefined : cardinality, onDelete: change.onDelete === undefined ? undefined : onDelete, ...by });
    }
    case "drop-table":
      return back(change.table);
    case "drop-column":
      return back(change.column);
    case "drop-link":
      return back(change.link);
    case "restore": {
      const { record } = change;
      if (before.tables.some(({ id }) => id === record)) return { op: "drop-table", table: record, ...by };
      if (before.columns.some(({ id }) => id === record)) return { op: "drop-column", column: record, ...by };
      return { op: "drop-link", link: record, ...by };
    }
    case "set-records":
      return undoRecords(before, change, stamp);
  }
}

/**
 * This function gives the changes that undo a list of changes, the last change first. They apply to the catalog after the
 * list, and to a later catalog when they still fit it.
 *
 * The catalog after the undo has each record as it was before, in the same order. A record that the list made stays as a
 * dropped record, because the catalog does not give an id or a stored name again. An undo does not remove a stamp.
 *
 * @param before - The catalog before the changes.
 * @param stamp - The person and the time of the undo.
 * @returns The undo, or the problems of the first change that does not fit.
 */
export function undoChanges(before: Catalog, changes: readonly SchemaChange[], stamp?: Stamp): Result<readonly SchemaChange[], readonly ChangeProblem[]> {
  const undo: SchemaChange[] = [];
  const applied = applyEach(before, changes, (doc, change, after) => undo.push(undoOne(doc, change, after, stamp)));
  return applied.tag === "err" ? applied : ok(undo.reverse());
}
