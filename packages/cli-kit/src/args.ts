/**
 * Command Line Splitting
 *
 * This module splits the argv of a program into the global flags, the command path, and the
 * input of the procedure. The rules (deep dive CLI-7, CLI-9, CLI-10, CLI-11):
 *
 * - A flag before the command path is a global flag.
 * - After the path, a flag is the procedure's when the procedure declares it (its field name, the
 *   kebab-case name, or its short letter). Otherwise it is a global flag. Otherwise it is an error.
 *   So `mark docker compose down -v` gives `-v` to the procedure, not to `--version`.
 * - Each value is converted by the type of its field: a string field keeps its text.
 * - A repeated array flag collects its values. A repeated record flag (`--env A=1 --env B=2`) merges.
 * - A boolean flag takes `true`/`false` after it, or `--flag=false`, or `--no-flag`.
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

import { errorMessage } from "@mark1russell7/text";
import {
  convertList,
  convertValue,
  fieldsOf,
  hasFieldList,
  listedProblem,
  mergeValue,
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
] as const;

/** The kind of a problem of a parse: one of `PARSE_PROBLEM_CODES`. */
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
function problemOf(code: ParseProblemCode, message: string, flag?: string, field?: string): ParseProblem {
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

interface FlagSpec {
  field: string;
  type: FieldType;
  /** The text between the items of an array field in one flag value */
  separator?: string | undefined;
}

interface ProcedureFlags {
  long: Map<string, FlagSpec>;
  short: Map<string, FlagSpec>;
  /** The field types by field name */
  fields: Map<string, FieldType>;
  /** True when the fields of the input are known, also when there is none: then an unknown flag is an error */
  typed: boolean;
  meta: CLIMeta;
}

/**
 * The flags a procedure declares: each field of its input schema (camelCase and kebab-case
 * names), and the short letters, the more names and the separators of its metadata. A name of a
 * field is always the flag of that field: an alias does not replace it.
 */
export function procedureFlags(procedure: CommandLike | undefined): ProcedureFlags {
  const meta = (procedure?.metadata ?? {}) as CLIMeta;
  const schemaFields = procedure ? fieldsOf(procedure) : [];
  const fields = new Map(schemaFields.map((field) => [field.name, field.fieldType]));
  const long = new Map<string, FlagSpec>();
  const short = new Map<string, FlagSpec>();

  const addLong = (field: string): void => {
    const type = fields.get(field) ?? ANY;
    const separator = type.kind === "array" ? meta.separators?.[field] : undefined;
    const spec: FlagSpec = separator ? { field, type, separator } : { field, type };
    long.set(field, spec);
    long.set(toKebab(field), spec);
  };
  for (const field of fields.keys()) {
    addLong(field);
  }
  for (const [field, letter] of Object.entries(meta.shorts ?? {})) {
    if (!long.has(field)) {
      addLong(field);
    }
    short.set(letter, long.get(field)!);
  }
  for (const [field, names] of Object.entries(meta.aliases ?? {})) {
    if (!long.has(field)) {
      addLong(field);
    }
    for (const name of names) {
      if (!long.has(name)) long.set(name, long.get(field)!);
    }
  }

  return { long, short, fields, typed: procedure !== undefined && hasFieldList(procedure), meta };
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

/** Split "--name=value" (or "-n=value") into the name and the inline value */
function splitInline(body: string): { name: string; inline: string | undefined } {
  const eq = body.indexOf("=");
  return eq === -1 ? { name: body, inline: undefined } : { name: body.slice(0, eq), inline: body.slice(eq + 1) };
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
    const previous = globals[name];
    globals[name] = flag.repeatable && typeof previous === "string" ? `${previous},${value}` : value;
    return undefined;
  }
  if (inline !== undefined && inline !== "true" && inline !== "false") {
    return problemOf("BAD_VALUE", `${label} needs true or false, not "${inline}"`, label, name);
  }
  globals[name] = inline !== "false";
  return undefined;
}

/**
 * This function reads the global flags before the command path. It needs no procedures: `mark`
 * reads them before it loads the procedures (`--version`, `--server`, `-i`).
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
    const isLong = token.startsWith("--");
    const { name, inline } = splitInline(token.slice(isLong ? 2 : 1));
    const flag = isLong || name.length === 1 ? findGlobalFlag(options.globals, name, !isLong) : undefined;
    if (!flag) {
      problems.push(problemOf("UNKNOWN_GLOBAL", `Unknown option before the command: ${token}`, isLong ? `--${name}` : `-${name}`));
      continue;
    }
    const problem = readGlobal(flag, isLong ? `--${name}` : `-${name}`, inline, reader, globals);
    if (problem) {
      problems.push(problem);
    }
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
 * command is then unknown).
 *
 * A procedure can also be a group: `fs read` and `fs read json` are both procedures (roadmap
 * CLI-75). The words go on while a longer path can match, and the path is the longest one that
 * names a procedure. Thus `fs read json` names `fs.read.json`, and `fs read notes.txt` names
 * `fs.read` with the argument `notes.txt`.
 */
function readPath(tokens: readonly string[], procedures: readonly CommandLike[]): string[] {
  const path: string[] = [];
  // The length of the longest path that names a procedure
  let named = 0;
  for (const token of tokens) {
    if (isFlag(token) || token === "--") {
      break;
    }
    const testPath = [...path, token];
    const procedure = findProcedure(procedures, testPath) !== undefined;
    const group = findChildren(procedures, testPath).length > 0;
    if (!procedure && !group && path.length > 0) {
      break;
    }
    path.push(token);
    if (procedure) named = path.length;
    if (!group) {
      break;
    }
  }
  return named > 0 ? path.slice(0, named) : path;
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
  const path = readPath(rest, procedures);
  return { globals, problems, path, tokens: rest.slice(path.length), defaulted: false };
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
  const { name: program, globals: globalFlags, readFile } = options;
  const { globals, problems, path, tokens, defaulted } = readStart(argv, procedures, options);
  // A person typed no command word for the default command, so no message names it
  const command = defaulted ? program : `${program} ${path.join(" ")}`;
  const procedure = findProcedure(procedures, path);
  const flags = procedureFlags(procedure);
  const input: Record<string, unknown> = {};
  const fromFlag = new Set<string>();
  const positionals: string[] = [];

  /** The text of a value: the text of a file for `@<file>`, when the options can read files. */
  const expandAtFile = (text: string, label: string, field: string | undefined): string | undefined => {
    if (!readFile || !text.startsWith("@") || text.length < 2) {
      return text;
    }
    if (text.startsWith("@@")) {
      return text.slice(1);
    }
    try {
      return readFile(text.slice(1));
    } catch (error) {
      const message = `${label}: cannot read ${text.slice(1)}: ${errorMessage(error)}`;
      problems.push(problemOf("FILE_NOT_READ", message, flagOf(label), field));
      return undefined;
    }
  };

  /** The conversion of a value, after `expandAtFile()`. A problem goes to `problems`. A separator splits a list. */
  const convert = (
    raw: string,
    type: FieldType,
    label: string,
    field: string | undefined,
    separator?: string
  ): { ok: true; value: unknown } | { ok: false } => {
    const text = type.kind === "boolean" ? raw : expandAtFile(raw, label, field);
    if (text === undefined) {
      return { ok: false };
    }
    const converted = separator ? convertList(text, type, separator, label) : convertValue(text, type, label);
    const problem = !converted.ok ? converted.error : options.checkValues ? listedProblem(converted.value, type, label) : undefined;
    if (problem !== undefined) {
      problems.push(problemOf("BAD_VALUE", problem, flagOf(label), field));
      return { ok: false };
    }
    return converted;
  };

  const setField = (spec: FlagSpec, raw: string, label: string): void => {
    const converted = convert(raw, spec.type, label, spec.field, spec.separator);
    if (!converted.ok) {
      return;
    }
    input[spec.field] = mergeValue(input[spec.field], converted.value, spec.type);
    fromFlag.add(spec.field);
  };

  /** Read one procedure flag. Returns false when the procedure does not declare it. */
  const readProcedureFlag = (
    spec: FlagSpec | undefined,
    label: string,
    inline: string | undefined,
    reader: TokenReader
  ): boolean => {
    if (!spec) {
      return false;
    }
    if (spec.type.kind === "boolean") {
      setField(spec, reader.takeBoolean(inline) ?? "true", label);
      return true;
    }
    const value = reader.takeValue(inline);
    if (value === undefined) {
      problems.push(problemOf("NEEDS_VALUE", `${label} needs a value`, label, spec.field));
      return true;
    }
    setField(spec, value, label);
    return true;
  };

  /** A flag that neither the procedure nor the globals have */
  const readOther = (name: string, label: string, inline: string | undefined, reader: TokenReader): void => {
    if (procedure && !flags.typed) {
      // The fields of the input are not known: pass the flag through, as JSON or text
      const value = reader.takeValue(inline);
      setField({ field: toCamel(name), type: ANY }, value ?? "true", label);
      return;
    }
    const where = path.length > 0 ? ` for ${command}` : "";
    problems.push(problemOf("UNKNOWN_FLAG", `Unknown option${where}: ${label}`, label));
  };

  const reader = new TokenReader(tokens);
  let onlyPositionals = false;

  for (; reader.index < tokens.length; reader.index++) {
    const token = reader.current!;

    if (onlyPositionals || !isFlag(token)) {
      positionals.push(token);
      continue;
    }
    if (token === "--") {
      onlyPositionals = true;
      continue;
    }

    if (token.startsWith("--")) {
      const { name, inline } = splitInline(token.slice(2));
      const label = `--${name}`;
      if (readProcedureFlag(flags.long.get(name), label, inline, reader)) {
        continue;
      }
      // --no-<flag> sets a boolean field to false
      const negated = name.startsWith("no-") ? flags.long.get(name.slice(3)) : undefined;
      if (negated?.type.kind === "boolean") {
        if (inline !== undefined) {
          problems.push(problemOf("TAKES_NO_VALUE", `${label} takes no value`, label, negated.field));
        } else {
          setField(negated, "false", label);
        }
        continue;
      }
      const global = findGlobalFlag(globalFlags, name, false);
      if (global) {
        const problem = readGlobal(global, label, inline, reader, globals);
        if (problem) problems.push(problem);
        continue;
      }
      readOther(name, label, inline, reader);
      continue;
    }

    // Short flags: "-x", "-x=value", "-xvalue" (a flag with a value), or "-abc" (boolean flags). The
    // letters come first: the text after a letter that takes a value is the value, also with a "=" in it
    const body = token.slice(1);
    for (let k = 0; k < body.length; k++) {
      const letter = body[k]!;
      const label = `-${letter}`;
      const rest = body.slice(k + 1);
      const last = rest === "" || rest.startsWith("=");
      // One "=" between the letter and the value is not part of the value
      const attached = rest.startsWith("=") ? rest.slice(1) : rest;
      const spec = flags.short.get(letter);
      const global = spec ? undefined : findGlobalFlag(globalFlags, letter, true);
      const takesValue = spec ? spec.type.kind !== "boolean" : global?.takesValue === true;

      if (!spec && !global) {
        if (k === 0 && last) {
          readOther(letter, label, rest === "" ? undefined : attached, reader);
        } else {
          problems.push(problemOf("UNKNOWN_FLAG", `Unknown option ${label} in ${token}`, label));
        }
        break;
      }
      if (takesValue || last) {
        // The rest of the token (or the next token) is the value of this flag
        if (spec) {
          readProcedureFlag(spec, label, attached === "" ? undefined : attached, reader);
        } else {
          const problem = readGlobal(global!, label, attached === "" ? undefined : attached, reader, globals);
          if (problem) problems.push(problem);
        }
        break;
      }
      if (spec) {
        setField(spec, "true", label);
      } else {
        globals[global!.long] = true;
      }
    }
  }

  // Positional fields take the arguments in order; a last array field takes the rest
  const positionalFields = flags.meta.args ?? [];
  let next = 0;
  if (procedure) {
    positionalFields.forEach((field, k) => {
      if (next >= positionals.length) {
        return;
      }
      const type = flags.fields.get(field) ?? ANY;
      const many = type.kind === "array" && k === positionalFields.length - 1;
      const texts = many ? positionals.slice(next) : [positionals[next]!];
      next += texts.length;
      if (fromFlag.has(field)) {
        problems.push(problemOf("GIVEN_TWICE", `${field} is given twice: as an argument and as --${toKebab(field)}`, `--${toKebab(field)}`, field));
        return;
      }
      let value: unknown;
      // Each argument of a last array field is one item, also when there is only one. Before, one
      // argument was converted as the whole array, so `[]` gave no item and `["a","b"]` two.
      if (many) {
        const items: unknown[] = [];
        for (const text of texts) {
          const converted = convert(text, type.item ?? ANY, field, field);
          if (!converted.ok) {
            return;
          }
          items.push(converted.value);
        }
        value = items;
      } else {
        const converted = convert(texts[0]!, type, field, field);
        if (!converted.ok) {
          return;
        }
        value = converted.value;
      }
      input[field] = value;
    });
  }
  const extraArguments = positionals.slice(next);
  if (procedure && extraArguments.length > 0) {
    problems.push(
      problemOf(
        "EXTRA_ARGUMENTS",
        `Unexpected argument${extraArguments.length > 1 ? "s" : ""} for ${command}: ${extraArguments.join(" ")}`
      )
    );
  }

  return { path, defaulted, procedure, input, globals, extraArguments, errors: problems.map((problem) => problem.message), problems };
}
