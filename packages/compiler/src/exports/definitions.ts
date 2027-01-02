/** The definitions of the schemas of an exports manifest: `{ "$ref": "#/$defs/<name>" }`. */

import * as z from "zod";
import type { ExportsJsonSchema, ExportsManifest } from "./types.js";

/** The start of each reference to a definition. */
const PREFIX = "#/$defs/";

/** This function gives the text of a reference to a definition: the value of its `$ref`. */
export function referenceTo(name: string): string {
  return PREFIX + name;
}

/**
 * This function gives the zod schema of a JSON Schema and the definitions of its manifest. The
 * parameter of `z.fromJSONSchema()` is a union of the drafts with a type for each keyword. A schema of a
 * manifest is JSON of a file, so its keywords have no type, and the cast says only that.
 */
export function zodOf(schema: ExportsJsonSchema, defs: ExportsManifest["$defs"]): z.ZodType {
  return z.fromJSONSchema(withDefinitions(schema, defs) as Parameters<typeof z.fromJSONSchema>[0]);
}

/** The schema with a `$defs` of each definition that it reaches, so the schema stands alone. */
export function withDefinitions(schema: ExportsJsonSchema, defs: ExportsManifest["$defs"]): ExportsJsonSchema {
  const reached = new Map<string, ExportsJsonSchema>();
  const visit = (node: unknown): void => {
    if (Array.isArray(node)) {
      for (const item of node) visit(item);
      return;
    }
    if (node === null || typeof node !== "object") return;
    for (const [key, value] of Object.entries(node)) {
      const name = key === "$ref" ? referredName(value) : undefined;
      if (name !== undefined) {
        const definition = defs[name];
        if (definition === undefined) throw new Error(`The schema refers to the definition ${name}, which the manifest does not have`);
        if (!reached.has(name)) {
          reached.set(name, definition);
          visit(definition);
        }
      } else {
        visit(value);
      }
    }
  };
  visit(schema);
  if (reached.size === 0) return schema;
  return { ...schema, $defs: Object.fromEntries(reached) };
}

/** The name of the definition that a schema refers to, or undefined. */
export function definitionName(node: Record<string, unknown>): string | undefined {
  return referredName(node["$ref"]);
}

/** The name of the definition in the text of a `$ref`, or undefined for another value. */
export function referredName(ref: unknown): string | undefined {
  return typeof ref === "string" && ref.startsWith(PREFIX) ? ref.slice(PREFIX.length) : undefined;
}

/**
 * This function follows the references of a schema. `end` is the schema at the end of the chain, or
 * undefined when a definition is absent. `described` is true when a schema of the chain has a
 * description with text. A cycle of references ends the chain.
 */
export function followReferences(schema: unknown, defs: ExportsManifest["$defs"]): { readonly end: Record<string, unknown> | undefined; readonly described: boolean } {
  const seen = new Set<string>();
  let described = false;
  let node = schema;
  while (node !== null && typeof node === "object" && !Array.isArray(node)) {
    const record = node as Record<string, unknown>;
    const { description } = record;
    if (typeof description === "string" && description.trim() !== "") described = true;
    const name = definitionName(record);
    if (name === undefined || seen.has(name)) return { end: record, described };
    seen.add(name);
    node = defs[name];
  }
  return { end: undefined, described };
}

/** The schema itself, or the definition that it refers to. A cycle of references gives its last schema. */
export function resolvedSchema(schema: unknown, defs: ExportsManifest["$defs"]): Record<string, unknown> | undefined {
  return followReferences(schema, defs).end;
}

/**
 * True when a schema has a node that `found` accepts, also through its definitions. The search
 * does not go into a node that `stop` accepts. `memo` keeps the result for each schema object, so
 * each memo serves one manifest and one test.
 */
export function reachesNode(
  schema: unknown,
  defs: ExportsManifest["$defs"],
  found: (node: Record<string, unknown>) => boolean,
  memo: WeakMap<object, boolean>,
  stop: (node: Record<string, unknown>) => boolean = () => false,
): boolean {
  if (schema === null || typeof schema !== "object") return false;
  const known = memo.get(schema);
  if (known !== undefined) return known;
  const seen = new Set<string>();
  const visit = (node: unknown): boolean => {
    if (node === null || typeof node !== "object") return false;
    if (Array.isArray(node)) return node.some(visit);
    const record = node as Record<string, unknown>;
    if (found(record)) return true;
    if (stop(record)) return false;
    const name = definitionName(record);
    if (name !== undefined) {
      if (seen.has(name)) return false;
      seen.add(name);
      return visit(defs[name]);
    }
    return Object.values(record).some(visit);
  };
  const result = visit(schema);
  memo.set(schema, result);
  return result;
}
