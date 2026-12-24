/**
 * The growth gate and the block budget of the fan-out bench: `--jobs <folder>`. This script reads the job files and gives
 * the growth gate of `fan-out-growth.ts` and the block budget of `fan-out-budget.ts`. It fails when an outcome is `block`
 * or `no read`, because a `no read` is not a pass. An error annotation on the check line names the outcome, its cases
 * and the CPU models of the jobs. The run of a pull request times no case `block`, so the log tells that it does not read the budget.
 * Each outcome, also a pass, writes a gate record into the folder `GATE_RECORD_DIR`. A budget with no timed case writes none.
 *
 * The gate reads the job files and not the report, because the run of a pull request times only the case `total`. The
 * A/A band of the report needs five cases or more, and the growth gate needs no band: it reads ratios inside each job.
 */

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { type GateRecordCase, gateLine, gateRecord, gateRunPlace, jobModels, writeGateLine, writeGateRecord } from "@mark1russell7/rigor-bench";
import { blockBudget, blockRecordCases } from "./fan-out-budget.js";
import { parseCase } from "./fan-out-cases.js";
import { type GrowthJob, fanOutGrowth, growthRecordCases } from "./fan-out-growth.js";

const { values } = parseArgs({ options: { jobs: { type: "string" } } });
if (values.jobs === undefined) throw new RangeError("this gate needs --jobs");
const folder = values.jobs;
const jobs = readdirSync(folder)
  .filter((name) => name.endsWith(".json"))
  .map((name) => JSON.parse(readFileSync(join(folder, name), "utf8")) as GrowthJob);
const keep = (gate: string, title: string, cases: readonly GateRecordCase[]): void => {
  writeGateRecord(gateRecord({ gate, title, enforced: true, at: new Date(), ...gateRunPlace(process.env), cases }));
};
const growth = fanOutGrowth(jobs);
for (const arm of ["plain", "sliced"] as const) {
  for (const step of growth.gate?.[arm].steps ?? []) {
    console.log(`${arm} ${step.from} to ${step.to}: ${step.median.toFixed(2)}x (${step.low.toFixed(2)} to ${step.high.toFixed(2)}), each job ${step.growths.map((g) => g.toFixed(2)).join(" ")}`);
  }
}
console.log(`fan-out growth gate over ${jobs.length} jobs: ${growth.outcome}${growth.reason === undefined ? "" : `: ${growth.reason}`}`);
// The check line names an outcome that is not a pass, so a no read is not only in the log
const models = jobModels(jobs.flatMap(({ env }) => (env === undefined ? [] : [env])));
const named = jobs.flatMap(({ candidate, skipped }) => [...candidate.map((record) => record.case), ...(skipped ?? []).map((skip) => skip.case)]);
const gated = [...new Set([...named.filter((id) => parseCase(id).measure === "total"), ...growth.cases])].sort();
keep("fan-out-growth", "The fan-out growth gate", growthRecordCases(growth, gated));
if (growth.outcome !== "pass") {
  // One line for a block and a no read: the cases of the outcome, the reason and the CPU models
  const word = growth.outcome === "block" ? "beyond" : "no read";
  const reads = gated.map((id) => ({ case: id, outcome: growth.cases.includes(id) ? word : "within" }));
  const reason = growth.reason ?? (growth.outcome === "block" ? "a step grows beyond the limit" : undefined);
  writeGateLine(gateLine(reads, { title: "The fan-out growth gate", enforced: true, models, ...(reason !== undefined && { reason }) }));
}
if (growth.outcome !== "pass") process.exitCode = 1;

// The block budget: the median of the sliced block of each size over the children of the run
const budget = blockBudget(jobs);
for (const size of budget.sizes) {
  const read = size.median === undefined ? "no read" : `${size.median.toFixed(2)} ms`;
  console.log(`sliced ${size.case}: ${read} over ${size.children} children, budget ${size.limit} ms: ${size.outcome}`);
}
console.log(`fan-out block budget over ${jobs.length} jobs: ${budget.outcome}${budget.reason === undefined ? "" : `: ${budget.reason}`}`);
if (budget.uncovered.length > 0) console.log(`CPU models outside the runs of the budget: ${budget.uncovered.join(", ")}`);
if (budget.outcome !== "not timed") keep("fan-out-block", "The fan-out block budget", blockRecordCases(budget));
if (budget.outcome === "block" || budget.outcome === "no read") {
  const reads = budget.sizes.map((size) => ({ case: size.case, outcome: size.outcome }));
  writeGateLine(gateLine(reads, { title: "The fan-out block budget", enforced: true, models, ...(budget.reason !== undefined && { reason: budget.reason }) }));
  process.exitCode = 1;
}
