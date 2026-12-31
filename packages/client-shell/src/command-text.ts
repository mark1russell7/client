/**
 * The one tokenizer of the text of a bash command. Each function of `estimate.ts` reads its result.
 *
 * It knows quotes, escapes, comments, arithmetic, substitutions, here-strings, here-documents, `case`, `[[ ]]` and arrays.
 * A form that it does not know gets the mark `unsureAt`. From this index on, a reader hides no text, so it sees too much, not too little.
 *
 * The tokenizer reads text, and it starts no program. It has no Node built-in.
 */

/** The words that can come before the name of a command in a simple command. */
export const LEAD_WORDS: ReadonlySet<string> = new Set(["!", "{", "then", "do", "else", "elif", "if", "while", "until", "time", "coproc"]);
/** The words that end a compound command. A lead word can follow them with no operator: `fi then`. */
const CLOSERS: ReadonlySet<string> = new Set(["}", "fi", "done", "esac"]);
/** The words that start a compound command after `coproc NAME`. */
const COMPOUND: ReadonlySet<string> = new Set(["{", "if", "while", "until", "for", "case", "select", "[["]);
/** The nested forms that the tokenizer enters. A deeper text is a form that it does not know. */
const MAX_DEPTH = 200;

/** A word of a command. The indexes are indexes of the command text. */
export interface CommandWord {
  readonly from: number;
  to: number;
  /** The static text of the word, with no quotes. */
  text: string;
  /** The length of `text` at the last part that bash expands, or -1 for a word that is all static. */
  wildAt: number;
  /** True for a word with a part in quotes or with an escape. */
  quoted: boolean;
  /** True when bash can make many words from it: an expansion with no quotes, or braces. */
  split: boolean;
  /** True for an assignment. */
  assign: boolean;
  /** True for a word that has a static part, also an empty one in quotes. With no such part, an expansion can remove the word. */
  solid: boolean;
  /** True for a word with an expansion that is not a command substitution. */
  expands: boolean;
}

/** One simple command. */
export interface SimpleCommand {
  /** The words that can be the name of the program. A second one is there when an expansion can remove the first one. */
  readonly names: CommandWord[];
  /** The pipeline of the command. */
  readonly pipe: { stages: number };
}

/** A quote or a bracket in the text, from its first character to the index after its last one. */
export interface TextGroup {
  readonly kind: "single" | "double" | "ansi" | "raw";
  readonly innerFrom: number;
  readonly innerTo: number;
  readonly to: number;
  /** True in the body of a here-document where bash joined lines first. A backslash before a line end is then no text, also in single quotes. */
  readonly joined: boolean;
}

/** The kind of the text that a mask hides: a quote or a comment, or the body of a here-document. */
type Paint = "none" | "quote" | "body";

/** The result of the tokenizer. */
export interface CommandScan {
  readonly commands: readonly SimpleCommand[];
  readonly functions: ReadonlySet<string>;
  /** The groups, by the index of their first character. */
  readonly groups: ReadonlyMap<number, TextGroup>;
  /** The indexes where the words of a command end. */
  readonly ends: ReadonlySet<number>;
  /** The parts of the text that are no command: `[from, to, kind]`. */
  readonly hidden: readonly (readonly [number, number, Paint])[];
  /** The index of each fork of the shell for a substitution, a subshell, a background job or a coprocess. */
  readonly forks: readonly number[];
  /** The index of the first form that the tokenizer does not know. */
  readonly unsureAt: number | undefined;
}

/** The collected result. The readers of nested texts share it. */
class Output implements CommandScan {
  readonly commands: SimpleCommand[] = [];
  readonly functions: Set<string> = new Set();
  readonly groups: Map<number, TextGroup> = new Map();
  readonly ends: Set<number> = new Set();
  readonly hidden: [number, number, Paint][] = [];
  readonly forks: number[] = [];
  unsureAt: number | undefined;
  depth = 0;
  private kind: Paint = "none";
  private since = 0;

  unsure(at: number): void {
    this.unsureAt = Math.min(at, this.unsureAt ?? at);
  }

