/**
 * The SQL definition text of a catalog. Each statement is a change of the catalog before it, so a table that is not in the
 * text stays.
 *
 * | Statement | Change |
 * | --- | --- |
 * | `CREATE TABLE tasks (title text NOT NULL, …)` | A new table with its columns. |
 * | `ALTER TABLE tasks ADD COLUMN …`, `DROP COLUMN …`, `RENAME COLUMN … TO …` | A column. |
 * | `ALTER TABLE tasks ALTER COLUMN … TYPE …`, `SET NOT NULL`, `DROP NOT NULL` | The type of a column, and a cell that each row must have. |
 * | `ALTER TABLE tasks RENAME TO …`, `DROP TABLE …`, `COMMENT ON TABLE … IS '…'` | A table and its title. |
 * | `owner text CONSTRAINT tasks REFERENCES people ON DELETE CASCADE` | A link. The name of the constraint is the name of the other side. |
 * | `UNIQUE` on a column with `REFERENCES` | A link from one to one. |
 * | `ADD FOREIGN KEY (owner) REFERENCES people ON DELETE SET NULL` | A link, or a new delete rule of the link that is there. |
 *
 * The delete rules `refuse`, `cascade` and `clear` are `RESTRICT`, `CASCADE` and `SET NULL`. A name in quotation marks can
 * have each character. A name without them keeps its uppercase and lowercase letters.
 */

import type { Catalog, DeleteRule } from "../catalog/records.js";
import { checkDraft, draftOf, placesOf, type Draft, type DraftColumn, type DraftTable, type TextPlace, type TextProblem } from "./draft.js";
import { thrownAs } from "../thrown.js";

const TYPES: ReadonlyMap<string, string> = new Map([
  ...["TEXT", "VARCHAR", "CHAR"].map((name) => [name, "text"] as const),
  ...["NUMERIC", "DECIMAL", "INTEGER", "INT", "BIGINT", "SMALLINT", "REAL", "FLOAT", "DOUBLE"].map((name) => [name, "number"] as const),
  ...["BOOLEAN", "BOOL"].map((name) => [name, "yes-no"] as const),
  ...["JSON", "JSONB"].map((name) => [name, "json"] as const),
  ["DATE", "date"],
  ["LINK", "link"],
  ["FILE", "file"],
]);

/** The name of each type in a written text. */
const NAMES: ReadonlyMap<string, string> = new Map([["text", "text"], ["number", "numeric"], ["yes-no", "boolean"], ["date", "date"], ["link", "link"], ["json", "json"], ["file", "file"]]);

/** The words with a meaning in a statement. A written name that is one of them has quotation marks. */
const OWN_WORDS: ReadonlySet<string> = new Set(
  "ACTION ADD ALTER AND AS CASCADE CHECK COLUMN COMMENT CONSTRAINT CREATE DATA DEFAULT DELETE DROP EXISTS FOREIGN FROM GENERATED GROUP IF IN INDEX IS KEY NO NOT NULL ON OR ORDER PRIMARY REFERENCES RENAME RESTRICT SELECT SET TABLE TO TYPE UNIQUE UPDATE USER VALUES WHERE".split(" "),
);

/** The words that start a part of a table that is not a column. */
const TABLE_PARTS: readonly string[] = ["CONSTRAINT", "FOREIGN", "UNIQUE", "PRIMARY", "CHECK"];

interface Token {
  readonly kind: "word" | "name" | "text" | "mark" | "open" | "end";
  /** The word in uppercase, the name, the text or the mark. */
  readonly value: string;
  /** The part of the text as a person wrote it. */
  readonly raw: string;
  readonly at: number;
}

/** A problem that stops the read of one statement. */
class StatementFault extends Error {
  override readonly name = "StatementFault";
  readonly token: Token;
  constructor(token: Token, message: string) {
    super(message);
    this.token = token;
  }
}

/** The parts of a text. A comment or a quotation with no end takes the rest of the text, so the read has one pass. */
const TOKEN = /(?<space>\s+|--[^\n]*|\/\*[^]*?\*\/)|(?<word>[\p{L}_][\p{L}\p{N}_$]*)|"(?<name>(?:[^"]|"")*)"|'(?<text>(?:[^']|'')*)'|(?<open>(?:\/\*|["'])[^]*)|(?<mark>[^])/guy;

