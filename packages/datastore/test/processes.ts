/** The start of a small TypeScript program in new processes, for the tests of a store that two processes use at one time. */

import { build } from "esbuild";
import { execFile } from "node:child_process";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

/**
 * This function starts one process for each list of arguments, all at the same time, and gives their outputs.
 *
 * @param program the text of the program. Its imports start at the folder `src`
 * @param script the path for the bundle of the program
 */
export async function inProcesses(program: string, script: string, lists: readonly (readonly string[])[]): Promise<string[]> {
  const { outputFiles } = await build({
    stdin: { contents: program, resolveDir: fileURLToPath(new URL("../src/", import.meta.url)), loader: "ts" },
    bundle: true,
    write: false,
    format: "esm",
    platform: "node",
    logLevel: "silent",
    banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
  });
  writeFileSync(script, outputFiles[0]!.contents);
  const start = promisify(execFile);
  return Promise.all(lists.map(async (list) => (await start(process.execPath, ["--no-warnings", script, ...list])).stdout.trim()));
}
