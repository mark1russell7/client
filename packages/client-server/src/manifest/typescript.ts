/**
 * TypeScript Declaration Generator
 *
 * This module writes the text of a .d.ts file from procedure definitions, for the type check of a client.
 */

import type { ProcedureInfo } from "../types.js";
import { manifestTime, type ManifestOptions } from "./json.js";

/**
 * This function gives the text of a TypeScript declaration file for the procedures.
 */
export function generateTypeScript(procedures: ProcedureInfo[], options: ManifestOptions = {}): string {
  const lines: string[] = [
    "/**",
    " * Auto-generated procedure type declarations",
    ` * Generated at: ${manifestTime(options)}`,
    " */",
    "",
  ];

  // Group procedures by namespace (first path segment)
  const namespaces = new Map<string, ProcedureInfo[]>();

  for (const proc of procedures) {
    const namespace = proc.path[0] ?? "root";
    const existing = namespaces.get(namespace) ?? [];
    existing.push(proc);
    namespaces.set(namespace, existing);
  }

  // Generate interface for each namespace
  for (const [namespace, procs] of namespaces) {
    lines.push(`export interface ${pascalCase(namespace)}Procedures {`);

    for (const proc of procs) {
      const path = proc.path.slice(1);
      const methodName = path.join("_") || namespace;

      if (proc.description) {
        lines.push(`  /** ${proc.description} */`);
      }

      // The types come from the JSON Schemas; a procedure without one has `unknown`
      lines.push(`  ${camelCase(methodName)}: {`);
      lines.push(`    path: ${JSON.stringify(proc.path)};`);
      lines.push(`    input: ${jsonSchemaToTs(proc.inputSchema, "    ")};`);
      lines.push(`    output: ${jsonSchemaToTs(proc.outputSchema, "    ")};`);
      lines.push(`  };`);
    }

    lines.push(`}`);
    lines.push("");
  }

  // Generate combined type
  lines.push("export interface RemoteProcedures {");
  for (const namespace of namespaces.keys()) {
    lines.push(`  ${camelCase(namespace)}: ${pascalCase(namespace)}Procedures;`);
  }
  lines.push("}");
  lines.push("");

  return lines.join("\n");
}

/** A JSON Schema: a node, `true` (each value) or `false` (no value). */
type JsonSchema = JsonNode | boolean;

/** A JSON Schema node, as the manifest stores it: the forms of draft 7 and of draft 2020-12. */
interface JsonNode {
  $ref?: string;
  type?: string | string[];
  enum?: unknown[];
  const?: unknown;
  not?: JsonSchema;
  items?: JsonSchema | JsonSchema[];
  prefixItems?: JsonSchema[];
  additionalItems?: JsonSchema;
  minItems?: number;
  properties?: Record<string, JsonSchema>;
  patternProperties?: Record<string, JsonSchema>;
  required?: string[];
  additionalProperties?: JsonSchema;
  anyOf?: JsonSchema[];
  oneOf?: JsonSchema[];
  allOf?: JsonSchema[];
}

/** The schema that the references point into, and the references that are open. */
interface Scope {
  readonly root: unknown;
  readonly open: readonly string[];
}

/** A property name as TypeScript writes it: quoted when it is not an identifier. */
function propertyName(name: string): string {
  return /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(name) ? name : JSON.stringify(name);
}

/** This function joins types with `|` or `&`, and keeps one of two equal members. */
function joined(types: readonly string[], sign: " | " | " & "): string {
  return [...new Set(types)].join(sign);
}

/** This function puts a type in parentheses, so a sign after or before it reads the full type. */
function grouped(type: string): string {
  return /[|&]/.test(type) ? `(${type})` : type;
}

/** This function gives the node of a reference into its own document, or undefined for another reference. */
function nodeOf(root: unknown, ref: string): unknown {
  if (ref !== "#" && !ref.startsWith("#/")) return undefined;
  let node: unknown = root;
  for (const part of ref.split("/").slice(1)) {
    let name: string;
    try {
      name = decodeURIComponent(part).replaceAll("~1", "/").replaceAll("~0", "~");
    } catch {
      return undefined;
    }
    if (node === null || typeof node !== "object" || !Object.hasOwn(node, name)) return undefined;
    node = (node as Record<string, unknown>)[name];
  }
  return node;
}

/**
 * This function gives the TypeScript type of a JSON Schema: objects, arrays, tuples, records, enums, constants, unions, intersections
 * and the references into the same schema. Each value that the schema accepts has the type. Thus a form that the function
 * cannot read is `unknown`, and a reference to an open schema is `unknown` too.
 */
export function jsonSchemaToTs(schema: unknown, indent = ""): string {
  return typeOf(schema, indent, { root: schema, open: [] });
}

