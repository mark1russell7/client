/**
 * The change algebra of a catalog for the entry `/versions` of `@mark1russell7/coeval`. With it, a catalog has
 * versions, a replay at each version, and proposals with one decision for each change. This file has no version core.
 */

import type { ChangeAlgebra } from "@mark1russell7/coeval/versions";
import { err, ok, type Result } from "@mark1russell7/optional";
import { pointerText } from "@mark1russell7/optional/schema";
import { canonicalJson } from "@mark1russell7/rigor-generators";
import type { SchemaChange } from "./change.js";
import { applyChanges } from "./changes.js";
import { checkCatalog } from "./check.js";
import { FORMULA_TYPE, REF_TYPE, SIDES, isLive, type Catalog, type CatalogRecord, type ColumnRecord, type LinkRecord, type Side, type Stamp, type TableRecord } from "./records.js";
import { CatalogSchema, SchemaChangeSchema } from "./schema.js";
import { dataOfRows, type StoredCatalogRows } from "./self.js";
import { recordText, shapeAdd, shapeChangeText, shapeEdits } from "./shape-diff.js";
import { COLLECTION_NAMES, recordsIn, SHAPE_COLLECTION_NAMES, type CatalogRecords, type CollectionName } from "./shapes.js";
import { partsOf, type ChangeProblem } from "./step.js";

/** The change algebra of the catalogs of one workspace. */
export type SchemaAlgebra = ChangeAlgebra<Catalog, SchemaChange, ChangeProblem>;

/** A catalog with more different records than this gets one `set-records` in the place of typed changes. */
const TYPED_RECORDS = 200;

/** The collections in the order of the typed changes: a link makes tables and columns, and a container comes before its parts. */
const CHANGE_ORDER: readonly CollectionName[] = ["links", "tables", "columns", ...SHAPE_COLLECTION_NAMES];

/** The records of a catalog by id. */
type ById = { readonly [K in CollectionName]: ReadonlyMap<string, CatalogRecords[K]> };

const byId = (catalog: Catalog): ById => Object.fromEntries(COLLECTION_NAMES.map((collection) => [collection, new Map(recordsIn(catalog, collection).map((record) => [record.id, record]))])) as unknown as ById;
const same = (a: unknown, b: unknown): boolean => a === b || canonicalJson({ value: a }) === canonicalJson({ value: b });

/** This function gives the records of `after` that `before` does not have in the same form. */
function differing<T extends CatalogRecord>(before: ReadonlyMap<string, T>, after: readonly T[]): T[] {
  return after.filter((record) => !same(before.get(record.id), record));
}

/** This function gives the different records of each collection that has one. */
function allDiffering(now: ById, after: Catalog): (readonly [CollectionName, readonly CatalogRecord[]])[] {
  return CHANGE_ORDER.map((collection) => [collection, differing<CatalogRecord>(now[collection], recordsIn(after, collection))] as const).filter(([, records]) => records.length > 0);
}

/** This function counts the fields that are different between the records of `after` and `doc`. A change of a diff must make it smaller. */
function distance(doc: Catalog, after: Catalog): number {
  const now = byId(doc);
  let count = 0;
  for (const kind of COLLECTION_NAMES) {
    for (const record of recordsIn(after, kind)) {
      const old = now[kind].get(record.id) as object | undefined;
      const fields = new Set([...Object.keys(record), ...Object.keys(old ?? {})]);
      // A record that is not there is further away than a record with no equal field.
      count += old === undefined ? fields.size + 1 : [...fields].filter((field) => !same(old[field as never], record[field as never])).length;
    }
  }
  return count;
}

const stampOf = (stamp: Stamp | undefined): { readonly stamp?: Stamp } => (stamp === undefined ? {} : { stamp });
const madeBy = ({ by, at }: CatalogRecord): { readonly stamp?: Stamp } => (by === undefined || at === undefined ? {} : { stamp: { by, at } });