/** This function gives the tokens of a text. The last one is the end. */
function tokensOf(text: string): Token[] {
  const tokens: Token[] = [];
  for (const { index: at, 0: raw, groups } of text.matchAll(TOKEN)) {
    const { word, name, text: own, mark, open } = groups!;
    if (word !== undefined) tokens.push({ kind: "word", value: word.toUpperCase(), raw, at });
    else if (name !== undefined) tokens.push({ kind: "name", value: name.replaceAll('""', '"'), raw, at });
    else if (own !== undefined) tokens.push({ kind: "text", value: own.replaceAll("''", "'"), raw, at });
    else if (open !== undefined) tokens.push({ kind: "open", value: "", raw: open.startsWith("/*") ? "/*" : open.slice(0, 1), at });
    else if (mark !== undefined) tokens.push({ kind: "mark", value: raw, raw, at });
  }
  return [...tokens, { kind: "end", value: "", raw: "", at: text.length }];
}

/** The link that a constraint makes. */
type Constraint = { readonly table: string; readonly back?: string; readonly onDelete: DeleteRule };

/** The reader of one text. Each statement changes the tables of the draft. */
class Reader {
  readonly problems: TextProblem[] = [];
  readonly dropped = new Map<string, TextPlace>();
  readonly tables: DraftTable[];
  private readonly tokens: readonly Token[];
  private readonly placeAt: (offset: number) => TextPlace;
  private next = 0;

  constructor(catalog: Catalog, text: string) {
    this.tables = draftOf(catalog);
    this.tokens = tokensOf(text);
    this.placeAt = placesOf(text);
  }

  /** This method reads each statement. After a problem, it starts again after the next semicolon. */
  read(): void {
    while (!this.ended()) {
      if (this.mark(";")) continue;
      try {
        this.statement();
        if (!this.ended() && !this.mark(";")) throw this.wrong("a semicolon");
      } catch (error) {
        const { token, message } = thrownAs(error, StatementFault);
        this.problems.push({ ...this.placeAt(token.at), problem: message });
        while (!this.ended() && !this.mark(";")) this.next += 1;
      }
    }
  }

  private get here(): Token {
    return this.tokens[this.next]!;
  }

  private ended(): boolean {
    return this.here.kind === "end";
  }

  private wrong(need: string): StatementFault {
    const { kind, raw } = this.here;
    return new StatementFault(this.here, `The text needs ${need} here, and it has ${kind === "end" ? "its end" : kind === "open" ? `${raw} with no end` : raw}`);
  }

  private mark(value: string): boolean {
    if (this.here.kind !== "mark" || this.here.value !== value) return false;
    this.next += 1;
    return true;
  }

  private needMark(value: string): void {
    if (!this.mark(value)) throw this.wrong(value);
  }

  /** This method reads some words in order. It reads nothing when one of them is not there. */
  private words(...values: readonly string[]): boolean {
    const fits = values.every((value, index) => {
      const token = this.tokens[this.next + index];
      return token?.kind === "word" && token.value === value;
    });
    if (fits) this.next += values.length;
    return fits;
  }

  private needWords(...values: readonly string[]): void {
    if (!this.words(...values)) throw this.wrong(values.join(" "));
  }

  private name(what: string): string {
    const { kind, value, raw } = this.here;
    if (value === "" || (kind !== "name" && (kind !== "word" || OWN_WORDS.has(value)))) throw this.wrong(`the name of ${what}`);
    this.next += 1;
    if (this.here.kind === "mark" && this.here.value === ".") throw new StatementFault(this.here, "A name has no schema before it");
    return kind === "name" ? value : raw;
  }

  private table(): DraftTable {
    const token = this.here;
    const name = this.name("a table");
    const table = this.tables.find((one) => one.name === name);
    if (table === undefined) throw new StatementFault(token, `There is no table "${name}" that a text can change`);
    return table;
  }

  private column(table: DraftTable): DraftColumn {
    const token = this.here;
    const name = this.name("a column");
    const column = table.columns.find((one) => one.name === name);
    if (column === undefined) throw new StatementFault(token, `The table "${table.name}" has no column "${name}" that a text can change`);
    column.place = this.placeAt(token.at);
    return column;
  }

  private statement(): void {
    const start = this.here;
    if (this.words("CREATE", "TABLE")) this.create();
    else if (this.words("ALTER", "TABLE")) this.alter();
    else if (this.words("DROP", "TABLE")) this.drop();
    else if (this.words("COMMENT", "ON", "TABLE")) {
      const table = this.table();
      this.needWords("IS");
      if (this.here.kind !== "text") throw this.wrong("a text in single quotation marks");
      table.title = this.here.value;
      table.place = this.placeAt(start.at);
      this.next += 1;
    } else throw this.wrong("CREATE TABLE, ALTER TABLE, DROP TABLE or COMMENT ON TABLE");
  }

