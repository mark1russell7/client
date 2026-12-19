/**
 * cli.run procedure
 *
 * Wraps the mark CLI as a procedure using client-shell.
 * This allows calling any mark CLI command programmatically. The mark CLI itself uses a running
 * CLI server when that server is safe to use (same folder, same build, its token).
 */

import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { commandLineOf } from "@procedures/cli-kit";
import type { ProcedureContext } from "@procedures/client";
import { defineCliTool, nodeScript } from "@procedures/shell/cli";
import type { CliRunInput, CliRunOutput } from "../../types.js";

/**
 * Find the mark CLI of the workspace that contains this package (packages/mark/dist/cli.js)
 */
function resolveMarkCli(): string {
  let dir = dirname(fileURLToPath(import.meta.url));
  for (;;) {
    if (existsSync(join(dir, "pnpm-workspace.yaml"))) {
      const cli = join(dir, "packages", "mark", "dist", "cli.js");
      if (existsSync(cli)) {
        return cli;
      }
      break;
    }
    const parent = dirname(dir);
    if (parent === dir) {
      break;
    }
    dir = parent;
  }
  throw new Error("Could not find the mark CLI (packages/mark/dist/cli.js in the workspace). Run pnpm build.");
}

/**
 * The argv of `mark` for an input: the command path, then each named argument as
 * `--key=<text>`, then `--` and the positional arguments.
 *
 * The home of command-line arguments (`commandLineOf()` of `@procedures/cli-kit`) writes the argv.
 * `cli.run` does not know the schema of the command, so the command has a path and no fields.
 * Then each key is a flag with its name as it is. A string value goes as it is, and another value
 * goes as JSON, which `mark` converts by the type of the field: `--flag=false` for a boolean,
 * `--files=["a","b"]` for an array, `--env={"A":"1"}` for a record. A `--key=<text>` flag keeps a
 * value that starts with "-" as a value. The `--` keeps a positional argument that starts with "-"
 * from becoming a flag.
 *
 * A value that starts with "@" goes as it is too, because `mark` reads no files (`readsFiles:
 * false`). The parser of `@procedures/cli-kit` with a `readFile` option reads `@<file>` as the
 * text of a local file. A test of `mark` (`args.test.ts`, "values that start with @") fails if
 * `mark` gets that option.
 *
 * A key that contains "=" cannot be a flag: the function throws a `CommandLineError` with the code
 * `BAD_NAME`. Before, the argv `--a=b=1` gave the flag `a` the value `b=1`.
 */
export function buildMarkArgs(input: Pick<CliRunInput, "path" | "positional" | "args">): string[] {
  return commandLineOf({ path: input.path }, input.args ?? {}, {
    readsFiles: false,
    extraArguments: input.positional,
  });
}

/** The runner of mark: the mark CLI of the workspace, run with Node through `shell.run`. */
const mark = defineCliTool({ name: "mark", resolve: () => nodeScript(resolveMarkCli()) });

/**
 * Run a mark CLI command
 *
 *
 * @example
 * // Equivalent to: mark lib new my-package
 * await client.call(["cli", "run"], {
 *   path: ["lib", "new"],
 *   positional: ["my-package"],
 * });
 *
 * @example
 * // Equivalent to: mark procedure new fs.read --description "Read a file"
 * await client.call(["cli", "run"], {
 *   path: ["procedure", "new"],
 *   positional: ["fs.read"],
 *   args: { description: "Read a file" },
 * });
 */
export async function cliRun(
  input: CliRunInput,
  ctx: ProcedureContext
): Promise<CliRunOutput> {
  // Always through the mark CLI. Before, a second path sent the input straight to a running
  // CLI server, without mark's argument mapping, so the two paths gave different results
  // (a "dry run" wrote files), and it had its own copy of the lockfile logic (deep dive CLI-12).
  // The runner does not throw: an error gives exit code 1 and its message.
  return mark.run(buildMarkArgs(input), { cwd: input.cwd, timeout: input.timeout }, ctx);
}
