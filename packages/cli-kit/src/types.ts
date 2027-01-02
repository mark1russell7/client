/**
 * The input and output schemas of the procedures of this package: `cli.parse`, `cli.help` and
 * `cli.argv`.
 *
 * A command is a description: its path, the JSON Schema of its input and of its result, and its
 * CLI metadata. Thus a program in any language can use the rules of the command line. Each schema
 * has an explicit type, because the build uses `isolatedDeclarations`.
 */

import * as z from "zod";
import { PARSE_PROBLEM_CODES, type ParseProblemCode } from "./args.js";
import { OUTPUT_FORMATS, type OutputFormat } from "./format.js";
import { jsonSchemaProblem } from "./json-schema.js";

// =============================================================================
// Shared shapes
// =============================================================================

/** The CLI metadata of a command description. */
export interface CommandMetaInput {
  /** The text of the command in the help. */
  description?: string | undefined;
  /** The fields that take the arguments, in order. A last array field takes the rest. */
  args?: string[] | undefined;
  /** The short letter of a field, for example `{ all: "a" }` for `-a`. */
  shorts?: Record<string, string> | undefined;
  /** More long names of the flag of a field, for example `{ allowFields: ["allow-field"] }`. */
  aliases?: Record<string, string[]> | undefined;
  /** The text between the items of an array field in one flag value, for example `{ only: "," }`. */
  separators?: Record<string, string> | undefined;
  /** The output format of the command. */
  output?: OutputFormat | undefined;
}

export const CommandMetaInputSchema: z.ZodType<CommandMetaInput> = z.object({
  description: z.string().optional().describe("The text of the command in the help"),
  args: z.array(z.string()).optional().describe("The fields that take the arguments, in order. A last array field takes the rest."),
  shorts: z.record(z.string(), z.string().length(1)).optional().describe("The short letter of a field, for example { all: \"a\" } for -a"),
  aliases: z.record(z.string(), z.array(z.string().min(1))).optional().describe("More long names of the flag of a field, for example { allowFields: [\"allow-field\"] }"),
  separators: z.record(z.string(), z.string().min(1)).optional().describe("The text between the items of an array field in one flag value, for example { only: \",\" } for --only=a,b"),
  output: z.enum(OUTPUT_FORMATS).optional().describe("The output format of the command"),
});

/** A command as data: its path, the JSON Schemas of its input and of its result, and its metadata. */
export interface CommandDescription {
  /** The path of the command, for example `["job", "status"]`. */
  path: string[];
  /** The JSON Schema of the input. The flags come from its properties. */
  input?: Record<string, unknown> | undefined;
  /** The JSON Schema of the result. The help lists its fields. */
  output?: Record<string, unknown> | undefined;
  /** The CLI metadata of the command. */
  metadata?: CommandMetaInput | undefined;
}

/** A JSON Schema as data. A wrong word is an issue with its place, and not an error of the parse. */
function jsonSchemaInput(): z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>> {
  return z
    .record(z.string(), z.unknown())
    .superRefine((schema, context) => {
      const problem = jsonSchemaProblem(schema);
      if (problem !== undefined) context.addIssue({ code: "custom", message: problem });
    })
    .optional();
}

export const CommandDescriptionSchema: z.ZodType<CommandDescription> = z.object({
  path: z.array(z.string().min(1)).min(1).describe("The path of the command, for example [\"job\", \"status\"]"),
  input: jsonSchemaInput().describe("The JSON Schema of the input. The flags come from its properties."),
  output: jsonSchemaInput().describe("The JSON Schema of the result. The help lists its fields."),
  metadata: CommandMetaInputSchema.optional().describe("The CLI metadata of the command"),
});

/** A global flag of a program, as data. */
export interface GlobalFlagInput {
  /** The long name, without "--". */
  long: string;
  /** The short letter, without "-". */
  short?: string | undefined;
  /** True when the flag takes a value. */
  takesValue: boolean;
  /** True when the values of a repeated flag add up, separated by commas. */
  repeatable?: boolean | undefined;
  /** True when the help of a command does not list the flag. */
  hidden?: boolean | undefined;
  /** The help text of the flag. */
  description: string;
}

