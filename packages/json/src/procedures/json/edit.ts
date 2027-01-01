/**
 * json.edit procedure
 *
 * Set one value in a JSON text and keep the rest of the text as it is. The output is the new text.
 */

import { withJsonValue } from "../../edit.js";
import { JsonError } from "../../value.js";
import type { JsonEditInput, JsonEditOutput } from "../../types.js";

/**
 * Set one value in a JSON text and keep the rest of the text as it is
 */
export async function jsonEdit(input: JsonEditInput): Promise<JsonEditOutput> {
  const [first, ...rest] = input.path;
  if (first === undefined) throw new JsonError("INVALID_EDIT", "json.edit: the path has no key");
  const text = withJsonValue(input.text, [first, ...rest], input.value);
  if (text === undefined) throw new JsonError("INVALID_EDIT", "json.edit: the text is not a JSON object, or the path goes through a value that is not an object");
  return { text };
}
