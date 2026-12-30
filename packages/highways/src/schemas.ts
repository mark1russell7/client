/**
 * The JSON Schemas of the hand-written procedures. They refer to the definitions of the manifest, so a graph has one
 * schema in each procedure, and a change of the types of the library comes with the next manifest.
 */

import { InvocationError, lazySchema } from "@procedures/client";
import { exportInputSchema, type ExportProcedure } from "@procedures/compiler";
import * as z from "zod";
import { manifest } from "./manifest.js";

type JsonSchema = ExportProcedure["input"];

/** This function gives the reference to a definition of the manifest. */
export const ref = (name: string): JsonSchema => ({ $ref: `#/$defs/${name}` });

/** This function gives the schema of an object. Each property that is not in `optional` is necessary. */
export const object = (properties: Readonly<Record<string, JsonSchema>>, optional: readonly string[] = []): JsonSchema => ({
  type: "object",
  properties,
  required: Object.keys(properties).filter((name) => !optional.includes(name)),
  additionalProperties: false,
});

/** This function gives the schema of a definition of the manifest with more properties. A caller can leave out each of them. */
export function extended(name: string, more: Readonly<Record<string, JsonSchema>>): JsonSchema {
  const base = manifest.$defs[name] as JsonSchema;
  return { ...base, properties: { ...(base["properties"] as object), ...more } };
}

/** This function gives the schema of a list. */
export const list = (items: JsonSchema, description: string): JsonSchema => ({ type: "array", items, description });

/** This function gives the schema of a procedure with the type `T` from its JSON Schema. The first use builds it. */
export function schemaOf<T>(input: JsonSchema): z.ZodType<T> {
  return lazySchema(() => z.fromJSONSchema(exportInputSchema(manifest, { name: "", path: [], params: [], input, output: {} }) as never) as unknown as z.ZodType<T>);
}

/** This function gives the error of an input field that the schema cannot check. Its text has the form of the errors of the client: the field, then the reason. The reason names no text of a graph or of an option, because the span of the client has the text of the error. */
export function refusal(procedure: string, field: string, reason: string): InvocationError {
  return new InvocationError("VALIDATION_ERROR", `Input validation failed for highways.${procedure}: ${field}: ${reason}`, ["highways", procedure]);
}
