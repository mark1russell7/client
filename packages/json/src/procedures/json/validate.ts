/**
 * json.validate procedure
 *
 * Examine a JSON value against a JSON Schema of draft 2020-12. `unchecked` lists the words of the
 * schema that are not keywords. A schema that is not valid is the error `INVALID_SCHEMA`.
 */

import { validateJson } from "../../schema.js";
import { assertJson } from "../../value.js";
import type { JsonValidateInput, JsonValidateOutput } from "../../types.js";

/**
 * Examine a JSON value against a JSON Schema
 */
export async function jsonValidate(input: JsonValidateInput): Promise<JsonValidateOutput> {
  // The check has its own limit of depth, and gives it as a verdict
  assertJson(input.value, "json.validate: value", Infinity);
  assertJson(input.schema, "json.validate: schema", Infinity);
  for (const [address, schema] of Object.entries(input.schemas ?? {})) assertJson(schema, `json.validate: the schema ${JSON.stringify(address)}`, Infinity);
  const result = validateJson(input.value, input.schema, { schemas: input.schemas, maxSteps: input.maxSteps });
  return { ...result, errors: [...result.errors], unchecked: [...result.unchecked] };
}
