/** The JSON form of the values of the procedures of an exports manifest. */

/** The fields of an error that go into its JSON form when they are a string or a number. */
export const ERROR_FIELDS = ["code", "errno", "errcode"] as const;

/** The longest chain of causes in the JSON form of an error. A chain of causes can have a cycle. */
const MAX_CAUSES = 16;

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
 */
export function jsonValue(value: unknown): unknown {
  return jsonForm(value).json;
}

/** True for an instance of a class: an object whose prototype is not the prototype of a plain object, and that is no list. */
export function isInstance(value: object): boolean {
  if (Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value) as unknown;
  return prototype !== Object.prototype && prototype !== null;
}

/**
 * This function gives the value of `jsonValue()`, and tells if an instance of a class with no codec stays in it.
 * The schema of the value gives the form of such an instance (`./encode.ts`).
 */
export function jsonForm(value: unknown): { readonly json: unknown; readonly instances: boolean } {
  let instances = false;
  const json = formOf(value, () => {
    instances = true;
  });
  return { json, instances };
}

/** The form of `jsonValue()`. The function calls `onInstance` for each instance that stays in the form. */
function formOf(value: unknown, onInstance: () => void): unknown {
  const form = (item: unknown): unknown => formOf(item, onInstance);
  if (value === undefined) return null;
  // The codec `non-finite`: "Infinity", "-Infinity" or "NaN". JSON.stringify() gives null for each one
  if (typeof value === "number") return Number.isFinite(value) ? value : String(value);
  if (typeof value === "bigint") return String(value);
  if (value instanceof Error) return errorForm(value, 0);
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
  if (value instanceof Map) return [...value].map(([key, item]) => [form(key), form(item)]);
  if (value instanceof Set) return [...value].map(form);
  if (ArrayBuffer.isView(value) && !(value instanceof DataView)) return Array.from(value as unknown as ArrayLike<unknown>, form);
  if (Array.isArray(value)) {
    let copy: unknown[] | undefined;
    for (const [index, item] of value.entries()) {
      const json = form(item);
      if (json !== item) (copy ??= [...value])[index] = json;
    }
    return copy ?? value;
  }
  if (value === null || typeof value !== "object") return value;
  if (isInstance(value)) {
    onInstance();
    return value;
  }
  let copy: Record<string, unknown> | undefined;
  for (const [key, item] of Object.entries(value)) {
    if (item === undefined) {
      copy ??= { ...value };
      delete copy[key];
      continue;
    }
    const json = form(item);
    if (json !== item) (copy ??= { ...value })[key] = json;
  }
  return copy ?? value;
}
