/**
 * The rules that keep each value of a YAML text on its way into JSON. They read the nodes of a document before the conversion.
 *
 * - A key that is not a string takes its own text in the document: `3.10` stays `3.10`, and `0777` stays `0777`. An empty key is `null`.
 * - Two keys with the same text in one map are an error. Without it, the second value takes the place of the first value.
 * - A key that is a map or a list, an alias with no anchor, and a number that is not finite are errors with their place.
 * - A value that JSON cannot keep is a warning: a number that loses digits, a tag that has no meaning in JSON, and a directive that the parse
 *   does not know or does not obey (`%YAML 1.1`).
 */

import { isAlias, isMap, isScalar, isSeq, Scalar, type Alias, type Document, type LineCounter, type Node, type YAMLMap, type YAMLWarning } from "yaml";
import { JsonError } from "./value.js";

/** The kinds of a warning of the parse. */
export type YamlWarningCode =
  /** JSON writes the number with other digits, for example an integer of 20 digits. */
  | "NUMBER_CHANGED"
  /** The value lost its tag, for example `!Ref`. */
  | "TAG_DROPPED"
  /** The parse does not know a directive of the text, or the directive names YAML 1.1 and the parse reads YAML 1.2. */
  | "DIRECTIVE_IGNORED";

/** One value that the parse changed, with its place in the text. The first line and the first column are 1. */
export interface YamlWarning {
  readonly code: YamlWarningCode;
  /** The problem. It can have a number or a tag of the text, so do not put it into the telemetry. */
  readonly message: string;
  readonly line: number;
  readonly column: number;
  /** The number of the document, from 0. Only a parse with `all` has it. */
  readonly document?: number | undefined;
}

/** The place of a document: the start of each message, the lines of the text and the number of the document. */
export interface YamlPlace {
  readonly label: string;
  readonly lines: LineCounter;
  readonly document?: number | undefined;
}

/** The name of a key in the JSON object, or undefined for a key that is a map or a list. */
function nameOf(key: Node | null): string | undefined {
  if (key === null) return "null";
  if (!isScalar(key)) return undefined;
  if (typeof key.value === "string") return key.value;
  return key.source === undefined || key.source === "" ? String(key.value) : key.source;
}

/**
 * The digits of a decimal number and the place of its point, with no zero at the two ends. Two texts of the same number give the same result.
 * The loops have no regular expression for the zeros: such an expression takes quadratic time on a long text.
 */
function decimalOf(text: string): string {
  const match = /^[-+]?([0-9]*)\.?([0-9]*)(?:[eE]([-+]?[0-9]+))?$/.exec(text);
  if (match === null) return text;
  const digits = match[1]! + match[2]!;
  let start = 0;
  let end = digits.length;
  while (start < end && digits[start] === "0") start += 1;
  while (end > start && digits[end - 1] === "0") end -= 1;
  return start === end ? "0" : `${digits.slice(start, end)}e${Number(match[3] ?? 0) - match[2]!.length + digits.length - end}`;
}

/** True when JSON writes the number of a scalar with the value that the text has. */
function keepsNumber(value: number, source: string): boolean {
  const text = /^0[xo]/.test(source) ? String(BigInt(source)) : source;
  return decimalOf(text) === decimalOf(String(value));
}

/** The text of a message for a person, with a long number cut. */
function short(text: string): string {
  return text.length > 40 ? `${text.slice(0, 40)}…` : text;
}

/** A warning with the line and the column of its offset in the text. */
function warningAt(place: YamlPlace, code: YamlWarningCode, message: string, offset: number): YamlWarning {
  const { line, col } = place.lines.linePos(offset);
  return { code, message, line, column: col, ...(place.document === undefined ? {} : { document: place.document }) };
}

/**
 * This function gives the warnings of the parser of the library: a directive or a tag that it does not know. It leaves out the note about an
 * anchor or an alias that ends with a colon (`BAD_ALIAS`), because the value stays.
 */
export function parserWarnings(problems: readonly YAMLWarning[], place: YamlPlace): YamlWarning[] {
  return problems.flatMap(({ code, message, pos }) => {
    if (code === "BAD_ALIAS") return [];
    const first = short(message.split("\n", 1)[0]!.replace(/ at line [0-9]+, column [0-9]+:?$/, ""));
    return code === "BAD_DIRECTIVE"
      ? [warningAt(place, "DIRECTIVE_IGNORED", first, pos[0])]
      : [warningAt(place, "TAG_DROPPED", `${first}. JSON has the value with no tag`, pos[0])];
  });
}

/**
 * This function gives each key of a document its own text, and it refuses two equal keys of a map. It gives each value that JSON cannot keep to
 * `warn`, in the order of the text.
 */
