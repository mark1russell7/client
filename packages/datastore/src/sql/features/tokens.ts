/** The tokens of an SQL text. They know quotes, comments and texts, so a reader finds a comma or a word only where it is one. */

/** The marks of a product that change how a text is read. */
export interface SqlMarks {
  /** The characters that open a quoted name, for example `"`. */
  readonly names: string;
  /** True: a backslash in a text takes the next character. */
  readonly escapes: boolean;
}

/** One token of a text. */
export interface SqlToken {
  /** `name` is a name in quotes, and `text` is a value in quotes. `mark` is one character. */
  readonly kind: "word" | "name" | "text" | "mark";
  /** The token itself. A name has no quotes, and a word has capital letters. */
  readonly value: string;
  readonly at: number;
  readonly end: number;
  /** The count of the open parentheses before the token. */
  readonly depth: number;
}

const WORD = /[\p{L}\p{N}_$]/u;
const SPACE = /\s/;

/** This function gives the place after the end of a quoted part. Two quotes in the part are one quote. */
function afterQuote(sql: string, from: number, close: string, escapes: boolean): number {
  let at = from + 1;
  while (at < sql.length) {
    if (escapes && sql[at] === "\\") at += 2;
    else if (sql[at] !== close) at += 1;
    else if (sql[at + 1] === close) at += 2;
    else return at + 1;
  }
  return sql.length;
}

/** This function gives the place after a part that ends with some characters. */
const after = (sql: string, from: number, close: string): number => {
  const at = sql.indexOf(close, from);
  return at === -1 ? sql.length : at + close.length;
};

/** This function gives the place after the word at a place. */
function afterWord(sql: string, from: number): number {
  let at = from;
  while (at < sql.length && WORD.test(sql[at]!)) at += 1;
  return at;
}

/** This function gives the end of a text between dollar signs, or nothing. */
function afterDollars(sql: string, at: number): number | undefined {
  const open = sql.indexOf("$", at + 1);
  if (open === -1 || afterWord(sql.slice(0, open), at + 1) !== open) return undefined;
  const tag = sql.slice(at, open + 1);
  return after(sql, open + 1, tag);
}

/** This function gives the tokens of an SQL text, with no comments. */
export function tokensOf({ names, escapes }: SqlMarks, sql: string): readonly SqlToken[] {
  const tokens: SqlToken[] = [];
  let at = 0;
  let depth = 0;
  const push = (kind: SqlToken["kind"], end: number, value = sql.slice(at, end)): void => {
    tokens.push({ kind, value, at, end, depth });
    at = end;
  };
  while (at < sql.length) {
    const char = sql[at]!;
    if (SPACE.test(char)) at += 1;
    else if (sql.startsWith("--", at)) at = after(sql, at, "\n");
    else if (sql.startsWith("/*", at)) at = after(sql, at + 2, "*/");
    else if (names.includes(char)) {
      const close = char === "[" ? "]" : char;
      const end = afterQuote(sql, at, close, false);
      push("name", end, sql.slice(at + 1, end - 1).replaceAll(close + close, () => close));
    } else if (char === "'" || char === '"') {
      // Postgres reads the escapes of a text with an `E` before it.
      const last = tokens.at(-1);
      push("text", afterQuote(sql, at, char, escapes || (last?.kind === "word" && last.value === "E" && last.end === at)));
    } else if (char === "$" && afterDollars(sql, at) !== undefined) push("text", afterDollars(sql, at)!);
    else if (WORD.test(char)) {
      const end = afterWord(sql, at);
      push("word", end, sql.slice(at, end).toUpperCase());
    } else {
      if (char === ")") depth -= 1;
      push("mark", at + 1);
      if (char === "(") depth += 1;
    }
  }
  return tokens;
}

/** This function tells if a text has a name as a full word. It reads each quoted text too, because a store can keep a name in one. */
export function mentions(text: string, name: string): boolean {
  const [all, one] = [text.toLowerCase(), name.toLowerCase()];
  for (let at = all.indexOf(one); at !== -1; at = all.indexOf(one, at + 1)) if (!WORD.test(all[at - 1] ?? " ") && !WORD.test(all[at + one.length] ?? " ")) return true;
  return false;
}