/** This function gives a change that adds a live record with its parts, or nothing when the record comes as a part. A new record has its stored name as its first name. */
function addOf(after: Catalog, record: TableRecord | ColumnRecord | LinkRecord): SchemaChange | undefined {
  const first = ({ id, name, stored }: TableRecord | ColumnRecord): string => (stored === id ? name : stored);
  if ("cardinality" in record) {
    const { id, cardinality, left, right, onDelete } = record;
    const stamp = madeBy(record);
    const columnOf = (side: Side) => {
      const column = after.columns.find((one) => isLive(one) && one.link === id && one.side === side)!;
      return { id: column.id, name: first(column) };
    };
    if (cardinality !== "many-to-many") return { op: "add-link", id, cardinality, left: { table: left.table, name: left.name! }, right: { table: right.table, column: columnOf("left") }, onDelete, ...stamp };
    const join = after.tables.find((table) => isLive(table) && table.link === id)!;
    const sideOf = (side: Side) => ({ table: record[side].table, name: record[side].name!, column: columnOf(side) });
    return { op: "add-many-link", id, join: { id: join.id, name: first(join), title: join.title }, left: sideOf("left"), right: sideOf("right"), onDelete, ...stamp };
  }
  if ("table" in record) {
    const { id, table, type, order, required, result, program } = record;
    if (type === REF_TYPE) return undefined;
    return { op: "add-column", id, table, name: first(record), type, order, ...(required ? { required } : {}), ...(result === undefined ? {} : { result }), ...(program === undefined ? {} : { program }), ...madeBy(record) };
  }
  const { id, title, kind, query, namespace } = record;
  if (kind === "join") return undefined;
  if (kind === "table") return { op: "add-table", id, name: first(record), title, ...(namespace === undefined ? {} : { namespace }), ...madeBy(record) };
  return { op: "add-view", id, name: first(record), title, query: query!, ...(kind === "kept-view" ? { kept: true } : {}), ...madeBy(record) };
}

/** This function gives the changes of one live table, view or join table. */
function* tableEdits(old: TableRecord, { id, name, title, kind, query, namespace, changed }: TableRecord): Generator<SchemaChange> {
  const stamp = stampOf(changed);
  if (old.name !== name || old.title !== title) yield { op: "rename-table", table: id, name, ...(old.title === title ? {} : { title }), ...stamp };
  const set = { ...(query === undefined || same(old.query, query) ? {} : { query }), ...(old.kind === kind ? {} : { kept: kind === "kept-view" }) };
  if (Object.keys(set).length > 0) yield { op: "set-view", view: id, ...set, ...stamp };
  if (old.namespace !== namespace) yield { op: "move-record", record: id, to: namespace ?? null, ...stamp };
}

/** This function gives the changes of one live column. */
function* columnEdits(old: ColumnRecord, { id, name, type, order, required, result, program, changed }: ColumnRecord): Generator<SchemaChange> {
  const stamp = stampOf(changed);
  if (old.name !== name) yield { op: "rename-column", column: id, name, ...stamp };
  if (old.order !== order) yield { op: "move-column", column: id, order, ...stamp };
  const formula = type === FORMULA_TYPE && program !== undefined && !same([old.type, old.result ?? null, old.program], [type, result ?? null, program]);
  const set = {
    ...(old.type === type ? {} : { type }),
    ...(old.required === required ? {} : { required: required === true }),
    ...(formula ? { program, ...(result === undefined ? {} : { result }) } : {}),
  };
  if (Object.keys(set).length > 0) yield { op: "set-column", column: id, ...set, ...stamp };
}

/** This function gives the changes of one live link. */
function* linkEdits(old: LinkRecord, record: LinkRecord): Generator<SchemaChange> {
  const { id, cardinality, onDelete, changed } = record;
  const stamp = stampOf(changed);
  for (const side of SIDES) {
    const { name } = record[side];
    if (name !== undefined && name !== old[side].name) yield { op: "rename-end", link: id, side, name, ...stamp };
  }
  const set = { ...(old.cardinality === cardinality || cardinality === "many-to-many" ? {} : { cardinality }), ...(old.onDelete === onDelete ? {} : { onDelete }) };
  if (Object.keys(set).length > 0) yield { op: "set-link", link: id, ...set, ...stamp };
}

/** This function gives the ids of the parts of a dropped record that are live in `after`. */
const partsBack = (now: ById, after: Catalog, root: string): string[] => partsOf(after, root, (record, collection) => isLive(record) && now[collection].get(record.id)?.dropped === true);

/** This function gives the change that drops a record. */
function dropOf(collection: CollectionName, { id, changed }: CatalogRecord): SchemaChange {
  const stamp = stampOf(changed);
  if (collection === "links") return { op: "drop-link", link: id, ...stamp };
  if (collection === "tables") return { op: "drop-table", table: id, ...stamp };
  return collection === "columns" ? { op: "drop-column", column: id, ...stamp } : { op: "drop-record", record: id, ...stamp };
}