  private create(): void {
    const token = this.here;
    const name = this.name("a table");
    if (this.tables.some((table) => table.name === name)) throw new StatementFault(token, `There is a table "${name}" already. Use ALTER TABLE to change it`);
    const table: DraftTable = { name, columns: [], place: this.placeAt(token.at) };
    this.needMark("(");
    if (!this.mark(")")) {
      do this.part(table);
      while (this.mark(","));
      this.needMark(")");
    }
    this.tables.push(table);
  }

  /** This method reads a column or a constraint of a table. */
  private part(table: DraftTable): void {
    if (this.here.kind === "word" && TABLE_PARTS.includes(this.here.value)) this.tablePart(table);
    else this.newColumn(table);
  }

  private newColumn(table: DraftTable): void {
    const place = this.placeAt(this.here.at);
    const name = this.name("a column");
    const column: DraftColumn = { name, type: this.type(), required: false, place };
    this.columnParts(column);
    table.columns.push(column);
  }

  private type(): string {
    const token = this.here;
    if (token.kind === "name" && token.value !== "") {
      this.next += 1;
      return token.value;
    }
    const type = token.kind === "word" ? TYPES.get(token.value) : undefined;
    if (type === undefined) throw this.wrong(`a type: ${[...NAMES.values()].join(", ")}, or a type in quotation marks`);
    this.next += 1;
    if (token.value === "DOUBLE") this.needWords("PRECISION");
    if (this.here.kind === "mark" && this.here.value === "(") throw new StatementFault(this.here, "The catalog keeps no length of a type");
    return type;
  }

  /** This method reads the parts of a column after its type. */
  private columnParts(column: DraftColumn): void {
    let unique: Token | undefined;
    for (;;) {
      const token = this.here;
      const back = this.words("CONSTRAINT") ? this.name("the constraint") : undefined;
      if (this.words("REFERENCES")) this.linkTo(column, this.references(back));
      else if (back !== undefined) throw this.wrong("REFERENCES");
      else if (this.words("NOT", "NULL")) column.required = true;
      else if (this.words("NULL")) column.required = false;
      else if (this.words("UNIQUE")) unique = token;
      else break;
    }
    if (unique !== undefined) this.oneToOne(column, unique);
    if (this.here.kind === "word") throw this.notKept();
  }

  /** This method gives the problem of a part that the catalog does not keep. */
  private notKept(): StatementFault {
    const { value, raw } = this.here;
    if (value === "PRIMARY") return new StatementFault(this.here, "Each row has its id already. Remove the primary key and its column");
    return new StatementFault(this.here, `The catalog does not keep the part ${raw} of a table`);
  }

  private oneToOne({ link }: DraftColumn, token: Token): void {
    if (link === undefined) throw new StatementFault(token, "UNIQUE is only for a column with REFERENCES. The key of a table is not a part of this text");
    link.one = true;
  }

  /** This method reads the target and the delete rule of a link. With no rule, the rule is `refuse`, as in standard SQL. */
  private references(back: string | undefined): Constraint {
    const table = this.name("a table");
    if (this.here.kind === "mark" && this.here.value === "(") throw new StatementFault(this.here, "A link always points to the id of a row. Remove the name of the column");
    let onDelete: DeleteRule = "refuse";
    if (this.words("ON", "DELETE")) {
      if (this.words("CASCADE")) onDelete = "cascade";
      else if (this.words("SET", "NULL")) onDelete = "clear";
      else if (!this.words("RESTRICT") && !this.words("NO", "ACTION")) throw this.wrong("CASCADE, SET NULL, RESTRICT or NO ACTION");
    }
    if (this.here.kind === "word" && this.here.value === "ON") throw new StatementFault(this.here, "The id of a row does not change, so a link has only ON DELETE");
    return { table, onDelete, ...(back !== undefined && { back }) };
  }

  private linkTo(column: DraftColumn, link: Constraint): void {
    column.type = "ref";
    column.link = { ...column.link, ...link };
  }

  /** This method reads a constraint of a table for one of its columns. */
  private tablePart(table: DraftTable): void {
    const back = this.words("CONSTRAINT") ? this.name("the constraint") : undefined;
    const token = this.here;
    if (this.words("FOREIGN", "KEY")) {
      const column = this.columnInMarks(table);
      this.needWords("REFERENCES");
      this.linkTo(column, this.references(back));
    } else if (this.words("UNIQUE")) this.oneToOne(this.columnInMarks(table), token);
    else throw this.notKept();
  }

