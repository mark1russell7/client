/**
 * The JSON form of a value with the help of its schema. `jsonValue()` needs no schema, but it does not
 * know the fields of an instance of a class. A package can give such an instance for an interface, and
 * the fields of the interface can have a codec.
 */

import { resolvedSchema } from "./definitions.js";
import { isInstance, jsonForm, jsonValue } from "./json.js";
import type { ExportsJsonSchema, ExportsManifest } from "./types.js";
import { accepts, itemSchema, known, propertySchema } from "./unions.js";

type Definitions = ExportsManifest["$defs"];

/**
 * This function gives the JSON form of an output of a package, or of a value that the package gives to a
 * function. An instance of a class becomes a record of the properties that its schema names, also of
 * its getters. An instance at a position with no rule stays as it is. A value with no instance costs
 * only the walk of `jsonValue()`.
 */
export function encoded(value: unknown, schema: ExportsJsonSchema, defs: Definitions): unknown {
  const { json, instances } = jsonForm(value);
  return instances ? encode(json, schema, defs) : json;
}

/** The value with a record in place of each instance. The value is a result of `jsonValue()`, so only an instance is not JSON. */
function encode(value: unknown, at: unknown, defs: Definitions): unknown {
  if (value === null || typeof value !== "object") return value;
  const node = resolvedSchema(at, defs);
  if (node === undefined) return value;
  const anyOf = node["anyOf"];
  if (Array.isArray(anyOf)) return encodeUnion(value, anyOf as ExportsJsonSchema[], defs);
  if (Array.isArray(value)) return value.map((item, index) => encode(item, itemSchema(node, index), defs));
  const copy: Record<string, unknown> = {};
  if (!isInstance(value)) {
    for (const [key, item] of Object.entries(value)) copy[key] = encode(item, propertySchema(node, key), defs);
    return copy;
  }
  const properties = node["properties"];
  const additional = node["additionalProperties"];
  const isOpen = additional !== null && typeof additional === "object";
  if ((properties === undefined || properties === null) && !isOpen) return value;
  const names = new Set([...Object.keys((properties ?? {}) as object), ...(isOpen ? Object.keys(value) : [])]);
  for (const name of names) {
    const item = (value as Record<string, unknown>)[name];
    if (item !== undefined) copy[name] = encode(jsonValue(item), propertySchema(node, name), defs);
  }
  return copy;
}

/** The form of the member of a union that knows the most of the properties. The value stays as it is when no member accepts its form. */
function encodeUnion(value: object, anyOf: readonly ExportsJsonSchema[], defs: Definitions): unknown {
  // A value with no instance inside is its own form
  if (!jsonForm(value).instances) return value;
  let found: { readonly form: unknown; readonly count: number } | undefined;
  for (const member of anyOf) {
    const form = encode(value, member, defs);
    if (!accepts(member, form, defs)) continue;
    const count = known(form, member, defs);
    if (found === undefined || count > found.count) found = { form, count };
  }
  return found === undefined ? value : found.form;
}
