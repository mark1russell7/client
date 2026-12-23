/**
 * The typed changes from a catalog to a draft, with the words and the undo of each one. A refusal of a change gives a
 * problem at the place of the text that asked for it.
 *
 * - The drops come first, then the tables, then the columns and the links, and then the order of the columns.
 * - The id of a new record comes from its names. Thus the same new table in two languages has the same id.
 * - A `ref` column that gets a different table is a drop and a new column. A column that starts or stops to be a `ref` is
 *   one too. The cells do not move.
 */

import { sha256Hex } from "@mark1russell7/rigor-generators";
import { changeText } from "../catalog/algebra.js";
import type { SchemaChange } from "../catalog/change.js";
import { applyChanges, undoOne } from "../catalog/changes.js";
import { SIDES, isLive, type Catalog, type ColumnRecord, type LinkRecord } from "../catalog/records.js";
import { COLLECTION_NAMES, recordsIn } from "../catalog/shapes.js";
import type { ChangeProblem } from "../catalog/step.js";
import { isTextColumn, isTextTable, linkOf, START, textColumns, type Draft, type DraftColumn, type DraftTable, type TextPlace, type TextProblem } from "./draft.js";

/** The changes of a draft. */
export interface DraftPlan {
  readonly changes: readonly SchemaChange[];
  /** The words of each change for a person. */
  readonly words: readonly string[];
  /** The changes that undo the list. They apply to the new catalog. */
  readonly undo: readonly SchemaChange[];
  /** The catalog after the changes. */
  readonly catalog: Catalog;
}

/** A change that has its turn, with the place of the text that asks for it. */
type Asked = readonly [change: SchemaChange, place: TextPlace];

/** A refused change gets a new turn after the others. This number is the most turns, so the work has an end. */
const MOST_TURNS = 8;

/** The most changes of a plan. Each change is checked with the full catalog, so 2000 changes are one second of work. */
export const MOST_CHANGES = 2000;

/** This function gives a function that makes the id of a new record from its names. A taken id gives the next one. */
function idsOf(catalog: Catalog): (prefix: string, ...names: readonly string[]) => string {
  const taken = new Set(COLLECTION_NAMES.flatMap((collection) => recordsIn(catalog, collection).map(({ id }) => id)));
  return (prefix, ...names) => {
    for (let turn = 0; ; turn += 1) {
      const id = `${prefix}-${sha256Hex(JSON.stringify([...names, turn])).slice(0, 10)}`;
      if (taken.has(id)) continue;
      taken.add(id);
      return id;
    }
  };
}

/** This function gives the problems of the refused changes. A change that waits for a refused one has no problem of its own. */
function refusals(refused: readonly (readonly [Asked, readonly ChangeProblem[]])[]): TextProblem[] {
  const all = refused.flatMap(([[, place], problems]) => problems.map(({ code, message }) => ({ code, own: { line: place.line, column: place.column, problem: message } })));
  const causes = all.filter(({ code }) => code !== "NO_RECORD");
  return (causes.length > 0 ? causes : all).map(({ own }) => own);
}

/** The drops of a draft: the links, the columns and the tables that the draft does not have. */
function* drops(catalog: Catalog, { tables, dropped }: Draft): Generator<Asked> {
  const placeOf = (id: string, table?: DraftTable): TextPlace => dropped?.get(id) ?? table?.place ?? START;
  const byId = new Map(tables.flatMap((table) => (table.id === undefined ? [] : [[table.id, table] as const])));
  const own = catalog.tables.filter(isTextTable);
  const shown = new Set(own.map(({ id }) => id));
  const columns: Asked[] = [];
  for (const column of catalog.columns) {
    if (!shown.has(column.table) || !isTextColumn(column)) continue;
    const table = byId.get(column.table);
    const next = table?.columns.find(({ id }) => id === column.id);
    const link = linkOf(catalog, column);
    if (link !== undefined) {
      if (next?.link === undefined || tables.find(({ name }) => name === next.link!.table)?.id !== link.left.table) yield [{ op: "drop-link", link: link.id }, next?.place ?? dropped?.get(column.id) ?? placeOf(column.table, table)];
    } else if (table !== undefined && next?.link !== undefined) columns.push([{ op: "drop-column", column: column.id }, next.place]);
    else if (table !== undefined && next === undefined) columns.push([{ op: "drop-column", column: column.id }, placeOf(column.id, table)]);
  }
  yield* columns;
  for (const { id } of own) if (!byId.has(id)) yield [{ op: "drop-table", table: id }, placeOf(id)];
}

