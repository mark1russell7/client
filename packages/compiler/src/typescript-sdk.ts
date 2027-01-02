/**
 * A typed TypeScript SDK from a manifest (roadmap R23).
 *
 * The manifest of a host has the JSON Schemas of each procedure. This module writes the source
 * of a TypeScript module from them:
 *
 * - One input type and one output type for each procedure.
 * - The interface `Sdk`, with one method for each procedure at `sdk.<namespace>.<name>`.
 * - The function `createSdk(client)`, whose methods call `client.call(path, input)`. With the option `streams`,
 *   the method of a stream with no end calls `client.stream(path, input)` and gives an `AsyncIterable` of the items.
 * - One named type for each definition of a schema, for example `FilesReadInput_Range`.
 *
 * The converter knows a part of JSON Schema. It knows objects with the `required` list, arrays, tuples,
 * strings, numbers, booleans and `null`. It also knows `enum`, `const`, `anyOf`, `oneOf`, `allOf`,
 * `additionalProperties`, `patternProperties` and a `$ref` to a definition of the same schema. It writes
 * `unknown` for each other schema.
 * The source has no imports, and it type-checks with the strict options of this repository.
 */

import { isRecord, parsePointer } from "@mark1russell7/optional/read";
import { hashOf, MANIFEST_FORMAT, type ProcedureEntry, type ProcedureManifest } from "@procedures/client/browser";

/** The options of `toTypeScriptSdk()`. */
export interface TypeScriptSdkOptions {
  /** The text of the first comment of the module. The default names the manifest and its hash. */
  readonly header?: string | undefined;
  /**
   * True: the method of a stream with no end calls `client.stream(path, input)` and gives an `AsyncIterable` of the items.
   * The default is `false`: the method gives the promise of `client.call()`, and its comment has a warning.
   */
  readonly streams?: boolean | undefined;
}

type Schema = Record<string, unknown>;

/** The name of the type that a `$ref` gives, or `undefined` for a `$ref` that the SDK has no type for. */
type RefNames = (ref: unknown) => string | undefined;

const NO_REFS: RefNames = () => undefined;

const IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

/** The name of a property in a type: an identifier as it is, else a string literal. */
function propertyName(name: string): string {
  return IDENTIFIER.test(name) ? name : JSON.stringify(name);
}

/** The key of a property in an object literal. The key `__proto__` sets the prototype, so it is a computed key. */
function literalKey(name: string): string {
  return name === "__proto__" ? '["__proto__"]' : propertyName(name);
}

/** The text of a comment: no end of the comment, and no line breaks. */
function commentText(text: string): string {
  return text.replace(/\*\//g, "*\\/").replace(/[\r\n\u2028\u2029]+/g, " ").trim();
}

/** The type of a JSON value in `const` or `enum`: a literal type, or `unknown` for an object. */
function literalType(value: unknown): string {
  if (value === null) return "null";
  if (typeof value === "string") return JSON.stringify(value);
  if (typeof value === "boolean") return String(value);
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "unknown";
}

function union(types: readonly string[]): string {
  const unique = [...new Set(types)];
  if (unique.length === 0) return "never";
  if (unique.includes("unknown")) return "unknown";
  return unique.join(" | ");
}

/** The type of a value that has each of the types. The type `unknown` adds nothing. */
function intersection(types: readonly string[]): string {
  const unique = [...new Set(types)].filter((type) => type !== "unknown");
  if (unique.length === 0) return "unknown";
  if (unique.includes("never")) return "never";
  return unique.length === 1 ? unique[0]! : unique.map((type) => (type.includes(" | ") ? `(${type})` : type)).join(" & ");
}

/** True when an object schema has an empty `required` list, or none: then the input can be absent. */
function noRequired(schema: unknown): boolean {
  if (!isRecord(schema)) return false;
  if (schema["type"] !== "object") return false;
  const required = schema["required"];
  return !Array.isArray(required) || required.length === 0;
}

/**
 * This function gives the TypeScript type of a JSON Schema (draft-07). It knows objects, arrays, tuples,
 * strings, numbers, booleans, `null`, `enum`, `const`, `anyOf`, `oneOf`, `allOf`, `additionalProperties` and
 * `patternProperties`. Each other schema gives `unknown`, and also a `$ref`: this function writes no named type.
 * `indent` is the indentation of the lines of an object type.
 */
export function schemaToType(schema: unknown, indent: string = ""): string {
  return typeOf(schema, indent, NO_REFS);
}

/** The type of a schema. `refs` gives the name of the type of each `$ref`. */
function typeOf(schema: unknown, indent: string, refs: RefNames): string {
  if (schema === false) return "never";
  if (!isRecord(schema)) return "unknown";
  if ("$ref" in schema) return refs(schema["$ref"]) ?? "unknown";
  if ("const" in schema) return literalType(schema["const"]);
  const values = schema["enum"];
  if (Array.isArray(values)) return union(values.map(literalType));
  const { anyOf, oneOf, allOf, ...base } = schema;
  const unions = [anyOf, oneOf].filter((variants) => Array.isArray(variants));
  const parts = Array.isArray(allOf) ? allOf : [];
  if (unions.length === 0 && parts.length === 0) return baseType(base, indent, refs);
  // A value must agree with the keywords beside the list, with one variant of each list and with each part of allOf
  return intersection([
    baseType(base, indent, refs),
    ...unions.map((variants) => union(variants.map((variant) => typeOf(variant, indent, refs)))),
    ...parts.map((part) => typeOf(part, indent, refs)),
  ]);
}

/** The type of a schema from its keyword `type`. */
function baseType(schema: Schema, indent: string, refs: RefNames): string {
  const type = schema["type"];
  if (Array.isArray(type)) return union(type.map((name) => baseType({ ...schema, type: name }, indent, refs)));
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
      return arrayType(schema, indent, refs);
    case "object":
      return objectType(schema, indent, refs);
    default:
      return "unknown";
  }
}

