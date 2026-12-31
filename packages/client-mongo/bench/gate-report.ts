/**
 * The verdict of the speed gate of the store (roadmap CLI-94): `--jobs <folder> --out <file> [--run <id>] [--pr <number>] [--enforce] [--more <file>]`.
 * This script reads the claim "not slower by more than the limit of the case" of `gate-limit.json` over the job files of the folder.
 * With `--enforce`, the exit code is 1 for a block and 2 for no read. With `--more`, the file takes the lines
 * `more=<cases>`, `from=<round>` and `rounds=<n>` of the second look, and nothing when the first look is final.
 *
 * At the last look, an annotation on the check line names each no read and each block, with the cases and the CPU models.
 * With `--enforce`, the annotation is an error. A run with no `--enforce` and no `--more` only reports, so its annotation is a warning.
 * The cases that only report give a warning. The last look also writes the gate record of each outcome into the folder `GATE_RECORD_DIR`.
 */

import { appendFileSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { gateLine, gateRecord, gateRunPlace, jobModels, type PairedTime, writeGateLine, writeGateRecord } from "@mark1russell7/rigor-bench";
import { caseClaim, joinJobs, overStated, passingLimit, READ_CASES, secondLook, SLOW_RATIO, slowRounds, storeGate, storeRecordCases, WRITE_CASES, type GateLimit } from "./gate-verdict.js";
import { poolErrors, type KeptError } from "./write-cases.js";

/** The CI runs that a limit needs. */
const LEAST_RUNS = 5;

interface JobFile {
  readonly job: string;
  readonly env?: { readonly cpu: string };
  readonly candidate: readonly PairedTime[];
  readonly aa: readonly PairedTime[];
}

interface Count {
  readonly arm: string;
  readonly case: string;
  readonly failures?: number;
  readonly errors?: Readonly<Record<string, KeptError>>;
}

const { values } = parseArgs({ options: { jobs: { type: "string" }, out: { type: "string" }, run: { type: "string" }, pr: { type: "string" }, enforce: { type: "boolean" }, more: { type: "string" } } });
if (values.jobs === undefined || values.out === undefined) throw new RangeError("this report needs --jobs and --out");

const gate = JSON.parse(readFileSync(new URL("./gate-limit.json", import.meta.url), "utf8")) as GateLimit;
if (values.enforce === true && gate.runs.length < LEAST_RUNS) throw new RangeError(`the limit has ${gate.runs.length} CI runs beside it, and a gate needs ${LEAST_RUNS} or more`);
const over = overStated(gate);
if (values.enforce === true && over.length > 0) throw new RangeError(`the limits of ${over.join(", ")} do not hold their stated slowdowns`);

const folder = values.jobs;
const names = readdirSync(folder);
const jobs = names.filter((name) => name.endsWith(".json")).map((name) => JSON.parse(readFileSync(join(folder, name), "utf8")) as JobFile);
const counts = names
  .filter((name) => name.endsWith(".jsonl"))
  .flatMap((name) => readFileSync(join(folder, name), "utf8").trim().split("\n"))
  .map((line) => JSON.parse(line) as Count);

const round = (value: number): number => Number(value.toFixed(4));
const joined = joinJobs(jobs.map(({ job, candidate, aa }) => ({ job, candidate, aa })));
const failures = counts.filter((row) => row.arm === "after").reduce((sum, row) => sum + (row.failures ?? 0), 0);
const attempt = Number(process.env["GITHUB_RUN_ATTEMPT"] ?? 1);
const input = { limits: gate.limits, reportOnly: gate.reportOnly, failures, attempt };
const result = storeGate(joined, input);
const { verdict } = result;
const caseRead = (entry: (typeof verdict.cases)[number]) => ({
  case: entry.case,
  read: entry.read,
  outcome: entry.outcome,
  look: entry.look,
  jobs: entry.jobs.map((job) => ({ job: job.job, rounds: job.rounds, below: job.below, above: job.above, centre: job.centre === undefined ? undefined : round(job.centre) })),
});

const report = {
  schema: "store-gate/3",
  run: values.run ?? "",
  pr: values.pr ?? "",
  attempt,
  outcome: result.outcome,
  text: result.text,
  limit: gate,
  level: verdict.level,
  looks: verdict.looks,
  need: verdict.need,
  more: result.more,
  passingLimit: round(passingLimit(joined)),
  cases: verdict.cases.map(caseRead),
  claims: [...READ_CASES, ...WRITE_CASES].map((name) => caseClaim(gate.flips ?? [], name)),
  reportOnly: result.reported.map(caseRead),
  slowRounds: slowRounds(joined).map((entry) => ({ ...entry, ratios: entry.ratios.map(round) })),
  failedWritesOfHead: failures,
  errorsOfHead: poolErrors(counts.filter((row) => row.arm === "after")),
  env: jobs.map(({ job, env }) => ({ job, env })),
};
writeFileSync(values.out, `${JSON.stringify(report, null, 2)}\n`);

console.log(result.text);
for (const claim of report.claims) {
  const head = claim.claim === null ? `${claim.case}: no claim yet` : `${claim.case}: claim ${String(claim.claim)}`;
  console.log(`${head}, held in ${String(claim.k)} of ${String(claim.n)} flip runs, Wilson low ${String(claim.wilsonLow)} (${claim.record || "no flip run"})`);
  for (const line of claim.breaks) console.log(`${claim.case}: detection does not rise with the slowdown: ${line}`);
}
for (const { case: name, rounds, slow, ratios } of report.slowRounds) {
  if (slow > 0) console.log(`${name}: ${String(slow)} of ${String(rounds)} rounds took more than ${String(SLOW_RATIO)} times the base, the slowest ${String(ratios[0])} times`);
}
// A look with --more is not the last look, so its outcome is not final
const last = values.enforce === true || values.more === undefined;
if (last) {
  const models = jobModels(jobs.flatMap(({ env }) => (env === undefined ? [] : [env])));
  const [title, enforced] = ["The speed gate of the store", values.enforce === true];
  // One line names the blocks and the no reads of the gate: an error with --enforce, else a warning
  writeGateLine(gateLine(verdict.cases, { title, enforced, models }));
  writeGateRecord(gateRecord({ gate: "mongo-store-speed", title, enforced, at: new Date(), ...gateRunPlace(process.env), cases: storeRecordCases(result, input) }));
  // The report-only cases never decide the check, so their line is a warning
  if (result.reported.length > 0) writeGateLine(gateLine(result.reported, { title: "The report-only cases of the store gate", models }));
}
const second = secondLook(result);
if (values.more !== undefined && second !== undefined) appendFileSync(values.more, `more=${second.cases.join(",")}\nfrom=${String(second.from)}\nrounds=${String(second.rounds)}\n`);
if (values.enforce === true) process.exitCode = result.exitCode;
