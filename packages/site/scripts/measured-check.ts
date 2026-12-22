#!/usr/bin/env node
/**
 * This script is the strict read of the measured record. It fails when a README has a measured key that no record of
 * the folder has.
 *
 *   node packages/site/scripts/measured-check.ts <folder of the records> <folder of the packages>
 *
 * The site build shows the text for GitHub and npm for a block with no number, so a new benchmark does not stop the
 * site. The job `measured-record` of the Pages workflow starts this script and keeps that block red.
 */

import { existsSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { keysOfMarkdown } from "./measured-blocks.ts";
import { readRecord } from "./measured-record.ts";

/** This function gives the measured keys of each README of a folder of packages, by the name of the package folder. */
export function keysOfPackages(packages: string): Map<string, string[]> {
  const keys = new Map<string, string[]>();
  for (const name of readdirSync(packages).sort()) {
    const readme = join(packages, name, "README.md");
    const own = existsSync(readme) ? keysOfMarkdown(readFileSync(readme, "utf8")) : [];
    if (own.length > 0) keys.set(name, own);
  }
  return keys;
}

/** This function gives one line for each key of a README that no record has. */
export function missingKeys(records: string, packages: string): string[] {
  const known = new Set(
    readdirSync(records)
      .filter((name) => name.endsWith(".json"))
      .flatMap((name) => Object.keys(readRecord(join(records, name)).numbers)),
  );
  return [...keysOfPackages(packages)].flatMap(([name, keys]) => keys.filter((key) => !known.has(key)).map((key) => `packages/${name}/README.md: no record has the number ${key}`));
}

if (process.argv[1] !== undefined && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const [records, packages] = process.argv.slice(2);
  if (records === undefined || packages === undefined) {
    console.error("Usage: node measured-check.ts <folder of the records> <folder of the packages>");
    process.exitCode = 2;
  } else {
    const missing = missingKeys(records, packages);
    for (const line of missing) console.error(`::error::${line}`);
    if (missing.length > 0) process.exitCode = 1;
    else console.log("measured-check: the records have each number of the pages");
  }
}
