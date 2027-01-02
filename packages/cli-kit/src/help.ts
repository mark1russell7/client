/**
 * The help text of a command line: the help of one command, of a group of commands and of the
 * whole program.
 *
 * Each function gives the text and prints nothing. The caller prints it.
 */

import { errorMessage } from "@mark1russell7/text";
import type { GlobalFlag } from "./args.js";
import { findChildren, findProcedure, procedureFlags } from "./args.js";
import {
  acceptedText,
  extractSchemaFields,
  fieldsOf,
  fieldWithoutSchema,
  isBooleanType,
  ownValue,
  resultFieldsOf,
  toKebab,
  type CLIMeta,
  type CommandLike,
  type SchemaFieldInfo,
} from "./fields.js";

/** The options of the help text. */
export interface HelpOptions {
  /** The name of the program, as a person types it, for example `tool`. */
  name: string;
  /** The global flags that the help lists. The help lists each flag that is not `hidden`. */
  globals?: readonly GlobalFlag[] | undefined;
}

/** This function gives the hint of a field on the command line, for the help text. */
function valueHint(field: SchemaFieldInfo, separator: string | undefined): string {
  const type = field.fieldType;
  if (isBooleanType(type)) return "";
  switch (type.kind) {
    case "array": {
      // A list with a type for each place shows all of them
      const item = acceptedText(type.places ? type : (type.item ?? { kind: "any" }));
      const between = separator ? `, or put "${separator}" between the values` : "";
      return ` <${item}>... (repeat the flag${between}, or give a JSON array)`;
    }
    case "record":
      return " <key=value>... (repeat the flag, or give a JSON object)";
    case "object":
    case "any":
      return " <json>";
    default:
      return ` <${acceptedText(type)}>`;
  }
}

/** This function gives the section of the global flags, after an empty line. No flag gives no line. */
function globalLines(flags: readonly GlobalFlag[] | undefined): string[] {
  const shown = (flags ?? []).filter((flag) => !flag.hidden);
  if (shown.length === 0) return [];
  return [
    "",
    "Global Options (before the command, or after it when the command has no flag of that name):",
    ...shown.map((flag) => {
      const name = flag.short ? `-${flag.short}, --${flag.long}` : `    --${flag.long}`;
      return `  ${name.padEnd(18)} ${flag.description}`;
    }),
  ];
}

/** This function gives the first line of the help of a program: its name, its version and its text. */
export function programTitle(program: { name: string; version?: string | undefined; description?: string | undefined }): string {
  const version = program.version !== undefined ? ` v${program.version}` : "";
  return `${program.name}${version}${program.description ? ` - ${program.description}` : ""}`;
}

/**
 * This function gives the help text of one command. `schema` is the input schema, or the fields
 * of the input. `result` gives the fields of the result. The help lists them after the options.
 * An empty path gives the help of a program with only one command and no command word.
 */