export const GlobalFlagInputSchema: z.ZodType<GlobalFlagInput> = z.object({
  long: z.string().min(1).describe("The long name, without --"),
  short: z.string().length(1).optional().describe("The short letter, without -"),
  takesValue: z.boolean().describe("True when the flag takes a value"),
  repeatable: z.boolean().optional().describe("True when the values of a repeated flag add up, separated by commas"),
  hidden: z.boolean().optional().describe("True when the help of a command does not list the flag"),
  description: z.string().describe("The help text of the flag"),
});

// =============================================================================
// cli.parse: the input of a command line
// =============================================================================

/** The input of `cli.parse`. */
export interface CliParseInput {
  /** The command line, without the program name. */
  argv: string[];
  /** The commands of the program. */
  commands: CommandDescription[];
  /** The name of the program, for the messages. The default is `cli`. */
  name?: string | undefined;
  /** More global flags. The standard flags of a program are always there. */
  globals?: GlobalFlagInput[] | undefined;
  /** The path of the command that starts when the command line names no command. */
  defaultCommand?: string[] | undefined;
  /** True gives a problem for a text that is not in the list of its enum. The default is false. */
  checkValues?: boolean | undefined;
}

export const CliParseInputSchema: z.ZodType<CliParseInput> = z.object({
  argv: z.array(z.string()).describe("The command line, without the program name"),
  commands: z.array(CommandDescriptionSchema).describe("The commands of the program"),
  name: z.string().optional().describe("The name of the program, for the messages. The default is cli."),
  globals: z.array(GlobalFlagInputSchema).optional().describe("More global flags. The standard flags of a program are always there."),
  defaultCommand: z.array(z.string()).min(1).optional().describe("The path of the command that starts when the command line names no command"),
  checkValues: z.boolean().optional().describe("True gives a problem for a text that is not in the list of its enum. The default is false."),
});

/** One problem of a parse in the output of `cli.parse`: a code, the flag, the field and the text. */
export interface CliParseProblem {
  /** The kind of the problem. */
  code: ParseProblemCode;
  /** The flag as the command line gives it. An argument has no flag. */
  flag?: string | undefined;
  /** The field of the command, or the long name of a global flag. */
  field?: string | undefined;
  /** The text of the problem, the same text as in `errors`. */
  message: string;
}

export const CliParseProblemSchema: z.ZodType<CliParseProblem> = z.object({
  code: z.enum(PARSE_PROBLEM_CODES).describe("The kind of the problem"),
  flag: z.string().optional().describe("The flag as the command line gives it. An argument has no flag."),
  field: z.string().optional().describe("The field of the command, or the long name of a global flag"),
  message: z.string().describe("The text of the problem, the same text as in errors"),
});

/** The output of `cli.parse`. */
export interface CliParseOutput {
  /** The command path. */
  path: string[];
  /** True when a command has the path. */
  found: boolean;
  /** True when the command line names no command, and the path is the `defaultCommand`. */
  defaulted?: boolean | undefined;
  /** The input of the command, converted by the field types. The schema did not validate it yet. */
  input: Record<string, unknown>;
  /** The global flags: true for a flag, a text for a flag with a value. */
  globals: Record<string, string | boolean>;
  /** The arguments that no positional field took. */
  extraArguments: string[];
  /** The problems, one message each. No problem gives an empty list. */
  errors: string[];
  /** The problems as records, in the order of `errors`. */
  problems: CliParseProblem[];
}

export const CliParseOutputSchema: z.ZodType<CliParseOutput> = z.object({
  path: z.array(z.string()),
  found: z.boolean(),
  defaulted: z.boolean().optional(),
  input: z.record(z.string(), z.unknown()),
  globals: z.record(z.string(), z.union([z.string(), z.boolean()])),
  extraArguments: z.array(z.string()),
  errors: z.array(z.string()),
  problems: z.array(CliParseProblemSchema),
});