/** This function gives the changes of one live record that is in the two catalogs. */
function editsOf<K extends CollectionName>(collection: K, old: CatalogRecords[K], record: CatalogRecords[K]): Iterable<SchemaChange> {
  if (collection === "links") return linkEdits(old as LinkRecord, record as LinkRecord);
  if (collection === "tables") return tableEdits(old as TableRecord, record as TableRecord);
  if (collection === "columns") return columnEdits(old as ColumnRecord, record as ColumnRecord);
  return shapeEdits(collection, old as never, record as never, same);
}

/** This function gives the change that adds a live record, or nothing when the record comes as a part. */
function newOf<K extends CollectionName>(after: Catalog, collection: K, record: CatalogRecords[K]): SchemaChange | undefined {
  return collection === "links" || collection === "tables" || collection === "columns" ? addOf(after, record as LinkRecord | TableRecord | ColumnRecord) : shapeAdd(collection, record as never);
}

/** This function gives the typed changes that can bring the records of `doc` nearer to `after`. */
function* candidates(doc: Catalog, after: Catalog): Generator<SchemaChange> {
  const now = byId(doc);
  for (const [collection, records] of allDiffering(now, after)) {
    for (const record of records as readonly CatalogRecords[typeof collection][]) {
      const old = now[collection].get(record.id);
      if (old === undefined) {
        const add = isLive(record) ? newOf(after, collection, record) : undefined;
        if (add !== undefined) yield add;
      } else if (isLive(old) !== isLive(record)) yield isLive(record) ? { op: "restore", record: record.id, parts: partsBack(now, after, record.id), ...stampOf(record.changed) } : dropOf(collection, record);
      else if (isLive(record)) yield* editsOf(collection, old, record);
    }
  }
}

/** This function gives the one change that writes each record that is still different. */
function wholeRecords(doc: Catalog, after: Catalog): SchemaChange[] {
  const lists = allDiffering(byId(doc), after);
  return lists.length === 0 ? [] : [{ op: "set-records", ...Object.fromEntries(lists) }];
}

/**
 * This function gives the changes from one catalog to a later one. The changes are typed where a typed change says the
 * difference. One `set-records` at the end has the records that no typed change can give, for example two names that
 * change places.
 *
 * The apply of the changes to `before` gives each record of `after`. A new record goes to the end of its collection, and
 * the order of the records has no meaning.
 *
 * @throws RangeError when `after` is not a later catalog of `before`: a record is not there, or the workspace is different
 */
export function diffCatalogs(before: Catalog, after: Catalog): readonly SchemaChange[] {
  if (before.workspace !== after.workspace) throw new RangeError("The two catalogs are of different workspaces");
  const next = byId(after);
  if (COLLECTION_NAMES.some((kind) => recordsIn(before, kind).some(({ id }) => !next[kind].has(id)))) throw new RangeError("A record of the first catalog is not in the second one. A drop keeps the record");
  const changes: SchemaChange[] = [];
  let doc = before;
  if (allDiffering(byId(before), after).reduce((count, [, records]) => count + records.length, 0) <= TYPED_RECORDS) {
    // A change can need a later one, for example a formula that reads a new column. So the function tries until no change fits.
    let left = distance(doc, after);
    for (let moved = true; moved && left > 0; ) {
      moved = false;
      for (const change of candidates(doc, after)) {
        const applied = applyChanges(doc, [change]);
        if (applied.tag === "err") continue;
        const rest = distance(applied.value, after);
        if (rest >= left) continue;
        changes.push(change);
        doc = applied.value;
        left = rest;
        moved = true;
      }
    }
  }
  return [...changes, ...wholeRecords(doc, after)];
}

