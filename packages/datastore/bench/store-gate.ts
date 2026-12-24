/**
 * The verdict of one run of the store bench: `--kind <gate|laws> --jobs <folder> [--laws <folder>]`. With `gate`, this script
 * reads the job files, and prints the growth of each operation and the times of the two stores. With `laws`, it fits each
 * capacity law and prints its value at each rung. It fails for a `block`, for a `no read` and for a law with a problem.
 * Each outcome of the kind `gate`, also a pass, writes the gate record (`keepRun`).
 */

import { parseArgs } from "node:util";
import { dataFaults, failRun, keepRun, printLaws, readJobs, type RunFault } from "./runs.js";
import { CASES, KINDS } from "./store-cases.js";
import { LAWS, storeLaw, storeRecordCases, storeSpeed, type StoreJob } from "./store-speed.js";

const { values } = parseArgs({ options: { kind: { type: "string" }, jobs: { type: "string" }, laws: { type: "string" } } });
const kind = KINDS.find((name) => name === values.kind);
if (kind === undefined || values.jobs === undefined) throw new RangeError("this gate needs --kind and --jobs");
const jobs = readJobs<StoreJob>(values.jobs);
const fail = (title: string, fault: RunFault): void => failRun(title, CASES[kind], jobs, fault);

if (kind === "gate") {
  const speed = storeSpeed(jobs);
  const { outcome, reasons, growths = [], budget, pairs = [] } = speed;
  for (const { operation, rows, times } of pairs) console.log(`${operation} at ${rows} rows: memory ${times.memory.toFixed(3)} ms, sqlite ${times.sqlite.toFixed(3)} ms`);
  for (const { operation, store, verdict } of growths) {
    for (const step of verdict.steps) console.log(`${operation} on ${store}, ${step.from} to ${step.to} rows: ${step.median.toFixed(2)}x (${step.low.toFixed(2)} to ${step.high.toFixed(2)}): ${step.outcome}`);
  }
  for (const item of budget?.cases ?? []) console.log(`budget: ${JSON.stringify(item)}`);
  console.log(`store speed gate over ${jobs.length} jobs: ${outcome}${reasons.map((reason) => `; ${reason}`).join("")}`);
  const title = "The store speed gate";
  keepRun("store-speed", title, storeRecordCases(speed));
  if (outcome !== "pass") fail(title, { outcome, reasons });
} else {
  const title = "The capacity laws of a datastore";
  const faults = dataFaults(CASES.laws, jobs);
  const problems = faults === undefined ? printLaws(LAWS.map((item) => ({ id: `${item.store} ${item.measure}-by-${item.variable}`, make: (run) => storeLaw(item, jobs, run) })), values.laws) : [];
  if (faults !== undefined) fail(title, faults);
  else if (problems.length > 0) fail(title, { outcome: "no read", reasons: problems });
}
