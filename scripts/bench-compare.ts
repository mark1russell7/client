#!/usr/bin/env node
/**
 * This script compares the results of the benchmarks with earlier results (roadmap R32).
 *
 *   node scripts/bench-compare.ts <earlier folder> <current folder> [--factor 2]
 *
 * Each folder holds one JSON file for each benchmark, as `bench(name, { writeResult })` of
 * vitest writes it. A benchmark whose mean time is more than `factor` times the earlier mean
 * fails the run. The machines of CI are not equal, thus the default factor is 2. A benchmark
 * without an earlier result only shows its time.
 *
 * With `--report-only`, a slower benchmark gives a warning, and the run passes. An empty current
 * folder still fails the run.
 *
 * No workflow uses this script since O82: two runs on different runners give no verdict, so the
 * nightly compares nothing. The paired A/B of O83 (`scripts/bench-paired.ts`) does not use it
 * either: it times the base and the head in one job, on one runner. The script stays for a
 * comparison of two result folders of one runner. The field `context` of a result file
 * (`scripts/bench-context.ts`) does not change the comparison.
 */

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { readCommandLine } from "./lib/command-line.ts";

const USAGE = "node scripts/bench-compare.ts <earlier folder> <current folder> [--factor 2] [--report-only]";
const line = readCommandLine(process.argv.slice(2), { values: ["factor"], switches: ["report-only"], positionals: 2 }, USAGE);
const [earlierDir, currentDir] = line.positionals;
const factor = Number(line.value("factor") ?? "2");
const reportOnly = line.on("report-only");
// A factor that is not a number passes each benchmark, because no ratio is above NaN
if (!earlierDir || !currentDir || !(factor > 0)) {
  console.error(`Usage: ${USAGE}`);
  process.exit(2);
}

/** The mean time of one call of a benchmark, in milliseconds. */
function meanOf(file: string): number {
  const result = JSON.parse(readFileSync(file, "utf8")) as { latency?: { mean?: number }; mean: number };
  return result.latency?.mean ?? result.mean;
}

// Without current results, the comparison examines nothing: the benchmarks did not write them
const currentFiles = existsSync(currentDir) ? readdirSync(currentDir).filter((name) => name.endsWith(".json")).sort() : [];
if (currentFiles.length === 0) {
  console.error(`${currentDir}: ${existsSync(currentDir) ? "the folder has no .json file" : "the folder does not exist"}. The comparison expected one JSON file for each benchmark (bench(name, { writeResult }) of vitest).`);
  process.exit(1);
}

const rows: string[] = [];
const slower: string[] = [];
for (const file of currentFiles) {
  const name = file.replace(/\.json$/, "");
  const current = meanOf(join(currentDir, file));
  const earlierFile = join(earlierDir, file);
  if (!existsSync(earlierFile)) {
    rows.push(`${name}: ${current.toFixed(4)} ms (no earlier result)`);
    continue;
  }
  const earlier = meanOf(earlierFile);
  const ratio = current / earlier;
  rows.push(`${name}: ${current.toFixed(4)} ms, earlier ${earlier.toFixed(4)} ms, x${ratio.toFixed(2)}`);
  if (ratio > factor) slower.push(`${name} is ${ratio.toFixed(2)} times slower (limit ${factor})`);
}

console.log(rows.join("\n"));
if (slower.length > 0 && reportOnly) {
  // A warning of GitHub Actions for each slower benchmark: the run passes
  for (const line of slower) console.log(`::warning title=Slower benchmark::${line}`);
  console.log("\nThe comparison only reports (--report-only): it gives no verdict.");
  process.exit(0);
}
if (slower.length > 0) {
  console.error(`\n${slower.join("\n")}`);
  process.exit(1);
}
console.log(`\nNo benchmark is more than ${factor} times slower.`);
