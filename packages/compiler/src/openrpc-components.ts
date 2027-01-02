/**
 * The definitions of the JSON Schemas of an OpenRPC document.
 *
 * A schema of a manifest holds its own definitions, and its references start at the schema, for
 * example `#/definitions/Tree`. A reference of an OpenRPC document starts at the document. So this
 * module moves each definition to `components.schemas`, and it writes each reference again.
 */

import { PROGRAM_KEYWORD } from "./exports/types.js";

type JsonRecord = Record<string, unknown>;

/** The keywords whose value is data, and not a schema. */
const DATA: ReadonlySet<string> = new Set(["const", "enum", "default", "examples"]);
/** The keywords whose value is a record of schemas by name. */
const NAMED: ReadonlySet<string> = new Set(["properties", "patternProperties", "dependentSchemas", "dependencies"]);
/** The keywords of the definitions: `definitions` up to draft 7, and `$defs` from draft 2019-09. */
const DEFINITIONS = ["definitions", "$defs"] as const;

const isRecord = (value: unknown): value is JsonRecord => value !== null && typeof value === "object" && !Array.isArray(value);

/** The name of a segment of a JSON Pointer in a URI fragment. */
function segmentName(segment: string): string {
  let text = segment;
  try {
    text = decodeURIComponent(segment);
  } catch {
    // A text that is not percent-encoded is the name
  }
  return text.replaceAll("~1", "/").replaceAll("~0", "~");
}

/** The schemas of `components.schemas`, with a name for each. */
export class OpenRpcComponents {
  readonly #schemas = new Map<string, JsonRecord>();

  /** The number of the schemas. */
  get size(): number {
    return this.#schemas.size;
  }

  /** This function gives the schemas by name. */
  toRecord(): Record<string, JsonRecord> {
    return Object.fromEntries(this.#schemas);
  }

  /**
   * This function gives a schema for a place of the document. Its definitions go to the components. A schema that refers
   * to a part of itself also goes there. The result is then a reference to it.
   */
  schemaOf(schema: JsonRecord, name: string): JsonRecord {
    const references = new Map<string, string>();
    for (const keyword of DEFINITIONS) {
      const definitions = schema[keyword];
      if (isRecord(definitions)) for (const key of Object.keys(definitions)) references.set(`${keyword}/${key}`, this.#reserve(`${name}.${key}`));
    }
    let root: string | undefined;
    const target = (ref: string): string => {
      if (ref !== "#" && !ref.startsWith("#/")) return ref;
      const [, keyword = "", key = "", ...rest] = ref.split("/");
      const definition = references.get(`${keyword}/${segmentName(key)}`);
      if (definition !== undefined) return [`#/components/schemas/${definition}`, ...rest].join("/");
      root ??= this.#reserve(name);
      return `#/components/schemas/${root}${ref.slice(1)}`;
    };
    const write = (node: unknown, top = false): unknown => {
      if (Array.isArray(node)) return node.map((item) => write(item));
      if (!isRecord(node)) return node;
      const out: [string, unknown][] = [];
      for (const [key, value] of Object.entries(node)) {
        if (top && (key === "definitions" || key === "$defs") && isRecord(value)) continue;
        if (key === "$ref" && typeof value === "string") out.push([key, target(value)]);
        else if (DATA.has(key)) out.push([key, value]);
        else if (NAMED.has(key) && isRecord(value)) out.push([key, Object.fromEntries(Object.entries(value).map(([each, schemaOfName]) => [each, write(schemaOfName)]))]);
        // The record of a sub-program with definitions is a root of its own
        else if (key === PROGRAM_KEYWORD && isRecord(value) && isRecord(value["$defs"])) out.push([key, this.schemaOf(value, `${name}.program`)]);
        else out.push([key, write(value)]);
      }
      return Object.fromEntries(out);
    };
    for (const keyword of DEFINITIONS) {
      const definitions = schema[keyword];
      // A definition can be a truth value. A schema object with the same meaning fits each tool.
      if (isRecord(definitions)) for (const [key, value] of Object.entries(definitions)) this.#schemas.set(references.get(`${keyword}/${key}`)!, isRecord(value) ? (write(value) as JsonRecord) : value === false ? { not: {} } : {});
    }
    const result = write(schema, true) as JsonRecord;
    if (root === undefined) return result;
    this.#schemas.set(root, result);
    return { $ref: `#/components/schemas/${root}` };
  }

  /** This function keeps a name for a schema: only the characters that OpenRPC permits, and a number for a name in use. */
  #reserve(name: string): string {
    const base = name.replaceAll(/[^A-Za-z0-9._-]/g, "_");
    let free = base;
    for (let index = 2; this.#schemas.has(free); index++) free = `${base}_${index}`;
    this.#schemas.set(free, {});
    return free;
  }
}
