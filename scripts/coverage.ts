#!/usr/bin/env node
/**
 * The coverage ratchet (roadmap R31).
 *
 * This script runs the tests of each package with `@vitest/coverage-v8`, and compares the
 * coverage of each package with its floor in `packages/<folder>/coverage-floor.json`. A package below its floor
 * fails the run. The floors only go up: `--update` raises each floor to the current coverage, and
 * it never lowers one.
 *
 *   node scripts/coverage.ts                    examine each package
 *   node scripts/coverage.ts --update           raise the floors
 *   node scripts/coverage.ts --packages a,b     only these folders of packages/
 *   node scripts/coverage.ts --out <folder>     also write the raised floors below this folder
 *   node scripts/coverage.ts --totals <file>    also write the measured totals to this file
 *   node scripts/coverage.ts --reports <dir>    keep the reports of each package in this folder
 *   node scripts/coverage.ts --allow-missing    a package without a floor does not fail
 *   node scripts/coverage.ts --shard 2/3 --reports <dir>    measure one shard of the packages
 *   node scripts/coverage.ts --join <dir>       read the shards in the folders of <dir>, and start no test
 *
 * With `--shard`, the script writes the reports and a record of the shard, and it compares no floor. A
 * failed test fails the shard. With `--join`, the script reads each shard and then compares the floors
 * as a full run does. A shard or a package that is missing fails the run (`scripts/lib/coverage-shards.ts`).
 *
 * The run fails when no package has a floor, when it finds no package, when a package with a floor
 * writes no coverage, and when a package with a floor is not in the run.
 *
 * CI writes the raised floors with `--out` and uploads them. The floors come from the machines of
 * CI: copy the folder `packages` of the artifact of a green run over the repository to raise them.
 *
 * `COVERAGE_CONCURRENCY` sets the number of packages that run at the same time (default 2).
 *
 * The check has no tolerance: a value below its floor fails (roadmap O88). The floors obey one rule:
 * the floor is the worst of 5 runs minus the spread of the package, rounded down to 0.1. For a
 * spread of 0, the floor is the worst run, rounded down. The 5 runs are dispatch run 41371676324 of
 * `nightly.yml` (2026-11-01). `scripts/coverage-spread.ts` applies the rule to the totals of the runs.
 * A second dispatch, 41382261642 (2026-11-02), gave a lower floor for the functions of
 * `@procedures/client` (86.9). Each floor is the lower value of the two dispatches.
 * The functions of `@procedures/compiler` come from dispatch 41547341527 (2026-11-02, 5 runs),
 * after the fixed example of `src/equivalence.test.ts` (roadmap O89). Each run gave 96.36, so the
 * spread is 0 and the floor is 96.3. Before the example, 2 of 173 runs did not call one function.
 */

import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { readCommandLine } from "./lib/command-line.ts";
import { countTestFiles, joinReports, planShards, readShard, readShards, shardProblems, unevenShards, weightOf, writeShard, type ShardNumber, type ShardPackage } from "./lib/coverage-shards.ts";
import { FLOOR_FILE, floorName, METRICS, raisedFloor, readFloors, writeFloors, type Metric, type Totals } from "./lib/coverage-floors.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

/** A package whose test script runs vitest. */
interface TestedPackage {
  /** The folder name in `packages/` */
  readonly folder: string;
  readonly name: string;
  /** The absolute path of the folder */
  readonly dir: string;
  /** The arguments of the test script after `vitest run` */
  readonly args: readonly string[];
}

/** The result of the coverage run of one package: an error, a skip or the totals. */
type Result = { readonly pkg: TestedPackage; readonly seconds: number } & (
  | { readonly error: string; readonly log: string }
  | { readonly skipped: string }
  | { readonly totals: Totals }
);