function typeOf(schema: unknown, indent: string, scope: Scope): string {
  if (schema === false) return "never";
  if (!schema || typeof schema !== "object") return "unknown";
  const node = schema as JsonNode;
  if (node.not === true || (node.not !== undefined && typeof node.not === "object" && Object.keys(node.not).length === 0)) return "never";

  // Each part is a rule that a value must obey, so the type is the intersection of the parts
  const parts: string[] = [];
  if (typeof node.$ref === "string") {
    const open = scope.open.includes(node.$ref);
    parts.push(open ? "unknown" : typeOf(nodeOf(scope.root, node.$ref), indent, { root: scope.root, open: [...scope.open, node.$ref] }));
  }
  for (const union of [node.anyOf, node.oneOf]) if (union?.length) parts.push(unionOf(union.map((member) => typeOf(member, indent, scope))));
  for (const member of node.allOf ?? []) parts.push(typeOf(member, indent, scope));
  if (Array.isArray(node.enum)) parts.push(unionOf(node.enum.map((value) => JSON.stringify(value))));
  else if (node.const !== undefined) parts.push(JSON.stringify(node.const));
  // An object or an array with a more exact part, for example the members of a union, adds nothing when it has no rule of its own
  else if (parts.length === 0 || node.properties !== undefined || node.items !== undefined) {
    const types = Array.isArray(node.type) ? node.type : node.type ? [node.type] : [];
    if (types.length > 0) parts.push(unionOf(types.map((type) => plainTypeOf(type, node, indent, scope))));
  }

  const known = [...new Set(parts)].filter((part) => part !== "unknown");
  if (known.length <= 1) return known[0] ?? "unknown";
  return joined(known.map(grouped), " & ");
}

/** This function gives the union of types. An `unknown` member takes the others, and no member is `never`. */
function unionOf(types: readonly string[]): string {
  if (types.includes("unknown")) return "unknown";
  return joined(types.filter((type) => type !== "never"), " | ") || "never";
}

/** This function gives the type of a node for one name of its `type`. */
function plainTypeOf(type: string, node: JsonNode, indent: string, scope: Scope): string {
  switch (type) {
    case "string":
      return "string";
    case "number":
    case "integer":
      return "number";
    case "boolean":
      return "boolean";
    case "null":
      return "null";
    case "array":
      return arrayOf(node, indent, scope);
    case "object":
      return objectOf(node, indent, scope);
    default:
      return "unknown";
  }
}

function arrayOf(node: JsonNode, indent: string, scope: Scope): string {
  // Draft 7 has the first elements in `items` and the rest in `additionalItems`. Draft 2020-12 has `prefixItems` and `items`.
  const [first, rest] = node.prefixItems !== undefined ? [node.prefixItems, node.items as JsonSchema | undefined] : Array.isArray(node.items) ? [node.items, node.additionalItems] : [[], node.items];
  if (first.length === 0) return `Array<${typeOf(rest, indent, scope)}>`;
  // An array with fewer elements than the list passes the schema, when `minItems` permits it
  const least = node.minItems ?? 0;
  const elements = first.map((part, index) => (index < least ? typeOf(part, indent, scope) : `${grouped(typeOf(part, indent, scope))}?`));
  const more = typeOf(rest, indent, scope);
  return `[${[...elements, ...(more === "never" ? [] : [`...Array<${more}>`])].join(", ")}]`;
}

function objectOf(node: JsonNode, indent: string, scope: Scope): string {
  const properties = Object.entries(node.properties ?? {});
  const extra = node.additionalProperties;
  const inner = `${indent}  `;
  // The types of the members with no name in the schema
  const patterns = Object.values(node.patternProperties ?? {}).map((value) => typeOf(value, inner, scope));
  const others = unionOf([...(extra === undefined ? ["unknown"] : [typeOf(extra, inner, scope)]), ...patterns]);
  if (properties.length === 0) return `Record<string, ${others}>`;

  const required = new Set(node.required ?? []);
  const members = properties.map(([name, value]) => ({ name, optional: !required.has(name), type: typeOf(value, inner, scope) }));
  const lines = members.map(({ name, optional, type }) => `${inner}${propertyName(name)}${optional ? "?" : ""}: ${type};`);
  // The type of an index signature holds each named member too, as TypeScript requires
  if (extra !== undefined && others !== "never") {
    const all = [others, ...members.map(({ type }) => type), ...(members.some(({ optional }) => optional) ? ["undefined"] : [])];
    lines.push(`${inner}[key: string]: ${unionOf(all)};`);
  }
  return `{\n${lines.join("\n")}\n${indent}}`;
}

/**
 * Convert string to PascalCase
 */
function pascalCase(str: string): string {
  return str
    .split(/[-_\s]+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join("");
}

/**
 * Convert string to camelCase
 */
function camelCase(str: string): string {
  const pascal = pascalCase(str);
  return pascal.charAt(0).toLowerCase() + pascal.slice(1);
}
