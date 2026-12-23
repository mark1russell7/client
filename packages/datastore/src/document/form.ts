/**
 * The form of a document container: what its records in the catalog say about its documents. A store of documents gets a
 * form, so it reads no catalog. Each path of a form has the stored names.
 */

import { canonicalJson } from "@mark1russell7/rigor-generators";
import { isLive, type Catalog, type CatalogRecord } from "../catalog/records.js";
import { holdsFields, recordsIn, type ContainerRecord, type FieldRecord, type IndexRecord, type SizeLimit, type ValueType } from "../catalog/shapes.js";

/** One field of a level of a document, with its nested fields. */
export interface DocumentField {
  readonly id: string;
  readonly stored: string;
  readonly value: ValueType;
  readonly required: boolean;
  /** A document can have a value of a dropped field, and no rule checks it. */
  readonly dropped: boolean;
  /** The level of the nested fields. A field without it can hold each value of its type. */
  readonly fields?: readonly DocumentField[];
}

/** The place of a field in a document. */
export interface DocumentPath {
  /** The id of the field. */
  readonly id: string;
  /** The stored names from the first level to the field. */
  readonly path: readonly string[];
  /** The number of lists on the way to one value. A list of a field counts too. */
  readonly lists: number;
  /** The type of one value, with no list. */
  readonly type: ValueType["type"];
}

/** One key or one index of a container. */
export interface DocumentPart {
  /** The id of the record. */
  readonly id: string;
  readonly fields: readonly DocumentPath[];
}

/** One rule of the values of a container. */
export interface DocumentRule {
  readonly id: string;
  /** The field that the rule checks. Without it, the rule checks the full document with its ids as keys. */
  readonly field?: DocumentPath;
  readonly schema: Readonly<Record<string, unknown>>;
}

/** The form of one document container. */
export interface DocumentForm {
  readonly id: string;
  /** The stored name of the namespace, when the container is in one. */
  readonly namespace?: string;
  readonly stored: string;
  /** The first level. An empty level permits each value. */
  readonly fields: readonly DocumentField[];
  readonly keys: readonly DocumentPart[];
  readonly indexes: readonly (DocumentPart & { readonly kind: "value" | "text" })[];
  readonly rules: readonly DocumentRule[];
  readonly sizeLimit?: SizeLimit;
  /** The place of the time of a document, for a container that keeps its documents in the order of the time. */
  readonly timeField?: DocumentPath;
  readonly timeLimit?: { readonly seconds: number; readonly field?: DocumentPath };
}

/** The types of one value that a key can hold. */
export const KEY_TYPES: readonly ValueType["type"][] = ["string", "number", "integer", "boolean"];

/** This function reads a level of fields and each level below it. */
export function levelOf(fields: readonly FieldRecord[], parent: string | undefined): DocumentField[] {
  return fields
    .filter((field) => field.parent === parent)
    .map((field): DocumentField => {
      const nested = holdsFields("document", field) ? levelOf(fields, field.id) : [];
      return { id: field.id, stored: field.stored, value: field.value ?? {}, required: field.required === true, dropped: !isLive(field), ...(nested.length === 0 ? {} : { fields: nested }) };
    });
}

/** This function adds the places of a level and of each level below it. */
export function addPaths(paths: Map<string, DocumentPath>, level: readonly DocumentField[], start: readonly string[], lists: number): void {
  for (const { id, stored, value, fields } of level) {
    let type = value;
    let depth = lists;
    for (; type.type === "array"; type = type.items ?? {}) depth += 1;
    const path = [...start, stored];
    paths.set(id, { id, path, lists: depth, type: type.type });
    if (fields !== undefined) addPaths(paths, fields, path, depth);
  }
}

/** An index that a container of documents or a graph can have. */
type FormIndex = IndexRecord & { readonly kind: "text" | "value" };

/** This function gives the live indexes of a container that the form of its documents has: the order of the values, and the words. */
export const indexesOf = (catalog: Catalog, container: string): FormIndex[] =>
  recordsIn(catalog, "indexes").filter((index): index is FormIndex => index.container === container && isLive(index) && index.kind !== "vector");

