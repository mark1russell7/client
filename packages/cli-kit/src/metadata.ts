/**
 * The check of the CLI metadata of a command.
 *
 * A wrong name in the metadata is silent in the parse: the flag does nothing, or it sets another
 * field. `metadataProblems()` gives these errors as data, so a test of a program can hold them at zero.
 */

import { fieldsOf, toKebab, type CLIMeta, type CommandLike } from "./fields.js";

/**
 * The kinds of the problems of the CLI metadata:
 *
 * - `UNKNOWN_FIELD`: the metadata names a field that the input schema does not have.
 * - `BAD_SHORT`: a short flag is not one letter, or it is "-" or "=".
 * - `SHORT_TWICE`: two fields have the same short letter.
 * - `ALIAS_TAKEN`: one more name of a flag is already the flag of another field.
 * - `NAME_TWICE`: two fields have the same kebab-case name, so one of them has only its exact name.
 * - `SEPARATOR_NO_LIST`: a field with a separator is not a list.
 * - `ARGUMENT_TWICE`: a field is two times in the list of the arguments.
 */
export const METADATA_PROBLEM_CODES = [
  "UNKNOWN_FIELD",
  "BAD_SHORT",
  "SHORT_TWICE",
  "ALIAS_TAKEN",
  "NAME_TWICE",
  "SEPARATOR_NO_LIST",
  "ARGUMENT_TWICE",
] as const;

/** The kind of a problem of the CLI metadata: one of `METADATA_PROBLEM_CODES`. */
export type MetadataProblemCode = (typeof METADATA_PROBLEM_CODES)[number];

/** One problem of the CLI metadata of a command. */
export interface MetadataProblem {
  /** The kind of the problem. */
  code: MetadataProblemCode;
  /** The path of the command. */
  path: readonly string[];
  /** The name of the field in the metadata. */
  field: string;
  /** The text of the problem. */
  message: string;
}

/**
 * This function checks the CLI metadata of a command against the fields of its input. It gives one
 * record for each problem, and an empty list for good metadata. A command whose schema gives no
 * fields can name each field.
 *
 * @example
 * ```ts
 * const problems = registry.getAll().flatMap((procedure) => metadataProblems(procedure));
 * ```
 */
export function metadataProblems(command: CommandLike): MetadataProblem[] {
  const meta = (command.metadata ?? {}) as CLIMeta;
  const fields = new Map(fieldsOf(command).map((field) => [field.name, field.fieldType]));
  const problems: MetadataProblem[] = [];
  const add = (code: MetadataProblemCode, field: string, text: string): void => {
    problems.push({ code, path: command.path, field, message: `${command.path.join(" ")}: ${text}` });
  };
  // The parse reads a short flag and an alias of a field by its exact name, or by its kebab-case name
  const names = new Map<string, string>();
  for (const field of fields.keys()) {
    const first = names.get(toKebab(field));
    if (first !== undefined) add("NAME_TWICE", field, `"${first}" and "${field}" have the same flag --${toKebab(field)}`);
    else names.set(toKebab(field), field);
  }
  for (const field of fields.keys()) names.set(field, field);
  const exactNameOf = (name: string): string => names.get(name) ?? name;
  const known = (field: string, where: string): void => {
    if (fields.size > 0 && !fields.has(field)) add("UNKNOWN_FIELD", field, `${where} names the field "${field}", and the input has no such field`);
  };

  const seen = new Set<string>();
  for (const field of meta.args ?? []) {
    known(field, "args");
    if (seen.has(field)) add("ARGUMENT_TWICE", field, `args names the field "${field}" two times`);
    seen.add(field);
  }

  const letters = new Map<string, string>();
  for (const [field, letter] of Object.entries(meta.shorts ?? {})) {
    known(exactNameOf(field), "shorts");
    if (letter.length !== 1 || letter === "-" || letter === "=") add("BAD_SHORT", field, `the short flag "${letter}" of "${field}" is not one letter`);
    const first = letters.get(letter);
    if (first !== undefined) add("SHORT_TWICE", field, `"${first}" and "${field}" have the same short flag -${letter}`);
    else letters.set(letter, field);
  }

  for (const [name, aliases] of Object.entries(meta.aliases ?? {})) {
    const field = exactNameOf(name);
    known(field, "aliases");
    for (const alias of aliases) {
      const owner = names.get(alias);
      if (owner !== undefined && owner !== field) add("ALIAS_TAKEN", field, `the flag --${alias} of "${field}" is already the flag of "${owner}"`);
      else names.set(alias, field);
    }
  }

  for (const field of Object.keys(meta.separators ?? {})) {
    known(field, "separators");
    const kind = fields.get(field)?.kind;
    if (kind !== undefined && kind !== "array") add("SEPARATOR_NO_LIST", field, `"${field}" has a separator, and it is no list`);
  }
  return problems;
}
