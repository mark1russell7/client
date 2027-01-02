/**
 * Command Line Splitting
 *
 * This module splits the argv of a program into the global flags, the command path, and the
 * input of the procedure. The rules:
 *
 * - A flag before the command path, or between two words of a group, is a global flag.
 * - After the path, a flag is the procedure's when the procedure declares it (its field name, the
 *   kebab-case name, or its short letter). Otherwise it is a global flag. Otherwise it is an error.
 *   So `tool docker compose down -v` gives `-v` to the procedure, not to `--version`.
 * - Each value is converted by the type of its field: a string field keeps its text.
 * - A repeated array flag collects its values. A repeated record flag (`--env A=1 --env B=2`) merges.
 * - A boolean flag of a command takes `true`/`false` after it, or `--flag=false`, or `--no-flag`.
 *   A boolean global flag takes only `--flag=false`, because the word after it can be the command.
 * - Short flags are `-x`, `-x=value`, `-xvalue` (a flag with a value) or `-abc` (boolean flags).
 *   `-x=` gives the empty text. The rules are the same before and after the command.
 * - The word `null` gives null in a field that takes null and takes no text.
 * - A repeated global flag with a value keeps the last value. A repeatable one (`--events`)
 *   collects its values, separated by commas.
 * - A negative number is a value, not a flag. `--` ends the flags.
 * - The positional fields take the arguments in order. A last array field takes the rest.
 *   An argument that no field takes is an error.
 * - With `defaultCommand`, a command line that names no command starts that command. All its words
 *   are then flags and arguments of the command. In a program with only that command, no word names
 *   a command.
 * - `meta.aliases` gives more names to a flag. `meta.separators` splits one flag value into items.
 * - With `readFile`, a value `@<file>` is the text of the file. A value `@@<text>` is the text `@<text>`.
 * - Each problem is a record (`ParseProblem`): a code, the flag, the field and the text. The
 *   `errors` list holds the texts of the same records, in the same order.
 */

import { readAtFile } from "./at-file.js";
import {
  convertList,
  convertValue,
  fieldsOf,
  isBooleanType,
  itemTypeAt,
  listedProblem,
  ownValue,
  toCamel,
  toKebab,
  type CLIMeta,
  type CommandLike,
  type FieldType,
} from "./fields.js";

/** A global flag of a program: a flag that applies to each command. */
export interface GlobalFlag {
  /** The long name, without "--" */
  readonly long: string;
  /** The short letter, without "-" */
  readonly short?: string | undefined;
  /** True when the flag takes a value */
  readonly takesValue: boolean;
  /** True when the flag can be given more than one time: its values add up, separated by commas */
  readonly repeatable?: boolean | undefined;
  /** True when the help of a command does not list the flag */
  readonly hidden?: boolean | undefined;
  /** The help text */
  readonly description: string;
}

/** This function finds the global flag with this long name, or with this short letter. */
export function findGlobalFlag(globals: readonly GlobalFlag[], name: string, short: boolean): GlobalFlag | undefined {
  return globals.find((flag) => (short ? flag.short === name : flag.long === name));
}

/** The global flags that the command line gives: true for a flag, text for a flag with a value */
export type Globals = Record<string, string | boolean | undefined>;

/** The options of the parse of a command line. */
export interface ParseOptions {
  /** The name of the program, for the messages. */
  name: string;
  /** The global flags of the program. */
  globals: readonly GlobalFlag[];
  /**
   * The function that reads a file for a value `@<file>`. Without it, a value that starts with
   * `@` stays text.
   */
  readFile?: ((path: string) => string) | undefined;
  /**
   * The path of the command that starts when the command line names no command. In a program with
   * only this command, no word names a command: each word is an argument.
   */
  defaultCommand?: readonly string[] | undefined;
  /**
   * True gives a problem `BAD_VALUE` for a text that is not in the list of its enum, or that is
   * not its literal. The default is false: the schema of the command finds it. Use it for a program
   * that reads the parse without a schema.
   */
  checkValues?: boolean | undefined;
}

