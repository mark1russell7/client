/** The fields of a JSON Schema of an object, as the fields of a type. */

import { isRecord } from "@mark1russell7/optional/read";
import { VALUE_TYPES, type ValueType } from "../catalog/shapes.js";
import type { FieldDraft } from "./import.js";

/** This function gives the type of a value from its JSON Schema. A schema with many types gives a type for each JSON value. */
export function valueOfSchema(schema: unknown): ValueType {
  if (!isRecord(schema)) return {};
  const { type, format, items } = schema;
  const types = (Array.isArray(type) ? type : [type]).filter((one) => one !== "null");
  const only = types.length === 1 ? VALUE_TYPES.find((one) => one === types[0]) : undefined;
  if (only === undefined) return {};
  return { type: only, ...(only === "string" && typeof format === "string" ? { format } : {}), ...(only === "array" && isRecord(items) ? { items: valueOfSchema(items) } : {}) };
}

/** This function gives a field for each property of a JSON Schema of an object. A schema with no property gives no field. */
export function fieldsOfSchema(schema: unknown): FieldDraft[] {
  if (!isRecord(schema) || !isRecord(schema["properties"])) return [];
  const required = Array.isArray(schema["required"]) ? schema["required"] : [];
  return Object.entries(schema["properties"]).map(([name, property]) => ({ name, value: valueOfSchema(property), required: required.includes(name) }));
}
