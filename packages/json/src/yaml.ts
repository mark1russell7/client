/**
 * YAML to JSON and back, with the `yaml` package (YAML 1.2, the core schema).
 *
 * - The parse gives only JSON values. A value that JSON does not have (`.inf`, `.nan`) is an
 *   error. The explicit YAML 1.1 tags (`!!binary`, `!!timestamp`, `!!set`) give their text.
 * - A key of a map that is a number, a boolean or null becomes its text. A key that is a map or a
 *   list is an error.
 * - The parse refuses two keys of a map that give the same name.
 * - The copies that aliases make have a limit of work: `maxSteps`. A small text whose aliases name
 *   other aliases can ask for more memory than a process has. A text over the limit throws `LIMIT`.
 *   A text or a value with more than 500 levels throws `LIMIT` too, and not an overflow of the stack.
 * - Each object of the result has own data properties only, so a key `__proto__` stays data.
 * - The text of a value is YAML 1.2 that a YAML 1.1 reader reads as the same value.
 */

import { Document, isAlias, isMap, isScalar, isSeq, LineCounter, parseAllDocuments, parseDocument, Scalar, Schema, visit, type Alias, type YAMLError, type YAMLMap } from "yaml";
import { DEFAULT_YAML_STEPS, MAX_YAML_DEPTH } from "./limits.js";
import { assertDepth, copyAt, hasOwn, JsonError, pointerOf, put, stepBudget, tooDeep, type JsonValue, type Spend, type Trail } from "./value.js";

/** The options of the parse. */
export interface YamlParseOptions {
  /** True: the text can have more than one document, and the result is the list of documents. */
  readonly all?: boolean | undefined;
  /**
   * The most steps of the copies that aliases make. The default is `DEFAULT_YAML_STEPS`. A value that
   * an alias copies is 1 step, and 16 characters of a text are 1 step more. `Infinity` removes the
   * limit.
   */
  readonly maxSteps?: number | undefined;
}

/** The options of the text. */
export interface YamlStringifyOptions {
  /** The spaces of one level of indentation: 1 to 8. The default is 2. */
  readonly indent?: number | undefined;
  /** The longest line before a fold. 0: no fold. The default is 80. */
  readonly lineWidth?: number | undefined;
  /** True: the keys of each map in alphabetical order. The default keeps the order of the value. */
  readonly sortKeys?: boolean | undefined;
}

// The log level "error" keeps the error of a second document, and prints nothing. Two options of the
// library take quadratic time, so this module does their work: `uniqueKeys` compares each key of a
// map with each other key, and `prettyErrors` reads the whole line again for each error.
const PARSE_OPTIONS = { version: "1.2", schema: "core", resolveKnownTags: false, uniqueKeys: false, logLevel: "error", prettyErrors: false } as const;

/** The byte order mark. */
const BOM = String.fromCharCode(0xfeff);

/** The value of an anchor. It has no value until the parse read the whole node of the anchor. */
interface Anchor {
  value?: JsonValue;
}

/** The parts that the conversion of one document needs. */
interface Reader {
  readonly label: string;
  readonly lines: LineCounter;
  readonly spend: Spend;
  /** The last anchor with each name, in the order of the text. */
  readonly anchors: Map<string, Anchor>;
}

/** A node of the library, or null for a node that is not there. */
type YamlNode = { readonly range?: readonly number[] | null | undefined; readonly anchor?: string | undefined };

/**
 * The error of a place in the text. The message has the line and the column, and not the text of the
 * caller, because an error message goes into the span of the call.
 */
function invalid(reader: Reader, position: number | undefined, message: string): JsonError {
  if (position === undefined || position < 0) return new JsonError("INVALID_YAML", `${reader.label}: ${message}`);
  const { line, col } = reader.lines.linePos(position);
  return new JsonError("INVALID_YAML", `${reader.label}: ${message} at line ${line}, column ${col}`);
}

/** The value that an alias names: the last anchor with the name before the alias. */
function anchorOf(reader: Reader, node: Alias): JsonValue {
  const anchor = reader.anchors.get(node.source);
  if (anchor === undefined) throw invalid(reader, node.range?.[0], "The alias names an anchor that is not before it");
  if (anchor.value === undefined) throw invalid(reader, node.range?.[0], "The alias is in the node of its own anchor");
  return anchor.value;
}

/** The name of a key in the JSON object: the text of a scalar. */
function nameOf(reader: Reader, key: unknown, trail: Trail | undefined): string {
  let value: unknown = null;
  if (isAlias(key)) value = anchorOf(reader, key);
  // As a key, .inf and .nan are only a text: they need no number of JSON
  else if (isScalar(key)) value = typeof key.value === "number" && !Number.isFinite(key.value) ? key.value : toJson(reader, key, trail, 1);
  else if (key !== null) value = key;
  if (value !== null && typeof value === "object") {
    throw invalid(reader, (key as YamlNode).range?.[0], `a key at "${pointerOf(trail)}" is a map or a list, which JSON does not have`);
  }
  return String(value);
}

/** The JSON object of a map. */
function objectOf(reader: Reader, map: YAMLMap, trail: Trail | undefined, depth: number): JsonValue {
  const out: Record<string, JsonValue> = {};
  for (const { key, value } of map.items) {
    const name = nameOf(reader, key, trail);
    if (hasOwn(out, name)) throw invalid(reader, (key as YamlNode | null)?.range?.[0], "Map keys must be unique");
    put(out, name, toJson(reader, value, { up: trail, token: name }, depth + 1));
  }
  return out;
}

