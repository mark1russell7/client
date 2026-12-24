/**
 * The query over the documents of a container, as data: the document `document-query/1`. It has the steps of `query/1`, and it
 * adds two parts:
 *
 * - A path into nested fields. `doc.buyer.city` is the field `city` of the object `buyer` of the document `doc`.
 * - A step over a list. `lists` gives a row for each item of a list, and the item gets its own short name.
 *
 * `prepareDocumentQuery` checks a query one time against the catalog, and it gives a plan. Each program that does the plan
 * thus has the same names and the same types:
 *
 * - `finishDocuments` is the reference. It opens the documents to flat rows, and the evaluator of `query/1` does each later step.
 * - `mappedQuery` gives one `query/1` over the tables of a mapping, for a store with tables.
 * - A store of documents gets the plan itself. The adapter of MongoDB makes a pipeline from it.
 */

import {
  checkQuery,
  parseQuery,
  QUERY_FORMAT,
  type QueryCell,
  type QueryColumn,
  type QueryDocument,
  type QueryField,
  type QueryJoin,
  type QueryProblem,
  type QueryResult,
} from "@mark1russell7/coeval/query";
import { isErr, type Ok } from "@mark1russell7/optional";
import { fieldOf } from "@mark1russell7/optional/read";
import { pointerText, schemaChecker, type SchemaChecker } from "@mark1russell7/optional/schema";
import * as filters from "@procedures/client/query";
import type { Catalog } from "../catalog/records.js";
import { recordsIn } from "../catalog/shapes.js";
import { CORE_ROWS } from "../contract/capabilities.js";
import type { DocumentValue } from "../contract/documents.js";
import { finishInCore, PLAN_STEPS, renamedSteps, STORE_ROWS_TABLE, tooManyRows, type CoreWork, type PlanStep } from "../contract/planner.js";
import { documentForms, type DocumentField } from "./form.js";
import { cellTypeOf, ownColumnId, type DocumentMapping, type MappedTable, type MappedType } from "./mapping.js";

/** The value of the field `format` of a query over documents. */
export const DOCUMENT_QUERY_FORMAT = "document-query/1";

/** The short name of the document when the query gives none. */
export const DOCUMENT_NAME = "doc";

/** The own cells of a row. They are the id of the document, the place of an item, and an item that is one value. */
export const DOCUMENT_CELLS = { id: "_id", place: "_place", value: "_value" } as const;

/** The kinds of a step over a list. A list has no items without its row, so there is no kind that keeps them. */
const LIST_KINDS = ["inner", "left"] as const;

/** One step over a list. Each item of the list gives a row. */
export interface DocumentListStep {
  /** The place of the list, for example `doc.lines`, or `line.parts` for a list in an item of an earlier step. */
  readonly path: string;
  /** The short name of the item. */
  readonly as: string;
  /** `inner` drops a row with no item, and `left` keeps it with no values of the item. The default is `inner`. */
  readonly kind?: (typeof LIST_KINDS)[number] | undefined;
}

/** A query over the documents of one container. The later steps are the steps of `query/1`. */
export interface DocumentQuery extends Pick<QueryDocument, "compute" | "where" | "group" | "order" | "limit"> {
  readonly format: typeof DOCUMENT_QUERY_FORMAT;
  /** The short name of the document. The default is `doc`. */
  readonly as?: string | undefined;
  readonly lists?: readonly DocumentListStep[] | undefined;
  readonly select: NonNullable<QueryDocument["select"]>;
}

/** One step over a list in a plan. The document is the source 0, and the step `n` gives the source `n + 1`. */
export interface DocumentPlanList {
  /** The id of the field of the list. */
  readonly field: string;
  readonly source: number;
  /** The stored names from the source to the list. */
  readonly path: readonly string[];
  readonly kind: (typeof LIST_KINDS)[number];
}

/** One cell of a flat row. */
export interface DocumentPlanCell {
  /** The words of the person, for example `doc.buyer.city`. */
  readonly reference: string;
  readonly source: number;
  readonly holds: keyof typeof DOCUMENT_CELLS;
  /** The id of the field of the value. The cells of the id and the place have none. */
  readonly field?: string;
  /** The stored names from the source to the value. A value of a list has an empty path. */
  readonly path: readonly string[];
  readonly type: Exclude<MappedType, "json">;
}

