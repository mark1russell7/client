/**
 * The reader of a statement `CREATE`. It gives the parts that the core knows as fields, and each other part as text.
 * A store that keeps its definitions as statements needs no other reader.
 */

import type { FeatureKind, SequenceNumbers } from "../../catalog/shapes.js";
import type { StoreFeature } from "../../contract/features.js";
import { tokensOf, type SqlMarks, type SqlToken } from "./tokens.js";

/** The kinds by the word after `CREATE`. */
const KINDS: Readonly<Record<string, FeatureKind>> = { TABLE: "table", VIEW: "view", INDEX: "index", TRIGGER: "trigger", FUNCTION: "routine", PROCEDURE: "routine", SEQUENCE: "sequence", TYPE: "type" };

/** The words that start an item of a table that is not a column. */
const RULES: ReadonlySet<string> = new Set(["CONSTRAINT", "PRIMARY", "UNIQUE", "FOREIGN", "CHECK", "KEY", "INDEX", "FULLTEXT", "SPATIAL", "EXCLUDE", "LIKE", "PERIOD"]);

const isWord = (token: SqlToken | undefined, ...words: readonly string[]): boolean => token?.kind === "word" && words.includes(token.value);
/** This function tells if an item of the list of a table is a rule, not a column. */
export const isRule = (marks: SqlMarks, item: string): boolean => isWord(tokensOf(marks, item)[0], ...RULES);

const isMark = (token: SqlToken | undefined, mark: string): boolean => token?.kind === "mark" && token.value === mark;

/** A text with its tokens. */
interface Read {
  readonly sql: string;
  readonly tokens: readonly SqlToken[];
}

/** This function gives the text of the tokens from one index to a second one. */
const between = ({ sql, tokens }: Read, from: number, to = tokens.length): string => (from >= to ? "" : sql.slice(tokens[from]!.at, tokens[to - 1]!.end));

/** This function gives a name as the store reads it: a name with no quotes keeps its letters. */
const nameAt = ({ sql, tokens }: Read, index: number): string => {
  const token = tokens[index]!;
  return token.kind === "name" ? token.value : sql.slice(token.at, token.end);
};

/** This function gives the index after a name with its schema, and the last part of the name. */
function nameFrom(read: Read, from: number): { readonly name: string; readonly next: number } {
  let at = from;
  while (isMark(read.tokens[at + 1], ".")) at += 2;
  return { name: nameAt(read, at), next: at + 1 };
}

/** This function gives a field only when it has a text. */
const some = <K extends string>(key: K, value: string): Partial<Record<K, string>> => (value === "" ? {} : ({ [key]: value } as Record<K, string>));

/** This function gives the index of the parenthesis that closes the one at an index. */
const closing = ({ tokens }: Read, open: number): number => tokens.findIndex((token, index) => index > open && isMark(token, ")") && token.depth === tokens[open]!.depth);

/** This function gives the words between `CREATE` and the word of the kind. The person who made the definition is not a part of it. */
function headOf(read: Read, end: number): string {
  const { tokens } = read;
  const parts: string[] = [];
  for (let at = 1; at < end; at += 1) {
    if (isWord(tokens[at], "OR") && isWord(tokens[at + 1], "REPLACE")) at += 1;
    else if (isWord(tokens[at], "DEFINER") && isMark(tokens[at + 1], "=")) {
      at += 2;
      if (isMark(tokens[at + 1], "@")) at += 2;
      else if (isMark(tokens[at + 1], "(")) at += 2;
    } else if (!isWord(tokens[at], "UNIQUE", "MATERIALIZED")) parts.push(`${isMark(tokens[at], "=") || isMark(tokens[at - 1], "=") || parts.length === 0 ? "" : " "}${between(read, at, at + 1)}`);
  }
  return parts.join("");
}

/** The fields of a sequence by the first word of a part. */
const NUMBERS: Readonly<Record<string, Exclude<keyof SequenceNumbers, "cycle">>> = { START: "start", INCREMENT: "step", MINVALUE: "least", MAXVALUE: "most", CACHE: "cache" };

/** This function reads the numbers of a sequence. */
function sequenceOf(read: Read, from: number): SequenceNumbers {
  const { tokens } = read;
  const found: { -readonly [K in keyof SequenceNumbers]: SequenceNumbers[K] } = {};
  for (let at = from; at < tokens.length; at += 1) {
    const field = tokens[at]!.kind === "word" ? NUMBERS[tokens[at]!.value] : undefined;
    if (isWord(tokens[at], "CYCLE") && !isWord(tokens[at - 1], "NO")) found.cycle = true;
    if (field === undefined || isWord(tokens[at - 1], "NO")) continue;
    let value = at + 1;
    if (isWord(tokens[value], "WITH", "BY")) value += 1;
    const isLess = isMark(tokens[value], "-");
    found[field] = between(read, value, value + (isLess ? 2 : 1)).replaceAll(/\s/g, "");
  }
  return found;
}

/** This function reads one item of the list of a table: a check with a name, a generated column, or nothing. A check with no name stays in the text of its table. */
export function readItem(marks: SqlMarks, owner: string, sql: string): StoreFeature | undefined {
  const read: Read = { sql, tokens: tokensOf(marks, sql) };
  const { tokens } = read;
  if (isWord(tokens[0], "CONSTRAINT") && isWord(tokens[2], "CHECK") && isMark(tokens[3], "(")) {
    const end = closing(read, 3);
    return { kind: "check", stored: nameAt(read, 1), owner, text: between(read, 4, end), ...some("options", between(read, end + 1)) };
  }
  if (isWord(tokens[0], ...RULES)) return undefined;
  const as = tokens.findIndex((token, index) => index > 0 && token.depth === 0 && isWord(token, "AS") && isMark(tokens[index + 1], "("));
  if (as === -1) return undefined;
  const typeEnd = isWord(tokens[as - 2], "GENERATED") ? as - 2 : as;
  const end = closing(read, as + 1);
  const hasWay = isWord(tokens[end + 1], "STORED", "PERSISTENT", "VIRTUAL");
  return {
    kind: "generated",
    stored: nameAt(read, 0),
    owner,
    ...some("type", between(read, 1, typeEnd)),
    text: between(read, as + 2, end),
    kept: isWord(tokens[end + 1], "STORED", "PERSISTENT"),
    ...some("options", between(read, end + (hasWay ? 2 : 1))),
  };
}

