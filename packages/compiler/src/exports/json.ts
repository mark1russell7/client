/** The JSON form of the values of the procedures of an exports manifest. */

import { InvocationError, MAX_DATA_DEPTH } from "@procedures/client/browser";
import type { ExportProcedure } from "./types.js";

/** The fields of an error that go into its JSON form when they are a string or a number. */
export const ERROR_FIELDS = ["code", "errno", "errcode"] as const;

/**
 * The most errors in the JSON form of one error: the error, its causes and the errors of each
 * `AggregateError`. A chain of causes can have a cycle.
 */
const MAX_ERRORS = 16;

/** The most keys of an object in the text of a cause. */
const MAX_CAUSE_KEYS = 16;

/** What `jsonValue()` knows of the value. Each field is optional. */
export interface JsonContext {
  /** The names of the fields that the schema gives to an error, next to `ERROR_FIELDS`. */
  readonly errorFields?: ReadonlySet<string>;
  /** The procedure of the value, for the error of a value with no JSON form. */
  readonly procedure?: Pick<ExportProcedure, "name" | "path">;
}

/** The mark of a value that is deeper than `MAX_DATA_DEPTH`. `jsonValue()` catches it and gives the error for the caller. */
class TooDeep extends Error {}

/**
 * The JSON form of an error, with the forms of its cause and of the errors of an `AggregateError`.
 * `budget` counts the errors that the form can still take.
 */
function errorForm(error: Error, budget: { left: number }, depth: number, context: JsonContext): Record<string, unknown> {
  budget.left -= 1;
  const form: Record<string, unknown> = { name: String(error.name), message: String(error.message) };
  const fields = error as unknown as Record<string, unknown>;
  for (const field of ERROR_FIELDS) {
    const value = fields[field];
    if (typeof value === "string" || (typeof value === "number" && Number.isFinite(value))) form[field] = value;
  }
  // The fields of a type that extends Error. The schema of the output names them, so each one is public
  for (const field of context.errorFields ?? []) {
    if (fields[field] !== undefined) form[field] = formOf(fields[field], depth + 1, context);
  }
  const { cause } = error;
  if (cause instanceof Error) {
    if (budget.left > 0) form["cause"] = errorForm(cause, budget, depth, context);
  } else if (cause !== undefined && cause !== null) form["cause"] = causeText(cause);
  if (error instanceof AggregateError && Array.isArray(error.errors)) {
    const all = error.errors as readonly unknown[];
    const errors: unknown[] = [];
    for (const item of all) {
      if (budget.left <= 0) break;
      if (item instanceof Error) errors.push(errorForm(item, budget, depth, context));
      else {
        budget.left -= 1;
        errors.push(item === undefined || item === null ? null : causeText(item));
      }
    }
    if (errors.length < all.length) errors.push(`[${all.length - errors.length} more errors]`);
    form["errors"] = errors;
  }
  return form;
}

/**
 * The form of a cause that is not an error. An object gives a text with its keys and not with its
 * values. A value of a request, for example a header, can be a secret.
 */
function causeText(cause: unknown): unknown {
  if (typeof cause === "string" || typeof cause === "boolean") return cause;
  if (typeof cause === "number") return Number.isFinite(cause) ? cause : String(cause);
  if (Array.isArray(cause)) return `[array] with ${cause.length} items`;
  if (typeof cause === "object" && cause !== null) {
    const keys = Object.keys(cause);
    const more = keys.length > MAX_CAUSE_KEYS ? ` and ${keys.length - MAX_CAUSE_KEYS} more` : "";
    return keys.length === 0 ? "[object]" : `[object] with the keys ${keys.slice(0, MAX_CAUSE_KEYS).join(", ")}${more}`;
  }
  return typeof cause === "function" ? "[function]" : String(cause);
}

