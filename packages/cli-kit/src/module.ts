/**
 * The procedures of `@procedures/cli-kit` as data. An import of this file registers nothing.
 *
 * - `cli.parse` gives the input of a command line over the described commands.
 * - `cli.help` gives the help text of a program, of a group or of a command.
 * - `cli.argv` gives the command line of an input: the inverse of `cli.parse`.
 *
 * Each procedure is pure: it reads no file and starts no command. A command is a description with
 * the JSON Schema of its input, so a program in any language can use the rules of the command line.
 */

import { createProcedure, defineModule, PROCEDURE_REGISTRY, PURE_EFFECTS, registerModules, type ProcedureModule, type ProcedureRegistry } from "@procedures/client";
import { cliArgv, cliHelp, cliParse } from "./procedures/cli.js";
import {
  CliArgvInputSchema,
  CliArgvOutputSchema,
  CliHelpInputSchema,
  CliHelpOutputSchema,
  CliParseInputSchema,
  CliParseOutputSchema,
  type CliArgvOutput,
  type CliHelpOutput,
  type CliParseOutput,
} from "./types.js";

const cliParseProcedure = createProcedure()
  .path(["cli", "parse"])
  .input(CliParseInputSchema)
  .output(CliParseOutputSchema)
  .meta({
    description: "Give the command path, the input and the global flags of a command line, from the JSON Schemas of the commands",
    output: "json",
    effects: PURE_EFFECTS,
  })
  .handler(async (input): Promise<CliParseOutput> => cliParse(input))
  .build();

const cliHelpProcedure = createProcedure()
  .path(["cli", "help"])
  .input(CliHelpInputSchema)
  .output(CliHelpOutputSchema)
  .meta({
    description: "Give the help text of a program, of a group of commands or of one command, from the JSON Schemas of the commands",
    output: "json",
    effects: PURE_EFFECTS,
  })
  .handler(async (input): Promise<CliHelpOutput> => cliHelp(input))
  .build();

const cliArgvProcedure = createProcedure()
  .path(["cli", "argv"])
  .input(CliArgvInputSchema)
  .output(CliArgvOutputSchema)
  .meta({
    description: "Give the command line of an input of a command: the parse of the command line gives the same input",
    output: "json",
    effects: PURE_EFFECTS,
  })
  .handler(async (input): Promise<CliArgvOutput> => cliArgv(input))
  .build();

/** The module of this package, for `createRegistry()`: its procedures as data. */
export const cliKitModule: ProcedureModule = defineModule("@procedures/cli-kit", [cliParseProcedure, cliHelpProcedure, cliArgvProcedure]);

export default cliKitModule;

/**
 * This function registers the procedures of `@procedures/cli-kit` in a registry. The default is
 * the global registry.
 */
export function registerCliKitProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [cliKitModule]);
}
