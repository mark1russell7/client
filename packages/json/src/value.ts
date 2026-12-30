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
  | "INVALID_CSV"
  /** The work or the depth of a call is more than its limit, for example `maxSteps`. */
  | "LIMIT";

/**
 * The most levels of arrays and objects that a function of this package reads. A deeper value gives
 * the error `LIMIT`, and not an overflow of the stack.
 */
export const DEFAULT_MAX_DEPTH = 1000;

/** An error of a procedure of this package. A server sends it with its own code, for example `NOT_JSON`. */
export class JsonError extends Error {
  readonly code: JsonErrorCode;

  /**
   * Each problem of a schema that is not valid, for a program in the same process. A text can have
   * names of the schema, so the message does not have it: a message goes into the telemetry.
   */
  readonly problems?: readonly JsonProblem[];

  override readonly name = "JsonError";

  constructor(
    code: JsonErrorCode,
    message: string,
    problems?: readonly JsonProblem[],
  ) {
    super(message);
    this.code = code;
    if (problems !== undefined) this.problems = problems;
  }
}

/** One problem of a schema that is not valid. */
export interface JsonProblem {
  /** The address of the schema document: a key of `schemas`, or an empty text for the schema of the call. */
  readonly document: string;
  /** The JSON Pointer of the problem in the document. */
  readonly pointer: string;
  readonly problem: string;
}

/** The limit of a call: the given count, or the default. A count that is not a whole number of 1 or more, or `Infinity`, throws a `RangeError`. */
export function limitOf(given: number | undefined, byDefault: number, label: string): number {
  const limit = given ?? byDefault;
  if (limit !== Infinity && (!Number.isSafeInteger(limit) || limit < 1)) throw new RangeError(`${label} is ${String(limit)}, not a whole number of 1 or more`);
  return limit;
}

/** This function takes the steps of a piece of work from the budget of a call. It throws `LIMIT` when the budget has no more steps. */
export type Spend = (steps: number) => void;

/** This function makes the budget of one call: `maxSteps`, or the default. `label` starts the message of the error. */
export function stepBudget(maxSteps: number | undefined, byDefault: number, label: string): Spend {
  const limit = limitOf(maxSteps, byDefault, `${label}: maxSteps`);
  let used = 0;
  return (steps) => {
    used += steps;
    if (used > limit) throw new JsonError("LIMIT", `${label}: the call needs more than ${limit} steps, its limit maxSteps`);
  };
}

/** The steps to write a text again: 1, and 1 more for 16 characters. */
export const textSteps = (text: string): number => 1 + (text.length >>> 4);

