/**
 * A CSV reader and writer (RFC 4180), without dependencies.
 *
 * - A field in double quotes can have the delimiter, a line break and a doubled quote (`""`).
 *   The parse can take another quote character, for example the single quote of some government files.
 * - A line break is CRLF, LF or CR. A line break at the end of the text does not start a row.
 * - The parse removes a byte order mark at the start of the text.
 * - A quote in a field without quotes is a normal character, as in most readers.
 * - Each object that the parse makes has own data properties only, so a column `__proto__` stays data.
 */

import { BOM, hasOwn, isPlainObject, JsonError, put } from "./value.js";

/** A row of `parseCsv` with `header`: the fields by the names of the columns. */
export type CsvRecord = Record<string, string>;

/** A value that `stringifyCsv` writes as a field. Null and undefined give an empty field. */
export type CsvCell = string | number | boolean | null | undefined;

/** The options of `parseCsv`. */
export interface CsvParseOptions {
  /** The character between two fields. The default is a comma. */
  readonly delimiter?: string | undefined;
  /** True: the first row has the names of the columns, and each other row becomes an object. The default is false. */
  readonly header?: boolean | undefined;
  /** True: the parse removes the white space at the start and at the end of each field. The default is false. */
  readonly trim?: boolean | undefined;
  /** False: an empty line gives a row with one empty field. The default (true) skips each empty line. */
  readonly skipEmptyLines?: boolean | undefined;
  /** The character around a field that has the delimiter, a line break or a quote. The default is a double quote. */
  readonly quote?: string | undefined;
}

/** The options of `stringifyCsv`. */
export interface CsvStringifyOptions {
  /** The character between two fields. The default is a comma. */
  readonly delimiter?: string | undefined;
  /**
   * The names of the columns. For rows that are objects, the names select the keys and give their
   * order. For rows that are arrays, the names are the first row.
   */
  readonly columns?: readonly string[] | undefined;
  /** False: the text has no row with the names of the columns. The default is true. */
  readonly header?: boolean | undefined;
  /** The line break after each row: `"\r\n"` (the default, as RFC 4180 tells) or `"\n"`. */
  readonly lineBreak?: "\r\n" | "\n" | undefined;
  /**
   * The rule for a text that a spreadsheet reads as a formula. `"keep"` (the default) writes the text as it is.
   * `"escape"` gives each text field and each column name through `formulaSafe`. A number stays a number.
   */
  readonly formulas?: "keep" | "escape" | undefined;
}

/** One row of the text, before the header. */
interface RawRow {
  readonly fields: string[];
  /** The line where the row starts, from 1. */
  readonly line: number;
  /** True for an empty line: one field without quotes and without text. */
  readonly empty: boolean;
}

/** The delimiter of the options. It is one character, and not the quote or a line break. */
function delimiterOf(delimiter = ",", label: string, quote = '"'): string {
  if (delimiter.length !== 1 || delimiter === quote || delimiter === "\r" || delimiter === "\n") {
    throw new JsonError("INVALID_CSV", `${label}: the delimiter ${JSON.stringify(delimiter)} must be one character, and not a quote or a line break`);
  }
  return delimiter;
}

/** The quote of the options. It is one character, and not a line break. */
function quoteOf(quote: string | undefined, label: string): string {
  if (quote === undefined) return '"';
  if (quote.length !== 1 || quote === "\r" || quote === "\n") {
    throw new JsonError("INVALID_CSV", `${label}: the quote ${JSON.stringify(quote)} must be one character, and not a line break`);
  }
  return quote;
}

/** The number of line breaks in a text. CRLF is one line break. */
const lineBreaks = (text: string): number => text.match(/\r\n|\r|\n/g)?.length ?? 0;

/** True for a space or a tab that is not the delimiter. */
const isBlank = (char: string | undefined, delimiter: string): boolean => (char === " " || char === "\t") && char !== delimiter;

