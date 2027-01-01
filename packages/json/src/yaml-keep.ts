/**
 * The rules that keep each value of a YAML text on its way into JSON. They read the nodes of a document before the conversion.
 *
 * - A key that is not a string takes its own text in the document: `3.10` stays `3.10`, and `0777` stays `0777`. An empty key is `null`.
 * - Two keys with the same text in one map are an error. Without it, the second value takes the place of the first value.
 * - A value that JSON cannot keep is a warning: a number that loses digits, a tag that has no meaning in JSON, and a directive that the parse
 *   does not know.
 */

import { isAlias, isCollection, isMap, isScalar, isSeq, Scalar, type Document, type LineCounter, type Node, type YAMLMap } from "yaml";
import { JsonError } from "./value.js";

/** The kinds of a warning of the parse. */
export type YamlWarningCode =
  /** JSON writes the number with other digits, for example an integer of 20 digits. */
  | "NUMBER_CHANGED"
  /** The value lost its tag, for example `!Ref`. */
  | "TAG_DROPPED"
  /** The parse does not know a directive of the text. */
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

/** The warning of a problem that the parser of the library found and that is not an error. */
function warningOf(code: string, message: string): readonly [YamlWarningCode, string] {
  const first = message.split("\n", 1)[0]!.replace(/ at line [0-9]+, column [0-9]+:?$/, "");
  if (code === "TAG_RESOLVE_FAILED") return ["TAG_DROPPED", `${short(first)}. JSON has the value with no tag`];
  return ["DIRECTIVE_IGNORED", short(first)];
}

/**
 * This function gives each key of a document its own text, and it refuses two equal keys of a map. It gives each value that JSON cannot keep to
 * `warn`, in the order of the text.
 */
export function keepValues(document: Document.Parsed, place: YamlPlace, warn?: (warning: YamlWarning) => void): void {
  const found: YamlWarning[] = [];
  const tell = (code: YamlWarningCode, message: string, offset: number): void => {
    const { line, col } = place.lines.linePos(offset);
    found.push({ code, message, line, column: col, ...(place.document === undefined ? {} : { document: place.document }) });
  };

  /** The last node with each anchor, in the order of the text. */
  const anchors = new Map<string, Node>();
  /** The anchors of the keys that have their text now. An alias in the place of a value still has the first value of the key. */
  const keyAnchors = new Map<string, Scalar>();

  /** This function gives the key of a pair its text. A key that is a map or a list stays: the conversion refuses it. */
  const keepKey = (key: Node | null): { readonly key: Node | null; readonly name: string | undefined } => {
    const source = isAlias(key) ? anchors.get(key.source) : key;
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
      if (name !== undefined && names.has(name)) {
        const { line, col } = place.lines.linePos(offset);
        throw new JsonError("INVALID_YAML", `${place.label}: Map keys must be unique at line ${line}, column ${col}`);
      }
      if (name !== undefined) names.add(name);
      else if (isCollection(key)) keep(key);
      pair.value = keep(pair.value);
    }
  };

  const keep = (node: Node | null): Node | null => {
    if (node === null) return null;
    if (isAlias(node)) {
      const key = keyAnchors.get(node.source);
      return key === undefined || typeof key.value === "string" ? node : (new Scalar(key.value) as Scalar.Parsed);
    }
    const { anchor } = node as { anchor?: string | undefined };
    if (anchor !== undefined) {
      anchors.set(anchor, node);
      keyAnchors.delete(anchor);
    }
    if (isMap<Node | null, Node | null>(node)) keepMap(node);
    else if (isSeq<Node | null>(node)) node.items.forEach((item, index) => void (node.items[index] = keep(item)));
    else if (isScalar(node) && typeof node.value === "number" && Number.isFinite(node.value) && node.source !== undefined && !keepsNumber(node.value, node.source)) {
      tell("NUMBER_CHANGED", `JSON has the number ${short(node.source)} as ${String(node.value)}`, node.range?.[0] ?? 0);
    }
    return node;
  };

  keep(document.contents as Node | null);
  if (warn === undefined) return;
  for (const { code, message, pos } of document.warnings) tell(...warningOf(code, message), pos[0]);
  found.sort((a, b) => a.line - b.line || a.column - b.column).forEach(warn);
}
