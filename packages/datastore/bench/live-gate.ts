/**
 * The verdict of one run of the live bench: `--kind <gate|laws> --jobs <folder> [--laws <folder>]`. With `gate`, this script
 * reads the job files and prints the delay of each strategy. With `laws`, it fits each capacity law and prints its value at
 * each rung. It fails for a `block`, for a `no read` and for a law with a problem.
 *
 * Each outcome of the kind `gate`, also a pass, writes the gate record (`keepRun`). A CI run writes each law to the folder of `--laws`. A run outside CI writes no law.
 */

import { parseArgs } from "node:util";
import { CASES, KINDS } from "./live-cases.js";
import { delayRecordCases, delayText, delayVerdict, LAWS, liveLaw, type LiveJob } from "./live-speed.js";
import { dataFaults, failRun, keepRun, printLaws, readJobs, type RunFault } from "./runs.js";

const { values } = parseArgs({ options: { kind: { type: "string" }, jobs: { type: "string" }, laws: { type: "string" } } });
const kind = KINDS.find((name) => name === values.kind);
if (kind === undefined || values.jobs === undefined) throw new RangeError("this gate needs --kind and --jobs");
const jobs = readJobs<LiveJob>(values.jobs);
const fail = (title: string, fault: RunFault): void => failRun(title, CASES[kind], jobs, fault);

if (kind === "gate") {
  const verdict = delayVerdict(jobs);
  const { outcome, reasons, readings } = verdict;
  for (const reading of readings) console.log(`${delayText(reading)}: ${reading.outcome}`);
  console.log(`delay gate of live queries over ${jobs.length} jobs: ${outcome}`);
  const title = "The delay gate of live queries";
  keepRun("live-query-delay", title, delayRecordCases(verdict));
  if (outcome !== "pass") fail(title, { outcome, reasons });
} else {
  const title = "The capacity laws of live queries";
  const faults = dataFaults(CASES.laws, jobs);
  const problems = faults === undefined ? printLaws(LAWS.map((item) => ({ id: `${item.strategy} ${item.measure}-by-${item.variable}`, make: (run) => liveLaw(item, jobs, run) })), values.laws) : [];
  if (faults !== undefined) fail(title, faults);
  else if (problems.length > 0) fail(title, { outcome: "no read", reasons: problems });
}
