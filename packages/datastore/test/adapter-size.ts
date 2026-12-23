/**
 * The size of each adapter and the code that it repeats from its family. The gate of `src/adapter-size.test.ts` uses it.
 *
 * - The size is a count of tokens with no comments and no types, so a comment or a long line does not change it. A text in
 *   backticks counts each of its words, because the scripts of a store are code too.
 * - A repeat is a row of `REPEAT` tokens that the adapter and its family both have. The names, the texts and the numbers do
 *   not count, so a copy with new names is a repeat too.
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { transformSync } from "esbuild";

/** The number of equal tokens in a row that is a copy. The longest row that is equal by chance has 30, a common form of `map`. */
export const REPEAT = 35;

const TOKENS = /`(?:\\.|[^`\\])*`|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[\p{ID_Start}$_][\p{ID_Continue}$]*|\d[\w.]*|\S/gu;
/** The words of the language keep their text. Each other word is a name. */
const WORDS = new Set("async await break case catch class const continue delete do else export extends false finally for function if import in instanceof let new null of return switch this throw true try typeof undefined void while yield".split(" "));

/** This function gives the tokens of a source with no comments, no types, and no lists of imports and exports. */
export function tokensOf(source: string): string[] {
  const { code } = transformSync(source, { loader: "ts", format: "esm", target: "esnext", minifyWhitespace: true });
  return code.replace(/\b(?:import|export)\s*\{[^}]*\}(?:\s*from[^;]*)?;?/g, "").match(TOKENS) ?? [];
}

/** This function gives the size of a list of tokens. */
export const sizeOf = (tokens: readonly string[]): number => tokens.reduce((size, token) => size + (token.startsWith("`") ? (token.slice(1, -1).match(TOKENS) ?? []).length : 1), 0);

/** This function gives the form of a token, with no name and no value. */
const formOf = (token: string): string => {
  if (/^["'`]/.test(token)) return "text";
  if (/^\d/.test(token)) return "number";
  return /^[\p{ID_Start}$_]/u.test(token) && !WORDS.has(token) ? "name" : token;
};

/** This function gives each row of `REPEAT` tokens with its place. */
const rowsOf = (tokens: readonly string[]): string[] => {
  const forms = tokens.map(formOf);
  return Array.from({ length: Math.max(0, forms.length - REPEAT + 1) }, (_none, n) => forms.slice(n, n + REPEAT).join(" "));
};

/** This function gives the count of the tokens of an adapter that its family has too, in rows of `REPEAT` or more. */
export function repeatedOf(adapter: readonly string[], family: readonly string[]): number {
  const known = new Set(rowsOf(family));
  const repeated = new Set<number>();
  rowsOf(adapter).forEach((row, at) => {
    if (known.has(row)) for (let n = at; n < at + REPEAT; n += 1) repeated.add(n);
  });
  return repeated.size;
}

/** One adapter of the gate. The files are in `src`. */
export interface AdapterSize {
  readonly name: string;
  readonly family: string;
  readonly files: readonly string[];
  /** The most tokens of the adapter. */
  readonly budget: number;
}

/** One row of the report. */
export interface SizeRow {
  readonly name: string;
  readonly family: string;
  readonly size: number;
  readonly budget: number;
  /** The part of the code of the store that is in the family, from 0 to 1. */
  readonly share: number;
  readonly repeated: number;
  readonly problems: readonly string[];
}

const read = (file: string): string => readFileSync(fileURLToPath(new URL(`../src/${file}`, import.meta.url)), "utf8");

/** This function gives the row of one adapter. The option `more` is code that a test plants in the adapter. */
export function sizeRow({ name, family, files, budget }: AdapterSize, families: Readonly<Record<string, readonly string[]>>, more = ""): SizeRow {
  const shared = families[family]!.flatMap((file) => tokensOf(read(file)));
  const own = [...files.flatMap((file) => tokensOf(read(file))), ...tokensOf(more)];
  const size = sizeOf(own);
  const all = sizeOf(shared);
  const repeated = repeatedOf(own, shared);
  const problems = [
    ...(size > budget ? [`${name} has ${size} tokens, and its budget is ${budget}. Move the common part to the family.`] : []),
    ...(repeated > 0 ? [`${name} repeats ${repeated} tokens of the family ${family}. Use the function of the family.`] : []),
  ];
  return { name, family, size, budget, share: all / (all + size), repeated, problems };
}

/** This function gives the rows as text, with one line for each adapter. */
export function sizeTable(rows: readonly SizeRow[]): string {
  const lines = [["adapter", "family", "tokens", "budget", "family share", "repeated"], ...rows.map(({ name, family, size, budget, share, repeated }) => [name, family, String(size), String(budget), `${Math.round(share * 100)}%`, String(repeated)])];
  const widths = lines[0]!.map((_title, n) => Math.max(...lines.map((line) => line[n]!.length)));
  return lines.map((line) => line.map((cell, n) => cell.padEnd(widths[n]!)).join("  ").trimEnd()).join("\n");
}
