/**
 * The typed changes of a catalog, as plain functions. A change is data with a kind in the field `op`.
 *
 * - A change that makes a record carries its id. Thus a replay of the same changes gives the same catalog.
 * - Each change gives a catalog that follows the rules in `CATALOG_RULES`, or it gives its problems and changes nothing.
 * - A rename writes one record. No change reads or writes a row.
 * - The tables, the columns and the links have their own changes. The records of each other shape share five changes.
 * - A drop sets the mark `dropped`. The record and its cells stay, and `restore` gives them back.
 * - No change removes a record or changes a stored name.
 */

import { err, ok, type Result } from "@mark1russell7/optional";
import { pointerText } from "@mark1russell7/optional/schema";
import { canonicalJson } from "@mark1russell7/rigor-generators";
import type { Formula, NewManySide, SchemaChange } from "./change.js";
import { checkCatalog } from "./check.js";
import { readersOf } from "./readers.js";
import { FORMULA_TYPE, REF_TYPE, SIDES, isLive, type Catalog, type CatalogRecord, type ColumnRecord, type LinkRecord, type Side, type Stamp, type TableRecord } from "./records.js";
import { SchemaChangeSchema } from "./schema.js";
import { addRecord, editRecord, moveRecord, renameRecord, shapeRecord, undoShape } from "./shape-changes.js";
import { usersOf } from "./shape-refs.js";
import { COLLECTION_NAMES, recordsIn, type CatalogRecords, type CollectionName } from "./shapes.js";
import { collectionOf, compact, edited, isReserved, liveOf, made, noRecord, partsOf, refuse, reserved, storedInNamespace, storedName, withOne, withRecords, type ChangeProblem, type Refused, type Step } from "./step.js";

type ChangeOf<O extends SchemaChange["op"]> = Extract<SchemaChange, { readonly op: O }>;

