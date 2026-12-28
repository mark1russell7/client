/**
 * The gate row of the partition store: `--jobs <folder> --out <file> [--bounds <folder>] [--rerun <file>] [--same-source]`.
 * The folder of `--bounds` has the jobs at the other bounds of the writes in flight. With `--rerun`, this script writes the
 * cases with no read to that file, as `rerun=<JSON list>`, so the workflow starts one more job for each of these cases on
 * another runner. With `--same-source`, a job that compares a store with itself is right.
 * The exit code is 0 for a pass, 1 for a block and 2 for a fault of the gate. A runner with no read gives a warning and 0.
 */

import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { loadPartitionJobs, partitionGate, type PartitionLimitsFile } from "./partition-limits.js";

const { values } = parseArgs({
  options: { jobs: { type: "string" }, out: { type: "string" }, limits: { type: "string" }, bounds: { type: "string" }, rerun: { type: "string" }, "same-source": { type: "boolean", default: false } },
});
if (values.jobs === undefined || values.out === undefined) throw new RangeError("this gate needs --jobs and --out");

const limitsPath = values.limits ?? fileURLToPath(new URL("partition-limits.json", import.meta.url));
const limits = existsSync(limitsPath) ? (JSON.parse(readFileSync(limitsPath, "utf8")) as PartitionLimitsFile) : null;
/** This function reads the jobs and gives the gate. A folder with no job is a fault of the gate, and not a block of the store. */
const read = (jobs: string): ReturnType<typeof partitionGate> => {
  try {
    const bounds = values.bounds === undefined ? null : loadPartitionJobs([values.bounds]).jobs;
    return partitionGate({ limits, jobs: loadPartitionJobs([jobs]).jobs, bounds, sameSource: values["same-source"] });
  } catch (error) {
    const fault = error instanceof Error ? error.message : String(error);
    return { outcome: "no read", exitCode: 2, cases: [], faults: [fault], warnings: [], rerun: [], text: `The partition gate row has a fault: ${fault}` };
  }
};
const gate = read(values.jobs);

writeFileSync(values.out, `${JSON.stringify(gate, null, 2)}\n`);
console.log(gate.text);
for (const warning of gate.warnings) console.log(`::warning title=The partition gate row has no read::${warning}`);
if (values.rerun !== undefined) appendFileSync(values.rerun, `rerun=${JSON.stringify(gate.rerun)}\n`);
process.exit(gate.exitCode);