/**
 * The kinds of the problems of a parse:
 *
 * - `UNKNOWN_GLOBAL`: a flag before the command path that is not a global flag.
 * - `UNKNOWN_FLAG`: a flag after the command path that neither the command nor the globals declare.
 * - `NEEDS_VALUE`: a flag that takes a value has no value.
 * - `TAKES_NO_VALUE`: a flag `--no-<name>` has a value.
 * - `BAD_VALUE`: the text of a value does not convert to the type of its field or flag. With
 *   `checkValues`, also a text that is not in the list of its enum.
 * - `FILE_NOT_READ`: the file of a value `@<file>` cannot be read.
 * - `GIVEN_TWICE`: a field has a value from an argument and from a flag.
 * - `EXTRA_ARGUMENTS`: arguments that no positional field takes.
 *
 * A program of `createProcedureCli()` adds four kinds after the parse. The parse never gives them:
 *
 * - `UNKNOWN_COMMAND`: no command and no group has the path.
 * - `BAD_FORMAT`: the value of `--format` is not an output format.
 * - `BAD_DATA`: the value of `--data` is not a JSON object, or its file cannot be read.
 * - `INVALID_INPUT`: the schema or the client refuses the input, or an argument is missing.
 */
export const PARSE_PROBLEM_CODES = [
  "UNKNOWN_GLOBAL",
  "UNKNOWN_FLAG",
  "NEEDS_VALUE",
  "TAKES_NO_VALUE",
  "BAD_VALUE",
  "FILE_NOT_READ",
  "GIVEN_TWICE",
  "EXTRA_ARGUMENTS",
  "UNKNOWN_COMMAND",
  "BAD_FORMAT",
  "BAD_DATA",
  "INVALID_INPUT",
] as const;

/** The kind of a problem of a command line: one of `PARSE_PROBLEM_CODES`. */
export type ParseProblemCode = (typeof PARSE_PROBLEM_CODES)[number];

/** One problem of a parse, as a record. */
export interface ParseProblem {
  /** The kind of the problem. */
  code: ParseProblemCode;
  /** The flag as the command line gives it (`--name`, `-n`), or undefined for an argument. */
  flag: string | undefined;
  /** The field of the command, or the long name of a global flag, when the problem has one. */
  field: string | undefined;
  /** The text of the problem, the same text as in `errors`. */
  message: string;
}

/** This function makes a problem record. */
export function problemOf(code: ParseProblemCode, message: string, flag?: string, field?: string): ParseProblem {
  return { code, flag, field, message };
}

/** The result of the parse of a command line. */
export interface ParsedCommandLine<T extends CommandLike = CommandLike> {
  /** The command path */
  path: string[];
  /** True when the command line names no command, and the path is the `defaultCommand` */
  defaulted: boolean;
  /** The procedure at the path, if there is one */
  procedure: T | undefined;
  /** The procedure input, converted by the field types (not validated yet) */
  input: Record<string, unknown>;
  /** The global flags */
  globals: Globals;
  /** The arguments that no positional field took */
  extraArguments: string[];
  /** The problems, one message each */
  errors: string[];
  /** The problems as records, in the order of `errors` */
  problems: ParseProblem[];
}