/** This function makes a table. Its stored name is different from each table, and from the containers of the first level and of its namespace. */
function newTable(catalog: Catalog, fields: Omit<TableRecord, "stored">, stamp: Stamp | undefined): TableRecord {
  const others = [undefined, fields.namespace].flatMap((namespace) => storedInNamespace(catalog, namespace));
  return made({ ...fields, stored: storedName(others, fields.name, fields.id) }, stamp);
}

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
function typeProblem(type: string, { result, program }: Formula, record: string): Refused | undefined {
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

/** This function changes the records with the ids in each collection. */
function editAll(catalog: Catalog, ids: ReadonlySet<string>, edit: <T extends CatalogRecord>(record: T) => T): Catalog {
  const each = <K extends CollectionName>(doc: Catalog, collection: K): Catalog => {
    const records = recordsIn(doc, collection);
    return records.some(({ id }) => ids.has(id)) ? withRecords(doc, collection, records.map((record) => (ids.has(record.id) ? edit(record) : record))) : doc;
  };
  return COLLECTION_NAMES.reduce<Catalog>(each, catalog);
}

/** This function drops a live record with its live parts. It refuses the drop when a view, a formula or a record of a shape reads one of them, and names each reader. */
function drop(catalog: Catalog, root: string, stamp: Stamp | undefined): Step {
  const gone = new Set([root, ...partsOf(catalog, root, isLive)]);
  const readers = readersOf(catalog, gone);
  if (readers.length > 0) return refuse("HAS_READERS", `Change or drop ${readers.map(({ words }) => words).join(" and ")} first, because the drop takes a record that it reads.`, { record: root, readers });
  const users = usersOf(catalog, gone);
  if (users.length > 0) return refuse("IN_USE", `Change or drop ${users.map(({ words }) => words).join(" and ")} first, because the drop takes a record that it names.`, { record: root, users });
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
  const isDropped = (record: CatalogRecord): boolean => !isLive(record);
  if (!COLLECTION_NAMES.some((collection) => recordsIn(catalog, collection).some((record) => record.id === root && isDropped(record)))) return refuse("NO_RECORD", `No dropped record has the id "${root}".`, { record: root });
  const own = new Set(partsOf(catalog, root, isDropped));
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
const KEPT: { readonly [K in CollectionName]: (record: CatalogRecords[K]) => Readonly<Record<string, string>> } = {
  tables: ({ stored, kind }) => ({ "stored name": stored, "kind": kind === "kept-view" ? "view" : kind }),
  columns: ({ stored, table }) => ({ "stored name": stored, "table": table }),
  links: ({ left, right }) => ({ "left table": left.table, "right table": right.table }),
  namespaces: ({ stored }) => ({ "stored name": stored }),
  containers: ({ stored, shape }) => ({ "stored name": stored, "shape": shape }),
  fields: ({ stored, container, kind }) => ({ "stored name": stored, "container": container, "kind": kind }),
  keys: ({ container }) => ({ container }),
  indexes: ({ container }) => ({ container }),
  rules: ({ container }) => ({ container }),
  features: ({ stored, kind, container }) => ({ "stored name": stored, "kind": kind, ...(container === undefined ? {} : { container }) }),
  relations: ({ left, right }) => ({ "left container": left.container, "right container": right.container }),
};

/** This function writes whole records of one collection. It keeps the place of each record that is there. */
function setIn<K extends CollectionName>(catalog: Catalog, collection: K, next: readonly CatalogRecords[K][]): Step {
  const records = recordsIn(catalog, collection);
  const byId = new Map(next.map((record) => [record.id, record]));
  for (const record of records) {
    const after = byId.get(record.id);
    if (after === undefined) continue;
    const kept = KEPT[collection](after);
    const field = Object.entries(KEPT[collection](record)).find(([name, value]) => kept[name] !== value)?.[0];
    if (field !== undefined) return refuse("KEPT_FIELD", `The ${field} of a record does not change.`, { record: record.id });
  }
  const known = new Set(records.map(({ id }) => id));
  return ok(withRecords(catalog, collection, [...records.map((record) => byId.get(record.id) ?? record), ...next.filter(({ id }) => !known.has(id))]));
}

function setRecords(catalog: Catalog, change: ChangeOf<"set-records">): Step {
  const bad = [...(change.tables ?? []), ...(change.containers ?? [])].find(({ name }) => isReserved(name));
  if (bad !== undefined) return reserved(bad.id);
  let doc = catalog;
  for (const collection of COLLECTION_NAMES) {
    const records = change[collection];
    if (records === undefined) continue;
    const next = setIn(doc, collection, records as readonly CatalogRecords[typeof collection][]);
    if (next.tag === "err") return next;
    doc = next.value;
  }
  return ok(doc);
}

/** This function does one change, and does not check the rules. */
function stepOf(catalog: Catalog, change: SchemaChange): Step {
  switch (change.op) {
    case "add-table":
      return isReserved(change.name) ? reserved(change.id) : ok(addTables(catalog, newTable(catalog, { id: change.id, name: change.name, title: change.title, kind: "table", ...(change.namespace === undefined ? {} : { namespace: change.namespace }) }, change.stamp)));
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
    case "add-record":
      return addRecord(catalog, change);
    case "rename-record":
      return renameRecord(catalog, change);
    case "edit-record":
      return editRecord(catalog, change);
    case "move-record":
      return moveRecord(catalog, change);
    case "drop-record":
      return shapeRecord(catalog, change.record) === undefined ? noRecord("record of a shape", change.record) : drop(catalog, change.record, change.stamp);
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
 * This function applies typed changes in order. Each change gives a catalog that follows the rules in `CATALOG_RULES`.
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
  const old = <K extends CollectionName>(collection: K): readonly CatalogRecords[K][] | undefined => {
    const byId = new Map(recordsIn(before, collection).map((record) => [record.id, record]));
    return (change[collection] as readonly CatalogRecords[K][] | undefined)?.map((record) => edited(byId.get(record.id) ?? { ...record, dropped: true as const }, stamp));
  };
  return compact({ op: "set-records" as const, ...Object.fromEntries(COLLECTION_NAMES.map((collection) => [collection, old(collection)])) });
}

/** This function gives the undo of one change that fits. `after` is the catalog after the change. */
export function undoOne(before: Catalog, change: SchemaChange, after: Catalog, stamp?: Stamp): SchemaChange {
  const by = stamp === undefined ? {} : { stamp };
  const table = (id: string): TableRecord => before.tables.find((record) => record.id === id)!;
  const column = (id: string): ColumnRecord => before.columns.find((record) => record.id === id)!;
  const link = (id: string): LinkRecord => before.links.find((record) => record.id === id)!;
  const back = (record: string): SchemaChange => {
    const records = (catalog: Catalog): CatalogRecord[] => COLLECTION_NAMES.flatMap((collection): readonly CatalogRecord[] => recordsIn(catalog, collection));
    const live = new Set(records(before).filter(isLive).map(({ id }) => id));
    return { op: "restore", record, parts: records(after).filter((one) => !isLive(one) && one.id !== record && live.has(one.id)).map(({ id }) => id), ...by };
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
    case "drop-record":
      return back(change.record);
    case "restore": {
      const { record } = change;
      const collection = collectionOf(before, record);
      if (collection === "tables") return { op: "drop-table", table: record, ...by };
      if (collection === "columns") return { op: "drop-column", column: record, ...by };
      if (collection === "links") return { op: "drop-link", link: record, ...by };
      return { op: "drop-record", record, ...by };
    }
    case "add-record":
    case "rename-record":
    case "edit-record":
    case "move-record":
      return undoShape(before, change, stamp);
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