/** This function gives a problem for each index of vectors of a container of documents or of a graph. */
export const vectorProblems = (catalog: Catalog, container: string): string[] =>
  recordsIn(catalog, "indexes")
    .filter((index) => index.container === container && isLive(index) && index.kind === "vector")
    .map(({ id }) => `The container ${container}: the index ${id} is an index of vectors, and only a table has a search by vectors.`);

function formOf(catalog: Catalog, record: ContainerRecord): DocumentForm {
  const own = <T extends CatalogRecord & { readonly container: string }>(records: readonly T[]): T[] => records.filter((one) => one.container === record.id && isLive(one));
  const fields = levelOf(recordsIn(catalog, "fields").filter(({ container }) => container === record.id).sort((a, b) => a.order - b.order), undefined);
  const paths = new Map<string, DocumentPath>();
  addPaths(paths, fields, [], 0);
  // The rule S4 gives each part of a live container live fields.
  const at = (id: string): DocumentPath => paths.get(id)!;
  const { id, stored, namespace, sizeLimit, timeField, timeLimit } = record;
  return {
    id,
    ...(namespace === undefined ? {} : { namespace: recordsIn(catalog, "namespaces").find((space) => space.id === namespace)!.stored }),
    stored,
    fields,
    keys: own(recordsIn(catalog, "keys")).map((key) => ({ id: key.id, fields: key.fields.map(at) })),
    indexes: indexesOf(catalog, record.id).map((index) => ({ id: index.id, kind: index.kind, fields: index.fields.map(at) })),
    rules: own(recordsIn(catalog, "rules")).map(({ id: rule, field, schema }) => ({ id: rule, schema, ...(field === undefined ? {} : { field: at(field) }) })),
    ...(sizeLimit === undefined ? {} : { sizeLimit }),
    ...(timeField === undefined ? {} : { timeField: at(timeField) }),
    ...(timeLimit === undefined ? {} : { timeLimit: { seconds: timeLimit.seconds, ...(timeLimit.field === undefined ? {} : { field: at(timeLimit.field) }) } }),
  };
}

const FORMS = new WeakMap<Catalog, ReadonlyMap<string, DocumentForm>>();

/** This function gives the forms of the live document containers of a good catalog, by the id of the container. */
export function documentForms(catalog: Catalog): ReadonlyMap<string, DocumentForm> {
  const known = FORMS.get(catalog);
  if (known !== undefined) return known;
  const forms = new Map(recordsIn(catalog, "containers").filter((record) => isLive(record) && record.shape === "document").map((record) => [record.id, formOf(catalog, record)]));
  FORMS.set(catalog, forms);
  return forms;
}

/** This function gives each field of a level and of the levels below it. */
const allFields = (level: readonly DocumentField[]): DocumentField[] => level.flatMap((field) => [field, ...allFields(field.fields ?? [])]);

/** This function tells if two fields are in two lists that are not in one another. No store can index the pairs of their values. */
function inTwoLists(fields: readonly DocumentPath[], form: DocumentForm): boolean {
  const lists = fields.map(({ path }) => {
    let level: readonly DocumentField[] = form.fields;
    return path.flatMap((stored, n) => {
      const field = level.find((one) => one.stored === stored)!;
      level = field.fields ?? [];
      return field.value.type === "array" ? [canonicalJson(path.slice(0, n + 1))] : [];
    });
  });
  const longest = lists.reduce((most, own) => (own.length > most.length ? own : most), []);
  return lists.some((own) => own.some((list, n) => longest[n] !== list));
}

