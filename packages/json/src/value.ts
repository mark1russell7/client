/**
 * JSON values: the check, the copy and the comparison. The procedures of this package take and
 * give only JSON values: null, booleans, finite numbers, strings, arrays and plain objects.
 *
 * Each object that this package makes has own data properties only, so a key `__proto__` of the
 * data stays data: it does not change the prototype of the object (roadmap R6).
 */

import type { JsonValue as ReadonlyJsonValue } from "@mark1russell7/optional/read";

/**
 * A JSON value that a function only reads. It is the type `JsonValue` of `@mark1russell7/optional/read`: its arrays and
 * objects are read-only. Each `JsonValue` of this package is a `JsonInput` too.
 */
export type JsonInput = ReadonlyJsonValue;

/** A JSON value that a function of this package gives. Its arrays and objects are not read-only. */
export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };

/** The byte order mark. A reader of CSV or YAML text removes it at the start of the text. */
export const BOM = "\uFEFF";

/** The keys that reach a prototype. A patch and a merge patch refuse them, and `parsePointer` and `parsePath` refuse them by default. */
export const PROTOTYPE_KEYS: ReadonlySet<string> = new Set(["__proto__", "constructor", "prototype"]);

/** The kinds of `JsonError`. */
export type JsonErrorCode =
  /** A value is not JSON: `undefined`, `NaN`, a function, a date or a class instance. */
  | "NOT_JSON"
  /** A JSON Pointer or a path query is not valid. */
  | "INVALID_POINTER"
  /** A pointer, a path or a patch names `__proto__`, `constructor` or `prototype`. */
  | "PROTOTYPE_KEY"
  /** An operation of a patch is not valid, or its location does not exist. */
  | "INVALID_PATCH"
  /** A `test` operation of a patch found another value. */
  | "TEST_FAILED"
  /** The YAML text is not valid, or it has a value that JSON does not have. Or an option of the YAML writer is not valid. */
  | "INVALID_YAML"
  /** The JSON Schema is not a schema. */
  | "INVALID_SCHEMA"
  /** The CSV text is not valid, or a row or an option of the CSV writer is not valid. */
  | "INVALID_CSV"
  /** The value has more levels than the limit of the call. */
  | "LIMIT";

/** An error of a procedure of this package. A server sends it with its own code, for example `NOT_JSON`. */
export class JsonError extends Error {
  readonly code: JsonErrorCode;

  override readonly name = "JsonError";

  constructor(
    code: JsonErrorCode,
    message: string,
  ) {
    super(message);
    this.code = code;
  }
}

/** This function gives true for an object whose prototype is `Object.prototype` or null. An array, a class instance and null give false. */
export function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/**
 * This function reads a JSON text. It gives `undefined` when the text is not valid JSON, and it does not throw. A key
 * `__proto__` of the text stays data.
 */
export function parseJsonOrUndefined(text: string): JsonValue | undefined {
  try {
    return JSON.parse(text) as JsonValue;
  } catch {
    return undefined;
  }
}

/**
 * This function sets an own data property: a key `__proto__` stays data. Only that key has a setter on
 * `Object.prototype`. Each other key is an assignment, which is much faster than `defineProperty`.
 */
export function put(target: Record<string, unknown>, key: string, value: unknown): void {
  if (key === "__proto__") Object.defineProperty(target, key, { value, writable: true, enumerable: true, configurable: true });
  else target[key] = value;
}

/** True when the object has an own property with this key. */
export function hasOwn(target: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(target, key);
}

