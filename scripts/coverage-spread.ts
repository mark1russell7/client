#!/usr/bin/env node
/**
 * The spread of the coverage across runs (roadmap O85).
 *
 * The coverage job of `nightly.yml` runs the coverage check several times. Each run writes the
 * measured totals with `node scripts/coverage.ts --totals <file>`. This script reads the files
 * of all runs and writes, for each package and each metric, the lowest value, the highest value
 * and the spread. It also writes the floors: the lowest value of each metric minus its spread,
 * rounded down to 0.1 (roadmap O88). For a spread of 0, the floor is the lowest value, rounded down.
 *
 *   node scripts/coverage-spread.ts <folder> [--out <output folder>]
 *
 * The script reads each file `coverage-totals.json` below `<folder>`. With `--out`, it writes the
 * floor of each package to `packages/<folder>/coverage-floor.json` below that folder.
 */

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { readCommandLine } from "./lib/command-line.ts";
import { foldersByName, METRICS, writeFloors, type Metric } from "./lib/coverage-floors.ts";
import { root } from "./lib/workspace.ts";

/** The totals of one run: for each package, the percent of each metric. */
type Totals = Record<string, Record<Metric, number> | undefined>;
const USAGE = "node scripts/coverage-spread.ts <folder> [--out <output folder>]";
const line = readCommandLine(process.argv.slice(2), { values: ["out"], positionals: 1 }, USAGE);
const [folder] = line.positionals;
const out = line.value("out");
if (!folder) {
  console.error(`Give the folder with the files coverage-totals.json: ${USAGE}`);
  process.exit(1);
}

/** This function gives the path of each file `coverage-totals.json` below the folder. */
function totalsFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return totalsFiles(path);
    return entry.name === "coverage-totals.json" ? [path] : [];
  });
}

const files = totalsFiles(folder).sort();
if (files.length === 0) {
  console.error(`${folder}: no file coverage-totals.json`);
  process.exit(1);
}
const runs = files.map((file) => JSON.parse(readFileSync(file, "utf8")) as Totals);
const names = [...new Set(runs.flatMap((run) => Object.keys(run)))].sort();

const floors: Record<string, Partial<Record<Metric, number>>> = {};
let largest = 0;
for (const name of names) {
  const missing = runs.filter((run) => !run[name]).length;
  if (missing > 0) {
    console.log(`${name}: no totals in ${missing} of ${runs.length} runs`);
    continue;
  }
  const floor: Partial<Record<Metric, number>> = {};
  floors[name] = floor;
  const parts: string[] = [];
  for (const metric of METRICS) {
    const values = runs.map((run) => run[name]![metric]);
    const low = Math.min(...values);
    const spread = Math.round((Math.max(...values) - low) * 100) / 100;
    largest = Math.max(largest, spread);
    // In hundredths, so that the subtraction gives no binary fraction below the true value
    floor[metric] = Math.floor(Math.round((low - spread) * 100) / 10) / 10;
    parts.push(spread === 0 ? `${metric} ${low}` : `${metric} ${values.join("/")} (spread ${spread})`);
  }
  console.log(`${name}: ${parts.join(", ")}`);
}
console.log(`\n${runs.length} runs, ${names.length} packages. The largest spread of a metric: ${largest} points.`);
if (out) {
  // A package that left the repository after the runs has no folder, so it gets no floor
  const folders = foldersByName(root);
  writeFloors(out, Object.fromEntries(Object.entries(floors).flatMap(([name, floor]) => (folders.has(name) ? [[folders.get(name)!, floor]] : []))));
}
