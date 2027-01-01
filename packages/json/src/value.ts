/**
 * JSON values: the check, the copy and the comparison. The procedures of this package take and
 * give only JSON values: null, booleans, finite numbers, strings, arrays and plain objects.
 *
 * Each object that this package makes has own data properties only, so a key `__proto__` of the
 * data stays data: it does not change the prototype of the object (roadmap R6).
 */

import { formatPointer } from "@mark1russell7/optional/read";
import { hasOwn, isPlainObject, JsonError, put, type JsonValue } from "./base.js";

export { hasOwn, isPlainObject, JsonError, parseJsonOrUndefined, PROTOTYPE_KEYS, put, type JsonErrorCode, type JsonErrorDetails, type JsonValue } from "./base.js";
// The pointer of a list of keys comes from the home of the typed reads. This package has no copy of it
export { formatPointer };

/** The text of one reference token of a JSON Pointer (RFC 6901): `~` and `/` are escaped. */
export function escapeToken(token: string | number): string {
  return formatPointer([token]).slice(1);
}

/** The description of a value that is not JSON, or undefined for a JSON value. */
function notJson(value: unknown): string | undefined {
  switch (typeof value) {
    case "string":
    case "boolean":
      return undefined;
    case "number":
      return Number.isFinite(value) ? undefined : `the number ${String(value)}`;
    case "object":
      if (value === null || Array.isArray(value) || isPlainObject(value)) return undefined;
      return `an object of the class ${(value as { constructor?: { name?: string } }).constructor?.name ?? "unknown"}`;
    default:
      return `a value of the type ${typeof value}`;
  }
}

/** The most values that the shared parts of a value can add to its copy. */
const MAX_SHARED_VALUES = 1_000_000;

/**
 * This function throws `NOT_JSON` when a part of the value is not JSON. The `details` of the error have
 * the JSON Pointer of the part. `label` starts the message: the procedure and the field.
 *
 * One object can be at more than one place of the value. JSON has no such part, so a copy has the object
 * at each place. A small value can thus have a very large copy, and this function refuses more than
 * 1,000,000 such values.
 */
export function assertJson(value: unknown, label: string): asserts value is JsonValue {
  // An entry with `leave` comes after the parts of its object. Only an object that is still open is a cycle.
  const stack: Array<{ value: unknown; tokens: (string | number)[]; leave?: number }> = [{ value, tokens: [] }];
  const open = new Set<object>();
  /** The objects with a full check, and the count of the values in a copy of each one. */
  const done = new Map<object, number>();
  /** The count of the values in a copy of the parts before this one, and the count of the values from shared parts in it. */
  let count = 0;
  let shared = 0;
  while (stack.length > 0) {
    const { value: current, tokens, leave } = stack.pop()!;
    if (leave !== undefined) {
      open.delete(current as object);
      done.set(current as object, count - leave);
      continue;
    }
    const problem = notJson(current);
    if (problem !== undefined) {
      throw new JsonError("NOT_JSON", `${label}: a value is ${problem}, which JSON does not have`, { pointer: formatPointer(tokens) });
    }
    count += 1;
    if (current === null || typeof current !== "object") continue;
    // One object can be at more than one place. Its parts are JSON already.
    const size = done.get(current);
    if (size !== undefined) {
      count += size - 1;
      shared += size;
      if (shared <= MAX_SHARED_VALUES) continue;
      throw new JsonError("NOT_JSON", `${label}: the shared parts of the value have more than ${MAX_SHARED_VALUES} values`, { pointer: formatPointer(tokens) });
    }
    if (open.has(current)) throw new JsonError("NOT_JSON", `${label}: a value refers to itself`, { pointer: formatPointer(tokens) });
    open.add(current);
    stack.push({ value: current, tokens, leave: count - 1 });
    if (Array.isArray(current)) {
      for (let index = current.length - 1; index >= 0; index--) stack.push({ value: current[index], tokens: [...tokens, index] });
    } else {
      for (const key of Object.keys(current)) stack.push({ value: (current as Record<string, unknown>)[key], tokens: [...tokens, key] });
    }
  }
}

/** A deep copy of a JSON value. Each object of the copy has own data properties only. */
export function cloneJson<T extends JsonValue>(value: T): T;
export function cloneJson(value: JsonValue): JsonValue {
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map((item) => cloneJson(item));
  const copy: Record<string, JsonValue> = {};
  for (const key of Object.keys(value)) put(copy, key, cloneJson(value[key]!));
  return copy;
}

/**
 * True when two JSON values are equal: the same type and value, arrays with equal items in the
 * same order, and objects with the same keys and equal values in any order. The number 0 and -0
 * are equal, as in JSON.
 */
export function jsonEqual(a: JsonValue, b: JsonValue): boolean {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== "object" || typeof b !== "object") return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((item, index) => jsonEqual(item, b[index]!));
  }
  const keysA = Object.keys(a);
  if (keysA.length !== Object.keys(b).length) return false;
  return keysA.every((key) => hasOwn(b, key) && jsonEqual(a[key]!, b[key]!));
}

/** The JSON type of a value, for a message. */
export function typeName(value: JsonValue | undefined): string {
  if (value === undefined) return "nothing";
  if (value === null) return "null";
  if (Array.isArray(value)) return "an array";
  return typeof value === "object" ? "an object" : `a ${typeof value}`;
}
