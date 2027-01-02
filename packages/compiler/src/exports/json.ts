/** The JSON form of the values of the procedures of an exports manifest. */

import { InvocationError } from "@procedures/client/browser";

/** The fields of an error that go into its JSON form when they are a string or a number. */
export const ERROR_FIELDS = ["code", "errno", "errcode"] as const;

/** The longest chain of causes in the JSON form of an error. A chain of causes can have a cycle. */
const MAX_CAUSES = 16;

/** The most items that a procedure reads from a lazy sequence: the `maxItems` of the codec `iterated`. */
export const MAX_ITERATED_ITEMS = 100_000;

/**
 * The items of an iterable object, for example of a collection. An object with no `size` can have no end, so the
 * read stops with an error after `MAX_ITERATED_ITEMS` items.
 */
function itemsOfIterable(value: Iterable<unknown>, path: readonly string[]): unknown[] {
  const sized = typeof (value as { readonly size?: unknown }).size === "number";
  const items: unknown[] = [];
  for (const item of value) {
    if (!sized && items.length >= MAX_ITERATED_ITEMS) {
      throw new InvocationError("OUTPUT_VALIDATION_ERROR", `A value of the output gives more than ${MAX_ITERATED_ITEMS} items. Give the function a smaller input`, [...path]);
    }
    items.push(jsonValue(item, path));
  }
  return items;
}

/** True when a class instance is only a record: no class of its prototype chain has a method or an accessor. */
function isRecordInstance(value: object): boolean {
  for (let prototype = Object.getPrototypeOf(value) as object | null; prototype !== null && prototype !== Object.prototype; prototype = Object.getPrototypeOf(prototype) as object | null) {
    if (Reflect.ownKeys(prototype).some((key) => key !== "constructor")) return false;
  }
  return true;
}

/** The JSON form of an error, with the form of its cause. `depth` is the position in the chain of causes. */
function errorForm(error: Error, depth: number): Record<string, unknown> {
  const form: Record<string, unknown> = { name: String(error.name), message: String(error.message) };
  for (const field of ERROR_FIELDS) {
    const value = (error as unknown as Record<string, unknown>)[field];
    if (typeof value === "string" || (typeof value === "number" && Number.isFinite(value))) form[field] = value;
  }
  const { cause } = error;
  if (cause instanceof Error) {
    if (depth + 1 < MAX_CAUSES) form["cause"] = errorForm(cause, depth + 1);
  } else if (typeof cause === "string" || typeof cause === "number" || typeof cause === "boolean") form["cause"] = jsonValue(cause);
  return form;
}

/**
 * The value as JSON gives it, so a call in process gives the output of a call over HTTP. An
 * absent value and an undefined item of an array become null. A property with an undefined value
 * is absent. This function copies only the arrays and objects that change.
 *
 * The values of the codecs (`./codecs.ts`) get their JSON form. A bigint becomes its decimal
 * string. A `Date` becomes its UTC text with milliseconds. A `Date` that is not valid becomes null,
 * as `JSON.stringify` makes it, so the check of the output fails. A `Map` becomes a list of
 * entries, a `Set` becomes a list of values, and a typed array becomes a list of its numbers. A
 * number that is not finite becomes the string `"Infinity"`, `"-Infinity"` or `"NaN"`. An `Error`
 * becomes a record of its name, its message, its codes and its cause, with no stack.
 *
 * An instance of another class has no JSON form of its own. An iterable one, for example a collection, becomes the list
 * of its items. One with a method `toJSON` becomes the result of it, as in `JSON.stringify`. One with no method at all
 * is a record. Each other instance throws an `OUTPUT_VALIDATION_ERROR`: its fields are the private state of its class.
 *
 * @param value - The value to encode.
 * @param path - The path of the procedure that gives the value, for the error.
 */
export function jsonValue(value: unknown, path: readonly string[] = []): unknown {
  if (value === undefined) return null;
  // The codec `non-finite`: "Infinity", "-Infinity" or "NaN". JSON.stringify() gives null for each one
  if (typeof value === "number") return Number.isFinite(value) ? value : String(value);
  if (typeof value === "bigint") return String(value);
  if (value instanceof Error) return errorForm(value, 0);
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
  if (value instanceof Map) return [...value].map(([key, item]) => [jsonValue(key, path), jsonValue(item, path)]);
  if (value instanceof Set) return [...value].map((item) => jsonValue(item, path));
  if (ArrayBuffer.isView(value) && !(value instanceof DataView)) return Array.from(value as unknown as ArrayLike<unknown>, (item) => jsonValue(item));
  if (Array.isArray(value)) {
    let copy: unknown[] | undefined;
    for (const [index, item] of value.entries()) {
      const json = jsonValue(item, path);
      if (json !== item) (copy ??= [...value])[index] = json;
    }
    return copy ?? value;
  }
  if (value === null || typeof value !== "object") return value;
  const prototype = Object.getPrototypeOf(value) as unknown;
  if (prototype !== Object.prototype && prototype !== null) {
    if (typeof (value as { readonly toJSON?: unknown }).toJSON === "function") return jsonValue((value as { toJSON(): unknown }).toJSON(), path);
    if (Symbol.iterator in value) return itemsOfIterable(value as Iterable<unknown>, path);
    if (!isRecordInstance(value)) {
      const { name } = value.constructor;
      throw new InvocationError("OUTPUT_VALIDATION_ERROR", `A value is an instance of the class ${name}, and it has no JSON form`, [...path]);
    }
  }
  let copy: Record<string, unknown> | undefined;
  for (const [key, item] of Object.entries(value)) {
    if (item === undefined) {
      copy ??= { ...value };
      delete copy[key];
      continue;
    }
    const json = jsonValue(item, path);
    if (json !== item) (copy ??= { ...value })[key] = json;
  }
  return copy ?? value;
}
