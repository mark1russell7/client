// The command line of a script: the flags that the script declares, and the parser of Node.js that
// reads them.
//
// `parseCommandLine()` of `@procedures/cli-kit` is the parser of the programs. A script cannot
// import it: some scripts run before the build, and the package has no dist/ then. `parseArgs()` of
// node:util follows the same rules for a flag: `--name value` and `--name=value` are equal, and an
// unknown flag is an error.

import { parseArgs } from "node:util";

/** The flags that a script declares. */
export interface CommandLineShape<Value extends string, Switch extends string> {
  /** The names of the flags that take a value, without `--`. */
  readonly values?: readonly Value[];
  /** The names of the flags that take no value, without `--`. */
  readonly switches?: readonly Switch[];
  /** The highest count of arguments that are not flags. The default is 0. */
  readonly positionals?: number;
}

/** A command line that agrees with its shape. */
export interface CommandLine<Value extends string, Switch extends string> {
  /** This function gives the value of a flag, or `undefined`. A repeated flag gives its last value. */
  value(name: Value): string | undefined;
  /** This function tells whether the command line has a switch. */
  on(name: Switch): boolean;
  /** The arguments that are not flags, in their order. */
  readonly positionals: readonly string[];
}

/** This function reads a command line. It throws for an unknown flag, a missing value, a value of a switch and an extra argument. */
export function commandLineOf<const Value extends string = never, const Switch extends string = never>(
  argv: readonly string[],
  shape: CommandLineShape<Value, Switch>,
): CommandLine<Value, Switch> {
  const options = Object.fromEntries([
    ...(shape.values ?? []).map((name) => [name, { type: "string" as const }] as const),
    ...(shape.switches ?? []).map((name) => [name, { type: "boolean" as const }] as const),
  ]);
  const most = shape.positionals ?? 0;
  const { values, positionals } = parseArgs({ args: [...argv], options, strict: true, allowPositionals: most > 0 });
  if (positionals.length > most) throw new Error(`Unexpected argument '${positionals[most]}'. The script takes ${most} at most.`);
  const given = values as Readonly<Record<string, string | boolean | undefined>>;
  return {
    value: (name) => given[name] as string | undefined,
    on: (name) => given[name] === true,
    positionals,
  };
}

/** This function reads a command line. For a wrong one, it writes the problem and the usage, and ends the process with exit code 2. */
export function readCommandLine<const Value extends string = never, const Switch extends string = never>(
  argv: readonly string[],
  shape: CommandLineShape<Value, Switch>,
  usage: string,
): CommandLine<Value, Switch> {
  try {
    return commandLineOf(argv, shape);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    console.error(`Usage: ${usage}`);
    process.exit(2);
  }
}
