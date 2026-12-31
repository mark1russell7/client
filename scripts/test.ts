#!/usr/bin/env node
/**
 * The script `test` of the root `package.json`: the tests of each package, with one budget of workers.
 *
 * pnpm runs the tests of 4 packages at a time. Without a limit, each vitest starts a pool for all the
 * cores, so a computer with 4 cores has 12 or more workers. Then a test that takes one second alone
 * passes its time limit of 5 seconds, and a correct commit goes red. This script divides the cores
 * between the packages: the workers of all the packages together are at most the cores.
 *
 * The tests of a package do not use the tests of another package. Thus the packages run in the order
 * of the workspace (`--no-sort`), and no core waits for a dependency.
 *
 * The first line of the output names the cores and the processor. The time of the step compares only
 * between runs on the same processor.
 *
 *   pnpm test                    the tests of each package
 *   pnpm test <arguments>        vitest gets the arguments
 *   VITEST_MAX_WORKERS=2         the workers of each package, for a computer with much memory
 */

import { spawnSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";
import { runnerContext } from "./bench-context.ts";
import { root } from "./lib/workspace.ts";
import { commandLine } from "./release-train-update.ts";

/** The most packages that run at the same time. It is the default of pnpm. */
const MOST_PACKAGES = 4;

/** The parts of the budget. */
export interface TestBudget {
  /** The number of packages that run at the same time. */
  readonly packages: number;
  /** The number of vitest workers of each package. */
  readonly workers: number;
}

/** This function divides the cores between the packages. The product of the two parts is at most the count of cores. */
export function testBudget(cores: number): TestBudget {
  const whole = Math.max(1, Math.floor(cores));
  const packages = Math.min(MOST_PACKAGES, whole);
  return { packages, workers: Math.floor(whole / packages) };
}

/** This function gives the arguments of pnpm for a budget. The arguments `more` go to the test script of each package. */
export function testArguments(budget: TestBudget, more: readonly string[]): string[] {
  return ["--recursive", `--workspace-concurrency=${budget.packages}`, "--no-sort", "run", "test", ...more];
}

/** This function gives the first line of the output: the budget, the cores and the processor. */
export function budgetLine(budget: TestBudget, workers: string, cores: number, processor: string): string {
  return `test: ${budget.packages} packages at a time, ${workers} workers for each package, ${cores} cores of ${processor}`;
}

function main(): number {
  const cores = availableParallelism();
  const budget = testBudget(cores);
  const workers = process.env["VITEST_MAX_WORKERS"] ?? String(budget.workers);
  console.log(budgetLine(budget, workers, cores, runnerContext().cpu));
  const step = { label: "the tests", command: "pnpm", args: testArguments(budget, process.argv.slice(2)) } as const;
  const line = commandLine(step, process.execPath, process.env["npm_execpath"], process.platform);
  const result = spawnSync(line.file, line.args, { cwd: root, stdio: "inherit", shell: line.shell, env: { ...process.env, VITEST_MAX_WORKERS: workers } });
  if (result.error !== undefined) console.error(String(result.error));
  return result.status ?? 1;
}

if (process.argv[1] !== undefined && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  process.exitCode = main();
}