/** The changes of the tables of a draft. A new table gets its id. */
function* tableChanges(catalog: Catalog, tables: readonly DraftTable[], newId: ReturnType<typeof idsOf>): Generator<Asked> {
  for (const table of tables) {
    const { name, title, place } = table;
    const old = catalog.tables.find(({ id }) => id === table.id);
    if (old === undefined) {
      table.id = newId("tbl", name);
      yield [{ op: "add-table", id: table.id, name, title: title ?? name }, place];
    } else if (old.name !== name || (title !== undefined && old.title !== title)) {
      yield [{ op: "rename-table", table: old.id, name, ...(title !== undefined && title !== old.title && { title }) }, place];
    }
  }
}

/** This function gives a name for the other side of a new link that the target table does not have. */
function backName(taken: Set<string>, table: string, column: string): string {
  let name = taken.has(table) ? `${table}_${column}` : table;
  while (taken.has(name)) name += "_";
  taken.add(name);
  return name;
}

/** This function gives the names that each table of a draft has after the plan, with the names of the link sides that stay. */
function namesInTables(catalog: Catalog, tables: readonly DraftTable[]): Map<string, Set<string>> {
  const idOf = new Map(tables.map(({ id, name }) => [name, id!]));
  const names = new Map(tables.map(({ id, columns }) => [id!, new Set(columns.map(({ name }) => name))]));
  const links = new Map(catalog.columns.map((column) => [column.id, linkOf(catalog, column)]));
  for (const { columns } of tables) {
    for (const { id, link } of columns) {
      if (link === undefined) continue;
      const back = link.back ?? links.get(id ?? "")?.left.name;
      if (back !== undefined) names.get(idOf.get(link.table)!)?.add(back);
    }
  }
  for (const column of catalog.columns) if (isLive(column) && !isTextColumn(column)) names.get(column.table)?.add(column.name);
  for (const link of catalog.links) if (isLive(link) && link.cardinality === "many-to-many") for (const side of SIDES) names.get(link[side].table)?.add(link[side].name!);
  return names;
}

/** The changes of one column that stays, and of its link. */
function* editsOf(old: ColumnRecord, link: LinkRecord | undefined, { name, type, required, link: next }: DraftColumn): Generator<SchemaChange> {
  if (old.name !== name) yield { op: "rename-column", column: old.id, name };
  if (link !== undefined && next !== undefined) {
    if (next.back !== undefined && next.back !== link.left.name) yield { op: "rename-end", link: link.id, side: "left", name: next.back };
    const cardinality = next.one === undefined || next.one === (link.cardinality === "one-to-one") ? {} : { cardinality: next.one ? ("one-to-one" as const) : ("one-to-many" as const) };
    const onDelete = next.onDelete === undefined || next.onDelete === link.onDelete ? {} : { onDelete: next.onDelete };
    if (Object.keys({ ...cardinality, ...onDelete }).length > 0) yield { op: "set-link", link: link.id, ...cardinality, ...onDelete };
  }
  const set = { ...(old.type !== type && { type }), ...((old.required === true) !== required && { required }) };
  if (Object.keys(set).length > 0) yield { op: "set-column", column: old.id, ...set };
}

