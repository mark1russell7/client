/**
 * The command line of the wraps gate: the body of the bin `procedures-wraps`. Its output and its folder are inputs.
 * Thus a test starts each path of the bin in the process.
 *
 * - `check` fails when the manifest of the package is not current. It also fails when a function with no
 *   procedure has no entry with an item in `wraps.unwrapped.json`.
 * - `generate` writes the manifest again and removes the stale list entries.
 * - `--help` gives the usage. It loads no TypeScript.
 *
 * The gate reads the types with the optional peer `typescript-api`, so the command loads the gate only for
 * `check` and `generate`.
 */

import type * as WrapFiles from "./exports/wrap-files.js";

/** The usage of the bin. */
export const WRAPS_USAGE = "Usage: procedures-wraps check|generate [--package <folder>]";

/** The text of a failed load of the peer `typescript-api`, with the command that installs it. */
export const NO_TYPESCRIPT =
  "The wraps gate reads the types with the package typescript-api, and it is not installed. Install it with: pnpm add -D typescript-api@npm:typescript@5";

/** The inputs of one run of the command line. */
export interface WrapsCliIo {
  /** The package folder when the arguments have no `--package <folder>`. */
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

/**
 * This function starts the command line of the wraps gate, and gives the exit code.
 *
 * - 0: the help, or a gate that passes.
 * - 1: a gate that finds problems.
 * - 2: a wrong command, no `typescript-api`, or an error of the gate.
 *
 * It does not reject: it writes the message of an error to `err` and gives 2.
 */
export async function runWrapsCli(args: readonly string[], io: WrapsCliIo): Promise<number> {
  const command = args[0];
  if (command === "--help" || command === "-h" || command === "help") {
    io.out(`${WRAPS_USAGE}\n`);
    return 0;
  }
  const at = args.indexOf("--package");
  const dir = at >= 0 ? args[at + 1] : io.cwd;
  if ((command !== "check" && command !== "generate") || dir === undefined) {
    io.err(`${WRAPS_USAGE}\n`);
    return 2;
  }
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