/** The JSON value of a node of the parse, at a level. */
function toJson(reader: Reader, node: unknown, trail: Trail | undefined, depth: number): JsonValue {
  if (node === null || node === undefined) return null;
  if (isAlias(node)) return copyAt(anchorOf(reader, node), depth, reader.spend, MAX_YAML_DEPTH);
  const anchor: Anchor = {};
  const { anchor: name, range } = node as YamlNode;
  if (name) reader.anchors.set(name, anchor);
  if (isMap(node) || isSeq(node)) {
    if (depth > MAX_YAML_DEPTH) throw tooDeep(reader.label, MAX_YAML_DEPTH);
    anchor.value = isMap(node) ? objectOf(reader, node, trail, depth) : node.items.map((item, index) => toJson(reader, item, { up: trail, token: index }, depth + 1));
    return anchor.value;
  }
  const value = isScalar(node) ? (node.value ?? null) : undefined;
  if (typeof value === "number" && !Number.isFinite(value)) {
    throw invalid(reader, range?.[0], `the value at "${pointerOf(trail)}" is ${String(value)}, which JSON does not have`);
  }
  if (value !== null && typeof value !== "string" && typeof value !== "boolean" && typeof value !== "number") {
    throw invalid(reader, range?.[0], `the value at "${pointerOf(trail)}" is not a JSON value`);
  }
  anchor.value = value;
  return value;
}

/** The error of a problem that the library found. The library overflows its stack on a text with too many levels, and tells it as a problem. */
function problemOf(reader: Reader, problems: readonly YAMLError[]): JsonError | undefined {
  if (problems.some((problem) => problem.code === "RESOURCE_EXHAUSTION")) return tooDeep(reader.label, MAX_YAML_DEPTH);
  const first = problems[0];
  return first && invalid(reader, first.pos[0], first.message);
}

/** The JSON value of one document, or the error of its first problem. */
function documentValue(document: Document.Parsed, reader: Reader): JsonValue {
  const problem = problemOf(reader, document.errors);
  if (problem) throw problem;
  return toJson(reader, document.contents, undefined, 1);
}

/** This function parses YAML text into a JSON value. Bad YAML throws `INVALID_YAML`. Too many copies of aliases and too many levels throw `LIMIT`. */
export function parseYaml(text: string, options: YamlParseOptions = {}): JsonValue {
  const lines = new LineCounter();
  const spend = stepBudget(options.maxSteps, DEFAULT_YAML_STEPS, "yaml.parse");
  const reader = (label: string): Reader => ({ label, lines, spend, anchors: new Map() });
  const parseOptions = { ...PARSE_OPTIONS, lineCounter: lines };
  if (!options.all) return documentValue(parseDocument(text, parseOptions), reader("yaml.parse"));
  return parseAllDocuments(text, parseOptions).map((document, index) => documentValue(document as Document.Parsed, reader(`yaml.parse, document ${index}`)));
}

/**
 * The plain scalars that a YAML 1.1 reader takes as a boolean, a null, a number, a date, a merge
 * key or a value key. YAML 1.2 reads them as strings, so a 1.2 writer does not quote them.
 */
const YAML_1_1_TYPES: readonly RegExp[] = [
  /^(?:y|Y|yes|Yes|YES|n|N|no|No|NO|true|True|TRUE|false|False|FALSE|on|On|ON|off|Off|OFF)$/,
  /^(?:~|null|Null|NULL)$/,
  /^[-+]?(?:0b[01_]+|0[0-7_]+|0|[1-9][0-9_]*|0x[0-9a-fA-F_]+|[1-9][0-9_]*(?::[0-5]?[0-9])+)$/,
  /^[-+]?(?:(?:[0-9][0-9_]*)?\.[0-9._]*(?:[eE][-+]?[0-9]+)?|[0-9][0-9_]*(?::[0-5]?[0-9])+\.[0-9_]*|\.(?:inf|Inf|INF))$/,
  /^\.(?:nan|NaN|NAN)$/,
  /^[0-9]{4}-[0-9]{1,2}-[0-9]{1,2}/,
  /^(?:<<|=)$/,
  // The YAML 1.1 schema of the yaml package reads more forms: "e0" is a float there
  ...new Schema({ schema: "yaml-1.1" }).tags.flatMap((tag) =>
    tag.default === true && tag.tag !== "tag:yaml.org,2002:str" && "test" in tag && tag.test instanceof RegExp ? [tag.test] : [],
  ),
];

/**
 * This function writes a JSON value as YAML text. The text is YAML 1.2, and a YAML 1.1 reader
 * reads the same value: a string that YAML 1.1 takes as another type (`yes`, `no`, `on`, a
 * date, `0777`, `1_000`) is in double quotes. A value with more than 500 levels throws `LIMIT`.
 */
export function stringifyYaml(value: JsonValue, options: YamlStringifyOptions = {}): string {
  assertDepth(value, "yaml.stringify", MAX_YAML_DEPTH);
  const document = new Document(value, {
    version: "1.2",
    schema: "core",
    sortMapEntries: options.sortKeys ?? false,
    aliasDuplicateObjects: false,
  });
  visit(document, {
    Scalar(_key, node) {
      const text = node.value;
      if (typeof text !== "string") return;
      // A byte order mark at the start of a line is removed by a parser: it must be an escape.
      // yaml 2.9.1 writes a block scalar whose first line has only spaces wrongly: " \n" came
      // back as "\n", and " \nb" was not valid YAML. Double quotes keep such a text.
      const blockRisk = /[\n\r]/.test(text) && /(^|[\n\r])[ \t]/.test(text);
      if (blockRisk || text.includes(BOM) || YAML_1_1_TYPES.some((type) => type.test(text))) node.type = Scalar.QUOTE_DOUBLE;
    },
  });
  // Each byte order mark is in a string in double quotes, where the escape has the same value
  return document.toString({ indent: options.indent ?? 2, lineWidth: options.lineWidth ?? 80 }).replaceAll(BOM, "\\uFEFF");
}
