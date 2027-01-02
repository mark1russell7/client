/**
 * Output Formatting
 *
 * Formats procedure results for CLI output based on metadata hints.
 */

import { errorMessage } from "@mark1russell7/text";

/** The output formats of a program: the one list for the types, the schemas and the messages. */
export const OUTPUT_FORMATS = ["text", "json", "table", "streaming"] as const;

/** The name of an output format: one of `OUTPUT_FORMATS`. */
export type OutputFormat = (typeof OUTPUT_FORMATS)[number];

/** The options of `formatOutput()`. */
export interface FormatOutputOptions {
  /**
   * True writes JSON as one line without spaces. A program uses it for each item of a stream, so
   * the output is NDJSON: one JSON value on each line. The default is false.
   */
  compact?: boolean | undefined;
}

/**
 * This function gives the JSON text of a result. JSON has no `bigint`, so its digits go as text. A
 * result with no JSON text, for example one that holds itself, is an error that tells that the
 * command did its work.
 */
function resultJson(value: unknown, compact = false): string {
  try {
    return JSON.stringify(value ?? null, (_key, one: unknown) => (typeof one === "bigint" ? one.toString() : one), compact ? undefined : 2) ?? "null";
  } catch (error) {
    throw new Error(`The command ran, but its result has no JSON text: ${errorMessage(error)}`, { cause: error });
  }
}

/**
 * Print interface (used by formatOutput)
 */
export interface Print {
  info: (message: string) => void;
  error: (message: string) => void;
  success: (message: string) => void;
  warning: (message: string) => void;
  table: (data: string[][], options?: { format?: string }) => void;
  spin: (message: string) => Spinner;
}

export interface Spinner {
  stop: () => void;
  succeed: (message?: string) => void;
  fail: (message?: string) => void;
  text: string;
}

/**
 * This function prints a result in an output format. The format `json` prints the whole result,
 * and `null` for no result. The other formats print nothing for no result. The format `text` of a
 * result with an `output` or a `message` prints only that text.
 */
export function formatOutput(
  print: Print,
  result: unknown,
  format: OutputFormat = "text",
  options: FormatOutputOptions = {}
): void {
  if (format === "json") {
    print.info(resultJson(result, options.compact));
    return;
  }
  if (result === undefined || result === null) {
    return;
  }

  switch (format) {
    case "table":
      formatTable(print, result);
      break;

    case "text":
    case "streaming":
    default:
      formatText(print, result);
      break;
  }
}

/**
 * Format as text - handles common result shapes
 */
function formatText(print: Print, result: unknown): void {
  // String output
  if (typeof result === "string") {
    print.info(result);
    return;
  }

  // Result with output field (common pattern)
  if (isObjectWithOutput(result)) {
    print.info(result.output);
    return;
  }

  // Result with message field
  if (isObjectWithMessage(result)) {
    if (result.success === false) {
      print.error(result.message);
    } else {
      print.success(result.message);
    }
    return;
  }

  // Result with error field
  if (isObjectWithError(result)) {
    print.error(result.error);
    return;
  }

  // Array of items
  if (Array.isArray(result)) {
    for (const item of result) {
      formatText(print, item);
    }
    return;
  }

  // Fallback to JSON
  print.info(resultJson(result));
}

/** This function gives the text of a table cell: a nested value as JSON, and no text for no value. */
function cellText(value: unknown): string {
  if (value === undefined || value === null) return "";
  return typeof value === "object" ? resultJson(value, true) : String(value);
}

/** This function gives the rows of a table. An item that is no object is a row with one cell. */
function tableOf(rows: readonly unknown[], headers: readonly string[] | undefined): string[][] {
  const records = rows.filter((row): row is object => typeof row === "object" && row !== null);
  // A later row can have a key that the first row does not have
  const names = headers ? [...headers] : [...new Set(records.flatMap((row) => Object.keys(row)))];
  return [
    names,
    ...rows.map((row) => {
      if (Array.isArray(row)) return row.map(cellText);
      if (typeof row !== "object" || row === null) return [cellText(row)];
      return names.map((name) => cellText(Object.hasOwn(row, name) ? (row as Record<string, unknown>)[name] : undefined));
    }),
  ];
}

/**
 * Format as table - handles arrays of objects
 */
function formatTable(print: Print, result: unknown): void {
  // Result with rows/headers
  if (isTableResult(result)) {
    print.table(tableOf(result.rows, result.headers));
    return;
  }

  // Plain array of objects
  if (Array.isArray(result) && result.some((row) => typeof row === "object" && row !== null)) {
    print.table(tableOf(result, undefined));
    return;
  }

  // Fallback to text
  formatText(print, result);
}

// Type guards

function isObjectWithOutput(val: unknown): val is { output: string } {
  return (
    typeof val === "object" &&
    val !== null &&
    "output" in val &&
    typeof (val as { output: unknown }).output === "string"
  );
}

function isObjectWithMessage(val: unknown): val is { message: string; success?: boolean } {
  return (
    typeof val === "object" &&
    val !== null &&
    "message" in val &&
    typeof (val as { message: unknown }).message === "string"
  );
}

function isObjectWithError(val: unknown): val is { error: string } {
  return (
    typeof val === "object" &&
    val !== null &&
    "error" in val &&
    typeof (val as { error: unknown }).error === "string"
  );
}

function isTableResult(val: unknown): val is { rows: unknown[]; headers?: string[] } {
  return (
    typeof val === "object" &&
    val !== null &&
    "rows" in val &&
    Array.isArray((val as { rows: unknown }).rows)
  );
}

/**
 * This function gives a `Print` that writes plain text to the console: messages to stdout,
 * errors to stderr, a table as columns. Its spinner shows nothing.
 */
export function plainPrint(): Print {
  return {
    info: (message) => console.log(message),
    error: (message) => console.error(message),
    success: (message) => console.log(message),
    warning: (message) => console.error(message),
    table: (data) => {
      const widths: number[] = [];
      for (const row of data) row.forEach((cell, i) => (widths[i] = Math.max(widths[i] ?? 0, cell.length)));
      for (const row of data) console.log(row.map((cell, i) => cell.padEnd(widths[i] ?? 0)).join("  ").trimEnd());
    },
    spin: (message) => ({ stop: () => {}, succeed: () => {}, fail: () => {}, text: message }),
  };
}
