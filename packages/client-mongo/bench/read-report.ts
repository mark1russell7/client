/**
 * The report of the change read bench: `--jobs <folder> --out <file> [--run <id>]`. This script pools
 * the jobs, and writes for each arm and case the median and the worst of each measure. It also writes
 * the interval of the ratio candidate/base of the time of a burst, and the A/A band of the same run. The field
 * `base` gives the arm of each pair: with `before`, the candidate is `after`, and with `after`, the candidate is `before`.
 *
 * At the delay of the objective, the exit code is 1 for a block and 2 for no read. An annotation names each on the check line.
 * At that delay, each outcome, also a pass, writes the gate record into the folder `GATE_RECORD_DIR`.
 */

import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { aaBand, caseIntervals, gateLine, gateRecord, gateRunPlace, jobModels, poolRecords, type PairedTime, writeGateLine, writeGateRecord } from "@mark1russell7/rigor-bench";
import { median } from "@mark1russell7/rigor-statistics";
import type { ReadCount } from "./read-cases.js";
import { OBJECTIVE_ROUND_TRIPS, limitGainLine, limitGainRows, objectiveLine, objectiveRecordCases, objectiveRows, parseDelay } from "./read-objective.js";

interface JobFile {
  readonly job: string;
  readonly env?: { readonly cpu: string };
  /** The arm of each pair. A job of the suite `read` has no field, and its base is `before`. */
  readonly base?: string;
  readonly candidate: readonly PairedTime[];
  readonly aa: readonly PairedTime[];
  /** The other arms of the suite `read-bound`, by arm. */
  readonly shares?: Readonly<Record<string, readonly PairedTime[]>>;
}

const { values } = parseArgs({ options: { jobs: { type: "string" }, out: { type: "string" }, run: { type: "string" }, delay: { type: "string" } } });
if (values.jobs === undefined || values.out === undefined) throw new RangeError("this report needs --jobs and --out");
const delay = parseDelay(values.delay ?? "0");

const folder = values.jobs;
const names = readdirSync(folder);
const jobs = names.filter((name) => name.endsWith(".json")).map((name) => JSON.parse(readFileSync(join(folder, name), "utf8")) as JobFile);
const counts = names
  .filter((name) => name.endsWith(".jsonl"))
  .flatMap((name) => readFileSync(join(folder, name), "utf8").trim().split("\n"))
  .map((line) => JSON.parse(line) as ReadCount);

const round = (value: number, digits: number): number => Number(value.toFixed(digits));

const MEASURES = ["burstMs", "readsPerSecond", "commands", "writes", "probeMs", "probeP50Ms", "probeP95Ms", "otherMs", "otherP50Ms", "otherP95Ms", "loopMaxMs", "connections", "roundTripMs"] as const;

const groups = new Map<string, ReadCount[]>();
for (const row of counts) {
  const key = `${row.case}-${row.arm}`;
  groups.set(key, [...(groups.get(key) ?? []), row]);
}

const cells = [...groups.values()]
  .sort((a, b) => a[0]!.case.localeCompare(b[0]!.case) || a[0]!.arm.localeCompare(b[0]!.arm))
  .map((rows) => ({
    case: rows[0]!.case,
    arm: rows[0]!.arm,
    children: rows.length,
    measures: Object.fromEntries(
      MEASURES.map((measure) => {
        const list = rows.map((row) => row[measure]);
        return [measure, { median: round(median(list), 1), low: round(Math.min(...list), 1), high: round(Math.max(...list), 1) }];
      })
    ),
  }));

/**
 * The delay of the gate in milliseconds. At this delay the connections wait on the network, so the share of the pool controls the p95.
 * At a short round trip the work of the server sets the p95 of each client. There the row only reports (runs 42042004506 to 42105731536).
 */
const GATE_DELAY_MS = 20;

/** The objective of each arm and case. A later change of the share is read against these rows. */
const objective = {
  roundTrips: OBJECTIVE_ROUND_TRIPS,
  delayMs: delay,
  gate: delay === GATE_DELAY_MS,
  rows: objectiveRows(counts),
  /** The gain of the limit, for the arms with and with no limit in one job. */
  gain: limitGainRows(counts),
};

const pool = poolRecords(jobs.map(({ job, candidate, aa }) => ({ job, candidate, aa })));
const band = aaBand(pool.aa);

const report = {
  schema: "read-bench/1",
  run: values.run ?? "",
  base: [...new Set(jobs.map((job) => job.base ?? "before"))].join(" "),
  aa: { noise: round(band.noise, 4), high: round(band.high, 3), median: round(band.median, 3), cases: band.cases },
  burst: caseIntervals(pool.candidate).map((entry) => ({
    case: entry.case,
    ratio: round(entry.ratio, 4),
    low: round(entry.low, 4),
    high: round(entry.high, 4),
    bound: round(entry.high * band.high, 4),
    rounds: entry.rounds,
  })),
  shares: Object.fromEntries(
    [...new Set(jobs.flatMap((job) => Object.keys(job.shares ?? {})))].map((share) => [
      share,
      caseIntervals(poolRecords(jobs.map(({ job, shares, aa }) => ({ job, candidate: shares?.[share] ?? [], aa }))).candidate).map((entry) => ({
        case: entry.case,
        ratio: round(entry.ratio, 4),
        low: round(entry.low, 4),
        high: round(entry.high, 4),
        rounds: entry.rounds,
      })),
    ]),
  ),
  objective,
  cells,
  env: jobs.map(({ job, env }) => ({ job, env })),
};
writeFileSync(values.out, `${JSON.stringify(report, null, 2)}\n`);

for (const row of objective.rows) console.log(objectiveLine(row));
for (const row of objective.gain) console.log(limitGainLine(row));
const misses = objective.rows.filter((row) => row.arm === "after" && !row.holds);
const models = jobModels(jobs.flatMap(({ env }) => (env === undefined ? [] : [env])));
if (objective.gate) writeGateRecord(gateRecord({ gate: "read-bound", title: "The read-bound objective", enforced: true, at: new Date(), ...gateRunPlace(process.env), cases: objectiveRecordCases(objective.rows) }));
// An objective with no row of the arm after has no read. It is not a pass
if (objective.gate && !objective.rows.some((row) => row.arm === "after")) {
  const reason = `at ${String(delay)} ms the arm after has no case with records`;
  console.error(`NO READ: ${reason}. This is not a block and not a pass.`);
  writeGateLine(gateLine([], { title: "The read-bound objective", enforced: true, reason, models }));
  process.exitCode = 2;
} else if (objective.gate && misses.length > 0) {
  const reason = `at ${String(delay)} ms the arm after is over ${String(OBJECTIVE_ROUND_TRIPS)} round trips`;
  console.error(`BLOCK: ${reason} in ${misses.map((row) => row.case).join(", ")}.`);
  // Each case of the arm after is a read: a miss is a block, and a case within the objective is a pass
  const reads = objective.rows.filter((row) => row.arm === "after").map((row) => ({ case: row.case, outcome: row.holds ? "within" : "beyond" }));
  writeGateLine(gateLine(reads, { title: "The read-bound objective", enforced: true, reason, models }));
  process.exitCode = 1;
} else console.log(objective.gate ? `PASS: at ${String(delay)} ms the arm after is within ${String(OBJECTIVE_ROUND_TRIPS)} round trips in each case.` : `REPORT ONLY: the gate reads only a delay of ${String(GATE_DELAY_MS)} ms.`);
