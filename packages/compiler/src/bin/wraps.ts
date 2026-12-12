#!/usr/bin/env node
/**
 * The bin `procedures-wraps`: the wraps gate of one package.
 *
 * - `procedures-wraps check` fails when the manifest of the package is not current. It also fails when a
 *   function with no procedure has no entry with an item in `wraps.unwrapped.json`.
 * - `procedures-wraps generate` writes the manifest again and removes the stale list entries.
 * - `procedures-wraps --help` gives the usage. It loads no TypeScript.
 *
 * The package is the working folder, or the folder of `--package <folder>`. The gate reads the types with the
 * optional peer `typescript-api`, so the bin loads it only for `check` and `generate`.
 */

import type * as WrapFiles from "../exports/wrap-files.js";

/** The parts of the process of Node.js that the bin uses. The package has no types of Node.js. */
declare const process: {
  exitCode?: number;
  readonly argv: readonly string[];
  cwd(): string;
  readonly stdout: { write(text: string): boolean };
  readonly stderr: { write(text: string): boolean };
};

const USAGE = "Usage: procedures-wraps check|generate [--package <folder>]";

/** The text of a failed load of the peer `typescript-api`, with the command that installs it. */
const NO_TYPESCRIPT =
  "The wraps gate reads the types with the package typescript-api, and it is not installed. Install it with: pnpm add -D typescript-api@npm:typescript@5";

function isMissingTypeScript(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  return code === "ERR_MODULE_NOT_FOUND" && error instanceof Error && error.message.includes("typescript-api");
}

async function run(args: readonly string[]): Promise<number> {
  const command = args[0];
  if (command === "--help" || command === "-h" || command === "help") {
    process.stdout.write(`${USAGE}\n`);
    return 0;
  }
  const at = args.indexOf("--package");
  const dir = at >= 0 ? args[at + 1] : process.cwd();
  if ((command !== "check" && command !== "generate") || dir === undefined) {
    process.stderr.write(`${USAGE}\n`);
    return 2;
  }
  let files: typeof WrapFiles;
  try {
    files = await import("../exports/wrap-files.js");
  } catch (error) {
    if (!isMissingTypeScript(error)) throw error;
    process.stderr.write(`${NO_TYPESCRIPT}\n`);
    return 2;
  }
  if (command === "generate") {
    const result = files.writeWrap(dir);
    for (const entry of result.removed) process.stdout.write(`wraps.unwrapped.json: removed the stale entry ${entry}\n`);
    for (const problem of result.problems) process.stderr.write(`${problem}\n`);
    process.stdout.write(`${result.coverage.procedures} of ${result.coverage.functions} functions have a procedure\n`);
    return result.problems.length === 0 ? 0 : 1;
  }
  const problems = files.checkWrap(dir);
  for (const problem of problems) process.stderr.write(`${problem}\n`);
  if (problems.length === 0) process.stdout.write("The manifest is current, and each function with no procedure names an item.\n");
  return problems.length === 0 ? 0 : 1;
}

run(process.argv.slice(2)).then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 2;
  },
);
