/**
 * The report of the spread of the write cases: `<folder>...`, one folder for each stored run of the speed gate of the store.
 * The head and the base of each run have one write path, so each difference is noise. For each case and each measure, the script prints
 * the spread, its shares, and the slowdown that the gate holds at limits from the formula of `gate-limit.json`.
 *
 * A run on a pull request has 12 rounds of a report-only case in each job. So the read `joined` puts two runs one after the other, which gives the
 * 24 rounds of the last look. The read `steps` cuts the children, and shows how the spread falls with the count of the blocks.
 * With `--json`, the script prints one JSON line in place of the table.
 */

import { readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { parseArgs } from "node:util";
import { caseLevel, caseLimits, heldSlowdown, WRITE_CASES } from "./gate-verdict.js";
import { jobsOf, MEASURES, readChildren, spreadOf, type ChildLine, type ChildRead, type Measure } from "./gate-spread.js";

const { values, positionals } = parseArgs({ options: { json: { type: "boolean" } }, allowPositionals: true });
if (positionals.length < 2) throw new RangeError("this script needs one folder for each run, and two runs or more");

interface JobText {
  readonly run: string;
  readonly job: string;
  readonly cpu: string;
  readonly lines: readonly ChildLine[];
}

/** This function finds the job files of a run in its folder and in the subfolders of it. */
function jobTexts(folder: string): JobText[] {
  const names = readdirSync(folder, { recursive: true, encoding: "utf8" });
  return names
    .filter((name) => /^job-\d+(-more)?\.json$/.test(basename(name)))
    .map((name) => {
      const { job, env } = JSON.parse(readFileSync(join(folder, name), "utf8")) as { job: string; env?: { cpu: string } };
      const counts = names.find((other) => other === `${name}.write.jsonl`);
      const text = counts === undefined ? "" : readFileSync(join(folder, counts), "utf8").trim();
      return { run: basename(folder), job, cpu: env?.cpu ?? "unknown", lines: text === "" ? [] : text.split("\n").map((line) => JSON.parse(line) as ChildLine) };
    });
}

const runs = positionals.map(jobTexts);
const childrenOf = (texts: readonly JobText[], name: string, measure: Measure, steps?: number): ChildRead[] =>
  texts.flatMap((text) => readChildren(text.run, text.job, text.cpu, text.lines, measure, steps)).filter((child) => child.case === name);

/** This function gives the limit of the formula, the slowdown held at it in the worst run, and the same with the limit of the other runs. */
function heldOf(groups: readonly (readonly ChildRead[])[], name: string): { limit: number; held: number; leftOut: number } {
  const jobs = groups.filter((group) => group.length > 0).map(jobsOf);
  // The level has all six cases of the gate, as when no case is report only
  const least = jobs.map((records) => caseLimits(records)[name]!);
  const formula = (limits: readonly number[]): number => 2 * Math.max(...limits) - Math.min(...limits);
  const limit = formula(least);
  return {
    limit,
    held: Math.max(...jobs.map((records) => heldSlowdown(records, name, { [name]: limit }, caseLevel()))),
    leftOut: Math.max(...jobs.map((records, index) => heldSlowdown(records, name, { [name]: formula(least.filter((_, other) => other !== index)) }, caseLevel()))),
  };
}

const joinedRuns = Array.from({ length: Math.floor(runs.length / 2) }, (_, index) => [...runs[2 * index]!, ...runs[2 * index + 1]!]);
const rows = WRITE_CASES.flatMap((name) =>
  MEASURES.map((measure) => ({
    case: name,
    measure,
    spread: spreadOf(childrenOf(runs.flat(), name, measure)),
    steps: Object.fromEntries([1, 2, 4].map((steps) => [steps, spreadOf(childrenOf(runs.flat(), name, measure, steps)).bodySd])),
    single: heldOf(runs.map((run) => childrenOf(run, name, measure)), name),
    joined: heldOf(joinedRuns.map((run) => childrenOf(run, name, measure)), name),
  })),
);

if (values.json === true) console.log(JSON.stringify({ schema: "store-gate-spread/1", runs: positionals.map((folder) => basename(folder)), rows }));
else {
  const percent = (value: number): string => `${(100 * value).toFixed(0)}%`;
  const f = (value: number): string => value.toFixed(4);
  console.log("| case | measure | children | sd | body sd | CPU model | job | inside a job | top 5% | slow children | slowest | body sd at 1, 2, 4 steps | held, 12 rounds | limit, 24 rounds | held, 24 rounds | held, run left out |");
  console.log("| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: | ---: | ---: | ---: |");
  for (const { case: name, measure, spread, steps, single, joined } of rows)
    console.log(
      `| ${[name, measure, spread.children, f(spread.sd), f(spread.bodySd), percent(spread.model), percent(spread.job), percent(spread.inside), percent(spread.tail), spread.slow, f(spread.slowest), Object.values(steps).map(f).join(", "), f(single.held), f(joined.limit), f(joined.held), f(joined.leftOut)].join(" | ")} |`,
    );
}
