/**
 * The verdict of one run of the live bench: `--kind <gate|laws> --jobs <folder> [--laws <folder>]`. With `gate`, this script
 * reads the job files and prints the delay of each strategy. With `laws`, it fits each capacity law and prints its value at
 * each rung. It fails for a `block`, for a `no read` and for a law with a problem.
 *
 * A CI run writes each law to the folder of `--laws`. A run outside CI writes no law.
 */

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { gateLine, jobModels, writeGateLine } from "@mark1russell7/rigor-bench";
import { CASES, KINDS } from "./live-cases.js";
import { dataFaults, delayText, delayVerdict, lawLines, LAWS, liveLaw, type LiveJob } from "./live-speed.js";

const { values } = parseArgs({ options: { kind: { type: "string" }, jobs: { type: "string" }, laws: { type: "string" } } });
const kind = KINDS.find((name) => name === values.kind);
if (kind === undefined || values.jobs === undefined) throw new RangeError("this gate needs --kind and --jobs");
const folder = values.jobs;
const jobs = readdirSync(folder)
  .filter((name) => name.endsWith(".json"))
  .map((name) => JSON.parse(readFileSync(join(folder, name), "utf8")) as LiveJob);

/** This function prints an outcome that is not a pass as the line of a gate, and fails the process. */
function fail(outcome: "block" | "no read", reasons: readonly string[]): void {
  const reads = CASES[kind!].map((id) => ({ case: id, outcome: outcome === "block" ? ("beyond" as const) : outcome }));
  writeGateLine(gateLine(reads, { title: kind === "gate" ? "The delay gate of live queries" : "The capacity laws of live queries", enforced: true, models: jobModels(jobs.map(({ env }) => env)), reason: reasons.join("; ") }));
  process.exitCode = 1;
}

if (kind === "gate") {
  const verdict = delayVerdict(jobs);
  for (const reading of verdict.readings) console.log(`${delayText(reading)}: ${reading.outcome}`);
  console.log(`delay gate of live queries over ${jobs.length} jobs: ${verdict.outcome}`);
  if (verdict.outcome !== "pass") fail(verdict.outcome, verdict.reasons);
} else {
  const faults = dataFaults("laws", jobs);
  if (faults !== undefined) fail(faults.outcome, faults.reasons);
  else {
    const { GITHUB_SERVER_URL: server, GITHUB_REPOSITORY: repository, GITHUB_RUN_ID: id, GITHUB_SHA: commit } = process.env;
    const date = new Date().toISOString().replace(/\.\d+Z$/, "Z");
    const inCi = Boolean(server && repository && id && commit);
    // readLaw needs an address and a commit. A run outside CI has an address of no server, and it writes no law
    const run = inCi ? { url: `${server}/${repository}/actions/runs/${id}`, commit: commit!, date } : { url: "https://localhost/not-a-ci-run", commit: "0".repeat(40), date };
    const problems: string[] = [];
    for (const item of LAWS) {
      const made = liveLaw(item, jobs, run);
      if ("problems" in made) {
        problems.push(`${item.strategy} ${item.measure}-by-${item.variable}: ${made.problems.join(" ")}`);
        continue;
      }
      console.log(lawLines(made.law).join("\n"));
      if (inCi && values.laws !== undefined) {
        mkdirSync(values.laws, { recursive: true });
        writeFileSync(join(values.laws, `${made.law.id.replaceAll("/", "_")}.law.json`), `${JSON.stringify(made.law)}\n`);
      }
    }
    if (problems.length > 0) fail("no read", problems);
  }
}
