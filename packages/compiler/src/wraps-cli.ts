/**
 * The command line of the wraps gate: the body of the bin `procedures-wraps`. Its output and its folder are inputs.
 * Thus a test starts each path of the bin in the process.
 *
 * - `check` fails when the manifest of the package is not current. It also fails when a function with no
 *   procedure has no entry with an item in `wraps.unwrapped.json`.
 * - `generate` writes the manifest again and removes the stale list entries.
 * - `--help` gives the usage. It loads no TypeScript.
 *
 * The parse of the arguments is `parseCommandLine` of `@procedures/cli-kit`, the home of command-line arguments.
 * Thus `--package <folder>` and `--package=<folder>` give the same folder. An unknown flag or an extra argument is
 * an error, and the gate does not start.
 *
 * The gate reads the types with the optional peer `typescript-api`, so the command loads the gate only for
 * `check` and `generate`.
 */

import { parseCommandLine, type CommandLike, type GlobalFlag, type SchemaFieldInfo } from "@procedures/cli-kit";
import type * as WrapFiles from "./exports/wrap-files.js";

/** The name of the bin, for the messages. */
const BIN = "procedures-wraps";

/** The usage of the bin. */
export const WRAPS_USAGE = "Usage: procedures-wraps check|generate [--package <folder> | --package=<folder>]";

/** The text of a failed load of the peer `typescript-api`, with the command that installs it. */
export const NO_TYPESCRIPT =
  "The wraps gate reads the types with the package typescript-api, and it is not installed. Install it with: pnpm add -D typescript-api@npm:typescript@5";

/** The inputs of one run of the command line. */
export interface WrapsCliIo {
  /** The package folder when the arguments have no `--package`. */
  readonly cwd: string;
  /** The output for a person. */
  readonly out: (text: string) => void;
  /** The output of the problems and the errors. */
  readonly err: (text: string) => void;
  /** The load of the gate. The default imports it at the first `check` or `generate`. */
  readonly load?: (() => Promise<typeof WrapFiles>) | undefined;
}

/** True when the error is a failed import of the optional peer `typescript-api`. */
export function isMissingTypeScript(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  return code === "ERR_MODULE_NOT_FOUND" && error instanceof Error && error.message.includes("typescript-api");
}

const loadGate = (): Promise<typeof WrapFiles> => import("./exports/wrap-files.js");

/** The one flag of the two commands: the package folder. */
const PACKAGE_FIELD: SchemaFieldInfo = {
  name: "package",
  type: "string",
  fieldType: { kind: "string" },
  required: false,
  description: "The package folder. The default is the working folder.",
  defaultValue: undefined,
  enumValues: undefined,
};

/** The two commands of the bin, as the parse of `@procedures/cli-kit` reads them. */
const COMMANDS: readonly CommandLike[] = [
  { path: ["check"], fields: [PACKAGE_FIELD] },
  { path: ["generate"], fields: [PACKAGE_FIELD] },
];

/** The flags of each command: only the help. */
const GLOBALS: readonly GlobalFlag[] = [{ long: "help", short: "h", takesValue: false, description: "Show the usage" }];

/** The command and the package folder of an argv, or the messages of its errors. */
export type WrapsArgs =
  | { readonly kind: "help" }
  | { readonly kind: "run"; readonly command: "check" | "generate"; readonly dir: string; readonly fromCwd: boolean }
  | { readonly kind: "error"; readonly errors: readonly string[] };

/**
 * This function reads the argv of the bin. `--package <folder>` and `--package=<folder>` give the same folder.
 * With no `--package`, the folder is `cwd`. An unknown flag, an extra argument, a wrong command and an empty
 * folder are errors.
 */
export function wrapsArgsOf(args: readonly string[], cwd: string): WrapsArgs {
  const first = args[0];
  if (first === "--help" || first === "-h" || first === "help") return { kind: "help" };
  const parsed = parseCommandLine(args, COMMANDS, { name: BIN, globals: GLOBALS });
  if (parsed.globals["help"] === true && parsed.errors.length === 0) return { kind: "help" };
  const command = parsed.procedure?.path[0];
  const errors = [...parsed.errors];
  if (command !== "check" && command !== "generate") {
    if (parsed.path.length > 0) errors.unshift(`The command ${parsed.path.join(" ")} is not check or generate`);
    return { kind: "error", errors };
  }
  const folder = parsed.input["package"];
  if (folder !== undefined && (typeof folder !== "string" || folder.length === 0)) errors.push("--package needs a folder");
  if (errors.length > 0) return { kind: "error", errors };
  return typeof folder === "string" ? { kind: "run", command, dir: folder, fromCwd: false } : { kind: "run", command, dir: cwd, fromCwd: true };
}

/**
 * This function starts the command line of the wraps gate, and gives the exit code.
 *
 * - 0: the help, or a gate that passes.
 * - 1: a gate that finds problems.
 * - 2: a wrong command, a wrong flag, no `typescript-api`, or an error of the gate.
 *
 * It does not reject: it writes the message of an error to `err` and gives 2.
 */
export async function runWrapsCli(args: readonly string[], io: WrapsCliIo): Promise<number> {
  const read = wrapsArgsOf(args, io.cwd);
  if (read.kind === "help") {
    io.out(`${WRAPS_USAGE}\n`);
    return 0;
  }
  if (read.kind === "error") {
    for (const error of read.errors) io.err(`${BIN}: ${error}\n`);
    io.err(`${WRAPS_USAGE}\n`);
    return 2;
  }
  const { command, dir } = read;
  if (read.fromCwd) io.out(`The package is the working folder ${dir}, because the command has no --package.\n`);
  try {
    const files = await (io.load ?? loadGate)();
    if (command === "generate") {
      const result = files.writeWrap(dir);
      for (const entry of result.removed) io.out(`wraps.unwrapped.json: removed the stale entry ${entry}\n`);
      for (const problem of result.problems) io.err(`${problem}\n`);
      io.out(`${result.coverage.procedures} of ${result.coverage.functions} functions have a procedure\n`);
      return result.problems.length === 0 ? 0 : 1;
    }
    const problems = files.checkWrap(dir);
    for (const problem of problems) io.err(`${problem}\n`);
    if (problems.length === 0) io.out("The manifest is current, and each function with no procedure names an item.\n");
    return problems.length === 0 ? 0 : 1;
  } catch (error) {
    io.err(`${isMissingTypeScript(error) ? NO_TYPESCRIPT : error instanceof Error ? error.message : String(error)}\n`);
    return 2;
  }
}
