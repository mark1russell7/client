/**
 * The verdict of one run: `--jobs <folder> [--laws <folder>]`. This script reads the job files and prints the reading of
 * the speed gate and of each capacity law. It fails for a `block`, for a `no read` and for a law with a problem.
 *
 * Each outcome, also a pass, writes the gate record of the speed gate into the folder `GATE_RECORD_DIR`.
 * A CI run that passes writes each law to the folder of `--laws`. A run outside CI, and a flip test, write no law.
 */

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { gateLine, gateRecord, gateRunPlace, jobModels, writeGateLine, writeGateRecord } from "@mark1russell7/rigor-bench";
import { CASES, OPERATIONS } from "./speed-cases.js";
import { lawOf, lawText, medians, speedRecordCases, speedVerdict, type SpeedJob } from "./speed.js";

const { values } = parseArgs({ options: { jobs: { type: "string" }, laws: { type: "string" } } });
if (values.jobs === undefined) throw new RangeError("this gate needs --jobs");
const folder = values.jobs;
const jobs = readdirSync(folder)
  .filter((name) => name.endsWith(".json"))
  .map((name) => JSON.parse(readFileSync(join(folder, name), "utf8")) as SpeedJob);
const speed = speedVerdict(jobs);
const title = "The workflow speed gate";

/** This function prints the outcome that is not a pass as the line of a gate, and fails the process. */
function fail(outcome: "beyond" | "no read", reason: string | undefined): void {
  const reads = CASES.map((id) => ({ case: id, outcome }));
  writeGateLine(gateLine(reads, { title, enforced: true, models: jobModels(jobs.map(({ env }) => env)), ...(reason !== undefined && { reason }) }));
  process.exitCode = 1;
}

if (speed.readings !== undefined) for (const [id, ms] of Object.entries(medians(jobs))) console.log(`median of ${id}: ${ms.toFixed(3)} ms`);
for (const operation of OPERATIONS) {
  for (const step of speed.readings?.[operation].growth.steps ?? []) {
    console.log(`workflow.${operation} ${step.from} to ${step.to} jobs: ${step.median.toFixed(2)}x (${step.low.toFixed(2)} to ${step.high.toFixed(2)}): ${step.outcome}`);
  }
}
console.log(`workflow speed gate over ${jobs.length} jobs: ${speed.outcome}${speed.reason === undefined ? "" : `: ${speed.reason}`}`);
writeGateRecord(gateRecord({ gate: "workflow-speed", title, enforced: true, at: new Date(), ...gateRunPlace(process.env), cases: speedRecordCases(speed) }));
if (speed.outcome !== "pass") fail(speed.outcome === "block" ? "beyond" : "no read", speed.reason);

// The laws need the full data of a run, and a flip test is not evidence of a law
if (speed.readings !== undefined && !jobs.some((job) => job.eager === true)) {
  const { GITHUB_SERVER_URL: server, GITHUB_REPOSITORY: repository, GITHUB_RUN_ID: id, GITHUB_SHA: commit } = process.env;
  const date = new Date().toISOString().replace(/\.\d+Z$/, "Z");
  const inCi = Boolean(server && repository && id && commit);
  // readLaw needs an address and a commit. A run outside CI has an address of no server, and it writes no law
  const run = inCi ? { url: `${server}/${repository}/actions/runs/${id}`, commit: commit!, date } : { url: "https://localhost/not-a-ci-run", commit: "0".repeat(40), date };
  for (const operation of OPERATIONS) {
    const made = lawOf(operation, jobs, run);
    if ("problems" in made) {
      console.error(`The law of workflow.${operation} is not good: ${made.problems.join(" ")}`);
      process.exitCode = 1;
      continue;
    }
    console.log(`law ${lawText(made.law)}`);
    if (inCi && values.laws !== undefined && speed.outcome === "pass") {
      mkdirSync(values.laws, { recursive: true });
      writeFileSync(join(values.laws, `${made.law.id.replaceAll("/", "_")}.law.json`), `${JSON.stringify(made.law)}\n`);
    }
  }
}
