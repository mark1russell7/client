/**
 * The command line of an input: the inverse of `parseCommandLine()`.
 *
 * `commandLineOf()` writes the argv that gives an input to a command. The parse of that argv gives
 * the same input again. The rules:
 *
 * - The argv starts with the command path. The flags come next, then `--` and the arguments.
 * - Each field is one flag, `--<name>=<text>`. Thus a text that starts with "-" stays a value.
 *   The name is the kebab-case name of the field, when no other field has that name.
 * - A field of numbers, lists or records that takes null gives the word `null` for null.
 * - A boolean field with the value `true` is `--<name>`. The value `false` is `--<name>=false`.
 * - The text of a value is the first text that the parse converts back to the same value: a
 *   string as it is, a number as its digits, then JSON.
 * - The fields of `meta.args` are arguments after `--`, in their order. A last array field gives
 *   one argument for each item. A field that cannot be an argument is a flag.
 * - When the program reads files, a text that starts with "@" goes as "@@<text>".
 * - A typed command has the fields of its input schema. The function examines each text with the
 *   conversion of the parse. A value that the parse cannot give back is an error, not a wrong argv.
 * - A command without fields gives no types. Then each key is a flag with its name as it is, a
 *   string goes as it is, and any other value goes as JSON. The program converts each text by its
 *   own types.
 */

import { isDeepStrictEqual } from "node:util";
import { procedureFlags } from "./args.js";
import { convertValue, isBooleanType, itemTypeAt, toKebab, type CLIMeta, type CommandLike, type FieldType } from "./fields.js";

/** The kinds of the errors of `commandLineOf()`. */
export type CommandLineErrorCode =
  /** The input has a field that the command does not declare. */
  | "UNKNOWN_FIELD"
  /** The name of the field cannot be a flag: it contains "=", or it is `__proto__`. */
  | "BAD_NAME"
  /** No text of the value converts back to the same value, by the type of the field. */
  | "NOT_EXACT"
  /** No command has the path. */
  | "UNKNOWN_COMMAND";

/** An input that has no command line, or a path of no command: the code and the field tell why. */
export class CommandLineError extends Error {
  override readonly name = "CommandLineError";
  /** The kind of the error. */
  readonly code: CommandLineErrorCode;
  /** The name of the field. An error of a command (`UNKNOWN_COMMAND`) has no field. */
  readonly field: string | undefined;

  constructor(code: CommandLineErrorCode, field: string | undefined, message: string) {
    super(message);
    this.code = code;
    this.field = field;
  }
}

/** The options of `commandLineOf()`. */
export interface CommandLineOptions {
  /**
   * True when the program reads a value `@<file>` as the text of the file, as a program of
   * `createProcedureCli()` does. Then a text that starts with "@" goes as "@@<text>", and the
   * program gets the text. The default is true. Give false for a program that reads no files.
   */
  readsFiles?: boolean | undefined;
  /**
   * True gives the fields of `meta.args` as arguments after `--`. False gives each field as a
   * flag. The default is true.
   */
  positional?: boolean | undefined;
  /**
   * More arguments after the positional fields, for example the arguments of a command whose
   * schema is not known. Each one goes as it is, with the "@" rule of `readsFiles`.
   */
  extraArguments?: readonly string[] | undefined;
  /**
   * False leaves out the path of the command, for a program whose `defaultCommand` is this command.
   * A program with only that command reads no command word, so it needs false. The default is true.
   */
  path?: boolean | undefined;
}

const ANY: FieldType = { kind: "any" };

/** The JSON text of a value, or undefined when the value has no JSON text. */
function jsonText(value: unknown): string | undefined {
  try {
    return JSON.stringify(value) as string | undefined;
  } catch {
    return undefined;
  }
}

/** The JSON text of a value with the digits of each `bigint` as text, or undefined when the value has no such text. */
function digitsText(value: unknown): string | undefined {
  try {
    return JSON.stringify(value, (_key, one: unknown) => (typeof one === "bigint" ? String(one) : one)) as string | undefined;
  } catch {
    return undefined;
  }
}

/** This function gives true when a value holds a number that JSON writes as null: NaN or an infinite number. */
function losesNumber(value: unknown): boolean {
  let lost = false;
  JSON.stringify(value, (_key, one: unknown) => {
    if (typeof one === "number" && !Number.isFinite(one)) lost = true;
    return one;
  });
  return lost;
}

/**
 * True when the parse gives the value back: the same value, or a value with the same JSON text.
 * The input of a procedure is JSON, so a field that JSON drops (an `undefined`) is no change.
 */
function sameValue(parsed: unknown, value: unknown): boolean {
  if (isDeepStrictEqual(parsed, value)) return true;
  const text = jsonText(value);
  return text !== undefined && text === jsonText(parsed) && !losesNumber(value);
}