// The digits before the point and the digits after it are two groups, so each token has one match
const NEGATIVE_NUMBER = /^-(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?$/;
const ANY: FieldType = { kind: "any" };

/** The flag of a label: the label when it is a flag (`--name`, `-n`), else undefined (an argument). */
function flagOf(label: string): string | undefined {
  return label.startsWith("-") ? label : undefined;
}

/** A token that is a flag (not a value, not a negative number, not "-" alone) */
function isFlag(token: string): boolean {
  return token.startsWith("-") && token !== "-" && !NEGATIVE_NUMBER.test(token);
}

/**
 * Find a procedure matching the given path
 */
export function findProcedure<T extends CommandLike>(procedures: readonly T[], path: readonly string[]): T | undefined {
  return procedures.find((p) => p.path.length === path.length && p.path.every((seg, i) => seg === path[i]));
}

/**
 * Find procedures that are children of the given path
 */
export function findChildren<T extends CommandLike>(procedures: readonly T[], path: readonly string[]): T[] {
  return procedures.filter((p) => p.path.length > path.length && path.every((seg, i) => seg === p.path[i]));
}

/** The flag of one field of a command. */
export interface FlagSpec {
  /** The name of the field */
  field: string;
  /** The type of the field */
  type: FieldType;
  /** The text between the items of an array field in one flag value */
  separator?: string | undefined;
}

/** The flags that a command declares, from `procedureFlags()`. */
export interface ProcedureFlags {
  /** The flags by each long name, without "--" */
  long: Map<string, FlagSpec>;
  /** The flags by their short letter */
  short: Map<string, FlagSpec>;
  /** The field types by field name */
  fields: Map<string, FieldType>;
  /** True when the schema has readable fields: then an unknown flag is an error */
  typed: boolean;
  /** The CLI metadata of the command */
  meta: CLIMeta;
}

/** A name that no flag sets: an assignment to it changes the prototype of an object. */
const PROTOTYPE_NAME = "__proto__";

/**
 * The flags a procedure declares: each field of its input schema (camelCase and kebab-case
 * names), and the short letters, the more names and the separators of its metadata. A name of a
 * field is always the flag of that field: an alias or the kebab-case name of another field does
 * not replace it. A field `__proto__` has no flag.
 */
export function procedureFlags(procedure: CommandLike | undefined): ProcedureFlags {
  const meta = (procedure?.metadata ?? {}) as CLIMeta;
  const schemaFields = procedure ? fieldsOf(procedure) : [];
  const fields = new Map(schemaFields.filter((field) => field.name !== PROTOTYPE_NAME).map((field) => [field.name, field.fieldType]));
  const long = new Map<string, FlagSpec>();
  const short = new Map<string, FlagSpec>();

  const specOf = (field: string): FlagSpec => {
    const type = fields.get(field) ?? ANY;
    const separator = type.kind === "array" ? ownValue(meta.separators, field) : undefined;
    return separator ? { field, type, separator } : { field, type };
  };
  /** The flag of a field that the metadata names. A field that is not in the schema gets one. */
  const metaSpec = (field: string): FlagSpec => {
    const known = long.get(field);
    if (known) return known;
    const spec = specOf(field);
    long.set(field, spec);
    if (!long.has(toKebab(field))) long.set(toKebab(field), spec);
    return spec;
  };
  const specs = [...fields.keys()].map(specOf);
  // The exact names go after the kebab-case names, so `dry-run` stays the flag of the field `dry-run`
  for (const spec of specs) long.set(toKebab(spec.field), spec);
  for (const spec of specs) long.set(spec.field, spec);
  for (const [field, letter] of Object.entries(meta.shorts ?? {})) {
    if (field !== PROTOTYPE_NAME) short.set(letter, metaSpec(field));
  }
  for (const [field, names] of Object.entries(meta.aliases ?? {})) {
    if (field === PROTOTYPE_NAME) continue;
    const spec = metaSpec(field);
    for (const name of names) {
      if (!long.has(name)) long.set(name, spec);
    }
  }

  return { long, short, fields, typed: schemaFields.length > 0, meta };
}

/** The state of one pass over the tokens */
class TokenReader {
  readonly tokens: readonly string[];

  index = 0;
  constructor(tokens: readonly string[]) {
    this.tokens = tokens;
  }

  get current(): string | undefined {
    return this.tokens[this.index];
  }

  /** The value of a flag: the inline value, or the next token when it is not a flag */
  takeValue(inline: string | undefined): string | undefined {
    if (inline !== undefined) {
      return inline;
    }
    const next = this.tokens[this.index + 1];
    if (next !== undefined && !isFlag(next)) {
      this.index++;
      return next;
    }
    return undefined;
  }

  /** The value of a boolean flag: the inline value, or a next token that is "true" or "false" */
  takeBoolean(inline: string | undefined): string | undefined {
    if (inline !== undefined) {
      return inline;
    }
    const next = this.tokens[this.index + 1];
    if (next === "true" || next === "false") {
      this.index++;
      return next;
    }
    return undefined;
  }
}

/** Split "--name=value" into the name and the inline value */
function splitInline(body: string): { name: string; inline: string | undefined } {
  const eq = body.indexOf("=");
  return eq === -1 ? { name: body, inline: undefined } : { name: body.slice(0, eq), inline: body.slice(eq + 1) };
}

/** One letter of a token of short flags: whether it takes a value, and the function that reads it. */
interface ShortFlag {
  takesValue: boolean;
  /** `alone` is false when more letters come after this one: then the next token is not its value */
  read(label: string, inline: string | undefined, alone: boolean): void;
}

/**
 * This function reads one token of short flags: `-x`, `-x=value`, `-xvalue` or `-abc`. The
 * flags before the command and after it use it. A flag with a value takes the rest of the token,
 * without one "=" at its start. `unknown` gets the first letter that is no flag, and its value.
 */
function readShortToken(
  token: string,
  find: (letter: string) => ShortFlag | undefined,
  unknown: (letter: string, inline: string | undefined, first: boolean) => void
): void {
  for (let k = 1; k < token.length; k++) {
    const letter = token[k]!;
    const rest = token.slice(k + 1);
    const inline = rest.startsWith("=") ? rest.slice(1) : undefined;
    const flag = find(letter);
    if (!flag) {
      unknown(letter, inline, k === 1);
      return;
    }
    if (flag.takesValue || inline !== undefined || rest === "") {
      flag.read(`-${letter}`, inline ?? (rest === "" ? undefined : rest), true);
      return;
    }
    flag.read(`-${letter}`, undefined, false);
  }
}

/** Read one global flag. Returns a problem, or undefined. */
function readGlobal(
  flag: GlobalFlag,
  label: string,
  inline: string | undefined,
  reader: TokenReader,
  globals: Globals
): ParseProblem | undefined {
  const name = flag.long;
  if (flag.takesValue) {
    const value = reader.takeValue(inline);
    if (value === undefined) {
      return problemOf("NEEDS_VALUE", `${label} needs a value`, label, name);
    }
    // A repeatable flag (--events) collects its values, separated by commas
    const previous = ownValue(globals, name);
    globals[name] = flag.repeatable && typeof previous === "string" ? `${previous},${value}` : value;
    return undefined;
  }
  if (inline !== undefined && inline !== "true" && inline !== "false") {
    return problemOf("BAD_VALUE", `${label} needs true or false, not "${inline}"`, label, name);
  }
  globals[name] = inline !== "false";
  return undefined;
}

/** This function gives a global flag as the flag of a letter. */
function shortGlobal(flag: GlobalFlag, reader: TokenReader, globals: Globals, problems: ParseProblem[]): ShortFlag {
  return {
    takesValue: flag.takesValue,
    read: (label, inline) => {
      const problem = readGlobal(flag, label, inline, reader, globals);
      if (problem) problems.push(problem);
    },
  };
}

/** This function tells whether the first flag of a token is a global flag. */
function startsGlobal(flags: readonly GlobalFlag[], token: string): boolean {
  return token.startsWith("--")
    ? findGlobalFlag(flags, splitInline(token.slice(2)).name, false) !== undefined
    : findGlobalFlag(flags, token[1] ?? "", true) !== undefined;
}

/** This function reads the token of the reader as global flags. A flag that is not global is a problem. */
function readGlobalToken(flags: readonly GlobalFlag[], reader: TokenReader, globals: Globals, problems: ParseProblem[]): void {
  const token = reader.current!;
  const unknown = (label: string): void => {
    problems.push(problemOf("UNKNOWN_GLOBAL", `Unknown option before the command: ${token}`, label));
  };
  if (!token.startsWith("--")) {
    const find = (letter: string): ShortFlag | undefined => {
      const flag = findGlobalFlag(flags, letter, true);
      return flag && shortGlobal(flag, reader, globals, problems);
    };
    readShortToken(token, find, (letter, _inline, first) => unknown(first ? `-${splitInline(token.slice(1)).name}` : `-${letter}`));
    return;
  }
  const { name, inline } = splitInline(token.slice(2));
  const flag = findGlobalFlag(flags, name, false);
  if (!flag) {
    unknown(`--${name}`);
    return;
  }
  const problem = readGlobal(flag, `--${name}`, inline, reader, globals);
  if (problem) problems.push(problem);
}

/**
 * This function reads the global flags before the command path. It needs no procedures, so a
 * program can read them before it loads the procedures.
 */
export function parseLeadingGlobals(
  argv: readonly string[],
  options: Pick<ParseOptions, "globals">
): { globals: Globals; rest: string[]; errors: string[]; problems: ParseProblem[] } {
  const globals: Globals = {};
  const problems: ParseProblem[] = [];
  const reader = new TokenReader(argv);

  for (; reader.index < argv.length; reader.index++) {
    const token = reader.current!;
    if (!isFlag(token) || token === "--") {
      break;
    }
    readGlobalToken(options.globals, reader, globals, problems);
  }

  const rest = argv.slice(reader.index);
  if (rest[0] === "--") {
    rest.shift();
  }
  return { globals, rest, errors: problems.map((problem) => problem.message), problems };
}

/**
 * The command path at the start of the tokens: the longest run of words that names a procedure
 * or a group of procedures. The first word is part of the path even when it names nothing (the
 * command is then unknown). The function gives the path and the tokens after it.
 *
 * A procedure can also be a group: `fs read` and `fs read json` are both procedures. The words go
 * on while a longer path can match, and the path is the longest one that names a procedure. Thus
 * `fs read json` names `fs.read.json`, and `fs read notes.txt` names `fs.read` with the argument
 * `notes.txt`.
 *
 * A global flag can be between two words of a group, as in `tool job --json status`. After a word
 * that names a procedure, a flag is for that procedure.
 */
function readPath(
  tokens: readonly string[],
  procedures: readonly CommandLike[],
  globalFlags: readonly GlobalFlag[],
  globals: Globals,
  problems: ParseProblem[]
): { path: string[]; tokens: readonly string[] } {
  const path: string[] = [];
  const reader = new TokenReader(tokens);
  // The length of the longest path that names a procedure, and the index of the token after it
  let named = 0;
  let end = 0;
  for (; reader.index < tokens.length; reader.index++) {
    const token = reader.current!;
    if (token === "--") break;
    if (isFlag(token)) {
      if (named > 0 || path.length === 0 || !startsGlobal(globalFlags, token)) break;
      readGlobalToken(globalFlags, reader, globals, problems);
      continue;
    }
    const testPath = [...path, token];
    const procedure = findProcedure(procedures, testPath) !== undefined;
    const group = findChildren(procedures, testPath).length > 0;
    if (!procedure && !group && path.length > 0) {
      break;
    }
    path.push(token);
    if (procedure) {
      named = path.length;
      end = reader.index + 1;
    }
    if (!group) {
      reader.index++;
      break;
    }
  }
  return named > 0 ? { path: path.slice(0, named), tokens: tokens.slice(end) } : { path, tokens: tokens.slice(reader.index) };
}

/** The start of a command line: the globals before the command, the path and the other tokens. */
interface CommandStart {
  globals: Globals;
  problems: ParseProblem[];
  path: string[];
  tokens: readonly string[];
  defaulted: boolean;
}

/**
 * This function finds the command of a command line. With `defaultCommand`, the first word
 * after the global flags must be a command or a group of the program. Otherwise the default command
 * gets all the tokens, so its flags win over the global flags.
 */
function readStart(argv: readonly string[], procedures: readonly CommandLike[], options: ParseOptions): CommandStart {
  const { name, defaultCommand } = options;
  const { globals, rest, problems } = parseLeadingGlobals(argv, options);
  if (defaultCommand !== undefined) {
    if (!findProcedure(procedures, defaultCommand)) {
      throw new Error(`The default command ${defaultCommand.join(" ")} is not a command of ${name}`);
    }
    const word = rest[0];
    // The words after "--" are arguments, so none of them names a command
    const named =
      procedures.length > 1 &&
      word !== undefined &&
      argv[argv.length - rest.length - 1] !== "--" &&
      !problems.some((problem) => problem.code === "UNKNOWN_GLOBAL") &&
      procedures.some((procedure) => procedure.path[0] === word);
    if (!named) {
      return { globals: {}, problems: [], path: [...defaultCommand], tokens: argv, defaulted: true };
    }
  }
  const { path, tokens } = readPath(rest, procedures, options.globals, globals, problems);
  return { globals, problems, path, tokens, defaulted: false };
}

/** A converted value, or no value: the problem is then in the list of the parse. */
type Read = { ok: true; value: unknown } | { ok: false };

/** The parse of the tokens after the command path: the flags first, then the arguments. */
class InputReader {
  readonly input: Record<string, unknown> = {};
  readonly #flags: ProcedureFlags;
  readonly #procedure: CommandLike | undefined;
  /** The name of the command in the messages */
  readonly #command: string;
  readonly #start: CommandStart;
  readonly #options: ParseOptions;
  readonly #reader: TokenReader;
  readonly #fromFlag = new Set<string>();
  /** The lists and the records that this parse made. The values of a repeated flag go into them. */
  readonly #owned = new Set<unknown>();

  constructor(procedure: CommandLike | undefined, command: string, start: CommandStart, options: ParseOptions) {
    this.#flags = procedureFlags(procedure);
    this.#procedure = procedure;
    this.#command = command;
    this.#start = start;
    this.#options = options;
    this.#reader = new TokenReader(start.tokens);
  }

  #problem(code: ParseProblemCode, message: string, flag?: string, field?: string): void {
    this.#start.problems.push(problemOf(code, message, flag, field));
  }

  /** The conversion of a value, after the read of `@<file>`. A separator splits a list. */
  #convert(raw: string, type: FieldType, label: string, field: string, place = 0, separator?: string): Read {
    const { readFile, checkValues } = this.#options;
    let text = raw;
    if (readFile && !isBooleanType(type)) {
      const read = readAtFile(raw, label, readFile);
      if (!read.ok) {
        this.#problem("FILE_NOT_READ", read.error, flagOf(label), field);
        return { ok: false };
      }
      text = read.text;
    }
    const converted = separator ? convertList(text, type, separator, label, place) : convertValue(text, type, label, place);
    const problem = !converted.ok ? converted.error : checkValues ? listedProblem(converted.value, type, label, place) : undefined;
    if (problem !== undefined) {
      this.#problem("BAD_VALUE", problem, flagOf(label), field);
      return { ok: false };
    }
    return converted;
  }

  /** Put the value of a flag into the input. The values of a repeated list or record flag add up. */
  #setField(spec: FlagSpec, raw: string, label: string): void {
    const { field, type } = spec;
    const previous = ownValue(this.input, field);
    const place = Array.isArray(previous) ? previous.length : 0;
    const converted = this.#convert(raw, type, label, field, place, spec.separator);
    if (!converted.ok) {
      return;
    }
    const value = converted.value;
    this.#fromFlag.add(field);
    if (type.kind === "array" && Array.isArray(value)) {
      // One list takes the values of all the flags: a copy for each flag costs quadratic time
      const list: unknown[] = Array.isArray(previous) && this.#owned.has(previous) ? previous : this.#own([]);
      for (const item of value) list.push(item);
      this.input[field] = list;
      return;
    }
    if (type.kind === "record" && value && typeof value === "object") {
      const record = previous && this.#owned.has(previous) ? previous : this.#own({});
      // An assignment to the key `__proto__` changes the prototype: a definition does not
      for (const [key, one] of Object.entries(value)) {
        Object.defineProperty(record, key, { value: one, writable: true, enumerable: true, configurable: true });
      }
      this.input[field] = record;
      return;
    }
    this.input[field] = value;
  }

  #own<T>(value: T): T {
    this.#owned.add(value);
    return value;
  }

  /** Read the flag of a field. */
  #readFlag(spec: FlagSpec, label: string, inline: string | undefined): void {
    if (isBooleanType(spec.type)) {
      this.#setField(spec, this.#reader.takeBoolean(inline) ?? "true", label);
      return;
    }
    const value = this.#reader.takeValue(inline);
    if (value === undefined) {
      this.#problem("NEEDS_VALUE", `${label} needs a value`, label, spec.field);
      return;
    }
    this.#setField(spec, value, label);
  }

  /** A flag that neither the procedure nor the globals have */
  #readOther(name: string, label: string, inline: string | undefined): void {
    const field = toCamel(name);
    if (this.#procedure && !this.#flags.typed && field !== PROTOTYPE_NAME) {
      // The schema has no readable fields: pass the flag through, as JSON or text
      const value = this.#reader.takeValue(inline);
      this.#setField({ field, type: ANY }, value ?? "true", label);
      return;
    }
    const where = this.#start.path.length > 0 ? ` for ${this.#command}` : "";
    this.#problem("UNKNOWN_FLAG", `Unknown option${where}: ${label}`, label);
  }

  /** Read a token `--name`, `--name=value` or `--no-name`. */
  #readLong(token: string): void {
    const { name, inline } = splitInline(token.slice(2));
    const label = `--${name}`;
    const spec = this.#flags.long.get(name);
    if (spec) {
      this.#readFlag(spec, label, inline);
      return;
    }
    // --no-<flag> sets a boolean field to false
    const negated = name.startsWith("no-") ? this.#flags.long.get(name.slice(3)) : undefined;
    if (negated && isBooleanType(negated.type)) {
      if (inline !== undefined) this.#problem("TAKES_NO_VALUE", `${label} takes no value`, label, negated.field);
      else this.#setField(negated, "false", label);
      return;
    }
    const global = findGlobalFlag(this.#options.globals, name, false);
    if (!global) {
      this.#readOther(name, label, inline);
      return;
    }
    const problem = readGlobal(global, label, inline, this.#reader, this.#start.globals);
    if (problem) this.#start.problems.push(problem);
  }

  /** The short flag of a letter: of the procedure first, then of the program. */
  #shortFlag(letter: string): ShortFlag | undefined {
    const spec = this.#flags.short.get(letter);
    if (spec) {
      return {
        takesValue: !isBooleanType(spec.type),
        read: (label, inline, alone) => (alone ? this.#readFlag(spec, label, inline) : this.#setField(spec, "true", label)),
      };
    }
    const global = findGlobalFlag(this.#options.globals, letter, true);
    return global && shortGlobal(global, this.#reader, this.#start.globals, this.#start.problems);
  }

  /** Read a token of short flags. */
  #readShort(token: string): void {
    readShortToken(
      token,
      (letter) => this.#shortFlag(letter),
      (letter, inline, first) => {
        if (first && (token.length === 2 || inline !== undefined)) this.#readOther(letter, `-${letter}`, inline);
        else this.#problem("UNKNOWN_FLAG", `Unknown option -${letter} in ${token}`, `-${letter}`);
      }
    );
  }

  /** Read all the flags. The function gives the other tokens: the arguments. */
  readFlags(): string[] {
    const reader = this.#reader;
    const positionals: string[] = [];
    let onlyPositionals = false;
    for (; reader.index < reader.tokens.length; reader.index++) {
      const token = reader.current!;
      if (onlyPositionals || !isFlag(token)) positionals.push(token);
      else if (token === "--") onlyPositionals = true;
      else if (token.startsWith("--")) this.#readLong(token);
      else this.#readShort(token);
    }
    return positionals;
  }

  /**
   * Put the arguments into the positional fields, in order. A last array field takes the rest.
   * The function gives the arguments that no field takes.
   */
  readArguments(positionals: readonly string[]): string[] {
    if (!this.#procedure) return [...positionals];
    const names = (this.#flags.meta.args ?? []).filter((field) => field !== PROTOTYPE_NAME);
    let next = 0;
    for (const [k, field] of names.entries()) {
      if (next >= positionals.length) break;
      const type = this.#flags.fields.get(field) ?? ANY;
      const many = type.kind === "array" && k === names.length - 1;
      const texts = many ? positionals.slice(next) : [positionals[next]!];
      next += texts.length;
      if (this.#fromFlag.has(field)) {
        const flag = `--${toKebab(field)}`;
        this.#problem("GIVEN_TWICE", `${field} is given twice: as an argument and as ${flag}`, flag, field);
        continue;
      }
      const converted = many ? this.#convertItems(texts, type, field) : this.#convert(texts[0]!, type, field, field);
      if (converted.ok) this.input[field] = converted.value;
    }
    const extra = positionals.slice(next);
    if (extra.length > 0) {
      this.#problem("EXTRA_ARGUMENTS", `Unexpected argument${extra.length > 1 ? "s" : ""} for ${this.#command}: ${extra.join(" ")}`);
    }
    return extra;
  }

  /**
   * Each argument of a last array field is one item, also when there is only one. Thus `[]` is an
   * item and not an empty list.
   */
  #convertItems(texts: readonly string[], type: FieldType, field: string): Read {
    const items: unknown[] = [];
    for (const [place, text] of texts.entries()) {
      const converted = this.#convert(text, itemTypeAt(type, place), field, field);
      if (!converted.ok) return converted;
      items.push(converted.value);
    }
    return { ok: true, value: items };
  }
}

/**
 * This function splits a whole command line: the global flags, the command path, and the
 * procedure input.
 *
 * @throws Error when no command has the path of `defaultCommand`
 */
export function parseCommandLine<T extends CommandLike>(
  argv: readonly string[],
  procedures: readonly T[],
  options: ParseOptions
): ParsedCommandLine<T> {
  const start = readStart(argv, procedures, options);
  const { globals, problems, path, defaulted } = start;
  // A person typed no command word for the default command, so no message names it
  const command = defaulted ? options.name : `${options.name} ${path.join(" ")}`;
  const procedure = findProcedure(procedures, path);
  const reader = new InputReader(procedure, command, start, options);
  const positionals = reader.readFlags();
  const extraArguments = reader.readArguments(positionals);
  return { path, defaulted, procedure, input: reader.input, globals, extraArguments, errors: problems.map((problem) => problem.message), problems };
}