/** This function reads the rows of a CSV text. */
function readRows(text: string, delimiter: string, trim: boolean, quoteChar: string): RawRow[] {
  const rows: RawRow[] = [];
  const end = text.length;
  let at = 0;
  let line = 1;
  while (at < end) {
    const start = line;
    const fields: string[] = [];
    let quoted = false;
    for (;;) {
      let next = at;
      if (trim) while (isBlank(text[next], delimiter)) next += 1;
      if (text[next] === quoteChar) {
        // A field in quotes: it ends at a quote that is not doubled
        const open = line;
        let value = "";
        let from = next + 1;
        for (;;) {
          const quote = text.indexOf(quoteChar, from);
          if (quote === -1) throw new JsonError("INVALID_CSV", `csv.parse: the quote at line ${open} has no closing quote`);
          value += text.slice(from, quote);
          if (text[quote + 1] === quoteChar) {
            value += quoteChar;
            from = quote + 2;
          } else {
            from = quote + 1;
            break;
          }
        }
        line += lineBreaks(text.slice(next, from));
        if (trim) while (isBlank(text[from], delimiter)) from += 1;
        const after = text[from];
        if (after !== undefined && after !== delimiter && after !== "\r" && after !== "\n") {
          throw new JsonError("INVALID_CSV", `csv.parse: line ${line} has the character ${JSON.stringify(after)} after the closing quote of a field`);
        }
        fields.push(trim ? value.trim() : value);
        quoted = true;
        at = from;
      } else {
        let stop = at;
        while (stop < end && text[stop] !== delimiter && text[stop] !== "\r" && text[stop] !== "\n") stop += 1;
        const value = text.slice(at, stop);
        fields.push(trim ? value.trim() : value);
        at = stop;
      }
      if (text[at] !== delimiter) break;
      at += 1;
    }
    if (text[at] === "\r" || text[at] === "\n") {
      at += text[at] === "\r" && text[at + 1] === "\n" ? 2 : 1;
      line += 1;
    }
    rows.push({ fields, line: start, empty: fields.length === 1 && !quoted && fields[0] === "" });
  }
  return rows;
}

/** This function makes the objects of the rows with the first row as the names of the columns. */
function records(rows: readonly RawRow[]): CsvRecord[] {
  const [head, ...body] = rows;
  if (head === undefined) return [];
  const names = head.fields;
  const seen = new Set<string>();
  for (const name of names) {
    if (seen.has(name)) throw new JsonError("INVALID_CSV", `csv.parse: the header has the column ${JSON.stringify(name)} two times. Read the rows without header, and give each column a name of its own`);
    seen.add(name);
  }
  return body.map((row) => {
    if (row.fields.length > names.length) {
      throw new JsonError("INVALID_CSV", `csv.parse: the row at line ${row.line} has ${row.fields.length} fields, and the header has ${names.length}`);
    }
    const record: CsvRecord = {};
    names.forEach((name, index) => put(record, name, row.fields[index] ?? ""));
    return record;
  });
}

/**
 * This function parses CSV text (RFC 4180) into rows. Each row is an array of its fields. With
 * `header`, the first row gives the names of the columns, and each other row is an object. A
 * row with fewer fields gets empty text for the missing columns. Bad text throws `INVALID_CSV`, and
 * so does a header with an equal name two times. For such a header, read the rows without `header`.
 */
export function parseCsv(text: string, options: CsvParseOptions & { readonly header: true }): CsvRecord[];
export function parseCsv(text: string, options?: CsvParseOptions & { readonly header?: false | undefined }): string[][];
export function parseCsv(text: string, options?: CsvParseOptions): string[][] | CsvRecord[];
export function parseCsv(text: string, options: CsvParseOptions = {}): string[][] | CsvRecord[] {
  const quote = quoteOf(options.quote, "csv.parse");
  const delimiter = delimiterOf(options.delimiter, "csv.parse", quote);
  const body = text.startsWith(BOM) ? text.slice(BOM.length) : text;
  const skip = options.skipEmptyLines ?? true;
  const rows = readRows(body, delimiter, options.trim ?? false, quote).filter((row) => !(skip && row.empty));
  return options.header ? records(rows) : rows.map((row) => row.fields);
}

/**
 * The first characters that make a spreadsheet read a text as a formula (CSV injection, CWE-1236). The last four of the
 * signs are the full-width forms of `=`, `+`, `-` and `@`: some spreadsheets read them as the signs.
 */
const FORMULA_START = /^[=+\-@\uFF1D\uFF0B\uFF0D\uFF20\t\r\n]/;

/** The place after a separator in a text where a formula sign follows, also with quotes between the two. */
const FORMULA_AFTER_SEPARATOR = /(?<=[;,\t\r\n])(?="*[=+\-@\uFF1D\uFF0B\uFF0D\uFF20])/g;

/**
 * This function makes a text safe for a spreadsheet. A text that starts with `=`, `+`, `-`, `@`, a tab, CR or LF
 * gets a single quote (`'`) first. Then a spreadsheet shows the text and does not calculate it.
 *
 * - A spreadsheet can split the text again at another separator, for example `;` in some countries. So a formula sign after
 *   a `;`, a comma, a tab or a line break in the text gets a single quote before it too.
 * - The full-width forms of the four signs count as the signs.
 * - Each other text stays. The guard does not know other separators, for example `|` or a space.
 *
 * Use it for the text of others in a CSV file, for example a log body.
 */
export function formulaSafe(text: string): string {
  return (FORMULA_START.test(text) ? `'${text}` : text).replace(FORMULA_AFTER_SEPARATOR, "'");
}

/** The text of one field. The function `guard` changes a text field, and no number or boolean. */
function cellText(value: unknown, where: string, guard: (text: string) => string = (text) => text): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return guard(value);
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  throw new JsonError("INVALID_CSV", `csv.stringify: ${where} is not a string, a finite number, a boolean or null`);
}

