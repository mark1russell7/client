/**
 * The limit of the speed gate of the store (roadmap CLI-94): `<folder>...`, one folder of job files for each CI run of one source.
 * With no folder, the script reads the kept records of `gate-records.json`, from which the limits of the gate come.
 * This script prints the smallest limit that passes each run, and the worst plus the spread of these limits.
 * It refuses a run with records that stop before the last look, because that run gives only an upper bound.
 * It also prints the same formula for each case alone, and reads all cases together at these limits in each run.
 * For each case, `held` is the worst over the runs of the smallest slowdown that blocks at these limits, beside the stated slowdown of `gate-limit.json`.
 * A limit fitted on a run passes that run by construction. So `leaveOneOut` sets the limits from the other runs and reads the gate on the run left out.
 */

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { JobRecords } from "@mark1russell7/rigor-bench";
import { gateReads, limitOf, limitsOf, type GateRecords } from "./gate-records.js";
import { heldSlowdown, joinJobs, outcomeAtCaseLimits, passingLimit, shortOfLastLook, storeGate, type GateLimit } from "./gate-verdict.js";

const gate = JSON.parse(readFileSync(new URL("./gate-limit.json", import.meta.url), "utf8")) as GateLimit;
const folders = process.argv.slice(2);

/** This function reads the jobs of the folder of one run. */
function jobsOfFolder(folder: string): JobRecords[] {
  const files = readdirSync(folder).filter((name) => /^job-.*\.json$/.test(name));
  return joinJobs(files.map((name) => JSON.parse(readFileSync(join(folder, name), "utf8")) as JobRecords));
}

/** This function reads the kept records. The name of a read has the run of its reads and the run of its writes. */
function keptRuns(): { folder: string; jobs: JobRecords[] }[] {
  const records = JSON.parse(readFileSync(new URL("./gate-records.json", import.meta.url), "utf8")) as GateRecords;
  return gateReads(records).map((jobs, index) => ({ folder: `${records.reads[index]!.run} and ${records.writes[index]!.run}`, jobs }));
}

const read = (folders.length === 0 ? keptRuns() : folders.map((folder) => ({ folder, jobs: jobsOfFolder(folder) }))).map(({ folder, jobs }) => {
  const short = shortOfLastLook(jobs);
  if (short.length > 0) throw new RangeError(`${folder} stops before the last look: ${short.join("; ")}`);
  return { folder, jobs, limit: passingLimit(jobs) };
});
const perCase = limitsOf(read.map((run) => run.jobs), gate.reportOnly);
const caseLimit = Object.fromEntries(Object.entries(perCase).map(([name, value]) => [name, value.limit]));
const gated = (jobs: readonly JobRecords[], name: string): readonly JobRecords[] => (gate.reportOnly.includes(name) ? jobs : jobs.map((job) => ({ job: job.job, candidate: job.candidate.filter((row) => !gate.reportOnly.includes(row.case)), aa: job.aa.filter((row) => !gate.reportOnly.includes(row.case)) })));
const held = Object.fromEntries(Object.keys(perCase).map((name) => [name, { stated: gate.slowdowns[name] ?? null, held: Math.max(...read.map((run) => heldSlowdown(gated(run.jobs, name), name, caseLimit))) }]));
const leaveOneOut = read.map((run) => {
  const others = read.filter((other) => other !== run);
  const limits = Object.fromEntries(Object.entries(limitsOf(others.map((other) => other.jobs), gate.reportOnly)).map(([name, value]) => [name, value.limit]));
  const { outcome, verdict } = storeGate(run.jobs, { limits, reportOnly: gate.reportOnly, failures: 0, attempt: 1 });
  return { left: run.folder, outcome, blocks: verdict.blocks, noRead: verdict.noRead, limits };
});
console.log(
  JSON.stringify(
    {
      runs: Object.fromEntries(read.map((run) => [run.folder, run.limit])),
      ...limitOf(read.map((run) => run.limit)),
      perCase,
      held,
      leaveOneOut,
      togetherAtCaseLimits: Object.fromEntries(read.map((run) => [run.folder, outcomeAtCaseLimits(run.jobs, caseLimit, gate.reportOnly)])),
    },
    null,
    2,
  ),
);