const line = readCommandLine(
  process.argv.slice(2),
  { values: ["out", "totals", "reports", "packages", "shard", "join"], switches: ["update", "allow-missing"] },
  "node scripts/coverage.ts [--update] [--allow-missing] [--packages <folder>,<folder>] [--out <file>] [--totals <file>] [--reports <folder>] [--shard <number>/<count> | --join <folder>]",
);
const update = line.on("update");
const allowMissing = line.on("allow-missing");
const out = line.value("out");
// The measured totals of each package, not rounded: the coverage job of the nightly compares them
// across runs (roadmap O85)
const totalsOut = line.value("totals");
// The reports of each package, kept for the function report of the code atlas: a folder for each
// package with coverage-summary.json and coverage-final.json. Without the option, a temporary folder
// holds them, and the script removes it.
const reportsOut = line.value("reports");
const packagesArg = line.value("packages");
const shardArg = line.value("shard");
// The folder with one folder for each shard: the reports and the record of the shard
const joinFrom = line.value("join");
const only = packagesArg ? new Set(packagesArg.split(",")) : undefined;
const concurrency = Math.max(1, Number(process.env.COVERAGE_CONCURRENCY ?? 2));

/**
 * The arguments of the test script of a package after `vitest run`, for example
 * an exclude of the integration tests. The coverage run uses them too: before, it ran the
 * integration tests that `pnpm test` leaves out.
 */
function testArguments(script: string): string[] {
  const match = /vitest\s+run\s*(.*)$/.exec(script);
  if (!match) return [];
  const words: string[] = [];
  const pattern = /'([^']*)'|"([^"]*)"|(\S+)/g;
  for (let found = pattern.exec(match[1]); found; found = pattern.exec(match[1])) words.push(found[1] ?? found[2] ?? found[3]);
  return words;
}

/** The packages whose test script runs vitest. */
function packagesWithTests(): TestedPackage[] {
  const dir = join(ROOT, "packages");
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && (!only || only.has(entry.name)))
    .map((entry): TestedPackage | undefined => {
      const file = join(dir, entry.name, "package.json");
      if (!existsSync(file)) return undefined;
      const manifest = JSON.parse(readFileSync(file, "utf8")) as { readonly name: string; readonly scripts?: Readonly<Record<string, string>> };
      const test = manifest.scripts?.test ?? "";
      return test.includes("vitest") ? { folder: entry.name, name: manifest.name, dir: join(dir, entry.name), args: testArguments(test) } : undefined;
    })
    .filter((pkg): pkg is TestedPackage => Boolean(pkg))
    .sort((a, b) => a.folder.localeCompare(b.folder));
}

/** This function gives the totals of the summary in the folder of the reports of a package, or undefined with no summary. */
function readTotals(out: string): Totals | undefined {
  const summary = join(out, "coverage-summary.json");
  if (!existsSync(summary)) return undefined;
  const total = (JSON.parse(readFileSync(summary, "utf8")) as { readonly total: Readonly<Record<Metric, { readonly pct: number }>> }).total;
  return Object.fromEntries(METRICS.map((metric) => [metric, total[metric].pct])) as Totals;
}

/** This function runs the tests of one package with coverage, and gives its totals. */
function measure(pkg: TestedPackage, reports: string): Promise<Result> {
  const out = join(reports, pkg.folder);
  const start = performance.now();
  return new Promise((resolve) => {
    const child = spawn(
      process.execPath,
      [
        // The vitest of the package: the root does not depend on it
        join(pkg.dir, "node_modules", "vitest", "vitest.mjs"),
        "run",
        "--coverage.enabled",
        "--coverage.provider=v8",
        "--coverage.reporter=json-summary",
        // coverage-final.json: the coverage of each function, for the code atlas
        "--coverage.reporter=json",
        `--coverage.reportsDirectory=${out}`,
        "--coverage.include=src/**",
        "--maxWorkers=2",
        // A package without tests (a bundle, the documentation) has no coverage and no floor
        "--passWithNoTests",
        ...pkg.args.filter((arg) => arg !== "--passWithNoTests"),
      ],
      { cwd: pkg.dir, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FORCE_COLOR: "0" } },
    );
    let log = "";
    child.stdout.on("data", (chunk: Buffer) => (log += chunk));
    child.stderr.on("data", (chunk: Buffer) => (log += chunk));
    child.on("close", (code) => {
      const seconds = Math.round(performance.now() - start) / 1000;
      if (code !== 0) {
        resolve({ pkg, seconds, error: `the tests failed (exit ${code})`, log: log.split("\n").slice(-30).join("\n") });
        return;
      }
      // A package with a floor and no summary is a problem (see below), not a pass
      const totals = readTotals(out);
      resolve(totals ? { pkg, seconds, totals } : { pkg, seconds, skipped: "no tests" });
    });
  });
}

