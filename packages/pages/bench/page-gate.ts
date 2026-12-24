/**
 * The speed gate of the pages: `--jobs <folder>`. This script reads the job files of one run and prints the reading. It
 * fails for a `block` and for a `no read`, with an error annotation that names the cases and the CPU models. Each outcome,
 * also a pass, writes the gate record into the folder `GATE_RECORD_DIR`.
 */

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { gateLine, gateRecord, gateRunPlace, jobModels, writeGateLine, writeGateRecord } from "@mark1russell7/rigor-bench";
import { OPERATIONS, PAGE_CASES } from "./page-cases.js";
import { pageRecordCases, pageSpeed, type PageJob } from "./page-speed.js";

const { values } = parseArgs({ options: { jobs: { type: "string" } } });
if (values.jobs === undefined) throw new RangeError("this gate needs --jobs");
const folder = values.jobs;
const jobs = readdirSync(folder)
  .filter((name) => name.endsWith(".json"))
  .map((name) => JSON.parse(readFileSync(join(folder, name), "utf8")) as PageJob);
const speed = pageSpeed(jobs);

for (const operation of OPERATIONS) {
  for (const step of speed.growth?.[operation].steps ?? []) {
    console.log(`pages.${operation} ${step.from} to ${step.to} blocks: ${step.median.toFixed(2)}x (${step.low.toFixed(2)} to ${step.high.toFixed(2)}): ${step.outcome}`);
  }
}
for (const item of speed.budget?.cases ?? []) console.log(`budget: ${JSON.stringify(item)}`);
console.log(`page speed gate over ${jobs.length} jobs: ${speed.outcome}${speed.reason === undefined ? "" : `: ${speed.reason}`}`);
const title = "The page speed gate";
writeGateRecord(gateRecord({ gate: "page-speed", title, enforced: true, at: new Date(), ...gateRunPlace(process.env), cases: pageRecordCases(speed) }));
if (speed.outcome !== "pass") {
  const outcome = speed.outcome === "block" ? "beyond" : "no read";
  const reads = PAGE_CASES.map((id) => ({ case: id, outcome }));
  writeGateLine(gateLine(reads, { title, enforced: true, models: jobModels(jobs.map(({ env }) => env)), ...(speed.reason !== undefined && { reason: speed.reason }) }));
  process.exitCode = 1;
}
