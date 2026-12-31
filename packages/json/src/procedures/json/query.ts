/**
 * json.query procedure
 *
 * Find the values at a JSON Pointer or a path in a JSON value. A pointer gives one match or none.
 * A path query can give more matches, in document order. Each match has its JSON Pointer. A query
 * with more work than `maxSteps` is the error `LIMIT`.
 */

import { DEFAULT_QUERY_STEPS } from "../../limits.js";
import { queryPath } from "../../path.js";
import { lookup, parsePointer } from "../../pointer.js";
import { assertJson, formatPointer, JsonError, stepBudget, textSteps, type JsonValue } from "../../value.js";
import type { JsonQueryInput, JsonQueryOutput } from "../../types.js";

/** The steps to write a value as text. The map holds the steps of each array and object, so a value that is in another match counts fast. */
function stepsOf(value: JsonValue, known: Map<object, number>): number {
  if (typeof value === "string") return textSteps(value);
  if (value === null || typeof value !== "object") return 1;
  let steps = known.get(value);
  if (steps === undefined) {
    steps = 1;
    if (Array.isArray(value)) for (const item of value) steps += stepsOf(item, known);
    else for (const key of Object.keys(value)) steps += (key.length >>> 4) + stepsOf(value[key]!, known);
    known.set(value, steps);
  }
  return steps;
}

/**
 * Find the values at a JSON Pointer or a path in a JSON value
 */
export async function jsonQuery(input: JsonQueryInput): Promise<JsonQueryOutput> {
  assertJson(input.value, "json.query: value");
  if ((input.pointer === undefined) === (input.path === undefined)) {
    throw new JsonError("INVALID_POINTER", "json.query: give one of pointer and path");
  }
  if (input.pointer !== undefined) {
    const tokens = parsePointer(input.pointer);
    const found = lookup(input.value, tokens);
    if (!found.found) return { found: false, matches: [] };
    return { found: true, value: found.value, matches: [{ pointer: formatPointer(tokens), value: found.value }] };
  }
  const found = queryPath(input.value, input.path!, { maxSteps: input.maxSteps });
  // A host writes each match as text. A match can hold the other matches, so the text can be much longer than the input
  const spend = stepBudget(input.maxSteps, DEFAULT_QUERY_STEPS, "json.query, the text of the matches");
  const known = new Map<object, number>();
  for (const { value } of found) spend(stepsOf(value, known));
  const matches = found.map((match) => ({ pointer: formatPointer(match.tokens), value: match.value }));
  return matches.length === 0 ? { found: false, matches } : { found: true, value: matches[0]!.value, matches };
}
