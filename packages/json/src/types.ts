/**
 * Type definitions of the procedures of this package
 *
 * mark procedure new adds the types of each new procedure here. The zod schemas are in
 * `module.ts`: an exported schema needs a written type (isolatedDeclarations).
 */

import type { CsvParseOptions, CsvStringifyOptions } from "./csv.js";
import type { PatchOperation } from "./patch.js";
import type { YamlStringifyOptions } from "./yaml.js";

export type { JsonInput, JsonValue } from "./value.js";
export type { PatchOperation } from "./patch.js";

// =============================================================================
// json.query Types - Find the values at a JSON Pointer or a path in a JSON value
// =============================================================================

export interface JsonQueryInput {
  /** The JSON value to search. */
  value: unknown;
  /** A JSON Pointer (RFC 6901): `/items/0/name`. Give `pointer` or `path`. */
  pointer?: string | undefined;
  /** A path query: `items[*].name`, `$..id`. Give `pointer` or `path`. */
  path?: string | undefined;
  /** False: each match has only its pointer, so the output has no value two times. The default is true. */
  matchValues?: boolean | undefined;
}

export interface JsonQueryOutput {
  /** True when one or more values match. */
  found: boolean;
  /** The value of the first match. */
  value?: unknown;
  /** Each match: its JSON Pointer and its value. A match comes before the matches in its value, and each location is here one time. */
  matches: Array<{ pointer: string; value?: unknown }>;
}

// =============================================================================
// json.patch Types - Apply an RFC 6902 JSON Patch to a JSON value
// =============================================================================

export interface JsonPatchInput {
  value: unknown;
  /** The operations, in order. */
  patch: PatchOperation[];
}

export interface JsonPatchOutput {
  /** The value after the patch. */
  value?: unknown;
}

// =============================================================================
// json.diff Types - Give the RFC 6902 JSON Patch that changes one JSON value into another
// =============================================================================

export interface JsonDiffInput {
  from: unknown;
  to: unknown;
}

export interface JsonDiffOutput {
  /** The operations that change `from` into `to`. Equal values give an empty list. */
  patch: PatchOperation[];
}

// =============================================================================
// json.merge Types - Apply an RFC 7396 JSON merge patch to a JSON value
// =============================================================================

export interface JsonMergeInput {
  /** The value to change. */
  target: unknown;
  /** The merge patch: an object of changes, where null removes a key. */
  patch: unknown;
}

export interface JsonMergeOutput {
  value?: unknown;
}

// =============================================================================
// json.mergeThreeWay Types - Join two changes of one JSON value
// =============================================================================

export interface JsonMergeThreeWayInput {
  /** The value before the two changes. An absent field means that there was no value. */
  base?: unknown;
  /** The value after the first change. An absent field means that the change removed the value. */
  ours?: unknown;
  /** The value after the second change. An absent field means that the change removed the value. */
  theirs?: unknown;
}

export interface JsonMergeThreeWayOutput {
  /** The merged value. It has the value of `ours` at each conflict. An absent field means no value. */
  merged?: unknown;
  /** Each place where the two changes differ: its JSON Pointer and the three values. An absent field means no value at the place. */
  conflicts: Array<{ path: string; base?: unknown; ours?: unknown; theirs?: unknown }>;
}

// =============================================================================
// json.validate Types - Examine a JSON value against a JSON Schema
// =============================================================================

export interface JsonValidateInput {
  value: unknown;
  /** The JSON Schema: an object or a boolean. */
  schema: unknown;
}

export interface JsonValidateOutput {
  valid: boolean;
  /** Each problem: the JSON Pointer of the part of the value, and a message. */
  errors: Array<{ pointer: string; message: string }>;
  /** The keywords of the schema that the check does not examine. Empty: the verdict is complete. */
  unchecked: string[];
}

// =============================================================================
// yaml.parse Types - Parse YAML text into a JSON value
// =============================================================================

export interface YamlParseInput {
  text: string;
  /** True: the text can have more than one document, and `value` is the list of documents. */
  all?: boolean | undefined;
}

export interface YamlParseOutput {
  value?: unknown;
}

// =============================================================================
// yaml.stringify Types - Write a JSON value as YAML text
// =============================================================================

/** The value and the options of `stringifyYaml`. */
export interface YamlStringifyInput extends YamlStringifyOptions {
  value: unknown;
}

export interface YamlStringifyOutput {
  text: string;
}

// =============================================================================
// csv.parse Types - Parse CSV text into rows
// =============================================================================

/** The text and the options of `parseCsv`. */
export interface CsvParseInput extends CsvParseOptions {
  text: string;
}

export interface CsvParseOutput {
  /** The rows: arrays of fields, or with `header`, objects of fields by the names of the columns. */
  rows: string[][] | Record<string, string>[];
}

// =============================================================================
// csv.stringify Types - Write rows as CSV text
// =============================================================================

/** The rows and the options of `stringifyCsv`. */
export interface CsvStringifyInput extends CsvStringifyOptions {
  /** The rows: all arrays of fields, or all objects of fields by the names of the columns. */
  rows: unknown[];
}

export interface CsvStringifyOutput {
  text: string;
}