/** The error of a value with too many levels. */
export function tooDeep(label: string, maxDepth: number = DEFAULT_MAX_DEPTH): JsonError {
  return new JsonError("LIMIT", `${label}: the value has more than ${maxDepth} levels of arrays and objects`);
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

/** The place of a part of a value: its last token, and the place of the array or the object that holds it. */
export interface Trail {
  readonly up: Trail | undefined;
  readonly token: string | number;
}

/** The JSON Pointer of a place. */
export function pointerOf(trail: Trail | undefined): string {
  return formatPointer(tokensOf(trail));
}

/** The tokens of a place, from the root. */
export function tokensOf(trail: Trail | undefined): (string | number)[] {
  const tokens: (string | number)[] = [];
  for (let at = trail; at !== undefined; at = at.up) tokens.push(at.token);
  return tokens.reverse();
}

/**
 * This function throws `NOT_JSON` when a part of the value is not JSON. The message has the JSON
 * Pointer of the part. `label` starts the message: the procedure and the field. A value with more
 * than `maxDepth` levels of arrays and objects throws `LIMIT`.
 */
export function assertJson(value: unknown, label: string, maxDepth: number = DEFAULT_MAX_DEPTH): asserts value is JsonValue {
  const stack: Array<{ value: unknown; trail: Trail | undefined; depth: number }> = [{ value, trail: undefined, depth: 1 }];
  const seen = new Set<object>();
  while (stack.length > 0) {
    const { value: current, trail, depth } = stack.pop()!;
    const problem = notJson(current);
    if (problem !== undefined) {
      throw new JsonError("NOT_JSON", `${label}: the value at "${pointerOf(trail)}" is ${problem}, which JSON does not have`);
    }
    if (current === null || typeof current !== "object") continue;
    if (seen.has(current)) throw new JsonError("NOT_JSON", `${label}: the value at "${pointerOf(trail)}" refers to itself`);
    if (depth > maxDepth) throw tooDeep(label, maxDepth);
    seen.add(current);
    if (Array.isArray(current)) {
      for (let index = current.length - 1; index >= 0; index--) stack.push({ value: current[index], trail: { up: trail, token: index }, depth: depth + 1 });
    } else {
      for (const key of Object.keys(current)) stack.push({ value: (current as Record<string, unknown>)[key], trail: { up: trail, token: key }, depth: depth + 1 });
    }
  }
}

/** This function throws `LIMIT` when a JSON value has more than `maxDepth` levels. The value has no cycle. */
export function assertDepth(value: JsonValue, label: string, maxDepth: number = DEFAULT_MAX_DEPTH, depth = 1): void {
  if (value === null || typeof value !== "object") return;
  if (depth > maxDepth) throw tooDeep(label, maxDepth);
  if (Array.isArray(value)) for (const item of value) assertDepth(item, label, maxDepth, depth + 1);
  else for (const key of Object.keys(value)) assertDepth(value[key]!, label, maxDepth, depth + 1);
}

/** The copy of a value at a level. Each value takes its steps from the budget, if there is one. A level after `maxDepth` throws `LIMIT`. */
export function copyAt(value: JsonValue, depth: number, spend: Spend | undefined, maxDepth: number = DEFAULT_MAX_DEPTH): JsonValue {
  spend?.(typeof value === "string" ? textSteps(value) : 1);
  if (value === null || typeof value !== "object") return value;
  if (depth > maxDepth) throw tooDeep("The copy of a JSON value", maxDepth);
  if (Array.isArray(value)) return value.map((item) => copyAt(item, depth + 1, spend, maxDepth));
  const copy: Record<string, JsonValue> = {};
  for (const key of Object.keys(value)) {
    spend?.(key.length >>> 4);
    put(copy, key, copyAt(value[key]!, depth + 1, spend, maxDepth));
  }
  return copy;
}

/**
 * A deep copy of a JSON value. Each object of the copy has own data properties only. A value with
 * more than 1000 levels throws `LIMIT`.
 */
export function cloneJson<T extends JsonValue>(value: T): T {
  return copyAt(value, 1, undefined) as T;
}

/** True when two values at a level are equal. Each pair takes its steps from the budget, if there is one. */
export function equalAt(a: JsonValue, b: JsonValue, depth: number, spend: Spend | undefined): boolean {
  spend?.(1);
  if (a === b) return true;
  if (a === null || b === null || typeof a !== "object" || typeof b !== "object") return false;
  if (depth > DEFAULT_MAX_DEPTH) throw tooDeep("The comparison of two JSON values");
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((item, index) => equalAt(item, b[index]!, depth + 1, spend));
  }
  const keysA = Object.keys(a);
  const countB = Object.keys(b).length;
  spend?.((keysA.length + countB) >>> 4);
  if (keysA.length !== countB) return false;
  return keysA.every((key) => hasOwn(b, key) && equalAt(a[key]!, b[key]!, depth + 1, spend));
}

/**
 * True when two JSON values are equal: the same type and value, arrays with equal items in the
 * same order, and objects with the same keys and equal values in any order. The number 0 and -0
 * are equal, as in JSON. Two values that are equal for more than 1000 levels throw `LIMIT`.
 */
export function jsonEqual(a: JsonValue, b: JsonValue): boolean {
  return equalAt(a, b, 1, undefined);
}

/** The JSON type of a value, for a message. */
export function typeName(value: JsonValue | undefined): string {
  if (value === undefined) return "nothing";
  if (value === null) return "null";
  if (Array.isArray(value)) return "an array";
  return typeof value === "object" ? "an object" : `a ${typeof value}`;
}
