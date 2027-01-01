/**
 * JSON Patch (RFC 6902): apply a list of operations to a JSON value.
 *
 * The operations are `add`, `remove`, `replace`, `move`, `copy` and `test`. The patch applies to
 * a copy of the value, and all operations apply or none: the first failure throws, and the input
 * value does not change. A `path` or a `from` that names `__proto__`, `constructor` or
 * `prototype` is refused (roadmap R6).
 */

import { arrayIndex, lookup, parsePointer } from "./pointer.js";
import { cloneJson, formatPointer, isPlainObject, jsonEqual, JsonError, put, typeName, type JsonErrorDetails, type JsonValue } from "./value.js";

/** One operation of a JSON Patch. */
export interface PatchOperation {
  op: "add" | "remove" | "replace" | "move" | "copy" | "test";
  path: string;
  from?: string | undefined;
  value?: unknown;
}

/** This function throws the error of one operation. The message has no text of the caller: `details` has it. */
type Fail = (message: string, details?: JsonErrorDetails) => never;

/** The names of the operations. An error names only an operation of this list. */
const OPERATIONS: ReadonlySet<unknown> = new Set(["add", "remove", "replace", "move", "copy", "test"]);

/** The parent of a location: the container and the last token. */
function parentOf(document: JsonValue, tokens: readonly string[], fail: Fail): { container: JsonValue[] | Record<string, JsonValue>; token: string } {
  const parentTokens = tokens.slice(0, -1);
  const found = lookup(document, parentTokens);
  if (!found.found) fail("the parent of the location does not exist", { pointer: formatPointer(parentTokens) });
  const container = (found as { value: JsonValue }).value;
  if (container === null || typeof container !== "object") fail(`the parent of the location is ${typeName(container)}, not an object or an array`, { pointer: formatPointer(parentTokens) });
  return { container: container as JsonValue[] | Record<string, JsonValue>, token: tokens[tokens.length - 1]! };
}

function add(document: JsonValue, tokens: readonly string[], value: JsonValue, fail: Fail): JsonValue {
  if (tokens.length === 0) return value;
  const { container, token } = parentOf(document, tokens, fail);
  if (Array.isArray(container)) {
    if (token === "-") {
      container.push(value);
      return document;
    }
    const index = arrayIndex(token);
    if (index === undefined || index > container.length) fail(`the array index is not 0 to ${container.length} or "-"`, { pointer: formatPointer(tokens), key: token });
    container.splice(index!, 0, value);
    return document;
  }
  put(container, token, value);
  return document;
}

function remove(document: JsonValue, tokens: readonly string[], fail: Fail): { document: JsonValue; removed: JsonValue } {
  if (tokens.length === 0) fail("a patch cannot remove the whole value");
  const { container, token } = parentOf(document, tokens, fail);
  if (Array.isArray(container)) {
    const index = arrayIndex(token);
    if (index === undefined || index >= container.length) fail("the array index does not exist", { pointer: formatPointer(tokens), key: token });
    const [removed] = container.splice(index!, 1);
    return { document, removed: removed! };
  }
  if (!Object.prototype.hasOwnProperty.call(container, token)) fail("the location does not exist", { pointer: formatPointer(tokens) });
  const removed = container[token]!;
  delete container[token];
  return { document, removed };
}

function replace(document: JsonValue, tokens: readonly string[], value: JsonValue, fail: Fail): JsonValue {
  if (tokens.length === 0) return value;
  if (!lookup(document, tokens).found) fail("the location does not exist", { pointer: formatPointer(tokens) });
  const { container, token } = parentOf(document, tokens, fail);
  if (Array.isArray(container)) container[arrayIndex(token)!] = value;
  else put(container, token, value);
  return document;
}

/** The value of an operation: present, and JSON. */
function valueOf(operation: PatchOperation, fail: Fail): JsonValue {
  if (!("value" in operation) || operation.value === undefined) fail(`the operation ${operation.op} needs a value`);
  return cloneJson(operation.value as JsonValue);
}

/**
 * This function applies a JSON Patch to a copy of a value and gives the result. A bad operation,
 * a location that does not exist and a failed `test` throw a `JsonError` that names the index of
 * the operation.
 */
export function applyPatch(value: JsonValue, operations: readonly PatchOperation[]): JsonValue {
  let document = cloneJson(value);
  operations.forEach((operation, index) => {
    const refuse = (code: "INVALID_PATCH" | "TEST_FAILED", message: string, details: JsonErrorDetails = {}): never => {
      const op: unknown = isPlainObject(operation) ? operation.op : undefined;
      throw new JsonError(code, `Operation ${index}${OPERATIONS.has(op) ? ` (${String(op)})` : ""}: ${message}`, details);
    };
    const fail: Fail = (message, details) => refuse("INVALID_PATCH", message, details);
    if (!isPlainObject(operation) || typeof operation.path !== "string") fail("an operation is an object with op and path");
    const tokens = parsePointer(operation.path, `path of operation ${index}`);
    const fromTokens = (): string[] => {
      if (typeof operation.from !== "string") fail(`the operation ${operation.op} needs from`);
      return parsePointer(operation.from!, `from of operation ${index}`);
    };
    switch (operation.op) {
      case "add":
        document = add(document, tokens, valueOf(operation, fail), fail);
        break;
      case "remove":
        document = remove(document, tokens, fail).document;
        break;
      case "replace":
        document = replace(document, tokens, valueOf(operation, fail), fail);
        break;
      case "move": {
        const from = fromTokens();
        if (from.length === tokens.length && from.every((token, at) => token === tokens[at])) {
          // The value stays at its place among the keys. RFC 6902: the location of from must exist
          if (!lookup(document, from).found) fail("the location of from does not exist", { pointer: formatPointer(from) });
          break;
        }
        if (from.length < tokens.length && from.every((token, at) => token === tokens[at])) fail("a value cannot move into itself");
        const removed = remove(document, from, fail);
        document = add(removed.document, tokens, removed.removed, fail);
        break;
      }
      case "copy": {
        const from = fromTokens();
        const found = lookup(document, from);
        if (!found.found) fail("the location of from does not exist", { pointer: formatPointer(from) });
        document = add(document, tokens, cloneJson((found as { value: JsonValue }).value), fail);
        break;
      }
      case "test": {
        const expected = valueOf(operation, fail);
        const found = lookup(document, tokens);
        if (!found.found) refuse("TEST_FAILED", "the location does not exist", { pointer: formatPointer(tokens), expected });
        if (!jsonEqual((found as { value: JsonValue }).value, expected)) refuse("TEST_FAILED", "the location has another value", { pointer: formatPointer(tokens), expected });
        break;
      }
      default:
        fail("op is not add, remove, replace, move, copy or test", { text: String((operation as { op: unknown }).op) });
    }
  });
  return document;
}