/** This function gives the words of one change for a person. `before` is the catalog that the change applies to. */
export function changeText(change: SchemaChange, before: Catalog): string {
  const tableName = (id: string): string => `"${before.tables.find((table) => table.id === id)?.name ?? id}"`;
  const columnName = (id: string): string => {
    const column = before.columns.find((one) => one.id === id);
    return column === undefined ? `"${id}"` : `"${column.name}" of ${tableName(column.table)}`;
  };
  const linkName = (id: string): string => {
    const link = before.links.find((one) => one.id === id);
    return link === undefined ? `"${id}"` : `"${link.left.name ?? id}" from ${tableName(link.left.table)} to ${tableName(link.right.table)}`;
  };
  const kept = (value: boolean | undefined): string => (value === undefined ? "" : value ? "the store keeps its rows" : "the store does not keep its rows");
  const list = (parts: readonly string[]): string => parts.filter((part) => part !== "").join(", ");
  switch (change.op) {
    case "add-table":
      return `Add the table "${change.name}"`;
    case "add-view":
      return list([`Add the view "${change.name}"`, kept(change.kept)]);
    case "rename-table":
      return list([`Rename the table ${tableName(change.table)} to "${change.name}"`, change.title === undefined ? "" : `with the title "${change.title}"`]);
    case "set-view":
      return `Change the view ${tableName(change.view)}: ${list([change.query === undefined ? "" : "a new query", kept(change.kept)]) || "nothing"}`;
    case "drop-table":
      return `Drop the table ${tableName(change.table)}`;
    case "add-column":
      return list([`Add the column "${change.name}" of the type ${change.type} to ${tableName(change.table)}`, change.required ? "required" : ""]);
    case "rename-column":
      return `Rename the column ${columnName(change.column)} to "${change.name}"`;
    case "set-column": {
      const parts = [change.type === undefined ? "" : `the type ${change.type}`, change.required === undefined ? "" : change.required ? "required" : "not required", change.program === undefined ? "" : "a new program"];
      return `Change the column ${columnName(change.column)}: ${list(parts) || "nothing"}`;
    }
    case "move-column":
      return `Move the column ${columnName(change.column)} to the place ${change.order}`;
    case "drop-column":
      return `Drop the column ${columnName(change.column)}`;
    case "add-link":
    case "add-many-link":
      return `Add the link "${change.left.name}" from ${tableName(change.left.table)} to ${tableName(change.right.table)}`;
    case "rename-end":
      return `Rename the ${change.side} side of the link ${linkName(change.link)} to "${change.name}"`;
    case "set-link":
      return `Change the link ${linkName(change.link)}: ${list([change.cardinality ?? "", change.onDelete === undefined ? "" : `the delete rule ${change.onDelete}`]) || "nothing"}`;
    case "drop-link":
      return `Drop the link ${linkName(change.link)}`;
    case "restore": {
      const { record } = change;
      if (before.tables.some(({ id }) => id === record)) return `Restore the table ${tableName(record)}`;
      if (before.columns.some(({ id }) => id === record)) return `Restore the column ${columnName(record)}`;
      return before.links.some(({ id }) => id === record) ? `Restore the link ${linkName(record)}` : `Restore ${recordText(before, record)}`;
    }
    case "add-record":
    case "rename-record":
    case "edit-record":
    case "move-record":
    case "drop-record":
      return shapeChangeText(change, before);
    case "set-records": {
      const count = COLLECTION_NAMES.reduce((sum, collection) => sum + (change[collection]?.length ?? 0), 0);
      return `Write ${count} whole ${count === 1 ? "record" : "records"}`;
    }
  }
}

/** This function reads a catalog of a workspace from data. A good catalog has the form of the records and follows the rules in `CATALOG_RULES`. */
export function readCatalog(workspace: string, data: unknown): Result<Catalog, readonly ChangeProblem[]> {
  const read = CatalogSchema.safeParse(data);
  if (!read.success) return err(read.error.issues.map(({ path, message }): ChangeProblem => ({ code: "BAD_CATALOG", message: `The catalog has a wrong form at "${pointerText(path as (string | number)[])}": ${message}` })));
  if (read.data.workspace !== workspace) return err([{ code: "BAD_CATALOG", message: "The catalog is of a different workspace." }]);
  const { problems } = checkCatalog(read.data);
  return problems.length === 0 ? ok(read.data) : err(problems.map((problem): ChangeProblem => ({ code: "BROKEN_RULE", message: `${problem.message} (${problem.rule})`, record: problem.record, problem })));
}

/**
 * This function reads a catalog back from the rows of its tables in a store. It is the inverse of `catalogRows`, and it does the
 * checks of `readCatalog`. A table that the store does not have is a collection with no record, so rows of an older version are good.
 */
export const catalogOfRows = (workspace: string, rows: StoredCatalogRows): Result<Catalog, readonly ChangeProblem[]> => readCatalog(workspace, dataOfRows(workspace, rows));

/** This function makes the change algebra of the catalogs of a workspace. `openDatastore` takes it as its option `changes`. */
export function schemaAlgebra(workspace: string): SchemaAlgebra {
  return {
    empty: () => ({ workspace, tables: [], columns: [], links: [] }),
    diff: diffCatalogs,
    apply: applyChanges,
    read: (data) => readCatalog(workspace, data),
    changeText,
    problemText: ({ message }) => message,
    isChange: (value) => SchemaChangeSchema.safeParse(value).success,
  };
}
