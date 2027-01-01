/**
 * json.patch procedure
 *
 * Apply an RFC 6902 JSON Patch to a JSON value. All operations apply or none. A failed `test`
 * operation is an error with the code `TEST_FAILED`.
 */

import { applyPatch } from "../../patch.js";
import type { JsonInput } from "../../value.js";
import type { JsonPatchInput, JsonPatchOutput } from "../../types.js";

/**
 * Apply an RFC 6902 JSON Patch to a JSON value
 */
export async function jsonPatch(input: JsonPatchInput): Promise<JsonPatchOutput> {
  // applyPatch examines the value and the value of each operation
  return { value: applyPatch(input.value as JsonInput, input.patch) };
}