/**
 * The JSON form of a value of a package. An absent value and an undefined item of an array become
 * null. A property with an undefined value is absent. This function copies only the arrays and
 * objects that change.
 *
 * The values of the codecs (`./codecs.ts`) get their JSON form. A bigint becomes its decimal
 * string. A `Date` becomes its UTC text with milliseconds. A `Date` that is not valid becomes null,
 * as `JSON.stringify` makes it, so the check of the output fails. A `Map` becomes a list of
 * entries, a `Set` becomes a list of values, and a typed array becomes a list of its numbers.
 *
 * A number that is not finite becomes the string `"Infinity"`, `"-Infinity"` or `"NaN"`. An `Error`
 * becomes a record of its name, its message, its codes and its cause, with no stack. An
 * `AggregateError` also has its errors. A cause that is an object becomes a text with its keys.
 *
 * Two differences from `JSON.stringify` stay. This function does not call a `toJSON` method, because
 * the schema reads the fields of the object. It keeps `-0`, and the text of a call over HTTP has `0`.
 *
 * @throws InvocationError `OUTPUT_VALIDATION_ERROR` when the value holds itself, or is deeper than `MAX_DATA_DEPTH`
 */
export function jsonValue(value: unknown, context: JsonContext = {}): unknown {
  try {
    return formOf(value, 0, context);
  } catch (error) {
    if (!(error instanceof TooDeep)) throw error;
    const cycle = cycleIn(value);
    const problem = cycle === undefined ? `is deeper than ${MAX_DATA_DEPTH} levels` : `holds itself at ${cycle}`;
    const { procedure } = context;
    const of = procedure === undefined ? "A value of the package" : `The output of ${procedure.name}`;
    throw new InvocationError("OUTPUT_VALIDATION_ERROR", `${of} ${problem}, so it has no JSON form`, [...(procedure?.path ?? [])]);
  }
}

/** The path to the first object that holds itself, for example `root.children.0.parent`, or undefined. */
function cycleIn(root: unknown): string | undefined {
  const open = new Set<unknown>();
  const closed = new Set<unknown>();
  const visit = (value: unknown, path: readonly string[]): string | undefined => {
    if (value === null || typeof value !== "object" || closed.has(value) || path.length > MAX_DATA_DEPTH) return undefined;
    // path-check: a position in the output, the property names of its value
    if (open.has(value)) return path.join(".");
    open.add(value);
    const entries = value instanceof Map ? [...value] : value instanceof Set ? [...value].entries() : Object.entries(value);
    for (const [key, item] of entries) {
      const found = visit(item, [...path, typeof key === "object" ? "[object]" : String(key)]);
      if (found !== undefined) return found;
    }
    open.delete(value);
    closed.add(value);
    return undefined;
  };
  return visit(root, []);
}

/** The JSON form of a value at a depth. */
function formOf(value: unknown, depth: number, context: JsonContext): unknown {
  if (value === undefined) return null;
  // The codec `non-finite`: "Infinity", "-Infinity" or "NaN". JSON.stringify() gives null for each one
  if (typeof value === "number") return Number.isFinite(value) ? value : String(value);
  if (typeof value === "bigint") return String(value);
  if (value instanceof Error) return errorForm(value, { left: MAX_ERRORS }, depth, context);
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
  if (value === null || typeof value !== "object") return value;
  if (depth >= MAX_DATA_DEPTH) throw new TooDeep();
  const inside = (item: unknown): unknown => formOf(item, depth + 1, context);
  if (value instanceof Map) return [...value].map(([key, item]) => [inside(key), inside(item)]);
  if (value instanceof Set) return [...value].map(inside);
  if (ArrayBuffer.isView(value) && !(value instanceof DataView)) return Array.from(value as unknown as ArrayLike<unknown>, inside);
  if (Array.isArray(value)) {
    let copy: unknown[] | undefined;
    for (const [index, item] of value.entries()) {
      const json = inside(item);
      if (json !== item) (copy ??= [...value])[index] = json;
    }
    return copy ?? value;
  }
  const prototype = Object.getPrototypeOf(value) as unknown;
  if (prototype !== Object.prototype && prototype !== null) return value;
  let copy: Record<string, unknown> | undefined;
  for (const [key, item] of Object.entries(value)) {
    if (item === undefined) {
      copy ??= { ...value };
      delete copy[key];
      continue;
    }
    const json = inside(item);
    if (json !== item) (copy ??= { ...value })[key] = json;
  }
  return copy ?? value;
}