/** A good query, with stored names only. A rename of a field after the plan changes nothing in it. */
export interface DocumentPlan {
  readonly ok: true;
  readonly container: string;
  readonly lists: readonly DocumentPlanList[];
  /** The cells of a flat row. The cell `n` has the name `c<n>` in `work`. */
  readonly cells: readonly DocumentPlanCell[];
  /** The columns of the result, with the names of the person. */
  readonly columns: readonly QueryColumn[];
  /** The later steps over the flat rows. */
  readonly work: CoreWork;
}

/** The plan of a query, or its problems. */
export type DocumentPlanAnswer = DocumentPlan | { readonly ok: false; readonly problems: readonly QueryProblem[] };

/** The most steps over lists. A join of `query/1` does each one on a store with tables, and `query/1` has 8 joins at most. */
export const MAX_LIST_STEPS = 8;

const ALIAS = { type: "string", pattern: "^[a-z][a-z0-9-]{0,39}$" };

/** The schema of the parts that `query/1` does not have. `parseQuery` checks the other parts. */
const HEAD_SCHEMA = {
  type: "object",
  required: ["format", "select"],
  properties: {
    format: { const: DOCUMENT_QUERY_FORMAT },
    as: ALIAS,
    lists: {
      type: "array",
      minItems: 1,
      maxItems: MAX_LIST_STEPS,
      items: { type: "object", required: ["path", "as"], properties: { path: { type: "string", minLength: 1, maxLength: 100 }, as: ALIAS, kind: { enum: LIST_KINDS } }, additionalProperties: false },
    },
    ...Object.fromEntries(["compute", "where", "group", "order", "limit", "select"].map((part) => [part, true])),
  },
  additionalProperties: false,
};

/** This function gives the check of the parts that `query/1` does not have. The schema is a constant of this file, so it is always correct. */
const headChecker = (): SchemaChecker<DocumentQuery> => (schemaChecker<DocumentQuery>(HEAD_SCHEMA) as Ok<SchemaChecker<DocumentQuery>>).value;

/** This function gives the name of a cell in the work of a plan. */
const cellName = (index: number): string => `${STORE_ROWS_TABLE}.c${index}`;

/** One place that a text can name. `beyond` tells that the text goes on after a field that has no nested field. */
interface Place {
  readonly field: DocumentField;
  readonly path: readonly string[];
  readonly beyond: boolean;
}

/** This function gives the places of a text in a level. The name of a field can have a dot, so a text can have more than one place. */
function placesOf(level: readonly DocumentField[], text: string, names: ReadonlyMap<string, string>, start: readonly string[] = []): Place[] {
  return level.flatMap((field): Place[] => {
    const name = names.get(field.id)!;
    const path = [...start, field.stored];
    if (field.dropped) return [];
    if (text === name) return [{ field, path, beyond: false }];
    if (!text.startsWith(`${name}.`)) return [];
    if (field.value.type === "object" && field.fields !== undefined) return placesOf(field.fields, text.slice(name.length + 1), names, path);
    return [{ field, path, beyond: true }];
  });
}

/** A source of cells: the document, or the item of a step over a list. */
interface Source {
  readonly level: readonly DocumentField[];
  /** The field and the type of an item that is one value. */
  readonly item?: { readonly field: string; readonly type: DocumentPlanCell["type"] };
}

/** This function gives the type of a cell that a query can read. */
const typeOf = (value: DocumentField["value"]): DocumentPlanCell["type"] | undefined => cellTypeOf(value) as DocumentPlanCell["type"] | undefined;

/** The reader of the names of one query. */
class Names {
  /** The sources by their short names. The value is `undefined` for a list that the query cannot open. */
  readonly sources = new Map<string, number | undefined>();
  private readonly found: Source[] = [];
  private readonly names: ReadonlyMap<string, string>;

  constructor(names: ReadonlyMap<string, string>) {
    this.names = names;
  }

  add(as: string, source: Source | undefined): void {
    this.sources.set(as, source === undefined ? undefined : this.found.push(source) - 1);
  }