/**
 * The type of an array or a tuple. A tuple has a list in `prefixItems` with its rest in `items`, or a list in
 * `items` with its rest in `additionalItems` (draft-07). An item after the first `minItems` items can be absent.
 */
function arrayType(schema: Schema, indent: string, refs: RefNames): string {
  const { prefixItems, items } = schema;
  const list = Array.isArray(prefixItems) ? prefixItems : items;
  if (!Array.isArray(list)) return `Array<${typeOf(items, indent, refs)}>`;
  const rest = list === prefixItems ? items : schema["additionalItems"];
  const least = typeof schema["minItems"] === "number" ? schema["minItems"] : 0;
  const types = list.map((item, index) => {
    const type = typeOf(item, indent, refs);
    return index < least ? type : type.includes(" | ") || type.includes(" & ") ? `(${type})?` : `${type}?`;
  });
  if (rest !== false) types.push(`...Array<${typeOf(rest, indent, refs)}>`);
  return `[${types.join(", ")}]`;
}

const isOpen = (extra: unknown): boolean => extra === true || (isRecord(extra) && Object.keys(extra).length === 0);

function objectType(schema: Schema, indent: string, refs: RefNames): string {
  const properties = isRecord(schema["properties"]) ? Object.entries(schema["properties"]) : [];
  const required = new Set(Array.isArray(schema["required"]) ? schema["required"].filter((name): name is string => typeof name === "string") : []);
  const extra = schema["additionalProperties"];
  const patterns = isRecord(schema["patternProperties"]) ? Object.values(schema["patternProperties"]) : [];
  const inner = `${indent}  `;
  const lines: string[] = [];
  for (const [name, property] of properties) {
    const description = isRecord(property) && typeof property["description"] === "string" ? commentText(property["description"]) : "";
    if (description) lines.push(`${inner}/** ${description} */`);
    const optional = !required.has(name);
    lines.push(`${inner}${propertyName(name)}${optional ? "?" : ""}: ${typeOf(property, inner, refs)}${optional ? " | undefined" : ""};`);
  }
  // A required name with no property: the rules for the other names give its type
  const known = new Set(properties.map(([name]) => name));
  const bare = [...required].filter((name) => !known.has(name));
  const bareType = patterns.length === 0 && isRecord(extra) ? typeOf(extra, inner, refs) : "unknown";
  for (const name of bare) lines.push(`${inner}${propertyName(name)}: ${bareType};`);
  // Absent additionalProperties: an object without properties is open, and an object with properties is closed
  if (isOpen(extra) || (extra === undefined && properties.length === 0)) {
    lines.push(`${inner}[key: string]: unknown;`);
  } else if (isRecord(extra) || patterns.length > 0) {
    // An index signature must agree with each property, so a schema with properties gets unknown
    const agrees = properties.length === 0 && (bare.length === 0 || patterns.length === 0);
    const others = [...patterns, ...(isRecord(extra) ? [extra] : [])];
    lines.push(`${inner}[key: string]: ${agrees ? union(others.map((other) => typeOf(other, inner, refs))) : "unknown"};`);
  }
  if (lines.length === 0) return "Record<string, never>";
  return `{\n${lines.join("\n")}\n${indent}}`;
}

