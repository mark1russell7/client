/**
 * The parts that each bench of this package shares: the job files of a run, the faults of their data, and a capacity law
 * that is fitted over the jobs.
 */

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fitLaw, FORMS, LAW_FORMAT, lawKnee, lawValue, type Law, type Run } from "@mark1russell7/capacity";
import { readLaw } from "@mark1russell7/capacity/schema";
import { gateLine, gateRecord, gateRunPlace, jobModels, writeGateLine, writeGateRecord, type GateRecordCase, type PairedTime } from "@mark1russell7/rigor-bench";
import { sd } from "@mark1russell7/rigor-statistics";

/** The fewest jobs of a run. With fewer jobs, one runner can decide the result. */
export const MIN_JOBS = 5;

/** The runs of the bootstrap of a fit. A law needs 40 replicates. */
const REPLICATES = 200;

/** The file of one job. The two sides of a record are two children of the same build. */
export interface JobFile<R extends PairedTime = PairedTime> {
  readonly job: string;
  readonly env: { readonly cpu: string; readonly node: string };
  readonly records: readonly R[];
  /** The cases that the job skipped, as `freshRun` gives them. */
  readonly skipped: readonly { readonly case: string; readonly reason: string }[];
}

/** The outcome of a run that is not a pass, with its reasons. */
export interface RunFault {
  readonly outcome: "block" | "no read";
  readonly reasons: readonly string[];
}

/** This function reads the job files of a folder. */
export const readJobs = <T extends JobFile>(folder: string): T[] =>
  readdirSync(folder)
    .filter((name) => name.endsWith(".json"))
    .map((name) => JSON.parse(readFileSync(join(folder, name), "utf8")) as T);

/** The reason of a skip of a child over its time limit. */
export const OVER_LIMIT = /^took more than \d+ ms$/;

/** This function gives the faults of the data of a run: a skip, too few jobs or an absent case. */
export function dataFaults(cases: readonly string[], jobs: readonly JobFile[]): RunFault | undefined {
  const skips = jobs.flatMap(({ job, skipped }) => skipped.map((skip) => ({ ...skip, words: `${skip.case} (job ${job}): ${skip.reason}` })));
  if (skips.length > 0) return { outcome: skips.some(({ reason }) => OVER_LIMIT.test(reason)) ? "block" : "no read", reasons: skips.map(({ words }) => words) };
  const count = new Set(jobs.map(({ job }) => job)).size;
  if (count < MIN_JOBS) return { outcome: "no read", reasons: [`the run needs ${MIN_JOBS} jobs or more, and it has ${count}`] };
  const absent = jobs.flatMap(({ job, records }) => cases.filter((id) => !records.some((record) => record.case === id)).map((id) => `no record of ${id} (job ${job})`));
  return absent.length > 0 ? { outcome: "no read", reasons: absent } : undefined;
}

/** This function prints an outcome that is not a pass as the line of a gate, and fails the process. */
export function failRun(title: string, cases: readonly string[], jobs: readonly JobFile[], { outcome, reasons }: RunFault): void {
  const reads = cases.map((id) => ({ case: id, outcome: outcome === "block" ? ("beyond" as const) : outcome }));
  writeGateLine(gateLine(reads, { title, enforced: true, models: jobModels(jobs.map(({ env }) => env)), reason: reasons.join("; ") }));
  process.exitCode = 1;
}

/** This function gives the record cases of a run with no reading: each case of the bench with the outcome of the gate. */
export const unreadCases = (cases: readonly string[], outcome: RunFault["outcome"] | "pass"): GateRecordCase[] => cases.map((id) => ({ case: id, outcome: outcome === "block" ? "beyond" : outcome }));

/** This function writes the record of a gate into the folder `GATE_RECORD_DIR`. A gate calls it for each outcome, also for a pass. */
export function keepRun(gate: string, title: string, cases: readonly GateRecordCase[]): void {
  writeGateRecord(gateRecord({ gate, title, enforced: true, at: new Date(), ...gateRunPlace(process.env), cases }));
}

/** One measured value of a law. */
export interface LawPoint {
  readonly load: number;
  readonly value: number;
  readonly job: string;
}

/** The parts of a law that a bench gives. */
export interface LawParts {
  readonly id: string;
  readonly title: string;
  readonly measure: { readonly id: string; readonly unit: string };
  readonly variable: { readonly id: string; readonly unit: string };
  readonly conditions: Readonly<Record<string, string>>;
}

/** A law, or each problem that `readLaw` finds in it. */
export type MadeLaw = { readonly law: Law } | { readonly problems: readonly string[] };

