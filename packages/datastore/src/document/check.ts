/** The checks of a document: its fields, the types of its values, and the rules of its container. */

import { isRecord } from "@mark1russell7/optional/read";
import { canonicalJson } from "@mark1russell7/rigor-generators";
import type { ValueType } from "../catalog/shapes.js";
import { isBroken } from "../contract/order.js";
import { isDay, isEmpty, testOf } from "../contract/schema.js";
import type { DocumentField, DocumentForm, DocumentPath } from "./form.js";

/** One problem of a document. The field and the rule are ids of the catalog. */
export interface DocumentProblem {
  readonly column?: string;
  readonly rule?: string;
  readonly problem: string;
}

const TYPES: Readonly<Record<NonNullable<ValueType["type"]>, (value: unknown) => boolean>> = {
  string: (value) => typeof value === "string",
  number: (value) => Number.isFinite(value),
  integer: (value) => Number.isInteger(value),
  boolean: (value) => typeof value === "boolean",
  object: isRecord,
  array: Array.isArray,
  null: (value) => value === null,
};

/** This function tells if a value is of a type. The format is an annotation, so it refuses no value. */
function isOfType(value: unknown, { type, items }: ValueType): boolean {
  if (type === undefined) return true;
  if (!TYPES[type](value)) return false;
  return type !== "array" || items === undefined || (value as unknown[]).every((item) => isOfType(item, items));
}

/** This function gives the objects of a value: the value itself, or the items of a list at each depth. */
const objectsOf = (value: unknown): Record<string, unknown>[] => (Array.isArray(value) ? value.flatMap(objectsOf) : isRecord(value) ? [value as Record<string, unknown>] : []);

/** This function gives the problems of one level of a document. */
function* levelProblems(level: readonly DocumentField[], values: Readonly<Record<string, unknown>>): Generator<DocumentProblem> {
  if (level.length === 0) return;
  const known = new Map(level.map((field) => [field.stored, field]));
  for (const name of Object.keys(values)) if (!known.has(name)) yield { problem: "a value has no field in the catalog" };
  for (const { id, stored, value: type, required, dropped, fields } of level) {
    if (dropped) continue;
    const value = Object.hasOwn(values, stored) ? values[stored] : undefined;
    if (isEmpty(value) && !(value === null && type.type === "null")) {
      if (required) yield { column: id, problem: "the value is missing, and the field is required" };
    } else if (!isOfType(value, type)) yield { column: id, problem: `the value is not of the type ${type.type}` };
    else if (fields !== undefined) for (const nested of objectsOf(value)) yield* levelProblems(fields, nested);
  }
}

/** This function gives the values of a document at a path. A list on the way gives a value for each item, and an empty value is not one. */
export function valuesAt(document: unknown, { path, lists }: Pick<DocumentPath, "path" | "lists">): unknown[] {
  let found: unknown[] = [document];
  for (const name of path) found = found.flatMap(objectsOf).flatMap((one) => (Object.hasOwn(one, name) ? [one[name]] : []));
  return (lists === 0 ? found : found.flat(lists)).filter((value) => !isEmpty(value));
}

/** This function gives the values of a field with its lists as they are: a rule of a list checks the full list. */
const fieldValues = (document: unknown, { path }: DocumentPath): unknown[] => valuesAt(document, { path, lists: 0 });

/** This function gives a document with the ids of the fields as keys, for a rule of the full document. An empty value and a dropped field are not there. */
function byId(level: readonly DocumentField[], values: Readonly<Record<string, unknown>>): Record<string, unknown> {
  if (level.length === 0) return { ...values };
  const deep = (value: unknown, fields: readonly DocumentField[]): unknown => (Array.isArray(value) ? value.map((item) => deep(item, fields)) : isRecord(value) ? byId(fields, value as Record<string, unknown>) : value);
  return Object.fromEntries(level.flatMap(({ id, stored, dropped, fields = [] }) => (dropped || !Object.hasOwn(values, stored) || isEmpty(values[stored]) ? [] : [[id, deep(values[stored], fields)]])));
}

/** This function tells if a value is a JSON value. A store must give back the same value. */
export function isJson(value: unknown): boolean {
  if (value === null || typeof value === "boolean") return true;
  // A half of a character has no bytes in UTF-8, so no store keeps it.
  if (typeof value === "string") return !isBroken(value);
  if (typeof value === "number") return Number.isFinite(value);
  if (Array.isArray(value)) return value.every(isJson);
  const kind: unknown = typeof value === "object" ? Object.getPrototypeOf(value) : undefined;
  // The sign NUL ends a name in a store, so no name has it.
  return (kind === Object.prototype || kind === null) && Object.entries(value as object).every(([name, one]) => !name.includes("\0") && !isBroken(name) && isJson(one));
}

const TESTS = new WeakMap<object, (value: unknown) => boolean>();
/** This function gives the test of the schema of a rule. It reads each schema one time. */
const testOfRule = (schema: object): ((value: unknown) => boolean) => {
  const test = TESTS.get(schema) ?? testOf(schema);
  TESTS.set(schema, test);
  return test;
};

/** This function gives the time of a document from its field, in milliseconds. It gives `undefined` for a document with no such value, and `NaN` for a text that is not a time. */
export function timeAt(value: unknown, field: DocumentPath): number | undefined {
  const [time] = valuesAt(value, field);
  if (time === undefined) return undefined;
  const text = String(time);
  // A date has no zone, so it is the start of the day in UTC. A time names its zone.
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return isDay(text) ? Date.parse(text) : Number.NaN;
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(text) ? Date.parse(text) : Number.NaN;
}

/** This function gives the problems of a document with the fields and the rules of its container. */
export function documentProblems(form: DocumentForm, document: unknown): DocumentProblem[] {
  if (!isRecord(document) || !isJson(document)) return [{ problem: "the document is not an object of JSON values" }];
  const values = document as Record<string, unknown>;
  if (Object.keys(values).some((name) => /^[_$]/.test(name))) return [{ problem: "a name of the first level starts with _ or $. The store has its own fields and words with such names" }];
  const problems = [...levelProblems(form.fields, values)];
  // A rule reads values of correct types only.
  if (problems.length > 0) return problems;
  for (const { id: rule, field, schema } of form.rules) {
    const test = testOfRule(schema);
    if (field === undefined) {
      if (!test(byId(form.fields, values))) problems.push({ rule, problem: "the document breaks a rule" });
    } else if (!fieldValues(values, field).every(test)) problems.push({ column: field.id, rule, problem: "the value breaks a rule" });
  }
  for (const field of [form.timeField, form.timeLimit?.field]) {
    if (field === undefined) continue;
    const time = timeAt(values, field);
    if (Number.isNaN(time)) problems.push({ column: field.id, problem: "the value is not a date, and not a time with its zone" });
    else if (time === undefined && field === form.timeField) problems.push({ column: field.id, problem: "the value is missing, and the store keeps the documents in the order of it" });
  }
  return [...new Map(problems.map((problem) => [canonicalJson(problem), problem])).values()];
}

/** This function tells if a value can be in the place of a field of a key. Such a value is not empty, and it has the type of the field. */
export const isKeyValue = (value: unknown, { type }: DocumentPath): boolean => !isEmpty(value) && type !== undefined && isOfType(value, { type });

/** This function gives the text of the values of a key of a document. A document with an empty value is not in the key. */
export function keyText(fields: readonly DocumentPath[], document: unknown): string | undefined {
  const values = fields.map((field) => valuesAt(document, field)[0]);
  return values.includes(undefined) ? undefined : canonicalJson(values);
}