/** The PascalCase name of a path: the letters and digits of each segment. */
function pascalName(path: readonly string[]): string {
  const name = path
    .flatMap((segment) => segment.split(/[^A-Za-z0-9]+/))
    .filter((part) => part.length > 0)
    .map((part) => part[0]!.toUpperCase() + part.slice(1))
    .join("");
  return name === "" || /^[0-9]/.test(name) ? `P${name}` : name;
}

/** One named type of the SDK: its name, and its schema or `undefined` for a type that is `unknown`. */
interface NamedSchema {
  readonly name: string;
  readonly schema: unknown;
  readonly definition?: string;
}

/** The key of a node of a schema from the steps of its JSON Pointer. */
const nodeKey = (steps: readonly string[]): string => JSON.stringify(steps);

/** The key of the node that a `$ref` names in its own schema, or `undefined` for a `$ref` to another document. */
function refKey(ref: unknown): string | undefined {
  if (typeof ref !== "string" || !ref.startsWith("#")) return undefined;
  try {
    const steps = parsePointer(decodeURIComponent(ref.slice(1)));
    return steps === undefined ? undefined : nodeKey(steps);
  } catch {
    // A "%" with no two hexadecimal digits after it
    return undefined;
  }
}

/** The nodes that the type of a schema names with no object, array or tuple between them. */
function directRefs(schema: unknown): string[] {
  if (!isRecord(schema)) return [];
  if ("$ref" in schema) return [refKey(schema["$ref"])].filter((key) => key !== undefined);
  return ["anyOf", "oneOf", "allOf"].flatMap((name) => {
    const variants = schema[name];
    return Array.isArray(variants) ? variants.flatMap(directRefs) : [];
  });
}

/** The names with no clash: a name that two keys have gets the hash of each key as its suffix. */
function uniqueNames(names: ReadonlyMap<string, string>): Map<string, string> {
  const counts = new Map<string, number>();
  for (const name of names.values()) counts.set(name, (counts.get(name) ?? 0) + 1);
  return new Map([...names].map(([key, name]) => [key, counts.get(name) === 1 ? name : `${name}_${hashOf(key).slice(0, 8)}`]));
}

/** The named types of one schema: the schema itself and its definitions. */
class SchemaTypes {
  readonly #root: unknown;
  readonly #name: string;
  readonly #nodes = new Map<string, NamedSchema>();

  constructor(root: unknown, name: string) {
    this.#root = root;
    this.#name = name;
    const found = new Map<string, { readonly definition: string; readonly schema: unknown }>();
    for (const list of ["definitions", "$defs"]) {
      const definitions = isRecord(root) ? root[list] : undefined;
      if (!isRecord(definitions)) continue;
      for (const [definition, schema] of Object.entries(definitions)) found.set(nodeKey([list, definition]), { definition, schema });
    }
    const names = uniqueNames(new Map([...found].map(([key, { definition }]) => [key, `${name}_${pascalName([definition])}`])));
    this.#nodes.set(nodeKey([]), { name, schema: root });
    for (const [key, { definition, schema }] of found) this.#nodes.set(key, { name: names.get(key)!, schema, definition });
  }

  /** The type that the schema names, or the schema itself when it is not a `$ref`. */
  get resolved(): unknown {
    let schema = this.#root;
    // A chain of references with a cycle ends after one step for each node
    for (let step = 0; step <= this.#nodes.size && isRecord(schema) && "$ref" in schema; step++) {
      schema = this.#nodes.get(refKey(schema["$ref"]) ?? "")?.schema;
    }
    return schema;
  }

