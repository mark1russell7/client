/**
 * The speed gate of the typed changes: `--jobs <folder>`. This script reads the job files of one run and prints the reading.
 * It fails for a `block` and for a `no read`, with an error annotation that names the cases and the CPU models.
 */

import { parseArgs } from "node:util";
import { CHANGE_CASES, OPERATIONS } from "./change-cases.js";
import { changeSpeed, type ChangeJob } from "./change-speed.js";
import { failRun, readJobs } from "./runs.js";

const { values } = parseArgs({ options: { jobs: { type: "string" } } });
if (values.jobs === undefined) throw new RangeError("this gate needs --jobs");
const jobs = readJobs<ChangeJob>(values.jobs);
const speed = changeSpeed(jobs);

for (const operation of OPERATIONS) {
  for (const step of speed.growth?.[operation].steps ?? []) console.log(`${operation} ${step.from} to ${step.to} columns: ${step.median.toFixed(2)}x (${step.low.toFixed(2)} to ${step.high.toFixed(2)}): ${step.outcome}`);
}
for (const item of speed.budget?.cases ?? []) console.log(`budget: ${JSON.stringify(item)}`);
const reason = speed.reasons.join("; ");
console.log(`schema change speed gate over ${jobs.length} jobs: ${speed.outcome}${reason === "" ? "" : `: ${reason}`}`);
if (speed.outcome !== "pass") failRun("The schema change speed gate", CHANGE_CASES, jobs, { outcome: speed.outcome, reasons: speed.reasons });