/** The changes of the columns and the links of a draft. A new column gets its id. */
function* columnChanges(catalog: Catalog, tables: readonly DraftTable[], newId: ReturnType<typeof idsOf>): Generator<Asked> {
  const names = namesInTables(catalog, tables);
  const idOf = new Map(tables.map(({ id, name }) => [name, id!]));
  for (const { id: table, name: tableName, columns } of tables) {
    for (const column of columns) {
      const { name, type, required, link, place } = column;
      const old = catalog.columns.find((one) => one.id === column.id && isLive(one));
      if (old !== undefined) {
        for (const change of editsOf(old, linkOf(catalog, old), column)) yield [change, place];
        continue;
      }
      const id = newId("col", tableName, name);
      column.id = id;
      if (link === undefined) {
        yield [{ op: "add-column", id, table: table!, name, type, ...(required && { required }) }, place];
        continue;
      }
      const target = idOf.get(link.table)!;
      const left = { table: target, name: link.back ?? backName(names.get(target)!, tableName, name) };
      yield [{ op: "add-link", id: newId("lnk", tableName, name), cardinality: link.one ? "one-to-one" : "one-to-many", left, right: { table: table!, column: { id, name } }, onDelete: link.onDelete ?? "refuse" }, place];
      if (required) yield [{ op: "set-column", column: id, required }, place];
    }
  }
}

/** The changes of the order of the columns. The columns use the places that they have, so a formula between them stays. */
function* orderChanges(catalog: Catalog, tables: readonly DraftTable[]): Generator<Asked> {
  for (const { id, columns } of tables) {
    const now = textColumns(catalog, id!);
    if (now.every((column, index) => column.id === columns[index]!.id)) continue;
    const first = now[0]!.order;
    const places = now.map(({ order }, index) => (new Set(now.map((one) => one.order)).size === now.length ? order : first + index));
    for (const [index, { id: column, place }] of columns.entries()) {
      if (now.find((one) => one.id === column)!.order !== places[index]) yield [{ op: "move-column", column: column!, order: places[index]! }, place];
    }
  }
}

/** This function gives the typed changes from a catalog to a draft with no problem, or the problems of the refused changes. */
export function planOfDraft(catalog: Catalog, draft: Draft): DraftPlan | readonly TextProblem[] {
  const newId = idsOf(catalog);
  // A table that is there comes in the order of the catalog, so the order of the text has no effect on the changes
  const at = new Map(catalog.tables.map(({ id }, index) => [id, index]));
  const tables = [...draft.tables].sort((a, b) => (at.get(a.id ?? "") ?? at.size) - (at.get(b.id ?? "") ?? at.size));
  const [changes, words, undo]: [SchemaChange[], string[], SchemaChange[]] = [[], [], []];
  let doc = catalog;
  /** This function applies the changes of one step. A refused change gets a new turn while one of the others fits. */
  const apply = (asked: Iterable<Asked>): readonly TextProblem[] => {
    let left = [...asked];
    const count = changes.length + left.length;
    if (count > MOST_CHANGES) return [{ ...left[0]![1], problem: `The text asks for ${count} changes or more, and ${MOST_CHANGES} is the most. Do them in parts` }];
    for (let turn = 0; left.length > 0; turn += 1) {
      const refused: (readonly [Asked, readonly ChangeProblem[]])[] = [];
      for (const one of left) {
        const applied = applyChanges(doc, [one[0]]);
        if (applied.tag === "err") {
          refused.push([one, applied.error]);
          continue;
        }
        changes.push(one[0]);
        words.push(changeText(one[0], doc));
        undo.unshift(undoOne(doc, one[0], applied.value));
        doc = applied.value;
      }
      if (refused.length === left.length || turn === MOST_TURNS) return refusals(refused);
      // The other direction does a chain of renames, where each name waits for the next one, in one turn
      left = refused.map(([one]) => one).reverse();
    }
    return [];
  };
  const steps = [() => drops(doc, { ...draft, tables }), () => tableChanges(doc, tables, newId), () => columnChanges(doc, tables, newId), () => orderChanges(doc, tables)];
  for (const step of steps) {
    const problems = apply(step());
    if (problems.length > 0) return problems;
  }
  return { changes, words, undo, catalog: doc };
}