  /** The type of a schema, with the names of the definitions. */
  typeOf(schema: unknown): string {
    return typeOf(schema, "", (ref) => this.#nodes.get(refKey(ref) ?? "")?.name);
  }

  /** The source of the exported types: the definitions, and then the schema itself with its comment. */
  source(comment: string): string[] {
    const [root, ...definitions] = [...this.#nodes];
    return [...definitions, root!].flatMap(([key, { name, schema, definition }]) => [
      definition === undefined ? `/** ${comment} */` : `/** The definition \`${commentText(definition)}\` of \`${this.#name}\`. */`,
      // TypeScript refuses a type that names itself with no object or array between
      `export type ${name} = ${this.#namesItself(key) ? "unknown" : this.typeOf(schema)};`,
      "",
    ]);
  }

  #namesItself(key: string): boolean {
    const seen = new Set<string>();
    const open = directRefs(this.#nodes.get(key)?.schema);
    for (let next = open.pop(); next !== undefined; next = open.pop()) {
      if (next === key) return true;
      if (seen.has(next)) continue;
      seen.add(next);
      open.push(...directRefs(this.#nodes.get(next)?.schema));
    }
    return false;
  }
}

/** A procedure of the SDK with the names of its types. */
interface SdkProcedure {
  readonly entry: ProcedureEntry;
  readonly input: string;
  readonly output: string;
  readonly inputTypes: SchemaTypes;
  readonly outputTypes: SchemaTypes;
  /** True: the input can be absent (an object schema with an empty `required` list, or a schema of any value). */
  readonly optionalInput: boolean;
  /** True: an absent input becomes `{}`. */
  readonly emptyObject: boolean;
  /** True: the method gives an `AsyncIterable`, because the stream can continue without an end and the option `streams` is on. */
  readonly stream: boolean;
}

/** A node of the tree of the paths: a procedure, the children, or both. */
interface PathNode {
  procedure: SdkProcedure | undefined;
  readonly children: Map<string, PathNode>;
}

/** The type of the result of a method. */
function resultType(procedure: SdkProcedure): string {
  return `${procedure.stream ? "AsyncIterable" : "Promise"}<${procedure.output}>`;
}

function signature(procedure: SdkProcedure): string {
  return `(input${procedure.optionalInput ? "?" : ""}: ${procedure.input}) => ${resultType(procedure)}`;
}

/** The warning at a method that gives the promise of a stream with no end. */
const NO_END = "The stream of this procedure can continue without an end, so the promise can stay pending. Make the SDK with the option `streams` to get its items.";

/** The lines of the doc comment of a method: the description, the warning of a stream, and the tag of a deprecated procedure. */
function methodComment({ entry, stream }: SdkProcedure, indent: string): string[] {
  const { description, deprecated } = entry;
  const summary = description ? commentText(description) : "";
  const warned = entry.unboundedStream === true && !stream;
  // A description often has no full stop, and the warning is a sentence of its own
  const text = !warned ? summary : summary === "" ? NO_END : `${summary.replace(/[.\s]+$/, "")}. ${NO_END}`;
  if (deprecated !== true) return text === "" ? [] : [`${indent}/** ${text} */`];
  if (text === "") return [`${indent}/** @deprecated */`];
  return [`${indent}/**`, `${indent} * ${text}`, `${indent} * @deprecated`, `${indent} */`];
}

/** The members of a node in the interface `Sdk`. */
function interfaceMembers(node: PathNode, indent: string): string[] {
  const lines: string[] = [];
  for (const [segment, child] of node.children) {
    if (child.procedure) lines.push(...methodComment(child.procedure, indent));
    lines.push(`${indent}readonly ${propertyName(segment)}: ${memberType(child, indent)};`);
  }
  return lines;
}

function memberType(node: PathNode, indent: string): string {
  const members = node.children.size > 0 ? `{\n${interfaceMembers(node, `${indent}  `).join("\n")}\n${indent}}` : undefined;
  if (!node.procedure) return members ?? "Record<string, never>";
  const fn = signature(node.procedure);
  return members ? `(${fn}) & ${members}` : fn;
}

/** The value of a node in `createSdk()`. */
function memberValue(node: PathNode, indent: string): string {
  const members =
    node.children.size > 0
      ? `{\n${[...node.children].map(([segment, child]) => `${indent}  ${literalKey(segment)}: ${memberValue(child, `${indent}  `)},`).join("\n")}\n${indent}}`
      : undefined;
  if (!node.procedure) return members ?? "{}";
  const procedure = node.procedure;
  const path = `[${procedure.entry.path.map((segment) => JSON.stringify(segment)).join(", ")}]`;
  const argument = procedure.emptyObject ? "input ?? {}" : "input";
  const fn = `(input${procedure.optionalInput ? "?" : ""}: ${procedure.input}): ${resultType(procedure)} => ${procedure.stream ? "stream" : "call"}(${path}, ${argument})`;
  return members ? `withMembers(${fn}, ${members})` : fn;
}

function hasBoth(node: PathNode): boolean {
  if (node.procedure && node.children.size > 0) return true;
  return [...node.children.values()].some(hasBoth);
}

/**
 * This function writes the source of a typed TypeScript SDK for the procedures of a manifest.
 * The module exports an input type and an output type for each procedure, the interface `Sdk`,
 * the interface `SdkClient` and the function `createSdk()`. Two paths can give one type name, for example
 * `a.b` and `a-b`. Each of them then gets a hash of its own path as its suffix.
 */
export function toTypeScriptSdk(manifest: ProcedureManifest, options: TypeScriptSdkOptions = {}): string {
  const entries = [...manifest.procedures].sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  const names = uniqueNames(new Map(entries.map((entry) => [JSON.stringify(entry.path), pascalName(entry.path)])));
  const procedures = entries.map((entry): SdkProcedure => {
    const name = names.get(JSON.stringify(entry.path))!;
    const [input, output] = [`${name}Input`, `${name}Output`];
    const inputTypes = new SchemaTypes(entry.input, input);
    const outputTypes = new SchemaTypes(entry.output, output);
    const emptyObject = noRequired(inputTypes.resolved);
    const anyInput = inputTypes.typeOf(inputTypes.resolved) === "unknown";
    return { entry, input, output, inputTypes, outputTypes, optionalInput: anyInput || emptyObject, emptyObject, stream: options.streams === true && entry.unboundedStream === true };
  });

  const root: PathNode = { procedure: undefined, children: new Map() };
  for (const procedure of procedures) {
    let node = root;
    for (const segment of procedure.entry.path) {
      let child = node.children.get(segment);
      if (!child) {
        child = { procedure: undefined, children: new Map() };
        node.children.set(segment, child);
      }
      node = child;
    }
    node.procedure = procedure;
  }

  const header =
    options.header ??
    `The typed SDK of ${procedures.length} procedures. @procedures/compiler wrote this file from the manifest ${manifest.hash} (${MANIFEST_FORMAT}). Do not edit it: write it again from the manifest.`;
  const out: string[] = [`/**`, ` * ${commentText(header)}`, ` */`, ""];

  for (const procedure of procedures) {
    const key = commentText(procedure.entry.key);
    out.push(...procedure.inputTypes.source(`The input of \`${key}\`.`));
    out.push(...procedure.outputTypes.source(`${procedure.stream ? "One item of the stream" : "The output"} of \`${key}\`.`));
  }

  const streams = procedures.some(({ stream }) => stream);
  out.push(
    "/** A client that calls a procedure by its path: `ctx.client` of a procedure handler, or an adapter of a `Client`. */",
    "export interface SdkClient {",
    "  call(path: string[], input: unknown): Promise<unknown>;",
    ...(streams ? ["  /** The stream of a procedure that can continue without an end. A client without it cannot start these procedures. */", "  stream?(path: string[], input: unknown): AsyncIterable<unknown>;"] : []),
    "}",
    "",
    "/** The methods of the procedures, at `sdk.<namespace>.<name>`. */",
    `export interface Sdk {`,
    ...interfaceMembers(root, "  "),
    "}",
    "",
  );

  if (hasBoth(root)) {
    out.push(
      "/** This function gives a function with the members of a namespace (a path that is a procedure and a namespace). */",
      "function withMembers<F extends object, M extends object>(fn: F, members: M): F & M {",
      "  for (const [key, value] of Object.entries(members)) Object.defineProperty(fn, key, { value, enumerable: true });",
      "  return fn as F & M;",
      "}",
      "",
    );
  }

  out.push("/** This function gives the SDK: each method calls `client.call(path, input)`. */");
  if (procedures.length === 0) {
    // No method uses the client, and the strict options refuse an unused parameter
    out.push("export function createSdk(_client: SdkClient): Sdk {", "  return {};", "}", "");
  } else {
    out.push(
      "export function createSdk(client: SdkClient): Sdk {",
      // The strict options refuse a helper that no method uses
      ...(procedures.every(({ stream }) => stream) ? [] : ["  const call = <T>(path: string[], input: unknown): Promise<T> => client.call(path, input) as Promise<T>;"]),
      ...(streams
        ? [
            "  const stream = <T>(path: string[], input: unknown): AsyncIterable<T> => {",
            '    if (!client.stream) throw new Error(`The client has no stream(), and ${path.join(".")} is a stream with no end`);',
            "    return client.stream(path, input) as AsyncIterable<T>;",
            "  };",
          ]
        : []),
      `  return ${memberValue(root, "  ")};`,
      "}",
      "",
    );
  }
  return out.join("\n");
}