/** The texts to try for a value, in order: the plain text first, then JSON. */
function candidates(value: unknown): string[] {
  const texts: string[] = [];
  switch (typeof value) {
    case "string":
      texts.push(value);
      break;
    case "number":
      texts.push(Object.is(value, -0) ? "-0" : String(value));
      // A whole number over 2^53 as digits stays text in a field of any type: the exponent form does not
      if (Number.isInteger(value) && !Number.isSafeInteger(value)) texts.push(value.toExponential());
      break;
    case "bigint":
    case "boolean":
      texts.push(String(value));
      break;
    default:
      if (value instanceof Date && !Number.isNaN(value.getTime())) texts.push(value.toISOString());
  }
  // JSON has no `bigint`: a list of them has their digits as text, and the field type reads them back
  const json = jsonText(value) ?? (typeof value === "object" ? digitsText(value) : undefined);
  if (json !== undefined && !texts.includes(json)) texts.push(json);
  return texts;
}

/**
 * The text of a value that the parse converts back to the same value by the field type, or
 * undefined when no text does.
 */
function exactText(value: unknown, type: FieldType, field: string): string | undefined {
  for (const text of candidates(value)) {
    const converted = convertValue(text, type, field);
    if (converted.ok && sameValue(converted.value, value)) return text;
  }
  return undefined;
}

/** The text of a value for a command without fields: a string as it is, any other value as JSON. */
function looseText(value: unknown, field: string): string {
  if (typeof value === "string") return value;
  if (typeof value === "bigint") return String(value);
  const text = jsonText(value);
  if (text === undefined || losesNumber(value)) {
    throw new CommandLineError("NOT_EXACT", field, `The value of the field "${field}" has no JSON text that gives the same value`);
  }
  return text;
}

/** This function fails for a field whose name cannot be a flag. */
function checkName(field: string): void {
  if (field.includes("=")) {
    throw new CommandLineError("BAD_NAME", field, `The field "${field}" cannot be a flag, because its name contains "="`);
  }
  if (field === "__proto__") {
    throw new CommandLineError("BAD_NAME", field, `The field "${field}" cannot be a flag, because its name is the prototype of an object`);
  }
}

/**
 * This function writes the argv that gives `input` to `command`: the path, the flags, then `--`
 * and the arguments. `parseCommandLine()` of that argv gives the same input. The function throws
 * a `CommandLineError` for an input that no argv gives.
 *
 * @example
 * ```ts
 * commandLineOf(procedure, { name: "my-package", preset: "lib", dryRun: true });
 * // ["lib", "new", "--preset=lib", "--dry-run", "--", "my-package"]
 * ```
 */
export function commandLineOf(
  command: CommandLike,
  input: Readonly<Record<string, unknown>>,
  options: CommandLineOptions = {}
): string[] {
  const readsFiles = options.readsFiles ?? true;
  // A text that starts with "@" names a file when the program reads files: "@@" keeps the text
  const escape = (text: string): string => (readsFiles && text.length > 1 && text.startsWith("@") ? `@${text}` : text);
  const flags = procedureFlags(command);
  const meta: CLIMeta = flags.meta;
  const argv: string[] = options.path === false ? [] : [...command.path];
  const words: string[] = [];
  const asWords = new Set<string>();
  const typeOf = (field: string): FieldType => flags.fields.get(field) ?? ANY;

  if (flags.typed && options.positional !== false) {
    const args = meta.args ?? [];
    for (let k = 0; k < args.length; k++) {
      const field = args[k]!;
      const value = input[field];
      if (value === undefined) break;
      const type = typeOf(field);
      let texts: (string | undefined)[];
      if (k === args.length - 1 && type.kind === "array") {
        // The last array field takes the rest: one argument for each item. No item gives no field.
        if (!Array.isArray(value) || value.length === 0) break;
        texts = value.map((item: unknown, place) => exactText(item, itemTypeAt(type, place), field));
      } else {
        texts = [exactText(value, type, field)];
      }
      // A value that cannot be an argument is a flag, and so are the fields after it
      if (texts.some((text) => text === undefined)) break;
      words.push(...(texts as string[]).map(escape));
      asWords.add(field);
    }
  }

  for (const [field, value] of Object.entries(input)) {
    if (value === undefined || asWords.has(field)) continue;
    if (!flags.typed) {
      // No types: the name as it is, and the program converts the text
      if (value === null) continue;
      checkName(field);
      argv.push(`--${field}=${escape(looseText(value, field))}`);
      continue;
    }
    const spec = flags.long.get(field);
    if (!spec || spec.field !== field) {
      throw new CommandLineError("UNKNOWN_FIELD", field, `The command ${command.path.join(" ")} has no flag for the field "${field}"`);
    }
    checkName(field);
    // The kebab-case name, when it names this field and no other one
    const kebab = toKebab(field);
    const name = flags.long.get(kebab)?.field === field ? kebab : field;
    const type = spec.type;
    if (isBooleanType(type) && value === true) {
      argv.push(`--${name}`);
      continue;
    }
    const text = exactText(value, type, `--${name}`);
    if (text === undefined) {
      throw new CommandLineError(
        "NOT_EXACT",
        field,
        `The value of the field "${field}" has no text that the parse gives back as the same value (type ${type.kind})`
      );
    }
    argv.push(`--${name}=${escape(text)}`);
  }

  words.push(...(options.extraArguments ?? []).map(escape));
  if (words.length > 0) argv.push("--", ...words);
  return argv;
}
