/**
 * The speed gate of the typed changes: `--jobs <folder>`. This script reads the job files of one run and prints the reading.
 * It fails for a `block` and for a `no read`, with an error annotation that names the cases and the CPU models.
 */

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { gateLine, jobModels, writeGateLine } from "@mark1russell7/rigor-bench";
import { CHANGE_CASES, OPERATIONS } from "./change-cases.js";
import { changeSpeed, type ChangeJob } from "./change-speed.js";

const { values } = parseArgs({ options: { jobs: { type: "string" } } });
if (values.jobs === undefined) throw new RangeError("this gate needs --jobs");
const folder = values.jobs;
const jobs = readdirSync(folder)
  .filter((name) => name.endsWith(".json"))
  .map((name) => JSON.parse(readFileSync(join(folder, name), "utf8")) as ChangeJob);
const speed = changeSpeed(jobs);

for (const operation of OPERATIONS) {
  for (const step of speed.growth?.[operation].steps ?? []) console.log(`${operation} ${step.from} to ${step.to} columns: ${step.median.toFixed(2)}x (${step.low.toFixed(2)} to ${step.high.toFixed(2)}): ${step.outcome}`);
}
for (const item of speed.budget?.cases ?? []) console.log(`budget: ${JSON.stringify(item)}`);
const reason = speed.reasons.join("; ");
console.log(`schema change speed gate over ${jobs.length} jobs: ${speed.outcome}${reason === "" ? "" : `: ${reason}`}`);
if (speed.outcome !== "pass") {
  const outcome = speed.outcome === "block" ? "beyond" : "no read";
  writeGateLine(gateLine(CHANGE_CASES.map((id) => ({ case: id, outcome })), { title: "The schema change speed gate", enforced: true, models: jobModels(jobs.map(({ env }) => env)), reason }));
  process.exitCode = 1;
}