/**
 * The CSV form of one row. A field gets quotes when it has the delimiter, a quote or a line break. In the first row of the
 * text, a first field that starts with a byte order mark gets quotes too: without them, the parse removes the mark.
 */
function rowText(cells: readonly string[], delimiter: string, first: boolean): string {
  // A row of one empty field gets quotes: an empty line is not a row for the parse
  if (cells.length === 1 && cells[0] === "") return '""';
  return cells
    .map((cell, column) => ((first && column === 0 && cell.startsWith(BOM)) || cell.includes(delimiter) || cell.includes('"') || cell.includes("\r") || cell.includes("\n") ? `"${cell.replaceAll('"', '""')}"` : cell))
    .join(delimiter);
}

/**
 * This function writes rows as CSV text (RFC 4180). The rows are all arrays or all objects. For
 * objects, the first row has the names of the columns: by default, each key in the order that
 * the rows first give it. Each row ends with a line break. `parseCsv` reads the text, also with
 * `header` when the text has the names of the columns.
 *
 * Bad rows throw `INVALID_CSV`. Examples are a row with no fields, a row with more fields than the
 * names of the columns, and an equal name two times.
 */
export function stringifyCsv(rows: readonly (readonly CsvCell[])[] | readonly Readonly<Record<string, CsvCell>>[], options: CsvStringifyOptions = {}): string {
  const delimiter = delimiterOf(options.delimiter, "csv.stringify");
  const lineBreak = options.lineBreak ?? "\r\n";
  if (lineBreak !== "\r\n" && lineBreak !== "\n") throw new JsonError("INVALID_CSV", 'csv.stringify: the line break must be "\\r\\n" or "\\n"');
  const formulas = options.formulas ?? "keep";
  if (formulas !== "keep" && formulas !== "escape") throw new JsonError("INVALID_CSV", 'csv.stringify: the option formulas must be "keep" or "escape"');
  const guard = formulas === "escape" ? formulaSafe : undefined;
  const list: readonly unknown[] = rows;
  const arrays = list.every((row) => Array.isArray(row));
  if (!arrays && !list.every((row) => isPlainObject(row))) {
    throw new JsonError("INVALID_CSV", "csv.stringify: the rows must be all arrays or all objects");
  }
  const lines: string[] = [];
  let columns = options.columns;
  if (!arrays && columns === undefined) {
    const names = new Set<string>();
    for (const row of list as readonly Record<string, unknown>[]) for (const key of Object.keys(row)) names.add(key);
    columns = [...names];
  }
  // The number of names in the header of the text, or undefined when the text has no header
  let width: number | undefined;
  if (columns !== undefined && options.header !== false && columns.length > 0) {
    const names = columns.map((name, index) => cellText(name, `column ${index + 1} of the header`, guard));
    const seen = new Set<string>();
    names.forEach((name, index) => {
      if (seen.has(name)) throw new JsonError("INVALID_CSV", `csv.stringify: column ${index + 1} has the name of a column before it, and a header has each name one time`);
      seen.add(name);
    });
    width = names.length;
    lines.push(rowText(names, delimiter, true));
  }
  list.forEach((row, index) => {
    const cells = arrays
      ? (row as readonly unknown[]).map((value, column) => cellText(value, `field ${column + 1} of row ${index + 1}`, guard))
      : (columns ?? []).map((name) => cellText(hasOwn(row as object, name) ? (row as Record<string, unknown>)[name] : undefined, `the field ${JSON.stringify(name)} of row ${index + 1}`, guard));
    if (cells.length === 0) throw new JsonError("INVALID_CSV", `csv.stringify: row ${index + 1} has no field, and a CSV text cannot have such a row`);
    if (width !== undefined && cells.length > width) {
      throw new JsonError("INVALID_CSV", `csv.stringify: row ${index + 1} has ${cells.length} fields, and the header has ${width}`);
    }
    lines.push(rowText(cells, delimiter, lines.length === 0));
  });
  return lines.map((text) => text + lineBreak).join("");
}