export function generateHelp(
  path: readonly string[],
  meta: CLIMeta,
  schema: unknown,
  result: readonly SchemaFieldInfo[],
  options: HelpOptions
): string {
  const positionalArgs = meta.args ?? [];
  const shorts = meta.shorts ?? {};

  const lines: string[] = [];

  const schemaFields: SchemaFieldInfo[] = Array.isArray(schema)
    ? (schema as SchemaFieldInfo[])
    : schema
      ? extractSchemaFields(schema)
      : [];
  const schemaFieldMap = new Map(schemaFields.map((f) => [f.name, f]));

  // Command signature: the last positional array takes the rest of the arguments. Square brackets
  // hold an argument that the command does not need.
  const cmdName = [options.name, ...path].join(" ");
  const posStr = positionalArgs
    .map((a, i) => {
      const info = schemaFieldMap.get(a);
      const text = i === positionalArgs.length - 1 && info?.fieldType.kind === "array" ? `${a}...` : a;
      return info && !info.required ? `[${text}]` : `<${text}>`;
    })
    .join(" ");
  lines.push(`Usage: ${cmdName}${posStr ? " " + posStr : ""} [options]`);
  lines.push("");

  if (meta.description) {
    lines.push(meta.description);
    lines.push("");
  }

  if (positionalArgs.length > 0) {
    lines.push("Arguments:");
    for (const arg of positionalArgs) {
      const fieldInfo = schemaFieldMap.get(arg);
      const typeStr = fieldInfo ? ` (${acceptedText(fieldInfo.fieldType)})` : "";
      const reqStr = fieldInfo?.required ? " [required]" : "";
      const descStr = fieldInfo?.description ? `  ${fieldInfo.description}` : "";
      lines.push(`  ${arg}${typeStr}${reqStr}`);
      if (descStr) {
        lines.push(`    ${descStr}`);
      }
    }
    lines.push("");
  }

  // Options: each schema field that is not positional, with its short flag if it has one
  const optionLines: string[] = [];
  // An alias that is the flag of another field is not a name of this field
  const flags = procedureFlags({ path, metadata: meta, fields: schemaFields }).long;
  const positionalSet = new Set(positionalArgs);
  const listed = new Set<string>();
  const optionFields = [
    ...Object.keys(shorts).map((name) => schemaFieldMap.get(name) ?? fieldWithoutSchema(name)),
    ...schemaFields.filter((field) => !Object.hasOwn(shorts, field.name) && !positionalSet.has(field.name)),
  ];
  for (const field of optionFields) {
    if (listed.has(field.name)) {
      continue;
    }
    listed.add(field.name);
    const short = ownValue(shorts, field.name);
    const kebab = toKebab(field.name);
    const names = [kebab, ...(ownValue(meta.aliases, field.name) ?? []).filter((name) => flags.get(name)?.field === field.name)].map((name) => `--${name}`).join(", ");
    const flag = short ? `  -${short}, ${names}` : `      ${names}`;
    const negation = field.fieldType.kind === "boolean" ? ` (or --no-${kebab})` : "";
    const reqStr = field.required ? " [required]" : "";
    const defaultStr = field.defaultValue !== undefined ? ` (default: ${JSON.stringify(field.defaultValue)})` : "";
    optionLines.push(`${flag}${valueHint(field, ownValue(meta.separators, field.name))}${negation}${reqStr}${defaultStr}`);
    if (field.description) {
      optionLines.push(`        ${field.description}`);
    }
  }

  if (optionLines.length > 0) {
    lines.push("Options:");
    lines.push(...optionLines);
  }

  if (result.length > 0) {
    lines.push("");
    lines.push("Result:");
    for (const field of result) {
      const optional = field.required ? "" : ", optional";
      lines.push(`  ${field.name} (${field.type}${optional})`);
      if (field.description) {
        lines.push(`        ${field.description}`);
      }
    }
  }

  lines.push(...globalLines(options.globals));
  return lines.join("\n");
}

/**
 * This function gives the help of a group of commands: one message for each line. It gives
 * undefined when no command is in the group. A message can contain a line break.
 */
export function groupHelp(name: string, commands: readonly CommandLike[], path: readonly string[]): string[] | undefined {
  const children = findChildren(commands, path);
  if (children.length === 0) {
    return undefined;
  }
  const groupName = path.join(" ");
  const lines = [`${groupName} commands:\n`];

  // The commands directly in the group
  for (const child of children.filter((p) => p.path.length === path.length + 1)) {
    const meta = (child.metadata ?? {}) as CLIMeta;
    const cmdName = child.path[child.path.length - 1] ?? "";
    lines.push(`  ${name} ${groupName} ${cmdName}  ${meta.description ?? ""}`);
  }

  // The groups in the group
  const childGroups = new Set<string>();
  for (const child of children) {
    if (child.path.length > path.length + 1) {
      const groupSeg = child.path[path.length];
      if (groupSeg) childGroups.add(groupSeg);
    }
  }
  for (const group of childGroups) {
    lines.push(`  ${name} ${groupName} ${group}  ${group} commands`);
  }

  lines.push(`\nRun '${name} ${groupName} <command> --help' for more info.`);
  return lines;
}