export function keepValues(document: Document.Parsed, place: YamlPlace, warn?: (warning: YamlWarning) => void): void {
  const found: YamlWarning[] = [];
  const tell = (code: YamlWarningCode, message: string, offset: number): void => void found.push(warningAt(place, code, message, offset));

  /** This function refuses a part of the document, with its place. The message has no part of the text. */
  const refuse = (message: string, offset: number, key?: string): never => {
    const { line, col } = place.lines.linePos(offset);
    throw new JsonError("INVALID_YAML", `${place.label}: ${message} at line ${line}, column ${col}`, { key });
  };

  /** The last node with each anchor, in the order of the text. */
  const anchors = new Map<string, Node>();
  /** The anchors of the keys that have their text now. An alias in the place of a value still has the first value of the key. */
  const keyAnchors = new Map<string, Scalar>();

  /** The node that an alias names. */
  const anchorOf = (alias: Alias): Node => anchors.get(alias.source) ?? refuse("An alias has no anchor before it", alias.range?.[0] ?? 0, alias.source);

  /** The maps and the lists that have the current node in them. */
  const open = new Set<Node>();

  /** This function gives the key of a pair its text. A key that is a map or a list has no text. */
  const keepKey = (key: Node | null): { readonly key: Node | null; readonly name: string | undefined } => {
    const source = isAlias(key) ? anchorOf(key) : key;
    const name = source === undefined ? undefined : nameOf(source);
    if (isScalar(key) && key.anchor !== undefined) {
      anchors.set(key.anchor, key);
      keyAnchors.set(key.anchor, key);
    }
    if (name === undefined || (isScalar(key) && typeof key.value === "string")) return { key, name };
    const kept = new Scalar<unknown>(name) as Scalar.Parsed;
    kept.range = key?.range ?? [0, 0, 0];
    return { key: kept, name };
  };

  const keepMap = (map: YAMLMap<Node | null, Node | null>): void => {
    const names = new Set<string>();
    for (const pair of map.items) {
      const offset = pair.key?.range?.[0] ?? pair.value?.range?.[0] ?? map.range?.[0] ?? 0;
      const { key, name } = keepKey(pair.key);
      pair.key = key;
      if (name === undefined) refuse("A key is a map or a list, which JSON does not have", offset);
      if (names.has(name!)) refuse("Map keys must be unique", offset, name);
      names.add(name!);
      pair.value = keep(pair.value);
    }
  };

  /** This function refuses a number that JSON does not have, and it tells of a number that loses digits. */
  const checkNumber = ({ value, source }: Scalar, offset: number): void => {
    if (typeof value !== "number") return;
    if (!Number.isFinite(value)) refuse(`A value is ${String(value)}, which JSON does not have`, offset);
    if (source !== undefined && !keepsNumber(value, source)) tell("NUMBER_CHANGED", `JSON has the number ${short(source)} as ${String(value)}`, offset);
  };

  const keep = (node: Node | null): Node | null => {
    if (node === null) return null;
    if (isAlias(node)) {
      if (open.has(anchorOf(node))) refuse("An alias is inside the value that it names", node.range?.[0] ?? 0, node.source);
      const key = keyAnchors.get(node.source);
      if (key === undefined || typeof key.value === "string") return node;
      // The key gave no warning: it has its text. This place has its number
      checkNumber(key, node.range?.[0] ?? 0);
      return new Scalar(key.value) as Scalar.Parsed;
    }
    const { anchor } = node as { anchor?: string | undefined };
    if (anchor !== undefined) {
      anchors.set(anchor, node);
      keyAnchors.delete(anchor);
    }
    if (isMap<Node | null, Node | null>(node) || isSeq<Node | null>(node)) {
      open.add(node);
      if (isMap<Node | null, Node | null>(node)) keepMap(node);
      else node.items.forEach((item, index) => void (node.items[index] = keep(item)));
      open.delete(node);
    } else if (isScalar(node)) {
      checkNumber(node, node.range?.[0] ?? 0);
    }
    return node;
  };

  keep(document.contents as Node | null);
  if (warn === undefined) return;
  // The library gives no warning for this directive. Its version is that of the document, and the parse has the schema of YAML 1.2
  const { explicit, version } = document.directives.yaml;
  if (explicit === true && version === "1.1") tell("DIRECTIVE_IGNORED", "The document names YAML 1.1. The parse reads it by the rules of YAML 1.2", document.range[0]);
  found.push(...parserWarnings(document.warnings, place));
  found.sort((a, b) => a.line - b.line || a.column - b.column).forEach(warn);
}
