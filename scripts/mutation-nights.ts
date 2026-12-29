/**
 * Two readings of the nightly runs of the mutation lane (`mutation.json`). Both read files of CI, and never a time or a
 * score of a developer computer.
 *
 * - `clock` gives the time of the clock of each source line. The tool plans the time of a mutant as the time of all its
 *   tests, and the clock is 1.3 to 28 times shorter: a mutant stops at its first failed test. The reporter of a run writes
 *   the time at which each mutant ended (`partial.jsonl`). This command writes those times in the form of a plan. Then
 *   `rigor-mutation costs` cuts the parts by the clock.
 * - `floors` gives the gate of each package from the logs of the job "Mutation lane / gate". The rule is the rule of
 *   `packages/client/stryker.config.ts`: the worst score of the last five runs minus their spread, rounded down to 0.1.
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { readCommandLine } from "./lib/command-line.ts";

/** One line of the plan of a file: the line, its runs, its static runs and its time in milliseconds. */
type PlanLine = [line: number, runs: number, staticRuns: number, ms: number];

/** The part of `plan.json` that the cost maps read. */
export interface Plan {
  readonly files: Readonly<Record<string, { readonly mutants: number; readonly runs: number; readonly static: number; readonly netMs: number; readonly limitMs: number; readonly lines: readonly PlanLine[] }>>;
  readonly tests: readonly unknown[];
  readonly dryRun?: { readonly tests: number; readonly netMs: number };
}

/** An event of `partial.jsonl`. */
interface PartialEvent {
  readonly event: string;
  readonly at: number;
  readonly file?: string;
  readonly line?: number;
}

/**
 * This function gives a plan whose times are times of the clock. The time of a mutant is the time from the end of the mutant
 * before it to its own end. Thus the times of all the mutants add up to the time of the run, with any count of test processes.
 */
export function clockPlan(plan: Plan, partial: string): Plan {
  const spent = new Map<string, number>();
  let before: number | undefined;
  for (const text of partial.split("\n")) {
    if (text === "") continue;
    const { event, at, file, line } = JSON.parse(text) as PartialEvent;
    if (event === "mutant" && before !== undefined) spent.set(`${file}:${line}`, (spent.get(`${file}:${line}`) ?? 0) + at - before);
    if (event === "plan" || event === "mutant") before = at;
  }
  const files = Object.entries(plan.files).map(([file, one]) => {
    const lines = one.lines.map(([line, runs, staticRuns]): PlanLine => [line, runs, staticRuns, spent.get(`${file}:${line}`) ?? 0]);
    return [file, { ...one, netMs: lines.reduce((sum, [, , , ms]) => sum + ms, 0), lines }] as const;
  });
  return { ...plan, files: Object.fromEntries(files) };
}

/** The count of runs that the rule of the floors reads. */
export const FLOOR_RUNS = 5;

/** This function gives the floor of the scores of some runs, from the newest to the oldest: the worst of the last five minus their spread. */
export function floorOf(scores: readonly number[]): number | undefined {
  const last = scores.slice(0, FLOOR_RUNS);
  // With one run, the spread is not known
  if (last.length < 2) return undefined;
  const worst = Math.min(...last);
  // The scores have two decimals. A whole number of hundredths has no error of a binary fraction.
  return Math.floor((Math.round(worst * 100) - Math.round((Math.max(...last) - worst) * 100)) / 10) / 10;
}

/** This function reads the score of each package from the log of a gate job. A package that did not read all its parts gives a score with no meaning. */
export function scoresOf(log: string): ReadonlyMap<string, number> {
  const scores = new Map<string, number>();
  for (const [, name = "", score = "", rest = ""] of log.matchAll(/(?:^|\s)([\w.-]+): (\d+\.\d+) % \((.*)/g)) {
    if (!name.includes(".") && !/no meaning|partial:/.test(rest)) scores.set(name, Number(score));
  }
  return scores;
}

const USAGE = `node scripts/mutation-nights.ts clock --reports <folder> --out <folder>
node scripts/mutation-nights.ts floors <log of the gate job, the newest first>...`;

function main(): void {
  const line = readCommandLine(process.argv.slice(2), { values: ["reports", "out"], positionals: Number.POSITIVE_INFINITY }, USAGE);
  const [command, ...logs] = line.positionals;
  const reports = line.value("reports");
  const out = line.value("out");
  if (command === "clock" && reports !== undefined && out !== undefined) {
    for (const folder of readdirSync(reports)) {
      const plan = join(reports, folder, "plan.json");
      if (!existsSync(plan)) continue;
      mkdirSync(join(out, folder), { recursive: true });
      const partial = readFileSync(join(reports, folder, "partial.jsonl"), "utf8");
      writeFileSync(join(out, folder, "plan.json"), JSON.stringify(clockPlan(JSON.parse(readFileSync(plan, "utf8")) as Plan, partial)));
    }
    return;
  }
  if (command === "floors" && logs.length > 0) {
    const runs = logs.map((file) => scoresOf(readFileSync(file, "utf8")));
    const lane = JSON.parse(readFileSync("mutation.json", "utf8")) as { readonly packages: Readonly<Record<string, { readonly gate?: number }>> };
    for (const [name, { gate }] of Object.entries(lane.packages)) {
      const scores = runs.flatMap((run) => run.get(name) ?? []);
      console.log([name, `gate ${gate ?? "none"}`, `floor ${floorOf(scores) ?? "none"}`, scores.join(" ")].join("\t"));
    }
    return;
  }
  console.error(USAGE);
  process.exitCode = 2;
}

if (import.meta.main) main();
