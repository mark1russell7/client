/**
 * json.query procedure
 *
 * Find the values at a JSON Pointer or a path in a JSON value. A pointer gives one match or none.
 * A path query can give more matches, in document order. Each match has its JSON Pointer.
 */

import { queryPath } from "../../path.js";
import { lookup, parsePointer } from "../../pointer.js";
import { assertJson, formatPointer, JsonError, type JsonValue } from "../../value.js";
import type { JsonQueryInput, JsonQueryOutput } from "../../types.js";

/**
 * Find the values at a JSON Pointer or a path in a JSON value
 */
export async function jsonQuery(input: JsonQueryInput): Promise<JsonQueryOutput> {
  assertJson(input.value, "json.query: value");
  if ((input.pointer === undefined) === (input.path === undefined)) {
    throw new JsonError("INVALID_POINTER", "json.query: give one of pointer and path");
  }
  const match = (tokens: readonly (string | number)[], value: JsonValue): JsonQueryOutput["matches"][number] =>
    input.matchValues === false ? { pointer: formatPointer(tokens) } : { pointer: formatPointer(tokens), value };
  if (input.pointer !== undefined) {
    // The query only reads own keys, so a pointer to a key such as constructor is safe
    const tokens = parsePointer(input.pointer, "pointer", { prototypeKeys: "read" });
    const found = lookup(input.value, tokens);
    if (!found.found) return { found: false, matches: [] };
    return { found: true, value: found.value, matches: [match(tokens, found.value)] };
  }
  const found = queryPath(input.value, input.path!);
  const matches = found.map(({ tokens, value }) => match(tokens, value));
  return found.length === 0 ? { found: false, matches } : { found: true, value: found[0]!.value, matches };
}
