/**
 * json.merge procedure
 *
 * Apply an RFC 7396 JSON merge patch to a JSON value. A member with the value null removes its
 * key. A patch that is not an object replaces the value.
 */

import { mergePatch } from "../../merge.js";
import type { JsonInput } from "../../value.js";
import type { JsonMergeInput, JsonMergeOutput } from "../../types.js";

/**
 * Apply an RFC 7396 JSON merge patch to a JSON value
 */
export async function jsonMerge(input: JsonMergeInput): Promise<JsonMergeOutput> {
  // mergePatch examines the two values
  return { value: mergePatch(input.target as JsonInput, input.patch as JsonInput) };
}
