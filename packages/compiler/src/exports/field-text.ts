/**
 * The field text of the procedures of an exports manifest. An MCP tool shows the description of
 * each field to the model: the fields of its input, and the fields of an object output.
 * The generator takes these descriptions from the doc comments of the home: the `@param` text of
 * each parameter, and the doc comment of each property. A home with no such text gives fields
 * with no description. Such a procedure is not ready to be a tool.
 */

import { pathToKey } from "@procedures/client/browser";
import type { ExportProcedure, ExportsManifest } from "./types.js";
import { resolvedSchema } from "./definitions.js";

/** The text of a schema: its own description, or the description of the definition that it refers to. */
function hasText(schema: unknown, defs: ExportsManifest["$defs"]): boolean {
  if (schema === null || typeof schema !== "object") return false;
  const own = (schema as Record<string, unknown>)["description"];
  if (typeof own === "string" && own.trim() !== "") return true;
  const resolved = resolvedSchema(schema, defs);
  const text = resolved?.["description"];
  return typeof text === "string" && text.trim() !== "";
}

/** The names of the properties of an object schema with no text. A schema that is not an object gives none. */
function propertiesWithoutText(schema: unknown, defs: ExportsManifest["$defs"]): string[] {
  const resolved = resolvedSchema(schema, defs);
  if (resolved === undefined || resolved["type"] !== "object") return [];
  const properties = resolved["properties"];
  if (properties === null || typeof properties !== "object") return [];
  return Object.entries(properties as Record<string, unknown>)
    .filter(([, property]) => !hasText(property, defs))
    .map(([name]) => name);
}

/**
 * This function gives the fields of a procedure of a manifest with no description. A property of
 * the input gives `input.<name>`, and a property of an object output gives `output.<name>`. An
 * empty list means that each field has a description. The function looks only at the fields at
 * the top, because a tool shows these fields to the model.
 */
export function fieldsWithoutText(manifest: ExportsManifest, procedure: ExportProcedure): string[] {
  return [
    ...propertiesWithoutText(procedure.input, manifest.$defs).map((name) => `input.${name}`),
    ...propertiesWithoutText(procedure.output, manifest.$defs).map((name) => `output.${name}`),
  ];
}

/**
 * This function gives the keys of the procedures of a manifest with a field that has no
 * description (`fieldsWithoutText()`), in the order of the manifest. A bundle of MCP tools puts
 * these keys in its exclusions. When the home gives the text, the procedure leaves the list.
 */
export function proceduresWithoutText(manifest: ExportsManifest): string[] {
  return manifest.procedures.filter((procedure) => fieldsWithoutText(manifest, procedure).length > 0).map((procedure) => pathToKey(procedure.path));
}
