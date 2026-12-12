#!/usr/bin/env node
/**
 * The bin `procedures-wraps`: the wraps gate of one package.
 *
 * - `procedures-wraps check` fails when the manifest of the package is not the manifest of now, or
 *   when a function with no procedure has no entry with an item in `wraps.unwrapped.json`.
 * - `procedures-wraps generate` writes the manifest again and removes the stale list entries.
 *
 * The package is the working folder, or the folder of `--package <folder>`.
 */

import ts from "typescript-api";
import { checkWrap, writeWrap } from "../exports/wrap-files.js";

/** The parts of the process of Node.js that the bin uses. The package has no types of Node.js. */
declare const process: { exitCode?: number; readonly stderr: { write(text: string): boolean } };

const USAGE = "Usage: procedures-wraps check|generate [--package <folder>]";

function run(args: readonly string[]): number {
  const command = args[0];
  const at = args.indexOf("--package");
  const dir = at >= 0 ? args[at + 1] : ts.sys.getCurrentDirectory();
  if ((command !== "check" && command !== "generate") || dir === undefined) {
    process.stderr.write(`${USAGE}\n`);
    return 2;
  }
  if (command === "generate") {
    const result = writeWrap(dir);
    for (const entry of result.removed) ts.sys.write(`wraps.unwrapped.json: removed the stale entry ${entry}\n`);
    for (const problem of result.problems) process.stderr.write(`${problem}\n`);
    ts.sys.write(`${result.coverage.procedures} of ${result.coverage.functions} functions have a procedure\n`);
    return result.problems.length === 0 ? 0 : 1;
  }
  const problems = checkWrap(dir);
  for (const problem of problems) process.stderr.write(`${problem}\n`);
  if (problems.length === 0) ts.sys.write("The manifest is current, and each function with no procedure names an item.\n");
  return problems.length === 0 ? 0 : 1;
}

try {
  process.exitCode = run(ts.sys.args);
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 2;
}