async function runAll(packages: readonly TestedPackage[], reports: string): Promise<Result[]> {
  const results: Result[] = [];
  let next = 0;
  async function worker() {
    while (next < packages.length) {
      const pkg = packages[next++];
      const result = await measure(pkg, reports);
      results.push(result);
      const text = "error" in result ? result.error : "skipped" in result ? result.skipped : METRICS.map((metric) => `${metric} ${result.totals[metric]}`).join(", ");
      console.log(`${pkg.folder}: ${text}`);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, packages.length) }, worker));
  return results.sort((a, b) => a.pkg.folder.localeCompare(b.pkg.folder));
}

/** This function measures one shard of the packages, writes its record and gives the exit code. */
async function runShard({ shard, shards }: ShardNumber, packages: readonly TestedPackage[], reports: string): Promise<number> {
  const weights = new Map(packages.map((pkg) => [pkg.folder, weightOf(pkg.folder, countTestFiles(pkg.dir))]));
  const byFolder = new Map(packages.map((pkg) => [pkg.folder, pkg]));
  // The heaviest package of the shard starts first, so the last packages are short
  const chosen = planShards(weights, shards)[shard - 1].flatMap((folder) => byFolder.get(folder) ?? []);
  const start = performance.now();
  const results = await runAll(chosen, reports);
  const seconds = Math.round(performance.now() - start) / 1000;
  const state = (result: Result): ShardPackage =>
    "error" in result
      ? { seconds: result.seconds, state: "failed", error: `${result.error}\n${result.log}` }
      : { seconds: result.seconds, state: "skipped" in result ? "skipped" : "measured" };
  writeShard(reports, { schema: "coverage-shard/1", shard, shards, seconds, packages: Object.fromEntries(results.map((result) => [result.pkg.folder, state(result)])) });
  console.log(`\nShard ${shard} of ${shards}: ${chosen.length} packages in ${Math.round(seconds)} s. The job that joins the shards compares the floors.`);
  const failed = results.filter((result) => "error" in result);
  for (const result of failed) console.error(`${result.pkg.folder}: ${result.error}\n${result.log}`);
  return failed.length > 0 ? 1 : 0;
}

/** This function reads the results of the shards, with each problem that makes them less than one full run. */
function joinShards(from: string, packages: readonly TestedPackage[]): { readonly results: Result[]; readonly problems: string[] } {
  const shards = readShards(from);
  const records = shards.map((shard) => shard.record);
  for (const record of records) console.log(`Shard ${record.shard} of ${record.shards}: ${Object.keys(record.packages).length} packages in ${Math.round(record.seconds)} s`);
  const uneven = unevenShards(records);
  if (uneven) console.log(`::warning title=Coverage shards::${uneven}`);
  const problems = shardProblems(records, packages.map((pkg) => pkg.folder));
  const results: Result[] = [];
  for (const pkg of packages) {
    const shard = shards.find(({ record }) => record.packages[pkg.folder] !== undefined);
    if (!shard) continue;
    const { seconds, state, error } = shard.record.packages[pkg.folder];
    const totals = state === "measured" ? readTotals(join(shard.dir, pkg.folder)) : undefined;
    if (state === "failed") results.push({ pkg, seconds, error: error ?? "the tests failed", log: "" });
    else if (state === "skipped") results.push({ pkg, seconds, skipped: "no tests" });
    else if (totals) results.push({ pkg, seconds, totals });
    else problems.push(`${pkg.folder}: the shard measured the package, but its coverage-summary.json is missing.`);
  }
  if (reportsOut) joinReports(shards, reportsOut);
  return { results, problems };
}