  /** This method starts a part of the given kind at `at`. It gives the kind before it. */
  paint(at: number, kind: Paint): Paint {
    const was = this.kind;
    if (was !== "none" && at > this.since) this.hidden.push([this.since, at, was]);
    this.kind = kind;
    this.since = at;
    return was;
  }
}

/** A here-document whose body is not read yet. */
interface PendingDocument {
  readonly from: number;
  readonly tag: string;
  readonly strip: boolean;
  readonly quoted: boolean;
}

/** The reason why a list of commands stopped. */
type Stop = "close" | "esac" | "branch" | "end";

/** The state of the command that the tokenizer reads. */
interface OpenCommand {
  readonly pipe: { stages: number };
  state: "lead" | "words" | "closed";
  names: CommandWord[];
  /** The text of the name of the program, when it is a plain word. */
  program: string;
  /** The count of the words after the name. */
  count: number;
  time: boolean;
  coproc: boolean;
}

const BLANK = " \t";
const META = " \t\n;&|()<>";
/** The start of a `${...}` that gives a second text: `${x:-text}`, `${x+text}`. */
const SECOND_TEXT = /\$\{[!#]?(?:\w+|[@*#?$!-])(?:\[[^\]]*\])?:?[-+=?]/y;
const REDIRECTION = /<<<|<<-|<<|<&|<>|>>|>\||>&|&>>|&>|<|>/y;

class Reader {
  private i = 0;
  private end: number;
  private pending: PendingDocument[] = [];
  /** The count of the open `$( )` and `<( )` around the index. */
  private inside = 0;
  /** True in the body of a here-document, outside the texts in backticks. */
  private inBody = false;
  /** True when `t` has no joined lines, because it is the body of a here-document. */
  private joined = false;

  private readonly t: string;
  private readonly out: Output;
  /** The index in the command text of each character, for the text in backticks. */
  private readonly map: readonly number[] | undefined;

  constructor(text: string, out: Output, map?: readonly number[]) {
    this.t = text;
    this.out = out;
    this.map = map;
    this.end = text.length;
  }

  private at(i: number): number {
    return this.map === undefined ? i : this.map[i]!;
  }

  /** This method gives the character at `i`, or an empty text after the end of the part that it reads. */
  private char(i: number): string {
    return i < this.end ? this.t[i]! : "";
  }

  private unsure(i: number): void {
    this.out.unsure(this.at(i));
  }

  private isJoin(i: number): boolean {
    return this.char(i) === "\\" && this.char(i + 1) === "\n";
  }

  private word0(): CommandWord {
    return { from: this.at(this.i), to: this.at(this.i), text: "", wildAt: -1, quoted: false, split: false, assign: false, solid: false, expands: false };
  }

  private group(kind: TextGroup["kind"], from: number, innerFrom: number, innerTo: number): void {
    this.out.groups.set(this.at(from), { kind, innerFrom: this.at(innerFrom), innerTo: this.at(innerTo), to: this.at(this.i), joined: this.joined });
  }

  private blanks(): void {
    for (;;) {
      if (this.isJoin(this.i)) this.i += 2;
      else if (this.char(this.i) !== "" && BLANK.includes(this.char(this.i))) this.i++;
      else return;
    }
  }

  private newline(): void {
    this.out.ends.add(this.at(this.i));
    this.i++;
    if (this.pending.length > 0) this.documents();
  }

  /** This method skips the blanks, the line ends and the comments before the next word. */
  private lines(): void {
    for (;;) {
      this.blanks();
      if (this.char(this.i) === "\n") this.newline();
      else if (this.char(this.i) === "#") this.comment();
      else return;
    }
  }

  private comment(): void {
    this.out.ends.add(this.at(this.i));
    const was = this.out.paint(this.at(this.i), "quote");
    while (this.i < this.end && this.t[this.i] !== "\n") this.i++;
    this.out.paint(this.at(this.i), was);
  }

  /** This method tells if a word can start at the index. A `<(` starts one. */
  private startsWord(): boolean {
    const c = this.char(this.i);
    return c !== "" && (!META.includes(c) || ((c === "<" || c === ">") && this.char(this.i + 1) === "("));
  }

  /** This method reads a list of commands to its end. The index is then after the end. */
  code(close: ")" | "esac" | ""): Stop {
    let stop: Stop = "end";
    this.nested(() => {
      stop = this.list(close);
    });
    return stop;
  }

  /** This method reads a nested form. A form that is too deep is not known, and the tokenizer reads no text after it. */
  private nested(read: () => void): void {
    if (++this.out.depth > MAX_DEPTH) {
      this.unsure(this.i);
      this.i = this.end;
    } else read();
    this.out.depth--;
  }

  private list(close: ")" | "esac" | ""): Stop {
    let command = this.open({ stages: 1 });
    for (;;) {
      this.blanks();
      const c = this.char(this.i);
      const next = this.char(this.i + 1);
      if (c === "") return "end";
      if (c === "\n") {
        this.newline();
        command = this.open({ stages: 1 });
      } else if (c === "#") {
        this.comment();
      } else if (this.startsWord()) {
        const from = this.i;
        const word = this.word(command.state === "lead");
        // The number or the name of a file descriptor goes with its redirection.
        if (/[<>]/.test(this.char(this.i)) && !word.quoted && word.wildAt < 0 && /^(?:\d+|\{[A-Za-z_]\w*\})$/.test(word.text)) continue;
        if (close === "esac" && command.state === "lead" && word.text === "esac" && !word.quoted) return "esac";
        command = this.take(command, word, from);
      } else if (c === "<" || c === ">" || (c === "&" && next === ">")) {
        this.redirection();
      } else if (c === "(") {
        command = this.bracket(command);
      } else {
        // An operator or a closing bracket ends the command.
        this.out.ends.add(this.at(this.i));
        if (c === ")") {
          if (close === ")") {
            this.i++;
            return "close";
          }
          this.unsure(this.i);
        }
        this.i++;
        if (this.isJoin(this.i) && c !== ")") this.unsure(this.i);
        if (c === "|" && next !== "|") {
          if (next === "&") this.i++;
          command.pipe.stages++;
          command = this.open(command.pipe);
          continue;
        }
        command = this.open({ stages: 1 });
        if (c === "&" && next !== "&") this.out.forks.push(this.at(this.i - 1));
        else if (c === ";" && (next === ";" || next === "&")) {
          this.i++;
          if (next === ";" && this.char(this.i) === "&") this.i++;
          if (close === "esac") return "branch";
        } else if (next === c && c !== ")") this.i++;
      }
    }
  }

  private open(pipe: { stages: number }): OpenCommand {
    return { pipe, state: "lead", names: [], program: "", count: 0, time: false, coproc: false };
  }

  /** This method adds a word to a command. It gives the open command after the word. */
  private take(command: OpenCommand, word: CommandWord, from: number): OpenCommand {
    const plain = word.quoted || word.wildAt >= 0 ? "" : word.text;
    if (command.state === "closed") {
      return LEAD_WORDS.has(plain) || CLOSERS.has(plain) ? this.take(this.open(command.pipe), word, from) : command;
    }
    if (command.state === "words") {
      const last = command.names.at(-1)!;
      if (command.count === command.names.length - 1 && !last.solid && last.split) command.names.push(word);
      command.count++;
      const loop = (command.program === "for" || command.program === "select") && command.count === 2 && plain === "do";
      return loop || (command.coproc && command.count === 1 && COMPOUND.has(plain)) ? this.take(this.open(command.pipe), word, from) : command;
    }
    if (word.assign || (command.time && (plain === "-p" || plain === "--"))) return command;
    if (LEAD_WORDS.has(plain)) {
      command.time = plain === "time";
      command.coproc = plain === "coproc";
      if (command.coproc) this.out.forks.push(this.at(from));
      return command;
    }
    if (plain === "function") {
      this.blanks();
      if (this.startsWord()) this.out.functions.add(this.word(false).text);
      this.emptyBrackets();
      return command;
    }
    command.names = [word];
    command.program = plain;
    command.state = CLOSERS.has(plain) ? "closed" : "words";
    this.out.commands.push({ names: command.names, pipe: command.pipe });
    if (plain === "case") {
      this.branches(from);
      command.state = "closed";
    } else if (plain === "[[") {
      if (!this.condition()) this.unsure(from);
      command.state = "closed";
    }
    return command;
  }

  /** This method reads the `()` of the definition of a function. It tells if they are there. */
  private emptyBrackets(): boolean {
    const from = this.i;
    this.blanks();
    if (this.char(this.i) === "(") {
      this.i++;
      this.blanks();
      if (this.char(this.i) === ")") {
        this.i++;
        return true;
      }
    }
    this.i = from;
    return false;
  }

  /** This method reads a `(` that is outside a word. */
  private bracket(command: OpenCommand): OpenCommand {
    const from = this.i;
    const loop = command.program === "for" && command.count === 0;
    if (command.state === "words" && !loop && !(command.coproc && command.count === 0)) {
      if (command.count === 0 && this.emptyBrackets()) {
        // The definition of a function: its name is no call.
        this.out.functions.add(command.names[0]!.text);
        command.names.length = 0;
        return this.open(command.pipe);
      }
      // Bash accepts no bracket at this place.
      this.unsure(from);
      this.i++;
      this.pair("(", ")");
      this.group("raw", from, from, this.i);
      return command;
    }
    if (command.state === "closed") this.unsure(from);
    if (this.char(from + 1) === "(") {
      this.i += 2;
      if (!this.arithmetic()) this.unsure(from);
    } else {
      this.i++;
      if (this.isJoin(this.i)) this.unsure(from);
      this.out.forks.push(this.at(from));
      if (this.code(")") !== "close") this.unsure(from);
    }
    const after = this.open(command.pipe);
    after.state = "closed";
    return after;
  }

  /** This method reads a redirection with its word. A here-document waits for the end of the line. */
  private redirection(): void {
    const from = this.i;
    REDIRECTION.lastIndex = from;
    const operator = REDIRECTION.exec(this.t)![0];
    this.i += operator.length;
    if (this.isJoin(this.i)) this.unsure(from);
    this.blanks();
    if (!this.startsWord()) return;
    const wordFrom = this.i;
    const word = this.word(false);
    if (operator !== "<<" && operator !== "<<-") return;
    // Bash does not expand an end word, and it keeps its text. The rules for its quotes are not known here.
    if (word.wildAt >= 0) this.unsure(from);
    this.pending.push({
      from: this.at(from),
      tag: word.wildAt >= 0 ? this.t.slice(wordFrom, this.i) : word.text,
      strip: operator === "<<-",
      quoted: word.quoted,
    });
  }

  /** This method reads the bodies of the here-documents of the line before the index. */
  private documents(): void {
    for (const document of this.pending.splice(0)) this.document(document);
  }

  private document(document: PendingDocument): void {
    const start = this.i;
    let bodyEnd = this.end;
    let next = this.end;
    let found = false;
    for (let from = start; from < this.end && !found; ) {
      let to = from;
      let line = "";
      for (;;) {
        const newline = this.t.indexOf("\n", to);
        const stop = newline < 0 || newline > this.end ? this.end : newline;
        const part = this.t.slice(to, stop);
        to = Math.min(stop + 1, this.end);
        // With no quotes in the end word, a backslash before a line end joins two lines of the body.
        if (document.quoted || stop >= this.end || trailing(part) % 2 === 0) {
          line += part;
          break;
        }
        line += part.slice(0, -1);
      }
      const text = document.strip ? line.replace(/^\t+/, "") : line;
      if (text === document.tag) {
        found = true;
        next = to;
      } else if (this.inside > 0 && text.startsWith(document.tag) && text.includes(")")) {
        // Bash 5.2 ends the document of a substitution also at `EOF)`. Other versions differ.
        this.out.unsure(document.from);
        found = true;
        next = from + this.t.slice(from, to).indexOf(document.tag) + document.tag.length;
      }
      if (found) bodyEnd = from;
      from = to;
    }
    if (!found) this.unsure(start);
    const was = this.out.paint(this.at(start), "body");
    if (!document.quoted) this.body(bodyEnd);
    this.i = next;
    // The line of the end word stays in the text of `maskHeredocs`.
    this.out.paint(this.at(bodyEnd), "quote");
    this.out.paint(this.at(next), was);
  }

  /** This method reads the substitutions in the body of a here-document. Each other character of the body is text. */
  private body(bodyEnd: number): void {
    const body = this.t.slice(this.i, bodyEnd);
    if (!body.includes("\\\n")) {
      const { end, inBody } = this;
      this.end = bodyEnd;
      this.inBody = true;
      this.bodyText();
      this.end = end;
      this.inBody = inBody;
      return;
    }
    // Bash joins the lines of the body first, so a joined line also continues a comment or a quote of a substitution.
    let text = "";
    const map: number[] = [];
    const joins = new Map<number, number>();
    for (const part of body.match(/\\[\s\S]|[^\\]+|\\$/g) ?? []) {
      if (part === "\\\n") joins.set(text.length, joins.get(text.length) ?? this.at(this.i));
      else {
        for (let k = 0; k < part.length; k++) map.push(this.at(this.i + k));
        text += part;
      }
      this.i += part.length;
    }
    map.push(this.at(bodyEnd));
    const reader = new Reader(text, this.out, map);
    reader.inside = this.inside;
    reader.inBody = true;
    reader.joined = this.joined || joins.size > 0;
    reader.bodyText(joins);
  }

  /** This method reads a body with no joined lines. `joins` has the index of each removed join in the command text, by the index of the character after it. */
  private bodyText(joins?: ReadonlyMap<number, number>): void {
    const word = this.word0();
    while (this.i < this.end) {
      const join = joins?.get(this.i);
      if (join !== undefined) {
        // The backslash stays in the text of `maskHeredocs`, so that the next line is no end word.
        const was = this.out.paint(join, "quote");
        this.out.paint(this.at(this.i), was);
      }
      const c = this.t[this.i];
      if (c === "\\") this.i += 2;
      else if (c === "$") this.dollar(word, true);
      else if (c === "`") this.backticks(word, false);
      else this.i++;
    }
  }

  /** This method reads the branches of a `case` after its first word. */
  private branches(from: number): void {
    this.blanks();
    if (!this.startsWord()) return this.unsure(from);
    this.word(false);
    this.lines();
    if (!this.startsWord() || this.word(false).text !== "in") return this.unsure(from);
    for (;;) {
      this.lines();
      const bracket = this.char(this.i) === "(";
      if (bracket) this.i++;
      for (let first = true; ; first = false) {
        this.blanks();
        const c = this.char(this.i);
        if (c === ")") break;
        if (c === "|") this.i++;
        else if (!this.startsWord()) return this.unsure(from);
        else if (this.word(false).text === "esac" && first && !bracket) return;
      }
      this.out.ends.add(this.at(this.i));
      this.i++;
      const stop = this.code("esac");
      if (stop === "esac") return;
      if (stop === "end") return this.unsure(from);
    }
  }

  /** This method reads the text of `[[` to its `]]`. The operators in it are no operators of commands. */
  private condition(): boolean {
    while (this.i < this.end) {
      this.blanks();
      const c = this.char(this.i);
      if (c === "\n") this.newline();
      else if (c === "#") {
        // A `#` starts a comment, but not in each regular expression.
        this.unsure(this.i);
        this.i++;
      } else if (this.startsWord()) {
        const word = this.word(false);
        if (word.text === "]]" && !word.quoted && word.wildAt < 0) return true;
      } else {
        if (c === "<" && this.char(this.i + 1) === "<") this.unsure(this.i);
        this.i++;
      }
    }
    return false;
  }

  /** This method reads the elements of an array, from its `(` to its `)`. */
  private elements(): void {
    const from = this.i;
    this.i++;
    for (;;) {
      this.lines();
      if (this.startsWord()) this.word(false);
      else {
        const c = this.char(this.i);
        if (c !== ")") this.unsure(from);
        if (c === "") break;
        this.i++;
        if (c === ")") break;
      }
    }
    this.group("raw", from, from, this.i);
  }

  /** This method reads arithmetic after its `((`. It tells if the text ends with `))`. */
  private arithmetic(): boolean {
    if (!this.pair("(", ")") || this.char(this.i) !== ")") return false;
    this.i++;
    return true;
  }

  /** This method reads to the bracket that closes the one before the index. The text between them is no command, but its substitutions run. */
  private pair(open: string, close: string): boolean {
    const word = this.word0();
    let depth = 1;
    while (this.i < this.end) {
      const c = this.t[this.i]!;
      if (c === "'") {
        // The versions of bash do not agree on a single quote in arithmetic.
        this.unsure(this.i);
        this.single(word);
      } else if (!this.expansion(word, c, true)) {
        this.i++;
        if (c === open) depth++;
        else if (c === close && --depth === 0) return true;
      }
    }
    return false;
  }

  /** This method reads an escape, a double quote or an expansion at the index. It gives false for each other character. */
  private expansion(word: CommandWord, c: string, inQuotes: boolean): boolean {
    if (c === "\\") {
      this.i += 2;
      return true;
    }
    if (c !== '"' && c !== "$" && c !== "`") return false;
    this.nested(() => {
      if (c === '"') this.double(word, this.i);
      else if (c === "$") this.dollar(word, inQuotes);
      else this.backticks(word, inQuotes);
    });
    return true;
  }

  /** This method reads one word. The caller knows that a word starts at the index. */
  private word(first: boolean): CommandWord {
    const word = this.word0();
    const start = this.i;
    let openSet = false;
    let braces = "";
    let equals = false;
    while (this.i < this.end) {
      const c = this.t[this.i]!;
      if (c === "\\") {
        const next = this.char(this.i + 1);
        this.i += 2;
        if (next === "\n") continue;
        word.text += next;
        word.quoted = true;
        word.solid = true;
      } else if (c === "'") this.single(word);
      else if (this.expansion(word, c, false)) continue;
      else if ((c === "<" || c === ">") && this.char(this.i + 1) === "(") {
        this.substitution(word, this.i, true);
        // Bash puts a path of a pipe in the word, for example `/dev/fd/63`.
        word.text += "/fd";
        word.solid = true;
      } else if (c === "(" && word.assign && this.t[this.i - 1] === "=") this.nested(() => this.elements());
      else if (c === "(" && this.i > start && "?*+@!".includes(this.t[this.i - 1]!) && word.text !== "!") {
        // A pattern of `extglob`. Bash accepts it only with this option.
        const from = this.i++;
        this.unsure(from);
        this.pair("(", ")");
        this.group("raw", from, from, this.i);
        wild(word, true);
      } else if (META.includes(c)) break;
      else {
        this.i++;
        if (c === "=" && !equals && !word.quoted && word.wildAt < 0 && /^[A-Za-z_]\w*(?:\[\])?\+?$/.test(word.text)) word.assign = true;
        if (c === "=") equals = true;
        word.text += c;
        word.solid = true;
        if (c === "*" || c === "?" || (c === "]" && openSet)) wild(word, false);
        else if (c === "[") {
          // The index of an array element is arithmetic, not words.
          if (first && !word.quoted && word.wildAt < 0 && /^[A-Za-z_]\w*\[$/.test(word.text)) {
            const from = this.i - 1;
            if (!this.pair("[", "]")) this.unsure(from);
            this.group("raw", from, from, this.i);
            word.text += "]";
          } else openSet = true;
        } else if (c === "{") braces = "{";
        else if (braces === "{" && (c === "," || (c === "." && this.char(this.i) === "."))) braces = "{,";
        else if (c === "}" && braces === "{,") wild(word, true);
      }
    }
    this.i = Math.min(this.i, this.end);
    word.to = this.at(this.i);
    return word;
  }

  private single(word: CommandWord): void {
    const from = this.i;
    const was = this.out.paint(this.at(from), "quote");
    const close = this.t.indexOf("'", from + 1);
    const found = close >= 0 && close < this.end;
    const innerTo = found ? close : this.end;
    if (!found) this.unsure(from);
    this.i = found ? close + 1 : this.end;
    word.text += this.t.slice(from + 1, innerTo);
    word.quoted = true;
    word.solid = true;
    this.out.paint(this.at(this.i), was);
    this.group("single", from, from + 1, innerTo);
  }

  /** This method reads a `$'...'` quote. */
  private ansi(word: CommandWord): void {
    const from = this.i;
    const was = this.out.paint(this.at(from), "quote");
    this.i += 2;
    while (this.i < this.end && this.t[this.i] !== "'") this.i += this.t[this.i] === "\\" ? 2 : 1;
    const innerTo = Math.min(this.i, this.end);
    if (this.i >= this.end) this.unsure(from);
    this.i = Math.min(this.i + 1, this.end);
    word.text += ansiText(this.t.slice(from + 2, innerTo));
    word.quoted = true;
    word.solid = true;
    this.out.paint(this.at(this.i), was);
    this.group("ansi", from, from + 2, innerTo);
  }

  /** This method reads a double quote. `from` is the index of the quote, or of the `$` before it. */
  private double(word: CommandWord, from: number): void {
    const was = this.out.paint(this.at(from), "quote");
    const innerFrom = (this.i = this.t.indexOf('"', from) + 1);
    const inner = this.word0();
    let closed = false;
    while (this.i < this.end && !closed) {
      const c = this.t[this.i]!;
      if (c === '"') closed = true;
      else if (c === "\\") {
        const next = this.char(this.i + 1);
        this.i += 2;
        if (next !== "\n") inner.text += '$`"\\'.includes(next) ? next : c + next;
      } else if (!this.expansion(inner, c, true)) {
        inner.text += c;
        this.i++;
      }
    }
    this.i = Math.min(this.i, this.end);
    const innerTo = this.i;
    if (closed) this.i++;
    else this.unsure(from);
    if (inner.wildAt >= 0) word.wildAt = word.text.length + inner.wildAt;
    word.text += inner.text;
    word.quoted = true;
    // Bash can make no word or many words from "$@".
    if (inner.split) word.split = true;
    else word.solid = true;
    if (inner.expands) word.expands = true;
    this.out.paint(this.at(this.i), was);
    this.group("double", from, innerFrom, innerTo);
  }

  /** This method reads the form that starts with a `$`. */
  private dollar(word: CommandWord, inQuotes: boolean): void {
    const from = this.i;
    const next = this.char(from + 1);
    if (this.isJoin(from + 1) || (next === "(" && this.isJoin(from + 2))) this.unsure(from);
    if (next === "(" && this.char(from + 2) === "(") {
      this.i += 3;
      word.expands = true;
      wild(word, false);
      word.solid = true;
      if (!this.arithmetic()) {
        // Bash then reads the text as a substitution with a subshell.
        this.unsure(from);
        word.split = true;
      }
      this.group("raw", from, from, this.i);
    } else if (next === "(") {
      this.substitution(word, from, inQuotes);
    } else if (next === "{") {
      this.parameter(word, inQuotes);
    } else if (next === "[") {
      this.i += 2;
      word.solid = true;
      wild(word, false);
      if (!this.pair("[", "]")) this.unsure(from);
      this.group("raw", from, from, this.i);
    } else if (next === "'" && !inQuotes) {
      this.ansi(word);
    } else if (next === '"' && !inQuotes) {
      this.double(word, from);
    } else if (/[A-Za-z0-9_@*#?$!-]/.test(next)) {
      this.i += 2;
      if (/[A-Za-z_]/.test(next)) while (/\w/.test(this.char(this.i))) this.i++;
      word.expands = true;
      wild(word, !inQuotes || next === "@");
    } else {
      this.i++;
      word.text += "$";
      word.solid = true;
    }
  }

  /** This method reads a `${...}`. */
  private parameter(word: CommandWord, inQuotes: boolean): void {
    const from = this.i;
    this.i += 2;
    // Bash 5.3 runs the commands of `${ a; }`.
    if (/[\s|(]/.test(this.char(this.i))) this.unsure(from);
    SECOND_TEXT.lastIndex = from;
    const secondText = inQuotes && SECOND_TEXT.test(this.t);
    const inner = this.word0();
    let list = false;
    let closed = false;
    while (this.i < this.end && !closed) {
      const c = this.t[this.i]!;
      if (c === "}") closed = true;
      else if (c === "'") {
        // In double quotes, bash reads this quote two times, with two rules. In a second text, other shells and the POSIX mode read a plain character.
        if (inQuotes) this.unsure(this.i);
        if (secondText) this.i++;
        else this.single(inner);
        continue;
      } else if (this.expansion(inner, c, inQuotes)) continue;
      if (c === "@") list = true;
      if ((c === "<" || c === ">") && this.char(this.i + 1) === "(") this.unsure(this.i);
      this.i++;
    }
    this.i = Math.min(this.i, this.end);
    if (!closed) this.unsure(from);
    word.expands = true;
    wild(word, !inQuotes || list);
    this.group("raw", from, from, this.i);
  }

  /** This method reads a `$(...)`, a `<(...)` or a `>(...)`. Its text is a text of commands. */
  private substitution(word: CommandWord, from: number, inQuotes = false): void {
    const was = this.out.paint(this.at(from), "none");
    const outer = this.pending;
    this.pending = [];
    this.inside++;
    this.i = from + 2;
    this.out.forks.push(this.at(from));
    if (this.code(")") !== "close") this.unsure(from);
    this.inside--;
    if (this.pending.length > 0) {
      // Bash 5.2 reads this body after the line of the substitution. Other versions differ.
      this.out.unsure(this.pending[0]!.from);
      outer.push(...this.pending);
    }
    this.pending = outer;
    this.out.paint(this.at(this.i), was);
    wild(word, !inQuotes);
    this.group("raw", from, from, this.i);
  }

  /** This method reads a text in backticks. Bash removes one level of backslashes before it reads the commands. */
  private backticks(word: CommandWord, inQuotes: boolean): void {
    const from = this.i;
    const was = this.out.paint(this.at(from), "none");
    const map: number[] = [];
    let text = "";
    this.i++;
    while (this.i < this.end && this.t[this.i] !== "`") {
      map.push(this.at(this.i));
      const next = this.char(this.i + 1);
      if (this.t[this.i] === "\\" && next !== "") {
        if ("$`\\".includes(next) || (next === '"' && inQuotes)) text += next;
        else {
          text += `\\${next}`;
          map.push(this.at(this.i + 1));
          if (next === '"') this.unsureQuote(from);
        }
        this.i += 2;
      } else text += this.t[this.i++];
    }
    map.push(this.at(this.i));
    this.out.forks.push(this.at(from));
    const reader = new Reader(text, this.out, map);
    reader.joined = this.joined;
    if (this.i < this.end) {
      this.out.ends.add(this.at(this.i));
      reader.code("");
      this.i++;
    } else {
      this.unsure(from);
      reader.code("");
    }
    this.out.paint(this.at(this.i), was);
    wild(word, !inQuotes);
    this.group("raw", from, from, this.i);
  }

  /** This method marks an escaped quote in the backticks of a here-document: its rules are not known here. */
  private unsureQuote(from: number): void {
    if (this.inBody) this.unsure(from);
  }
}

/** This function gives the count of the backslashes at the end of a text. */
function trailing(text: string): number {
  let count = 0;
  while (count < text.length && text[text.length - 1 - count] === "\\") count++;
  return count;
}

/** This function marks an expansion at the end of the text of a word. */
function wild(word: CommandWord, split: boolean): void {
  word.wildAt = word.text.length;
  if (split) word.split = true;
}

const ANSI: Readonly<Record<string, string>> = { a: "\x07", b: "\b", e: "\x1b", E: "\x1b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v" };

/** This function gives the text of a `$'...'` quote. */
export function ansiText(inner: string): string {
  return inner.replace(/\\(?:([0-7]{1,3})|x([\da-fA-F]{1,2})|u([\da-fA-F]{1,4})|U([\da-fA-F]{1,8})|c([\s\S])|([\s\S]))/g, (whole, octal, hex, u, long, control, other) => {
    if (octal !== undefined) return String.fromCharCode(Number.parseInt(octal, 8) & 0xff);
    const code = hex ?? u ?? long;
    if (code !== undefined) {
      const point = Number.parseInt(code, 16);
      return point <= 0x10ffff ? String.fromCodePoint(point) : whole;
    }
    if (control !== undefined) return String.fromCharCode(control.charCodeAt(0) & 0x1f);
    return ANSI[other] ?? ("\\'\"?".includes(other) ? other : whole);
  });
}

/** The last text and its result. A guard asks for the words of each call of one text, so the second read costs nothing. */
let last: { readonly text: string; readonly scan: CommandScan } | undefined;

/** This function reads the text of a bash command. It gives the same result for the same text. */
export function scanCommand(text: string): CommandScan {
  if (last?.text === text) return last.scan;
  const scan = new Output();
  new Reader(text, scan).code("");
  scan.paint(text.length, "none");
  last = { text, scan };
  return scan;
}
