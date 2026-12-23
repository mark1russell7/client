/**
 * The repeat gate of the storage contract (see .github/workflows/mongo-contract-repeat.yml).
 *
 * Use: `node --import tsx test/repeat-gate.ts <repeats> [timed-out|all]`, from the folder of the package, with `MONGO_TEST_URL` set.
 *
 * The files of the job of the storage tests that start together run in a loop beside the cases, so the server has the
 * load that made a case time out. With `timed-out`, the default, the gate repeats the cases that timed out in CI. With `all`,
 * it repeats each case of the two files of the contract.
 *
 * Each repeat runs to its end. The gate prints the count of the failures of each case, and it passes only with no failure.
 * A repeat that ran no case fails too, because a changed name of a case selects nothing.
 */

import { spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { casesOf, type CaseTime } from "./slowest-cases.js";
import { FAILPOINT_MARK, reportArgs } from "./storage-tests.js";

const VITEST = ["node_modules/vitest/vitest.mjs", "run"];
const CASE_FILES = ["src/storage/document-storage.test.ts", "src/storage/partition-sequence.test.ts"];

/** The start of the name of each case of the contract that timed out in a run of CI. The cause was the load, no step of a case. */
export const TIMED_OUT_CASES: readonly string[] = ["clear() deletes every item", "setBatch() and getBatch()"];

/** This function gives the pattern of `vitest -t` that selects the names. */
export function namePattern(names: readonly string[]): string {
  return names.map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
}

/** This function gives the load: each storage test file that sets no failpoint, except the two files of the case. */
export function loadFiles(folder: string): string[] {
  return readdirSync(folder)
    .filter((name) => name.endsWith(".test.ts"))
    .sort()
    // A forward slash on each platform, because CASE_FILES and vitest use it
    .map((name) => `${folder}/${name}`)
    .filter((file) => !CASE_FILES.includes(file) && !readFileSync(file, "utf8").includes(FAILPOINT_MARK));
}

/** This function gives the count of repeats from the first argument, or undefined for a bad argument. */
export function repeatsOf(argument: string | undefined): number | undefined {
  const repeats = Number(argument);
  return Number.isSafeInteger(repeats) && repeats >= 1 ? repeats : undefined;
}

/** The failures of one case over the repeats. */
export interface CaseFailures {
  readonly name: string;
  readonly runs: number;
  readonly failures: number;
  readonly slowestMs: number;
}

/** The result of all repeats. */
export interface RepeatResult {
  readonly cases: readonly CaseFailures[];
  readonly failures: number;
  /** The repeats, from 1, that ran no case. */
  readonly empty: readonly number[];
}

/** This function counts the runs and the failures of each case over the repeats. The case with the most failures comes first. */
export function countFailures(repeats: ReadonlyArray<readonly CaseTime[]>): RepeatResult {
  const byName = new Map<string, CaseFailures>();
  for (const { name, ms, failed } of repeats.flat()) {
    const known = byName.get(name) ?? { name, runs: 0, failures: 0, slowestMs: 0 };
    byName.set(name, { name, runs: known.runs + 1, failures: known.failures + (failed ? 1 : 0), slowestMs: Math.max(known.slowestMs, ms) });
  }
  const cases = [...byName.values()].sort((a, b) => b.failures - a.failures || b.slowestMs - a.slowestMs);
  return {
    cases,
    failures: cases.reduce((sum, row) => sum + row.failures, 0),
    empty: repeats.flatMap((ofRepeat, index) => (ofRepeat.length === 0 ? [index + 1] : [])),
  };
}

/** This function writes the counts as a Markdown table, for the log and the summary of the job. */
export function failureTable(cases: readonly CaseFailures[]): string {
  return ["| failures | runs | slowest ms | case |", "| ---: | ---: | ---: | --- |", ...cases.map((row) => `| ${row.failures} | ${row.runs} | ${row.slowestMs.toFixed(0)} | ${row.name.replaceAll("|", "\\|")} |`)].join("\n");
}

/** This function starts vitest with the arguments, and gives its exit code. */
function vitest(args: readonly string[]): Promise<number> {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [...VITEST, ...args], { stdio: "inherit" });
    child.on("exit", (code) => resolve(code ?? 1));
  });
}

async function main(): Promise<number> {
  const repeats = repeatsOf(process.argv[2]);
  const which = process.argv[3] ?? "timed-out";
  if (repeats === undefined || (which !== "timed-out" && which !== "all")) {
    process.stderr.write("Give the number of repeats, a whole number from 1, and then timed-out or all\n");
    return 2;
  }
  const load = loadFiles("src/storage");
  const reports = mkdtempSync(join(tmpdir(), "repeat-gate-"));
  let stopped = false;
  let loader: ChildProcess | undefined;
  // The loop of the load: one run of the load files after the other, until the gate ends
  const runLoad = (): void => {
    if (stopped) return;
    loader = spawn(process.execPath, [...VITEST, ...load], { stdio: "ignore" });
    loader.on("exit", runLoad);
  };
  runLoad();
  try {
    const read: CaseTime[][] = [];
    // The exit code finds a failure outside the cases, for example in a hook of a file
    const badExits: number[] = [];
    for (let run = 1; run <= repeats; run += 1) {
      process.stdout.write(`::group::repeat ${run} of ${repeats}\n`);
      const code = await vitest([...CASE_FILES, ...(which === "all" ? [] : ["-t", namePattern(TIMED_OUT_CASES)]), ...reportArgs(reports, String(run))]);
      process.stdout.write("::endgroup::\n");
      if (code !== 0) badExits.push(run);
      const file = `${run}.json`;
      read.push(readdirSync(reports).includes(file) ? casesOf(readFileSync(join(reports, file), "utf8")) : []);
    }
    const result = countFailures(read);
    process.stdout.write(`${failureTable(result.cases)}\n`);
    if (result.empty.length > 0) process.stderr.write(`No case ran in the repeats ${result.empty.join(", ")}\n`);
    process.stdout.write(`${result.failures} failures in ${repeats} repeats. Repeats that did not pass: ${badExits.join(", ") || "none"}\n`);
    return result.failures > 0 || result.empty.length > 0 || badExits.length > 0 ? 1 : 0;
  } finally {
    // At the end, stop the loop and the run of the load that is in progress
    stopped = true;
    loader?.kill();
    rmSync(reports, { recursive: true, force: true });
  }
}

// The gate runs only as the main module, so a test can import its functions
if (process.argv[1] !== undefined && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) process.exitCode = await main();
