/**
 * The closed options objects of an exports manifest. An options object has only optional properties. An open
 * one accepts each object, also an object with no known property. So a wrong name of an option has no effect,
 * and the caller gets no error. The overlay `closedOptions` closes each options object of an input.
 */

import type { ExportProcedure, ExportsJsonSchema } from "./types.js";
import { CONSTRUCT_KEYWORD } from "./types.js";
import { HANDLE_KEYWORD } from "@procedures/client/browser";

const DEFINITION = "#/$defs/";

/** The keywords whose value is data and not a schema. */
const DATA_KEYWORDS: ReadonlySet<string> = new Set(["const", "enum", "default", "examples", "required", "description"]);

/** True for an options object that is open: each of its properties is optional, and it takes other properties. */
function isOpenOptions(schema: ExportsJsonSchema): boolean {
  const properties = schema["properties"];
  if (schema["type"] !== "object" || typeof properties !== "object" || properties === null || Object.keys(properties).length === 0) return false;
  return !("required" in schema) && !("additionalProperties" in schema) && !(HANDLE_KEYWORD in schema) && !(CONSTRUCT_KEYWORD in schema);
}

/** The keywords whose value is a map of schemas. A name in the map is not a keyword, for example a property `default`. */
const MAP_KEYWORDS: ReadonlySet<string> = new Set(["properties", "patternProperties", "$defs", "dependentSchemas"]);

/** This function closes each schema of a map, and keeps the names. */
function closedMap(map: object): object {
  return Object.fromEntries(Object.entries(map).map(([name, schema]) => [name, closed(schema)]));
}

/** This function gives a copy of a schema in which each open options object is closed. */
function closed(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(closed);
  if (typeof value !== "object" || value === null) return value;
  const copy = Object.fromEntries(Object.entries(value).map(([key, item]) => [key, DATA_KEYWORDS.has(key) ? item : MAP_KEYWORDS.has(key) ? closedMap(item as object) : closed(item)]));
  return isOpenOptions(copy) ? { ...copy, additionalProperties: false } : copy;
}

/** This function adds the names of the definitions that a value reaches to `into`. */
function reach(value: unknown, defs: ReadonlyMap<string, ExportsJsonSchema>, into: Set<string>): void {
  if (typeof value !== "object" || value === null) return;
  const ref = (value as { readonly $ref?: unknown }).$ref;
  if (typeof ref === "string" && ref.startsWith(DEFINITION)) {
    const name = ref.slice(DEFINITION.length);
    if (!into.has(name)) {
      into.add(name);
      reach(defs.get(name), defs, into);
    }
  }
  for (const item of Object.values(value)) reach(item, defs, into);
}

/**
 * This function closes the options objects of the inputs. A definition that an output reaches stays open: a
 * function can give an object with more properties than its type names.
 *
 * @param defs - The definitions of the manifest. The function replaces the definitions that it closes.
 * @param procedures - The procedures of the manifest. The result has the procedures with closed inputs.
 */
export function closeOptions(defs: Map<string, ExportsJsonSchema>, procedures: readonly ExportProcedure[]): ExportProcedure[] {
  const given = new Set<string>();
  for (const procedure of procedures) reach(procedure.output, defs, given);
  for (const [name, schema] of defs) if (!given.has(name)) defs.set(name, closed(schema) as ExportsJsonSchema);
  return procedures.map((procedure) => ({ ...procedure, input: closed(procedure.input) as ExportsJsonSchema }));
}
