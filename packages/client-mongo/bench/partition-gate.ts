/**
 * The gate row of the partition store: `--jobs <folder> --report <file> --out <file> [--bounds <folder>] [--rerun <file>]`.
 * The folder of `--bounds` has the jobs at the other bounds of the writes in flight. With no file of limits, the gate has no read.
 * The report is the report of the suite `tenant-partition` over the same jobs. With `--rerun`, this script writes the cases
 * with no read to that file, as `rerun=<JSON list>`, so the workflow starts one more job for each of these cases.
 * The exit code is 0 for a pass, 1 for a block and 2 for no read.
 */

import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import type { ModelLimitsFile } from "@mark1russell7/rigor-bench";
import { loadPartitionJobs, partitionGate, partitionReads, type LadderRung } from "./partition-limits.js";
import { partitionPairs } from "./partition-pairs.js";

const { values } = parseArgs({
  options: { jobs: { type: "string" }, report: { type: "string" }, out: { type: "string" }, limits: { type: "string" }, bounds: { type: "string" }, rerun: { type: "string" } },
});
if (values.jobs === undefined || values.report === undefined || values.out === undefined) throw new RangeError("this gate needs --jobs, --report and --out");

const limitsPath = values.limits ?? fileURLToPath(new URL("partition-limits.json", import.meta.url));
const limits = existsSync(limitsPath) ? (JSON.parse(readFileSync(limitsPath, "utf8")) as ModelLimitsFile) : null;
const report = JSON.parse(readFileSync(values.report, "utf8")) as { ladder: readonly LadderRung[] };
const jobs = loadPartitionJobs([values.jobs]);
const { reads, faults } = partitionReads(jobs);
// A download with no artifact makes no folder, so an absent folder is a gate with no job at the bounds
const bounds = values.bounds === undefined ? null : partitionPairs(existsSync(values.bounds) ? loadPartitionJobs([values.bounds]) : []);
const gate = partitionGate({ limits, reads, ladder: report.ladder, pairs: partitionPairs(jobs), bounds });

writeFileSync(values.out, `${JSON.stringify({ ...gate, faults }, null, 2)}\n`);
for (const fault of faults) console.log(`no read: ${fault}`);
// The log keeps each value, so a person reads the statistic of a job with no download of its artifact
for (const read of reads) console.log(`p99 of ${read.case} on ${read.model}: ${read.value} ms`);
console.log(gate.text);
if (values.rerun !== undefined) appendFileSync(values.rerun, `rerun=${JSON.stringify(gate.rerun)}\n`);
process.exit(gate.exitCode);