/** The text of one reference token of a JSON Pointer (RFC 6901): `~` and `/` are escaped. */
export function escapeToken(token: string | number): string {
  return String(token).replace(/~/g, "~0").replace(/\//g, "~1");
}

/** The JSON Pointer of a list of tokens. */
export function formatPointer(tokens: readonly (string | number)[]): string {
  return tokens.map((token) => `/${escapeToken(token)}`).join("");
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

/** A part of a value: its last token, and the array or the object that holds it. Thus the memory of a path does not grow with its depth. */
interface Part {
  readonly value: unknown;
  readonly up: Part | undefined;
  readonly token: string | number;
  /** The level of the part. The level of the root is 1. */
  readonly depth: number;
  /** The levels of arrays and objects in the part. The count is full when all its parts had their check. */
  levels: number;
  /** The count of the values before the part, when the check of its parts started. */
  before: number | undefined;
}

/** The JSON Pointer of a part. */
function pointerOf(part: Part): string {
  const tokens: (string | number)[] = [];
  for (let at = part; at.up !== undefined; at = at.up) tokens.push(at.token);
  return formatPointer(tokens.reverse());
}

/**
 * This function throws `NOT_JSON` when a part of the value is not JSON. The message has the JSON
 * Pointer of the part. `label` starts the message: the procedure and the field. Its memory grows
 * with the count of the values, not with their depth.
 *
 * One object can be at more than one place of the value. JSON has no such part, so a copy has the object
 * at each place. A small value can thus have a very large copy, and this function refuses more than
 * 1,000,000 such values. A value that refers to itself is refused too.
 *
 * `maxDepth` is the most levels of arrays and objects. A deeper value throws `LIMIT`. The default is no limit.
 */
export function assertJson(value: unknown, label: string, maxDepth: number = Infinity): asserts value is JsonValue {
  const part = (of: unknown, up: Part | undefined, token: string | number): Part => ({ value: of, up, token, depth: up === undefined ? 1 : up.depth + 1, levels: 0, before: undefined });
  const root = part(value, undefined, "");
  const stack: Part[] = [root];
  const open = new Set<object>();
  /** The objects with a full check: the count of the values in a copy of each one, and its levels. */
  const done = new Map<object, { readonly size: number; readonly levels: number }>();
  /** The count of the values in a copy of the parts before this one, and the count of the values from shared parts in it. */
  let count = 0;
  let shared = 0;
  const grow = (up: Part | undefined, levels: number): void => {
    if (up !== undefined && up.levels <= levels) up.levels = levels + 1;
  };
  const tooDeep = (): JsonError => new JsonError("LIMIT", `${label}: the value has more than ${maxDepth} levels of arrays and objects`);
  while (stack.length > 0) {
    const at = stack.pop()!;
    const { value: current, before } = at;
    if (before !== undefined) {
      // The second look at an object comes after its parts. Until then the object is open, so it cannot hold itself
      open.delete(current as object);
      done.set(current as object, { size: count - before, levels: at.levels });
      grow(at.up, at.levels);
      continue;
    }
    const problem = notJson(current);
    if (problem !== undefined) {
      throw new JsonError("NOT_JSON", `${label}: the value at "${pointerOf(at)}" is ${problem}, which JSON does not have`);
    }
    count += 1;
    if (current === null || typeof current !== "object") continue;
    // One object can be at more than one place. Its parts are JSON already
    const known = done.get(current);
    if (known !== undefined) {
      count += known.size - 1;
      shared += known.size;
      if (shared > MAX_SHARED_VALUES) {
        throw new JsonError("NOT_JSON", `${label}: the shared parts of the value have more than ${MAX_SHARED_VALUES} values at "${pointerOf(at)}"`);
      }
      if (at.depth + known.levels - 1 > maxDepth) throw tooDeep();
      grow(at.up, known.levels);
      continue;
    }
    if (open.has(current)) throw new JsonError("NOT_JSON", `${label}: the value at "${pointerOf(at)}" refers to itself`);
    if (at.depth > maxDepth) throw tooDeep();
    open.add(current);
    at.before = count - 1;
    at.levels = 1;
    stack.push(at);
    if (Array.isArray(current)) {
      for (let index = current.length - 1; index >= 0; index--) stack.push(part(current[index], at, index));
    } else {
      for (const key of Object.keys(current)) stack.push(part((current as Record<string, unknown>)[key], at, key));
    }
  }
}

/**
 * This function gives a deep copy of a JSON value. Each object of the copy has own data properties only.
 * It does not examine the value: for a value that is not JSON, the result is not defined. Start `assertJson` first.
 */
export function cloneJson<T extends JsonValue>(value: T): T;
export function cloneJson(value: JsonInput): JsonValue;
export function cloneJson(value: JsonInput): JsonValue {
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map((item) => cloneJson(item));
  const copy: Record<string, JsonValue> = {};
  for (const [key, member] of Object.entries(value)) put(copy, key, cloneJson(member));
  return copy;
}

/**
 * True when two JSON values are equal: the same type and value, arrays with equal items in the
 * same order, and objects with the same keys and equal values in any order. The number 0 and -0
 * are equal, as in JSON. This function does not examine the two values: for a value that is not
 * JSON, the answer is not defined. Start `assertJson` first.
 */
export function jsonEqual(a: JsonInput, b: JsonInput): boolean {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== "object" || typeof b !== "object") return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((item, index) => jsonEqual(item, b[index]!));
  }
  const membersA = Object.entries(a);
  const membersB = b as { readonly [key: string]: JsonInput };
  if (membersA.length !== Object.keys(b).length) return false;
  return membersA.every(([key, member]) => hasOwn(b, key) && jsonEqual(member, membersB[key]!));
}

/** The JSON type of a value, for a message. */
export function typeName(value: JsonInput | undefined): string {
  if (value === undefined) return "nothing";
  if (value === null) return "null";
  if (Array.isArray(value)) return "an array";
  return typeof value === "object" ? "an object" : `a ${typeof value}`;
}
