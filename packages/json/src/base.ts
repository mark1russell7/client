/**
 * The base of each function of this package: the type of a JSON value, the error, and the checks of an object.
 * This file imports only the home of the typed reads, so an entry that needs only these parts stays small.
 */

import { isPlainObject as isPlainRecord } from "@mark1russell7/optional/read";

/** A JSON value. */
export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };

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

/** The keys that reach a prototype. A pointer, a path or a patch of this package refuses them. */
export const PROTOTYPE_KEYS: ReadonlySet<string> = new Set(["__proto__", "constructor", "prototype"]);

/**
 * This function gives true for an object whose prototype is `Object.prototype` or null. An array, a class instance and null give false.
 * It is the function of `@mark1russell7/optional/read`. The type of the home is read-only, and the callers of this package write to the object.
 */
export const isPlainObject: (value: unknown) => value is Record<string, unknown> = isPlainRecord;

/** True when the object has an own property with this key. */
export function hasOwn(target: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(target, key);
}

/** This function sets an own data property: a key `__proto__` stays data. */
export function put(target: Record<string, unknown>, key: string, value: unknown): void {
  Object.defineProperty(target, key, { value, writable: true, enumerable: true, configurable: true });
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
