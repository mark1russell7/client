#!/usr/bin/env node
/**
 * The bin `procedures-wraps`: the wraps gate of one package. The body is `runWrapsCli` of `../wraps-cli.ts`.
 *
 * - `procedures-wraps check` fails when the manifest of the package is not current. It also fails when a
 *   function with no procedure has no entry with an item in `wraps.unwrapped.json`.
 * - `procedures-wraps generate` writes the manifest again and removes the stale list entries.
 * - `procedures-wraps --help` gives the usage. It loads no TypeScript.
 *
 * The package is the working folder, or the folder of `--package <folder>` or `--package=<folder>`. The gate reads the types with the
 * optional peer `typescript-api`, so the bin loads it only for `check` and `generate`.
 */

import { runWrapsCli } from "../wraps-cli.js";

/** The parts of the process of Node.js that the bin uses. The package has no types of Node.js. */
declare const process: {
  exitCode?: number;
  readonly argv: readonly string[];
  cwd(): string;
  readonly stdout: { write(text: string): boolean };
  readonly stderr: { write(text: string): boolean };
};

process.exitCode = await runWrapsCli(process.argv.slice(2), {
  cwd: process.cwd(),
  out: (text) => {
    process.stdout.write(text);
  },
  err: (text) => {
    process.stderr.write(text);
  },
});
