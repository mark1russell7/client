/**
 * The speed gate against the drivers: `--jobs <folder>`. This script reads the job files of one run and prints the reading of each case.
 * It fails for a `block` and for a `no read`, with an error annotation that names the cases and the CPU models.
 * Each outcome, also a pass, writes the gate record (`keepRun`).
 */

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { gateLine, jobModels, writeGateLine } from "@mark1russell7/rigor-bench";
import { STORE_CASES } from "./driver-cases.js";
import { driverRecordCases, storeSpeed, type StoreJob } from "./driver-speed.js";
import { keepRun } from "./runs.js";

const { values } = parseArgs({ options: { jobs: { type: "string" } } });
if (values.jobs === undefined) throw new RangeError("this gate needs --jobs");
const folder = values.jobs;
const jobs = readdirSync(folder)
  .filter((name) => name.endsWith(".json"))
  .map((name) => JSON.parse(readFileSync(join(folder, name), "utf8")) as StoreJob);
const speed = storeSpeed(jobs);
const { outcome, reasons, readings } = speed;

for (const { case: id, limit, own, planted } of readings) {
  const [one, delayed] = [own.cases[0]!, planted.cases[0]!];
  console.log(`${id}: ${one.median.toFixed(3)} ms extra (${one.low.toFixed(3)} to ${one.high.toFixed(3)}), limit ${limit} ms: ${own.outcome}. With the planted delay: ${delayed.median.toFixed(3)} ms, ${planted.outcome}`);
}
const reason = reasons.join("; ");
console.log(`driver speed gate over ${jobs.length} jobs: ${outcome}${reason === "" ? "" : `: ${reason}`}`);
const title = "The speed gate against the drivers";
keepRun("driver-speed", title, driverRecordCases(speed));
if (outcome !== "pass") {
  const read = outcome === "block" ? "beyond" : "no read";
  writeGateLine(gateLine(STORE_CASES.map((id) => ({ case: id, outcome: read })), { title, enforced: true, models: jobModels(jobs.map(({ env }) => env)), reason }));
  process.exitCode = 1;
}