/** This function reads an index in the list of a table, as MySQL writes it. */
export function readKey(marks: SqlMarks, owner: string, sql: string): StoreFeature | undefined {
  const read: Read = { sql, tokens: tokensOf(marks, sql) };
  const at = read.tokens.findIndex((token) => isWord(token, "KEY"));
  if (at === -1 || at > 1 || isWord(read.tokens[0], "PRIMARY")) return undefined;
  const isUnique = isWord(read.tokens[0], "UNIQUE");
  return { kind: "index", stored: nameAt(read, at + 1), owner, ...(at === 1 && !isUnique ? { head: read.tokens[0]!.value } : {}), ...(isUnique ? { unique: true } : {}), text: between(read, at + 2) };
}

/** The parts of a table: the text that stays, and the features that the reader takes out of it. */
export interface TableRead {
  readonly text: string;
  readonly parts: readonly StoreFeature[];
}

/** This function reads the list of a table. An item that is not a known feature stays in the text. */
export function readTable(marks: SqlMarks, stored: string, sql: string, take: (item: string) => StoreFeature | undefined = () => undefined): TableRead {
  const read: Read = { sql, tokens: tokensOf(marks, sql) };
  const { tokens } = read;
  if (!isMark(tokens[0], "(")) return { text: sql, parts: [] };
  const end = closing(read, 0);
  const breaks = [0, ...tokens.flatMap((token, index) => (index < end && token.depth === 1 && isMark(token, ",") ? [index] : [])), end];
  const parts: StoreFeature[] = [];
  const stays: string[] = [];
  // An index leaves the list, so the places of the other items do not count it.
  let position = 0;
  breaks.slice(1).forEach((to, index) => {
    const item = between(read, breaks[index]! + 1, to);
    const feature = readItem(marks, stored, item) ?? take(item);
    if (feature?.kind === "index") return void parts.push(feature);
    if (feature === undefined) stays.push(item);
    else parts.push({ ...feature, position });
    position += 1;
  });
  const partition = tokens.findIndex((token, index) => index > end && token.depth === 0 && isWord(token, "PARTITION") && isWord(tokens[index + 1], "BY"));
  const options = between(read, end + 1, partition === -1 ? undefined : partition);
  if (partition !== -1) parts.push({ kind: "partition", stored, owner: stored, text: between(read, partition) });
  return { text: `(${stays.join(", ")})${options === "" ? "" : ` ${options}`}`, parts };
}

/** This function reads a statement `CREATE`: its feature, and the features in the list of a table. An unknown statement gives nothing. */
export function readCreate(marks: SqlMarks, sql: string, take?: (owner: string, item: string) => StoreFeature | undefined): readonly StoreFeature[] {
  const read: Read = { sql, tokens: tokensOf(marks, sql) };
  const { tokens } = read;
  const at = tokens.findIndex((token) => token.kind === "word" && KINDS[token.value] !== undefined);
  if (!isWord(tokens[0], "CREATE") || at === -1) return [];
  const word = tokens[at]!.value;
  const isKept = tokens.slice(0, at).some((token) => isWord(token, "MATERIALIZED"));
  const kind = isKept ? "kept-view" : KINDS[word]!;
  let next = at + 1;
  while (isWord(tokens[next], "IF", "NOT", "EXISTS", "CONCURRENTLY")) next += 1;
  const { name: stored, next: rest } = nameFrom(read, next);
  const head = some("head", headOf(read, at));
  if (kind === "table") {
    const { text, parts } = readTable(marks, stored, between(read, rest), take && ((item) => take(stored, item)));
    return [{ kind, stored, ...head, text }, ...parts];
  }
  if (kind === "sequence") {
    const isTyped = isWord(tokens[rest], "AS");
    const sequence = sequenceOf(read, isTyped ? rest + 2 : rest);
    return [{ kind, stored, ...(isTyped ? { type: between(read, rest + 1, rest + 2) } : {}), sequence }];
  }
  if (kind !== "index" && kind !== "trigger") return [{ kind, stored, ...head, ...(kind === "routine" ? { routine: word === "FUNCTION" ? ("function" as const) : ("procedure" as const) } : {}), text: between(read, rest) }];
  const on = tokens.findIndex((token, index) => index >= rest && token.depth === 0 && isWord(token, "ON"));
  const { name: owner, next: body } = nameFrom(read, isWord(tokens[on + 1], "ONLY") ? on + 2 : on + 1);
  if (kind === "trigger") return [{ kind, stored, owner, ...head, event: between(read, rest, on), text: between(read, body) }];
  const where = tokens.findIndex((token, index) => index >= body && token.depth === 0 && isWord(token, "WHERE"));
  const isUnique = tokens.slice(0, at).some((token) => isWord(token, "UNIQUE"));
  return [{ kind, stored, owner, ...head, ...(isUnique ? { unique: true } : {}), text: between(read, body, where === -1 ? undefined : where), ...(where === -1 ? {} : { where: between(read, where + 1) }) }];
}
