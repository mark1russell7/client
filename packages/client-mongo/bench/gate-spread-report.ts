/**
 * The report of the spread of the write cases: `<folder>...`, one folder for each stored run of the speed gate of the store.
 * The head and the base of each run have one write path, so each difference is noise. For each case and each measure, the script prints
 * the spread, its shares, and the slowdown that the gate holds at limits from the formula of `gate-limit.json`.
 *
 * A run on a pull request has 12 rounds of a report-only case in each job, and the last look has 24. So the script then puts two runs one after
 * the other. Each row cuts the children to a count of steps, and shows how the spread and the held slowdown fall with that count.
 * With `--json`, the script prints one JSON line in place of the table.
 */

import { readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { parseArgs } from "node:util";
import { caseLevel, caseLimits, heldSlowdown, STORE_LOOKS, WRITE_CASES } from "./gate-verdict.js";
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

/** This function gives the counts of steps of the rows: 1, 2, 4 and on, to the count of the children. */
function cutsOf(texts: readonly JobText[], name: string): number[] {
  const most = Math.max(0, ...texts.flatMap((text) => text.lines.filter((line) => line.case === name && line.arm === "copy").map((line) => (line.burstTimesMs.length - 1) / 2)));
  const cuts: number[] = [];
  for (let steps = 1; steps < most; steps *= 2) cuts.push(steps);
  return most === 0 ? [] : [...cuts, most];
}

/** This function puts two runs one after the other when a job has fewer rounds than the last look. */
function fullLooks(name: string): JobText[][] {
  const rounds = Math.min(...runs.flat().map((text) => text.lines.filter((line) => line.case === name && line.arm === "copy").length));
  if (rounds >= STORE_LOOKS.at(-1)!) return runs;
  return Array.from({ length: Math.floor(runs.length / 2) }, (_, index) => [...runs[2 * index]!, ...runs[2 * index + 1]!]);
}

const rows = WRITE_CASES.flatMap((name) => {
  const groups = fullLooks(name);
  return MEASURES.flatMap((measure) =>
    cutsOf(runs.flat(), name).map((steps) => ({
      case: name,
      measure,
      steps,
      spread: spreadOf(childrenOf(runs.flat(), name, measure, steps)),
      runs: groups.length,
      gate: heldOf(groups.map((run) => childrenOf(run, name, measure, steps)), name),
    })),
  );
});

if (values.json === true) console.log(JSON.stringify({ schema: "store-gate-spread/2", runs: positionals.map((folder) => basename(folder)), rows }));
else {
  const percent = (value: number): string => `${(100 * value).toFixed(0)}%`;
  const f = (value: number): string => value.toFixed(4);
  console.log("| case | measure | steps | children | sd | body sd | CPU model | job | inside a job | top 5% | slow children | slowest | runs | limit | held | held, run left out |");
  console.log("| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |");
  for (const { case: name, measure, steps, spread, runs: groups, gate } of rows)
    console.log(
      `| ${[name, measure, steps, spread.children, f(spread.sd), f(spread.bodySd), percent(spread.model), percent(spread.job), percent(spread.inside), percent(spread.tail), spread.slow, f(spread.slowest), groups, f(gate.limit), f(gate.held), f(gate.leftOut)].join(" | ")} |`,
    );
}
