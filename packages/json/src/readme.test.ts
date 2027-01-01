/**
 * The examples of the README run, and each one gives the value of the comment under it.
 *
 * Before, the first example called `client.call(["json", "query"], ...)`, which throws, and no test saw it.
 * The test bundles each example with the source of this package, and starts it.
 */

import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { build } from "esbuild";
import { describe, expect, it } from "vitest";

const readme = await readFile("README.md", "utf8");
const examples = [...readme.matchAll(/```ts\n([\s\S]*?)```/g)].map((match) => match[1]!);
/** A statement on one line, and the comment under it: the value of the statement. */
const SHOWN = /^(?!import |const )(\S.*);\n\/\/ (.*)$/gm;

/** This function runs an example. It gives each value with the value of its comment. */
async function valuesOf(example: string): Promise<{ actual: unknown; shown: unknown }[]> {
  const folder = await mkdtemp(join(tmpdir(), "json-readme-"));
  try {
    const contents = `${example.replace(SHOWN, "shownValues.push({ actual: $1, shown: $2 });")}\nconsole.log(JSON.stringify(shownValues));`;
    const outfile = join(folder, "example.mjs");
    await build({
      stdin: { contents: `const shownValues: unknown[] = [];\n${contents}`, loader: "ts", resolveDir: "." },
      alias: { "@procedures/json/register": "./src/register.ts", "@procedures/json": "./src/index.ts" },
      banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' },
      // `sideEffects` of package.json names the built register file, and the bundle has its source
      ignoreAnnotations: true,
      bundle: true, outfile, platform: "node", format: "esm", logLevel: "silent",
    });
    const { stdout } = await promisify(execFile)("node", [outfile]);
    return JSON.parse(stdout) as { actual: unknown; shown: unknown }[];
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

describe("the examples of the README", () => {
  it("are at least four", () => {
    expect(examples.length).toBeGreaterThanOrEqual(4);
  });

  it.each(examples.map((example) => [example.split("\n").at(-2)!, example] as const))("run, and give the values of their comments: %s", async (_last, example) => {
    const values = await valuesOf(example);
    expect(values.length).toBe([...example.matchAll(/^\/\/ /gm)].length);
    expect(values.length).toBeGreaterThan(0);
    for (const { actual, shown } of values) expect(actual).toEqual(shown);
  }, 60_000);
});
