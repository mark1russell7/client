/**
 * The size of each SQL adapter. An adapter holds only the differences of one product, and the layer in `src/sql` holds the shared
 * work. A change that grows an adapter past its budget must first look for a part of the layer.
 */

import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

/**
 * The most lines of code of each adapter, with no comments and no empty lines. SQLite has an open for reads only and a read of the
 * catalog of a file, and the other products do not.
 */
const BUDGETS = { sqlite: 180, postgres: 290, mysql: 170, duckdb: 200 } as const;

/**
 * The files of the layer that hold one product, with the most lines of code of each one. A product has a reader of its features
 * and a session for the texts of a person.
 */
const PRODUCT_FILES = { "features/sqlite.ts": 20, "features/postgres.ts": 55, "features/mysql.ts": 78, "native/sqlite.ts": 55, "native/postgres.ts": 18, "native/mysql.ts": 27, "native/duckdb.ts": 15 } as const;

/** The files of a folder that belong to a different family. The size gate of the adapters in `src/adapter-size.test.ts` holds them. */
const OTHER_FAMILIES: ReadonlySet<string> = new Set(["sqlite/keys.ts"]);

/** This function counts the lines of code of a file. */
const linesOfFile = (place: URL): number => readFileSync(place, "utf8").replaceAll(/^\s*\/\*\*?[\s\S]*?\*\//gm, "").split("\n").filter((line) => !/^\s*(?:\/\/.*)?$/.test(line)).length;

/** This function counts the lines of code of the files of a folder. */
function linesOf(folder: string): number {
  const place = new URL(`../${folder}/`, import.meta.url);
  const files = readdirSync(place).filter((name) => name.endsWith(".ts") && !name.endsWith(".test.ts") && !OTHER_FAMILIES.has(`${folder}/${name}`));
  return files.map((name) => linesOfFile(new URL(name, place))).reduce((sum, count) => sum + count, 0);
}

/** True: the mutation lane changed the source, and its size has no meaning. */
const isMutated = readFileSync(new URL("program.ts", import.meta.url), "utf8").includes("stryMutAct_");

it.skipIf(isMutated).each(Object.entries(BUDGETS))("keeps the adapter of %s in %i lines of code", (folder, budget) => {
  const lines = linesOf(folder);
  expect(lines).toBeLessThanOrEqual(budget);
  // A budget far above the size is no gate. Lower it after a change that makes the adapter smaller.
  expect(lines).toBeGreaterThan(budget * 0.8);
});

it.skipIf(isMutated).each(Object.entries(PRODUCT_FILES))("keeps the file %s of the layer in %i lines of code", (file, budget) => {
  const lines = linesOfFile(new URL(file, import.meta.url));
  expect(lines).toBeLessThanOrEqual(budget);
  expect(lines).toBeGreaterThan(budget * 0.8);
});

it("has each file of the layer that holds one product", () => {
  const products = ["features", "native"].flatMap((folder) => readdirSync(new URL(folder, import.meta.url)).map((name) => `${folder}/${name}`)).filter((name) => /\/(?:sqlite|postgres|mysql|duckdb)\.ts$/.test(name));
  expect(products.sort()).toEqual(Object.keys(PRODUCT_FILES).sort());
});