  private columnInMarks(table: DraftTable): DraftColumn {
    this.needMark("(");
    const column = this.column(table);
    if (this.here.kind === "mark" && this.here.value === ",") throw new StatementFault(this.here, "A link has one column");
    this.needMark(")");
    return column;
  }

  private alter(): void {
    const table = this.table();
    do this.action(table);
    while (this.mark(","));
  }

  /** This method reads one action of `ALTER TABLE`. */
  private action(table: DraftTable): void {
    const place = this.placeAt(this.here.at);
    if (this.words("ADD")) {
      if (this.words("COLUMN")) this.newColumn(table);
      else this.part(table);
    } else if (this.words("DROP")) {
      if (this.here.kind === "word" && this.here.value === "CONSTRAINT") throw new StatementFault(this.here, "A link goes with its column. Use DROP COLUMN");
      this.words("COLUMN");
      const column = this.column(table);
      if (column.id !== undefined) this.dropped.set(column.id, place);
      table.columns.splice(table.columns.indexOf(column), 1);
    } else if (this.words("RENAME", "TO")) {
      const token = this.here;
      const name = this.name("a table");
      if (this.tables.some((one) => one !== table && one.name === name)) throw new StatementFault(token, `There is a table "${name}" already`);
      for (const { link } of this.tables.flatMap(({ columns }) => columns)) if (link?.table === table.name) link.table = name;
      Object.assign(table, { name, place });
    } else if (this.words("RENAME")) {
      this.words("COLUMN");
      const column = this.column(table);
      this.needWords("TO");
      column.place = this.placeAt(this.here.at);
      column.name = this.name("a column");
    } else if (this.words("ALTER")) {
      this.words("COLUMN");
      this.change(this.column(table));
    } else throw this.wrong("ADD, DROP, RENAME or ALTER");
  }

  /** This method reads the change of one column. A new type removes the link. */
  private change(column: DraftColumn): void {
    if (this.words("SET", "NOT", "NULL")) column.required = true;
    else if (this.words("DROP", "NOT", "NULL")) column.required = false;
    else if (this.words("TYPE") || this.words("SET", "DATA", "TYPE")) {
      column.type = this.type();
      delete column.link;
    } else throw this.wrong("TYPE, SET NOT NULL or DROP NOT NULL");
  }

  private drop(): void {
    const token = this.here;
    const table = this.table();
    const user = this.tables.flatMap(({ name, columns }) => (name === table.name ? [] : columns.filter(({ link }) => link?.table === table.name).map((column) => `"${column.name}" of "${name}"`)))[0];
    if (user !== undefined) throw new StatementFault(token, `The column ${user} points to this table. Drop the column first`);
    if (table.id !== undefined) this.dropped.set(table.id, this.placeAt(token.at));
    this.tables.splice(this.tables.indexOf(table), 1);
  }
}

/** This function reads the draft of an SQL definition text: the tables of the catalog after each statement. */
export function draftOfSql(catalog: Catalog, text: string): Draft {
  const reader = new Reader(catalog, text);
  reader.read();
  const { tables, problems, dropped } = reader;
  // After a statement with a problem, the later parts can have problems that are not there
  if (problems.length === 0) checkDraft(catalog, tables, problems);
  return { tables, problems, dropped };
}

/** This function writes the tables of a catalog as SQL statements that make them. */
export function sqlOfCatalog(catalog: Catalog): string {
  const name = (own: string): string => (/^[A-Za-z_][A-Za-z0-9_]*$/.test(own) && !OWN_WORDS.has(own.toUpperCase()) ? own : `"${own.replaceAll('"', '""')}"`);
  const rules = { refuse: "RESTRICT", cascade: "CASCADE", clear: "SET NULL" } as const;
  return draftOf(catalog)
    .map((table) => {
      const columns = table.columns.map(({ name: own, type, required, link }) => {
        const reference = link === undefined ? "" : ` CONSTRAINT ${name(link.back!)} REFERENCES ${name(link.table)} ON DELETE ${rules[link.onDelete!]}${link.one ? " UNIQUE" : ""}`;
        return `  ${name(own)} ${link === undefined ? (NAMES.get(type) ?? name(type)) : "text"}${required ? " NOT NULL" : ""}${reference}`;
      });
      const title = table.title === table.name ? "" : `COMMENT ON TABLE ${name(table.name)} IS '${table.title!.replaceAll("'", "''")}';\n`;
      return `CREATE TABLE ${name(table.name)} (${columns.length === 0 ? "" : `\n${columns.join(",\n")}\n`});\n${title}`;
    })
    .join("\n");
}