/** This function fits one law with one variable over the points of a run. The jobs are the groups of the bootstrap. */
export function makeLaw({ id, title, measure, variable, conditions }: LawParts, points: readonly LawPoint[], env: JobFile["env"], run: Run): MadeLaw {
  const loads = points.map(({ load }) => load);
  const fit = fitLaw(
    { x: loads, y: points.map(({ value }) => value) },
    { forms: FORMS.filter((form) => ["linear", "power", "hinge"].includes(form.id)), binding: { variable: variable.id }, residual: "relative", bootstrapGroups: points.map(({ job }) => job), runs: REPLICATES, seed: 1 },
  );
  if (fit.tag !== "ok") return { problems: [fit.error] };
  const max = Math.max(...loads);
  const read = readLaw({
    format: LAW_FORMAT,
    id,
    title,
    subject: "client",
    measure,
    variables: [{ ...variable, min: Math.min(...loads), max, scale: "log" }],
    conditions: { "node.version": env.node, "cpu.model": env.cpu, ...conditions },
    form: fit.value.form,
    constants: fit.value.constants,
    replicates: fit.value.replicates,
    fit: fit.value.fit,
    points: points.map(({ load, value }) => ({ load: { [variable.id]: load }, value, run: 0, job: run.date })),
    evidence: { runs: [run] },
    noise: { floor: 2 * sd(points.filter(({ load }) => load === max).map(({ value }) => value)), cpu: env.cpu, runs: [run] },
  });
  return read.tag === "ok" ? { law: read.value } : { problems: read.error.map((problem) => `${problem.path}: ${problem.message}`) };
}

/** The value of a law at one load, with its interval. */
export interface RungValue {
  readonly load: number;
  readonly value: number;
  readonly low: number;
  readonly high: number;
}

/** This function gives the value and the interval of a law at each load of its points. A load with no interval is an error. */
export function rungValues(law: Law): RungValue[] {
  const variable = law.variables[0]!.id;
  const loads = [...new Set((law.points ?? []).map(({ load }) => load[variable]!))].sort((a, b) => a - b);
  return loads.map((load) => {
    const at = lawValue(law, { [variable]: load });
    if (at.tag !== "ok") throw new Error(`${law.id} has no interval at ${load}: ${JSON.stringify(at.error)}`);
    return { load, value: at.value.value, low: at.value.interval.low, high: at.value.interval.high };
  });
}

/** This function gives a law as lines of text: its form, its knee, and its value at each rung. */
export function lawLines(law: Law): string[] {
  const { id, unit, max } = law.variables[0]!;
  const found = lawKnee(law, id, { kind: "slope", factor: 2 });
  const at = found.tag === "ok" ? found.value.knee.value : null;
  const n = (value: number): string => value.toPrecision(3);
  return [`law ${law.id}: form ${law.form.id}, ${at === null ? `no knee up to ${n(max)} ${unit}` : `knee at ${n(at)} ${unit}`}`, ...rungValues(law).map(({ load, value, low, high }) => `  ${n(load)} ${unit}: ${n(value)} ${law.measure.unit} (${n(low)} to ${n(high)})`)];
}

/**
 * This function fits each law of a bench, prints it, and gives the problems. A CI run writes each law to `folder`. A run
 * outside CI writes no law.
 */
export function printLaws(laws: readonly { readonly id: string; readonly make: (run: Run) => MadeLaw }[], folder: string | undefined): string[] {
  const { GITHUB_SERVER_URL: server, GITHUB_REPOSITORY: repository, GITHUB_RUN_ID: id, GITHUB_SHA: commit } = process.env;
  const date = new Date().toISOString().replace(/\.\d+Z$/, "Z");
  const inCi = Boolean(server && repository && id && commit);
  // readLaw needs an address and a commit. A run outside CI has an address of no server
  const run = inCi ? { url: `${server}/${repository}/actions/runs/${id}`, commit: commit!, date } : { url: "https://localhost/not-a-ci-run", commit: "0".repeat(40), date };
  return laws.flatMap((item) => {
    const made = item.make(run);
    if ("problems" in made) return [`${item.id}: ${made.problems.join(" ")}`];
    console.log(lawLines(made.law).join("\n"));
    if (inCi && folder !== undefined) {
      mkdirSync(folder, { recursive: true });
      writeFileSync(join(folder, `${made.law.id.replaceAll("/", "_")}.law.json`), `${JSON.stringify(made.law)}\n`);
    }
    return [];
  });
}
