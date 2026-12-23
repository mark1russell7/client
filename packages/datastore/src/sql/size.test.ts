/**
 * The size of each SQL adapter. An adapter holds only the differences of one product, and the layer in `src/sql` holds the shared
 * work. A change that grows an adapter past its budget must first look for a part of the layer.
 */

import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

/** The most lines of code of each adapter, with no comments and no empty lines. */
const BUDGETS = { sqlite: 150, postgres: 290, mysql: 170 } as const;

/** The files of a folder that belong to a different family. The size gate of the adapters in `src/adapter-size.test.ts` holds them. */
const OTHER_FAMILIES: ReadonlySet<string> = new Set(["sqlite/keys.ts"]);

/** This function counts the lines of code of the files of a folder. */
function linesOf(folder: string): number {
  const place = new URL(`../${folder}/`, import.meta.url);
  const files = readdirSync(place).filter((name) => name.endsWith(".ts") && !name.endsWith(".test.ts") && !OTHER_FAMILIES.has(`${folder}/${name}`));
  return files.map((name) => readFileSync(new URL(name, place), "utf8").replaceAll(/^\s*\/\*\*?[\s\S]*?\*\//gm, "").split("\n").filter((line) => !/^\s*(?:\/\/.*)?$/.test(line)).length).reduce((sum, count) => sum + count, 0);
}

/** True: the mutation lane changed the source, and its size has no meaning. */
const isMutated = readFileSync(new URL("program.ts", import.meta.url), "utf8").includes("stryMutAct_");

it.skipIf(isMutated).each(Object.entries(BUDGETS))("keeps the adapter of %s in %i lines of code", (folder, budget) => {
  const lines = linesOf(folder);
  expect(lines).toBeLessThanOrEqual(budget);
  // A budget far above the size is no gate. Lower it after a change that makes the adapter smaller.
  expect(lines).toBeGreaterThan(budget * 0.8);
});
