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
 *   With `--write`, it also writes each higher gate in `mutation.json` and removes its lane from `noGate` of `mutation-gaps.json`.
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
 * It gives undefined for a run that did not reach its end: a mutant that did not run has no time, and a time of 0 is wrong.
 */
export function clockPlan(plan: Plan, partial: string): Plan | undefined {
  const spent = new Map<string, number>();
  let before: number | undefined;
  const texts = partial.split("\n").filter((text) => text !== "");
  // A run that stopped can have a cut last line, so the last line is examined before each line is parsed
  if (!/"event":"done"/.test(texts.at(-1) ?? "")) return undefined;
  for (const text of texts) {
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

/**
 * The end of a score line that holds a full score: the gate passes, the score is under the gate, or only a list of test files
 * is wrong. Each other failure is a lost report, a stopped run or a lost part, and then the score has no meaning.
 */
const FULL_SCORE = /: pass$|: FAIL: (?:the score |the test files of |the report does not read )/;

/** This function reads the score of each package from the log of a gate job. A score that does not count each mutant is not there. */
export function scoresOf(log: string): ReadonlyMap<string, number> {
  const scores = new Map<string, number>();
  for (const [, name = "", score = "", rest = ""] of log.matchAll(/(?:^|\s)([\w.-]+): (\d+\.\d+) % \((.*)/g)) {
    if (!name.includes(".") && !rest.includes(" of 0,") && FULL_SCORE.test(rest.trimEnd())) scores.set(name, Number(score));
  }
  return scores;
}

interface LaneFile {
  readonly packages: Readonly<Record<string, { readonly dir: string; readonly gate?: number }>>;
}
interface GapsFile {
  readonly noGate: { readonly lanes: readonly string[] };
}

/** This function gives the lane file and the gaps file with each higher floor as a gate. A gate does not go down. */
export function withFloors<L extends LaneFile, G extends GapsFile>(lane: L, gaps: G, runs: readonly ReadonlyMap<string, number>[]): { lane: L; gaps: G } {
  const packages = Object.fromEntries(
    Object.entries(lane.packages).map(([name, one]) => {
      const floor = floorOf(runs.flatMap((run) => run.get(name) ?? []));
      return [name, floor === undefined || floor <= (one.gate ?? 0) ? one : { ...one, gate: floor }];
    }),
  );
  const lanes = gaps.noGate.lanes.filter((name) => packages[name]?.gate === undefined);
  return { lane: { ...lane, packages }, gaps: { ...gaps, noGate: { ...gaps.noGate, lanes } } };
}

const USAGE = `node scripts/mutation-nights.ts clock --reports <folder> --out <folder>
node scripts/mutation-nights.ts floors [--write] <log of the gate job, the newest first>...`;

function main(): void {
  const line = readCommandLine(process.argv.slice(2), { values: ["reports", "out"], switches: ["write"], positionals: Number.POSITIVE_INFINITY }, USAGE);
  const [command, ...logs] = line.positionals;
  const reports = line.value("reports");
  const out = line.value("out");
  if (command === "clock" && reports !== undefined && out !== undefined) {
    for (const folder of readdirSync(reports)) {
      const plan = join(reports, folder, "plan.json");
      if (!existsSync(plan)) continue;
      const partial = join(reports, folder, "partial.jsonl");
      const clock = existsSync(partial) ? clockPlan(JSON.parse(readFileSync(plan, "utf8")) as Plan, readFileSync(partial, "utf8")) : undefined;
      if (clock === undefined) {
        console.error(`${folder}: the run did not reach its end, so it gives no time`);
        continue;
      }
      mkdirSync(join(out, folder), { recursive: true });
      writeFileSync(join(out, folder, "plan.json"), JSON.stringify(clock));
    }
    return;
  }
  if (command === "floors" && logs.length > 0) {
    const runs = logs.map((file) => scoresOf(readFileSync(file, "utf8")));
    const lane = JSON.parse(readFileSync("mutation.json", "utf8")) as LaneFile;
    for (const [name, { gate }] of Object.entries(lane.packages)) {
      const scores = runs.flatMap((run) => run.get(name) ?? []);
      console.log([name, `gate ${gate ?? "none"}`, `floor ${floorOf(scores) ?? "none"}`, scores.join(" ")].join("\t"));
    }
    if (line.on("write")) {
      const next = withFloors(lane, JSON.parse(readFileSync("mutation-gaps.json", "utf8")) as GapsFile, runs);
      writeFileSync("mutation.json", `${JSON.stringify(next.lane, null, 2)}\n`);
      writeFileSync("mutation-gaps.json", `${JSON.stringify(next.gaps, null, 2)}\n`);
    }
    return;
  }
  console.error(USAGE);
  process.exitCode = 2;
}

if (import.meta.main) main();