  /** This function gives the one place of a text, for example `doc.buyer.city`, or its problem. */
  private place(reference: string): { readonly source: number; readonly own: string; readonly place?: Place } | string {
    const dot = reference.indexOf(".");
    const [as, own] = [reference.slice(0, dot), reference.slice(dot + 1)];
    if (dot < 0 || !this.sources.has(as)) return `"${reference}" is not a place of the query. Start it with one of: ${[...this.sources.keys()].join(", ")}.`;
    const source = this.sources.get(as);
    // The problem of the step over the list tells the cause.
    if (source === undefined) return "";
    const places = placesOf(this.found[source]!.level, own, this.names);
    const good = places.filter(({ beyond }) => !beyond);
    if (good.length > 1) return `"${reference}" is the name of ${good.length} fields. Rename one of them.`;
    const [place = places[0]] = good;
    if (place?.beyond === true) {
      const name = this.names.get(place.field.id)!;
      return place.field.value.type === "array" ? `"${reference}" goes through the list "${name}". Open the list with a step in "lists".` : `"${reference}" goes into the field "${name}", and this field has no nested field in the catalog.`;
    }
    return { source, own, ...(place !== undefined && { place }) };
  }

  /** This function gives the cell of a reference, or its problem. */
  cell(reference: string): DocumentPlanCell | string {
    const found = this.place(reference);
    if (typeof found === "string") return found;
    const { source, own, place } = found;
    const { item } = this.found[source]!;
    if (place !== undefined) {
      const { field, path } = place;
      const type = typeOf(field.value);
      if (type !== undefined) return { reference, source, holds: "value", field: field.id, path, type };
      if (field.value.type === "array") return `"${reference}" is a list. Open it with a step in "lists".`;
      return field.value.type === "object" ? `"${reference}" is an object. Name one of its fields.` : `"${reference}" has no type of one value in the catalog, so no query reads it.`;
    }
    if (source === 0 && own === DOCUMENT_CELLS.id) return { reference, source, holds: "id", path: [], type: "text" };
    if (source > 0 && own === DOCUMENT_CELLS.place) return { reference, source, holds: "place", path: [], type: "number" };
    if (own === DOCUMENT_CELLS.value && item !== undefined) return { reference, source, holds: "value", field: item.field, path: [], type: item.type };
    return `"${reference}" is not a live field of the container.`;
  }

  /** This function gives a step over a list with the source of its items, or its problem. */
  list(reference: string): { readonly step: Omit<DocumentPlanList, "kind">; readonly items: Source } | string {
    const found = this.place(reference);
    if (typeof found === "string") return found;
    const { source, place } = found;
    if (place === undefined) return `"${reference}" is not a live field of the container.`;
    const { field, path } = place;
    const { type, items = {} } = field.value;
    if (type !== "array") return `"${reference}" is not a list.`;
    const step = { field: field.id, source, path };
    const one = typeOf(items);
    if (one !== undefined) return { step, items: { level: [], item: { field: field.id, type: one } } };
    if (items.type === "object" && field.fields !== undefined) return { step, items: { level: field.fields } };
    return `The items of "${reference}" have no fields in the catalog, so no query opens the list.`;
  }
}

/**
 * This function checks a query against a container of a good catalog, and gives its plan.
 *
 * @param value - A `document-query/1` document with the names of a person.
 * @param container - The id of a live container of documents.
 */
