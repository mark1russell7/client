/**
 * JSON values: the check, the copy and the comparison. The procedures of this package take and
 * give only JSON values: null, booleans, finite numbers, strings, arrays and plain objects.
 *
 * Each object that this package makes has own data properties only, so a key `__proto__` of the
 * data stays data: it does not change the prototype of the object (roadmap R6).
 */

/** A JSON value. */
export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };

/** The keys that reach a prototype. A pointer, a path or a patch of this package refuses them. */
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
  /** The YAML text is not valid, or it has a value that JSON does not have. */
  | "INVALID_YAML"
  /** The JSON Schema is not a schema. */
  | "INVALID_SCHEMA"
  /** The CSV text is not valid, or a row or an option of the CSV writer is not valid. */
  | "INVALID_CSV";

/** The text of the caller that an error is about. Only a program in the same process gets it: no message, trace or reply has it. */
export interface JsonErrorDetails {
  /** The JSON Pointer of the location, or the pointer that is not valid. */
  readonly pointer?: string | undefined;
  /** The path query. */
  readonly path?: string | undefined;
  /** The key, the name of the column or the token. */
  readonly key?: string | undefined;
  /** The part of the text or of the options that is not valid, or the message of the YAML parser. */
  readonly text?: string | undefined;
  /** The value that a `test` operation expects. */
  readonly expected?: JsonValue | undefined;
}

/**
 * An error of a procedure of this package. A server sends it with its own code, for example `NOT_JSON`.
 *
 * - `message` has no text of the caller, because a trace records it. It names an index, a line or an operation.
 * - `details` has the text of the caller. A copy of the error, and JSON text of it, do not have `details`.
 * - `callerStatus` is the HTTP status: each error is a mistake of the caller. It is 409 for `TEST_FAILED`, and 400 for each other code.
 */
export class JsonError extends Error {
  readonly code: JsonErrorCode;

  readonly callerStatus: number;

  override readonly name = "JsonError";

  readonly #details: JsonErrorDetails;

  constructor(code: JsonErrorCode, message: string, details: JsonErrorDetails = {}) {
    super(message);
    this.code = code;
    this.callerStatus = code === "TEST_FAILED" ? 409 : 400;
    this.#details = details;
  }

  /** The text of the caller that the error is about. */
  get details(): JsonErrorDetails {
    return this.#details;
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

/** This function sets an own data property: a key `__proto__` stays data. */
export function put(target: Record<string, unknown>, key: string, value: unknown): void {
  Object.defineProperty(target, key, { value, writable: true, enumerable: true, configurable: true });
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

/**
 * This function throws `NOT_JSON` when a part of the value is not JSON. The `details` of the error have
 * the JSON Pointer of the part. `label` starts the message: the procedure and the field.
 */
export function assertJson(value: unknown, label: string): asserts value is JsonValue {
  // An entry with `leave` comes after the parts of its object. Only an object that is still open is a cycle.
  const stack: Array<{ value: unknown; tokens: (string | number)[]; leave?: boolean }> = [{ value, tokens: [] }];
  const open = new Set<object>();
  const done = new Set<object>();
  while (stack.length > 0) {
    const { value: current, tokens, leave } = stack.pop()!;
    if (leave === true) {
      open.delete(current as object);
      done.add(current as object);
      continue;
    }
    const problem = notJson(current);
    if (problem !== undefined) {
      throw new JsonError("NOT_JSON", `${label}: a value is ${problem}, which JSON does not have`, { pointer: formatPointer(tokens) });
    }
    if (current === null || typeof current !== "object") continue;
    // One object can be at more than one place. Its parts are JSON already.
    if (done.has(current)) continue;
    if (open.has(current)) throw new JsonError("NOT_JSON", `${label}: a value refers to itself`, { pointer: formatPointer(tokens) });
    open.add(current);
    stack.push({ value: current, tokens, leave: true });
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