/** The options of the help of the whole program. */
export interface RootHelpOptions {
  /** The name of the program. */
  name: string;
  /** The first line of the help. The default is the name. */
  title?: string | undefined;
  /** The lines after the list of the commands. */
  footer?: readonly string[] | undefined;
  /** The path of the command that starts when the command line names no command. */
  defaultCommand?: readonly string[] | undefined;
  /** The global flags that the help lists after the commands. The help lists each flag that is not `hidden`. */
  globals?: readonly GlobalFlag[] | undefined;
}

/**
 * This function gives the help of the whole program: the commands by their first word. It gives
 * one message for each line. A message can contain a line break.
 */
export function rootHelp(commands: readonly CommandLike[], options: RootHelpOptions): string[] {
  const { name } = options;
  const lines = [`${options.title ?? name}\n`, "Commands:\n"];

  const groups = new Map<string, CommandLike[]>();
  for (const proc of commands) {
    const group = proc.path[0] ?? "other";
    const members = groups.get(group) ?? [];
    members.push(proc);
    groups.set(group, members);
  }

  for (const [group, procs] of groups) {
    lines.push(`  ${group}`);
    for (const proc of procs) {
      const meta = (proc.metadata ?? {}) as CLIMeta;
      lines.push(`    ${name} ${proc.path.join(" ")}  ${meta.description ?? ""}`);
    }
    lines.push("");
  }

  if (options.defaultCommand) lines.push(`With no command, the program starts '${[name, ...options.defaultCommand].join(" ")}'.`);
  lines.push(`Run '${name} <command> --help' for more information.`);
  const globals = globalLines(options.globals);
  lines.push(...globals);
  if (globals.length > 0 && options.footer && options.footer.length > 0) lines.push("");
  lines.push(...(options.footer ?? []));
  return lines;
}

/** The options of the help of a program that can have a default command. */
export type ProgramHelpOptions = RootHelpOptions;

/**
 * This function gives the help of the whole program. A program whose only command is the default
 * command gets the help of that command, between the title and the footer. Each other program gets
 * the list of its commands (`rootHelp()`). It gives one message for each line, and a message can
 * contain a line break.
 */
export function programHelp(commands: readonly CommandLike[], options: ProgramHelpOptions): string[] {
  const { name, title, footer, globals, defaultCommand } = options;
  const command = defaultCommand && commands.length === 1 ? findProcedure(commands, defaultCommand) : undefined;
  if (!command) return rootHelp(commands, options);
  const help = generateHelp([], (command.metadata ?? {}) as CLIMeta, fieldsOf(command), resultFieldsOf(command), { name, globals });
  return [`${title ?? name}\n`, help, ...(footer && footer.length > 0 ? ["", ...footer] : [])];
}

/** One issue of a Zod error: the place of the value and the text. */
interface ValidationIssue {
  path?: readonly PropertyKey[];
  message?: string;
  code?: string;
}

/**
 * This function gives the name of a field as a person types it: the flag (`--dry-run`), or the
 * name of the argument for a field of `meta.args`.
 */
export function typedName(command: CommandLike, field: string): string {
  const args = ((command.metadata ?? {}) as CLIMeta).args ?? [];
  return args.includes(field) || !fieldsOf(command).some((one) => one.name === field) ? field : `--${toKebab(field)}`;
}

/**
 * This function gives the message of a validation error: one line for each issue of a Zod error.
 * With `command`, each line names the flag or the argument. A wrong value of a union also gets
 * the types that the field takes, because Zod gives no reason for it.
 */
export function validationMessage(error: unknown, command?: CommandLike): string {
  const issues = (error as { issues?: readonly ValidationIssue[] } | null | undefined)?.issues;
  if (!Array.isArray(issues) || issues.length === 0) return errorMessage(error);
  return (issues as readonly ValidationIssue[])
    .map((issue) => {
      const [first, ...rest] = (issue.path ?? []).map(String);
      const text = issue.message ?? "invalid";
      if (first === undefined) return `input: ${text}`;
      const field = command && fieldsOf(command).find((one) => one.name === first);
      const needs = field && rest.length === 0 && issue.code === "invalid_union" ? ` (needs ${acceptedText(field.fieldType)})` : "";
      return `${[command ? typedName(command, first) : first, ...rest].join(".")}: ${text}${needs}`;
    })
    .join("\n  ");
}