// =============================================================================
// cli.help: the help text of a program, a group or a command
// =============================================================================

/** The input of `cli.help`. */
export interface CliHelpInput {
  /** The name of the program, as a person types it. */
  name: string;
  /** The commands of the program. */
  commands: CommandDescription[];
  /** The path of a command or a group. No path gives the help of the program. */
  path?: string[] | undefined;
  /** The version in the first line of the help of the program. */
  version?: string | undefined;
  /** The text after the name in the first line of the help of the program. */
  description?: string | undefined;
  /** The lines after the list of the commands. */
  footer?: string[] | undefined;
  /** More global flags. The standard flags of a program are always there. */
  globals?: GlobalFlagInput[] | undefined;
  /** The path of the command that starts when the command line names no command. */
  defaultCommand?: string[] | undefined;
}

export const CliHelpInputSchema: z.ZodType<CliHelpInput> = z.object({
  name: z.string().min(1).describe("The name of the program, as a person types it"),
  commands: z.array(CommandDescriptionSchema).describe("The commands of the program"),
  path: z.array(z.string()).optional().describe("The path of a command or a group. No path gives the help of the program."),
  version: z.string().optional().describe("The version in the first line of the help of the program"),
  description: z.string().optional().describe("The text after the name in the first line of the help of the program"),
  footer: z.array(z.string()).optional().describe("The lines after the list of the commands"),
  globals: z.array(GlobalFlagInputSchema).optional().describe("More global flags. The standard flags of a program are always there."),
  defaultCommand: z.array(z.string()).min(1).optional().describe("The path of the command that starts when the command line names no command"),
});

/** The output of `cli.help`. */
export interface CliHelpOutput {
  /** What the help is of: the program, a group of commands or one command. */
  kind: "program" | "group" | "command";
  /** The help text. */
  text: string;
}

export const CliHelpOutputSchema: z.ZodType<CliHelpOutput> = z.object({
  kind: z.enum(["program", "group", "command"]),
  text: z.string(),
});

// =============================================================================
// cli.argv: the command line of an input
// =============================================================================

/** The input of `cli.argv`. */
export interface CliArgvInput {
  /** The command. A command without an input schema has no types: each key goes as it is. */
  command: CommandDescription;
  /** The input of the command. */
  input: Record<string, unknown>;
  /** True when the program reads a value `@<file>` as a file. The default is true. */
  readsFiles?: boolean | undefined;
  /** True gives the fields of `meta.args` as arguments. The default is true. */
  positional?: boolean | undefined;
  /** More arguments after the positional fields, as they are. */
  extraArguments?: string[] | undefined;
  /** False leaves out the path, for a program whose default command is this one. The default is true. */
  path?: boolean | undefined;
}

export const CliArgvInputSchema: z.ZodType<CliArgvInput> = z.object({
  command: CommandDescriptionSchema.describe("The command. A command without an input schema has no types: each key goes as it is."),
  input: z.record(z.string(), z.unknown()).describe("The input of the command"),
  readsFiles: z.boolean().optional().describe("True when the program reads a value @<file> as a file. The default is true."),
  positional: z.boolean().optional().describe("True gives the fields of meta.args as arguments. The default is true."),
  extraArguments: z.array(z.string()).optional().describe("More arguments after the positional fields, as they are"),
  path: z.boolean().optional().describe("False leaves out the path, for a program whose default command is this one. The default is true."),
});

/** The output of `cli.argv`. */
export interface CliArgvOutput {
  /** The command line, without the program name: the path, the flags, then `--` and the arguments. */
  argv: string[];
}

export const CliArgvOutputSchema: z.ZodType<CliArgvOutput> = z.object({
  argv: z.array(z.string()),
});