/** This function gives the problems of the document containers that no store of documents can hold. The rules of a catalog do not find them. */
export function documentFormProblems(catalog: Catalog): string[] {
  const problems: string[] = [];
  for (const form of documentForms(catalog).values()) {
    const name = `The container ${form.id}`;
    problems.push(...vectorProblems(catalog, form.id));
    for (const { id, stored } of allFields(form.fields)) if (stored.includes(".") || stored.startsWith("$") || stored.includes("\0")) problems.push(`${name}: the stored name of the field ${id} has a dot or starts with $, so no path can have it.`);
    for (const { id, stored } of form.fields) if (stored.startsWith("_")) problems.push(`${name}: the stored name of the field ${id} starts with _. The store has its own fields with such names.`);
    for (const { id, fields } of form.keys) if (fields.some(({ lists, type }) => lists > 0 || !KEY_TYPES.includes(type))) problems.push(`${name}: the key ${id} has a field that is not one text, one number or one yes-no value.`);
    for (const { id, fields, kind } of form.indexes) {
      if (kind === "text" && fields.some(({ type }) => type !== "string")) problems.push(`${name}: the index ${id} of the words has a field that is not a text.`);
      if (kind === "value" && inTwoLists(fields, form)) problems.push(`${name}: the index ${id} has fields of two lists.`);
      // A field with no type can hold a list. A store cannot index two lists of one document, and a block has no index of a list.
      if (kind === "value" && fields.length > 1 && fields.some(({ type }) => type === undefined)) problems.push(`${name}: the index ${id} has more than one field, and one of them has no type.`);
      if (kind === "value" && form.timeField !== undefined && fields.some(({ lists, type }) => lists > 0 || type === undefined)) problems.push(`${name}: the index ${id} has a list or a field with no type, and the container keeps its documents in the order of the time.`);
    }
    if (form.indexes.filter(({ kind }) => kind === "text").length > 1) problems.push(`${name}: it has more than one index of the words.`);
    for (const field of [form.timeField, form.timeLimit?.field]) if (field !== undefined && (field.lists > 0 || field.type !== "string")) problems.push(`${name}: the field ${field.id} of the time is not one text.`);
  }
  return [...new Set(problems)];
}

/** This function gives the problems of a change that a store of documents cannot follow. A container gets its size limit and its field of the time when it is made. */
export function documentHistoryProblems(before: Catalog, after: Catalog): string[] {
  const old = documentForms(before);
  return [...documentForms(after).values()].flatMap((form) => {
    const was = old.get(form.id);
    if (was === undefined) return [];
    return [
      ...((was.sizeLimit === undefined) === (form.sizeLimit === undefined) ? [] : [`The container ${form.id} gets a size limit only when it is made, and it keeps one.`]),
      ...(was.timeField?.id === form.timeField?.id ? [] : [`The container ${form.id} gets its field of the time only when it is made, and it keeps the field.`]),
    ];
  });
}

/** This function tells if a level permits each value that an old level permits. The fields are found by id, and a stored name does not change. */
function permitsLevel(old: readonly DocumentField[], next: readonly DocumentField[]): boolean {
  if (old.length === 0) return next.length === 0;
  const known = new Map(old.map((field) => [field.id, field]));
  const now = new Set(next.map(({ id }) => id));
  // A field that moved to a different level leaves its values behind.
  if (old.some(({ id }) => !now.has(id))) return false;
  return next.every((field) => {
    const was = known.get(field.id);
    // No document has a value of a new field, because the old level permits only its own fields.
    if (was === undefined) return !field.required || field.dropped;
    if (field.dropped) return true;
    return !was.dropped && (was.required || !field.required) && canonicalJson(was.value) === canonicalJson(field.value) && permitsLevel(was.fields ?? [], field.fields ?? []);
  });
}

/** This function tells if a changed container permits each document that it permitted before. Then a change needs no read of the documents. */
export function permitsAll(old: DocumentForm, next: DocumentForm): boolean {
  const has = (list: readonly unknown[], one: unknown): boolean => list.some((other) => canonicalJson(other) === canonicalJson(one));
  const dropped = (form: DocumentForm): readonly string[] => allFields(form.fields).filter((field) => field.dropped).map(({ id }) => id);
  return (
    permitsLevel(old.fields, next.fields) &&
    next.keys.every((key) => has(old.keys, key)) &&
    next.rules.every((rule) => has(old.rules, rule)) &&
    // A rule of the full document can need the value of a field that goes.
    (next.rules.every(({ field }) => field !== undefined) || canonicalJson(dropped(old)) === canonicalJson(dropped(next))) &&
    (next.timeLimit?.field === undefined || next.timeLimit.field.id === old.timeLimit?.field?.id)
  );
}

/** This function tells if a container keeps its documents in blocks. Then a document is written one time, and only its age or the size removes it. */
export const inBlocks = ({ sizeLimit, timeField }: DocumentForm): boolean => sizeLimit !== undefined || timeField !== undefined;