export function prepareDocumentQuery(value: unknown, catalog: Catalog, container: string): DocumentPlanAnswer {
  const form = documentForms(catalog).get(container);
  if (form === undefined) return { ok: false, problems: [{ path: "", problem: `the catalog has no live container of documents ${container}` }] };
  const head = headChecker()(value);
  if (isErr(head)) return { ok: false, problems: head.error.map(({ pointer, keyword, expected, found }) => ({ path: pointer, problem: keyword === "additionalProperties" ? `a ${DOCUMENT_QUERY_FORMAT} document has no such field here. Remove it.` : `give ${expected}, not ${found}.` })) };
  const { format: _format, as = DOCUMENT_NAME, lists = [], ...steps } = head.value;
  const parsed = parseQuery({ format: QUERY_FORMAT, from: { table: STORE_ROWS_TABLE }, ...steps });
  if (!parsed.ok) return parsed;

  const problems: QueryProblem[] = [];
  const names = new Names(new Map(recordsIn(catalog, "fields").map(({ id, name }) => [id, name])));
  names.add(as, { level: form.fields });
  const planLists = lists.flatMap(({ path, as: item, kind = "inner" }, index): DocumentPlanList[] => {
    if (names.sources.has(item)) problems.push({ path: pointerText(["lists", index, "as"]), problem: `the query has the name "${item}" two times. Give each list its own name.` });
    const found = names.list(path);
    names.add(item, typeof found === "string" ? undefined : found.items);
    if (typeof found !== "string") return [{ ...found.step, kind }];
    if (found !== "") problems.push({ path: pointerText(["lists", index, "path"]), problem: found });
    return [];
  });

  // Each reference gets the name of its cell. A bad one gets a name that no column has, so the check of `query/1` gives its place.
  const cells: DocumentPlanCell[] = [];
  const bad: string[] = [];
  const known = new Map<string, string>();
  const lowered = (reference: string): string => {
    if (!reference.includes(".")) return reference;
    const before = known.get(reference);
    if (before !== undefined) return before;
    const cell = names.cell(reference);
    const name = typeof cell === "string" ? `?${bad.push(cell) - 1}` : cellName(cells.push(cell) - 1);
    known.set(reference, name);
    return name;
  };
  const { select, ...rest } = parsed.query;
  const later = renamedSteps(rest, lowered);
  const sources = select!.map(({ column }) => lowered(column));
  const work = { format: QUERY_FORMAT, from: { table: STORE_ROWS_TABLE }, ...later } as const;
  const fields = cells.map(({ type }, index): QueryField => ({ name: `c${index}`, type }));
  const checked = checkQuery({ ...work, select: select!.map((one, index) => ({ ...one, column: sources[index]! })) }, new Map([[STORE_ROWS_TABLE, fields]]), filters);
  /** This function gives a text of the check with the words of the person. */
  const worded = (text: string): string => text.replace(/of-store\.(?:c(\d+)|_id)/g, (_all, index?: string) => (index === undefined ? `${as}.${DOCUMENT_CELLS.id}` : cells[Number(index)]!.reference));
  if (!checked.ok) {
    for (const { path, problem } of checked.problems) {
      const index = /^"\?(\d+)"/.exec(problem)?.[1];
      const words = index === undefined ? worded(problem) : bad[Number(index)]!;
      if (words !== "") problems.push({ path, problem: words });
    }
  }
  if (!checked.ok || problems.length > 0) return { ok: false, problems };
  const columns = checked.columns.map(({ name, type }) => ({ name: worded(name), type }));
  return { ok: true, container, lists: planLists, cells, columns, work: { query: work, fields, result: columns.map(({ name }, index) => [name, sources[index]!]) } };
}

/** This function gives the steps of a plan, for one program that does all of them. A step over a list is a join of a row with its items. */
export const stepsOfPlan = ({ lists, work }: DocumentPlan, by: PlanStep["by"]): PlanStep[] =>
  PLAN_STEPS.filter((step) => step === "select" || (step === "joins" ? lists.length > 0 : work.query[step] !== undefined)).map((step) => ({ step, by }));

/** This function gives the value at a path of an item. A list or a value on the way gives no value. */
const valueAt = (item: unknown, path: readonly string[]): unknown => path.reduce(fieldOf, item);

/** This function gives a value that a cell of a type can hold, or nothing. The number -0 becomes 0. */
function cellOf(type: DocumentPlanCell["type"], value: unknown): QueryCell | undefined {
  if (type === "number") return Number.isFinite(value) ? (value as number) + 0 : undefined;
  return typeof value === (type === "text" ? "string" : "boolean") ? (value as QueryCell) : undefined;
}

/** This function gives the flat rows of a document: one row for each choice of an item of each list of a plan. */
export function* flatRows({ lists, cells }: Pick<DocumentPlan, "lists" | "cells">, id: string, document: DocumentValue): Generator<Readonly<Record<string, QueryCell | undefined>>> {
  type Item = { readonly value: unknown; readonly place?: number };
  function* open(items: readonly Item[]): Generator<readonly Item[]> {
    const step = lists[items.length - 1];
    if (step === undefined) return void (yield items);
    const list = valueAt(items[step.source]!.value, step.path);
    const count = Array.isArray(list) ? list.length : 0;
    if (count === 0 && step.kind === "left") yield* open([...items, { value: undefined }]);
    for (let place = 0; place < count; place += 1) yield* open([...items, { value: (list as readonly unknown[])[place], place }]);
  }
  for (const items of open([{ value: document }])) {
    yield Object.fromEntries(cells.map(({ source, holds, path, type }, index) => [`c${index}`, holds === "id" ? id : holds === "place" ? items[source]!.place : cellOf(type, valueAt(items[source]!.value, path))]));
  }
}