/** This function writes the message to the standard error and stops the run with exit code 1. */
function stop(message: string): never {
  console.error(message);
  process.exit(1);
}

const shard = shardArg === undefined ? undefined : readShard(shardArg);
if (shardArg !== undefined && shard === undefined) stop(`--shard takes <number>/<count>, for example 2/3. It got '${shardArg}'.`);
if (shard && (joinFrom !== undefined || reportsOut === undefined || update || out || totalsOut)) {
  stop("--shard needs --reports <folder>, and it takes no --join, --update, --out or --totals: only a full run compares or writes floors.");
}

// Only --update can write the first floor. Without floors, the check examines nothing.
const baseline = readFloors(ROOT);
if (!update && Object.keys(baseline).length === 0) {
  stop(`No folder of packages/ has a ${FLOOR_FILE}: the check needs the floor of each package. Start node scripts/coverage.ts --update to write them.`);
}
const packages = packagesWithTests();
if (packages.length === 0) {
  stop(`No package to examine: the check expected the folders of packages/ whose test script runs vitest${only ? ` (with --packages ${[...only].join(",")})` : ""}.`);
}
if (shard && reportsOut !== undefined) process.exit(await runShard(shard, packages, reportsOut));

const problems: string[] = [];
let results: Result[] = [];
if (joinFrom === undefined) {
  const reports = reportsOut ?? mkdtempSync(join(tmpdir(), "coverage-"));
  try {
    results = await runAll(packages, reports);
  } finally {
    if (reportsOut === undefined) rmSync(reports, { recursive: true, force: true });
  }
} else {
  const joined = joinShards(joinFrom, packages);
  results = joined.results;
  problems.push(...joined.problems);
}

if (totalsOut) {
  const totals = Object.fromEntries(results.flatMap((result) => ("totals" in result ? [[result.pkg.name, result.totals]] : [])));
  writeFileSync(totalsOut, JSON.stringify(totals, null, 2) + "\n");
}

for (const result of results) {
  if ("error" in result) {
    problems.push(`${result.pkg.folder}: ${result.error}\n${result.log}`);
    continue;
  }
  const floor = baseline[result.pkg.folder];
  if ("skipped" in result) {
    // A floor shows that the package had coverage. Now its tests write no coverage.
    if (floor) problems.push(`${result.pkg.folder}: ${result.skipped}, but ${floorName(result.pkg.folder)} has a floor. Find the lost tests, or remove the floor.`);
    continue;
  }
  if (!floor) {
    if (!update && !allowMissing) {
      problems.push(
        `${result.pkg.folder}: no ${floorName(result.pkg.folder)}. Add the floor of ${result.pkg.name} in this change: ` +
          `start node scripts/coverage.ts --update --packages ${result.pkg.folder}, or copy it from the artifact coverage-floors of CI.`,
      );
    }
    continue;
  }
  for (const metric of METRICS) {
    if (result.totals[metric] < floor[metric]) {
      problems.push(`${result.pkg.folder}: ${metric} ${result.totals[metric]} is below the floor ${floor[metric]}`);
    }
  }
}

// A floor of a package with no tests in the run examines nothing. A run of only some packages does not check it.
if (!only) {
  const folders = new Set(packages.map((pkg) => pkg.folder));
  for (const folder of Object.keys(baseline).filter((key) => !folders.has(key))) {
    problems.push(`${floorName(folder)}: the package is not in the run, because its test script does not start vitest. Remove the floor, or repair the test script.`);
  }
}

if (update || out) {
  const next: Record<string, Totals> = { ...baseline };
  for (const result of results) {
    if ("totals" in result) next[result.pkg.folder] = raisedFloor(baseline[result.pkg.folder], result.totals);
  }
  if (update) writeFloors(ROOT, next);
  if (out) writeFloors(out, next);
  console.log(`${update ? FLOOR_FILE : out}: ${Object.keys(next).length} packages`);
}

if (problems.length > 0) {
  console.error(`\n${problems.length} problem(s):\n${problems.join("\n")}`);
  process.exit(1);
}
console.log(`\nThe coverage of ${results.length} packages is at or above the floors.`);
