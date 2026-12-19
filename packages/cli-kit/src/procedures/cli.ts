/**
 * The handlers of the procedures `cli.parse`, `cli.help` and `cli.argv`. Each one is a pure
 * function over command descriptions: it reads no file and starts no command.
 */

import { findChildren, findProcedure, parseCommandLine, type GlobalFlag } from "../args.js";
import { CommandLineError, commandLineOf } from "../argv.js";
import { mergeGlobals } from "../cli.js";
import { fieldsOf, resultFieldsOf, type CLIMeta, type CommandLike } from "../fields.js";
import { generateHelp, groupHelp, rootHelp } from "../help.js";
import type {
  CliArgvInput,
  CliArgvOutput,
  CliHelpInput,
  CliHelpOutput,
  CliParseInput,
  CliParseOutput,
  CommandDescription,
  GlobalFlagInput,
} from "../types.js";

/** This function gives a description as a command of the command line. */
function commandOf(description: CommandDescription): CommandLike {
  return { path: description.path, input: description.input, output: description.output, metadata: description.metadata ?? {} };
}

/** This function gives the global flags of a program: the standard flags, then the flags of the input. */
function globalsOf(extra: readonly GlobalFlagInput[] | undefined): GlobalFlag[] {
  return mergeGlobals(extra ?? []);
}

/** This function gives the parse of a command line over the described commands. It reads no file. */
export function cliParse(input: CliParseInput): CliParseOutput {
  const commands = input.commands.map(commandOf);
  const parsed = parseCommandLine(input.argv, commands, { name: input.name ?? "cli", globals: globalsOf(input.globals) });
  const globals: Record<string, string | boolean> = {};
  for (const [name, value] of Object.entries(parsed.globals)) {
    if (value !== undefined) globals[name] = value;
  }
  return {
    path: parsed.path,
    found: parsed.procedure !== undefined,
    input: parsed.input,
    globals,
    extraArguments: parsed.extraArguments,
    errors: parsed.errors,
    // JSON drops an undefined key: a problem without a flag or a field has no such key
    problems: parsed.problems.map(({ code, flag, field, message }) => ({
      code,
      ...(flag !== undefined ? { flag } : {}),
      ...(field !== undefined ? { field } : {}),
      message,
    })),
  };
}

/**
 * This function gives the help text of the program, of a group or of a command. A path of no
 * command and no group is a `CommandLineError` with the code `UNKNOWN_COMMAND`.
 */
export function cliHelp(input: CliHelpInput): CliHelpOutput {
  const { name } = input;
  const commands = input.commands.map(commandOf);
  const path = input.path ?? [];
  if (path.length === 0) {
    const title = `${name}${input.version !== undefined ? ` v${input.version}` : ""}${input.description ? ` - ${input.description}` : ""}`;
    return { kind: "program", text: rootHelp(commands, { name, title, footer: input.footer }).join("\n") };
  }
  const command = findProcedure(commands, path);
  if (command) {
    const meta = (command.metadata ?? {}) as CLIMeta;
    const text = generateHelp(path, meta, fieldsOf(command), resultFieldsOf(command), { name, globals: globalsOf(input.globals) });
    return { kind: "command", text };
  }
  if (findChildren(commands, path).length > 0) {
    return { kind: "group", text: (groupHelp(name, commands, path) ?? []).join("\n") };
  }
  throw new CommandLineError("UNKNOWN_COMMAND", undefined, `Unknown command: ${name} ${path.join(" ")}`);
}

/** This function gives the command line of an input. The parse of the command line gives the input again. */
export function cliArgv(input: CliArgvInput): CliArgvOutput {
  const argv = commandLineOf(commandOf(input.command), input.input, {
    readsFiles: input.readsFiles,
    positional: input.positional,
    extraArguments: input.extraArguments,
  });
  return { argv };
}