/** This function does a plan over documents. It is the reference: each store must give the same rows. More than `CORE_ROWS` documents or flat rows stop the query. */
export function finishDocuments(plan: DocumentPlan, documents: Iterable<{ readonly id: string; readonly value: DocumentValue }>): QueryResult {
  const rows: Readonly<Record<string, QueryCell | undefined>>[] = [];
  let count = 0;
  for (const { id, value } of documents) {
    // A document can give no row, so the count of the rows is not enough.
    if (++count > CORE_ROWS) return tooManyRows("the container has more documents");
    for (const row of flatRows(plan, id, value)) {
      if (rows.push(row) > CORE_ROWS) return finishInCore(plan.columns, plan.work, rows);
    }
  }
  return finishInCore(plan.columns, plan.work, rows);
}

/** A query over the tables of a mapping, or the reason why the tables cannot do it. */
export type MappedQuery =
  | {
      readonly ok: true;
      readonly query: QueryDocument;
      /** For each column of the plan, in order: its name in the result of `query`. */
      readonly result: readonly string[];
    }
  | { readonly ok: false; readonly reason: string };

/** This function gives the short name of the table of a source. A name with a `-` is not the name of a computed column. */
const tableName = (source: number): string => `of-${source}`;

/**
 * This function gives a plan as one `query/1` over the tables of a mapping. A step over a list becomes a join of its child table.
 *
 * @param catalog - The catalog of the store of the tables. The query has its current names, so a rename of a table or a column has no effect.
 * @returns The reason, when the mapping keeps a list or a value of the plan in a JSON cell
 */
export function mappedQuery({ lists, cells, columns, work }: DocumentPlan, mapping: DocumentMapping, catalog: Pick<Catalog, "tables" | "columns">): MappedQuery {
  const names = new Map([...catalog.tables, ...catalog.columns].map(({ id, name }) => [id, name]));
  const inJson = (field: string | undefined): MappedQuery => ({ ok: false, reason: `The mapping has no typed column and no table for the field ${field}, so a query of the tables does not read it.` });
  const tables: MappedTable[] = [mapping.tables[0]!];
  const joins: QueryJoin[] = [];
  for (const { field, source, kind } of lists) {
    const table = mapping.tables.find((one) => one.field === field);
    if (table === undefined) return inJson(field);
    // A list of the document has the id of the document, and a list in a list has the id of the row of the outer item.
    const owner = ownColumnId(table.id, source === 0 ? "document" : "parent");
    joins.push({ table: names.get(table.id)!, as: tableName(tables.push(table) - 1), kind, on: [{ left: `${tableName(source)}._id`, right: `${tableName(tables.length - 1)}.${names.get(owner)}` }] });
  }
  const places = new Map<string, string>();
  for (const [index, { source, holds, field }] of cells.entries()) {
    const table = tables[source]!;
    const column = holds === "place" ? ownColumnId(table.id, "place") : table.columns.find((one) => one.field === field && one.type !== "json")?.id;
    if (holds !== "id" && column === undefined) return inJson(field);
    places.set(cellName(index), `${tableName(source)}.${holds === "id" ? "_id" : names.get(column!)}`);
  }
  const placed = (column: string): string => places.get(column) ?? column;
  const result = columns.map((_column, index) => `r${index}`);
  return {
    ok: true,
    query: {
      format: QUERY_FORMAT,
      from: { table: names.get(tables[0]!.id)!, as: tableName(0) },
      ...(joins.length > 0 && { joins }),
      ...renamedSteps(work.query, placed),
      select: work.result.map(([, source], index) => ({ column: placed(source), as: result[index]! })),
    },
    result,
  };
}

/** This function gives the result of a plan from the rows of a store. The cells of a row are in the order of the columns. */
export const resultOfRows = ({ columns }: Pick<DocumentPlan, "columns">, rows: Iterable<readonly (QueryCell | null)[]>): QueryResult => ({
  ok: true,
  columns,
  rows: Array.from(rows, (row) => Object.fromEntries(columns.map(({ name }, index) => [name, row[index]!]))),
});
