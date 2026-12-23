/**
 * The delay gate and the capacity laws of live queries.
 *
 * - The gate: at 1.2 changes a second and 100 open queries, the p99 of the delay of a write is `LIMIT_MS` or less, for each
 *   strategy. The delay goes from the write to the last query that shows it. The gate reads the interval of the p99: it
 *   passes when the whole interval is in the limit, and it blocks when the whole interval is past the limit.
 * - The laws: for each strategy, the delay and the CPU time of the server over the changes a second, and the CPU time and
 *   the memory of the server over the open queries. Each law gives a value with an interval at each rung, and its knee.
 *
 * An outcome that is not a pass fails the check. A `no read` tells that the run has too little data.
 */

import { fitLaw, FORMS, LAW_FORMAT, lawKnee, lawValue, type Law, type Run } from "@mark1russell7/capacity";
import { readLaw } from "@mark1russell7/capacity/schema";
import type { PairedTime } from "@mark1russell7/rigor-bench";
import { quantile, quantileInterval, sd } from "@mark1russell7/rigor-statistics";
import { LIVE_STRATEGIES, type LiveStrategyName } from "../src/contract/live/reader.js";
import { BUSY_RUNG, CASES, OPEN, parseCase, POLL_MS, rateOf, ROWS, RUNGS, USUAL_OPEN, type CaseKind } from "./live-cases.js";

/** The longest p99 of the delay, in milliseconds. A person who waits less than one second keeps the thought. */
export const LIMIT_MS = 1_000;

/** The fewest jobs of a run. With fewer jobs, one runner can decide the result. */
export const MIN_JOBS = 5;

/** The runs of the bootstrap of a fit. A law needs 40 replicates. */
const REPLICATES = 200;

/** The values that a child gives, in addition to its time. */
export interface ChildValues {
  /** The delay of each write in milliseconds. */
  readonly delays: readonly number[];
  readonly cpuMsPerSecond: number;
  readonly bytes: number;
}

/** A record of one round: the two sides are two children of the same build. */
export type LiveRecord = PairedTime & { readonly fields?: { readonly a: { readonly extra?: Readonly<Record<string, unknown>> }; readonly b: { readonly extra?: Readonly<Record<string, unknown>> } } };

/** The file of one job. */
export interface LiveJob {
  readonly job: string;
  readonly env: { readonly cpu: string; readonly node: string };
  readonly records: readonly LiveRecord[];
  readonly skipped: readonly { readonly case: string; readonly reason: string }[];
}

/** One child of a run, with its case. */
interface Child extends ChildValues {
  readonly job: string;
  readonly id: string;
}

/** This function gives each child of a run. */
const childrenOf = (jobs: readonly LiveJob[]): Child[] =>
  jobs.flatMap(({ job, records }) =>
    records.flatMap((record) =>
      (["a", "b"] as const).map((arm) => {
        const extra = record.fields?.[arm].extra as Partial<ChildValues> | undefined;
        if (extra?.delays === undefined || extra.cpuMsPerSecond === undefined || extra.bytes === undefined) throw new Error(`a child of the case ${record.case} did not give its values`);
        return { job, id: record.case, delays: extra.delays, cpuMsPerSecond: extra.cpuMsPerSecond, bytes: extra.bytes };
      }),
    ),
  );

/** The reason of a skip of a child over its time limit. */
const OVER_LIMIT = /^took more than \d+ ms$/;

/** This function gives the faults of the data of a run: a skip, too few jobs or an absent case. */
export function dataFaults(kind: CaseKind, jobs: readonly LiveJob[]): { readonly outcome: "block" | "no read"; readonly reasons: readonly string[] } | undefined {
  const skips = jobs.flatMap(({ job, skipped }) => skipped.map((skip) => ({ ...skip, words: `${skip.case} (job ${job}): ${skip.reason}` })));
  if (skips.length > 0) return { outcome: skips.some(({ reason }) => OVER_LIMIT.test(reason)) ? "block" : "no read", reasons: skips.map(({ words }) => words) };
  const count = new Set(jobs.map(({ job }) => job)).size;
  if (count < MIN_JOBS) return { outcome: "no read", reasons: [`the run needs ${MIN_JOBS} jobs or more, and it has ${count}`] };
  const absent = jobs.flatMap(({ job, records }) => CASES[kind].filter((id) => !records.some((record) => record.case === id)).map((id) => `no record of ${id} (job ${job})`));
  return absent.length > 0 ? { outcome: "no read", reasons: absent } : undefined;
}

/** The reading of one case of the gate. The times are in milliseconds. */
export interface DelayReading {
  readonly case: string;
  readonly writes: number;
  readonly median: number;
  readonly p99: number;
  readonly low: number;
  readonly high: number;
  readonly outcome: "pass" | "block" | "no read";
}

/** The verdict of the gate. */
export interface DelayVerdict {
  readonly outcome: "pass" | "block" | "no read";
  readonly reasons: readonly string[];
  readonly readings: readonly DelayReading[];
}

/** This function gives the verdict of the delay gate over the jobs of one run. */
export function delayVerdict(jobs: readonly LiveJob[]): DelayVerdict {
  const faults = dataFaults("gate", jobs);
  if (faults !== undefined) return { ...faults, readings: [] };
  const children = childrenOf(jobs);
  const readings = CASES.gate.map((id): DelayReading => {
    const delays = children.filter((child) => child.id === id).flatMap((child) => child.delays);
    const { low, high } = quantileInterval(delays, 0.99);
    return { case: id, writes: delays.length, median: quantile(delays, 0.5), p99: quantile(delays, 0.99), low, high, outcome: high <= LIMIT_MS ? "pass" : low > LIMIT_MS ? "block" : "no read" };
  });
  const bad = (["block", "no read"] as const).find((outcome) => readings.some((reading) => reading.outcome === outcome));
  if (bad === undefined) return { outcome: "pass", reasons: [], readings };
  return { outcome: bad, reasons: readings.filter((reading) => reading.outcome === bad).map((reading) => `${delayText(reading)}, limit ${LIMIT_MS} ms`), readings };
}

/** This function gives a reading of the gate as text. */
export const delayText = ({ case: id, writes, median, p99, low, high }: DelayReading): string => `${id}: p99 ${p99.toFixed(1)} ms (${low.toFixed(1)} to ${high.toFixed(1)}), median ${median.toFixed(1)} ms, ${writes} writes`;

/** The load variables of the laws. */
const VARIABLES = {
  changes: { unit: "{change}/s", scale: "log", loads: RUNGS.map(rateOf), words: "the changes a second", of: (id: string) => rateOf(parseCase(id).rung), takes: (id: string) => parseCase(id).open === USUAL_OPEN },
  queries: { unit: "{query}", scale: "log", loads: OPEN as readonly number[], words: "the open queries", of: (id: string) => parseCase(id).open, takes: (id: string) => parseCase(id).rung === BUSY_RUNG },
} as const;
type Variable = keyof typeof VARIABLES;

/** The measures of the laws. */
const MEASURES = {
  delay: { unit: "ms", words: "The median delay from a write to the last query that shows it", of: (child: Child) => quantile(child.delays, 0.5) },
  cpu: { unit: "{core}·ms/s", words: "The CPU time of the server", of: (child: Child) => child.cpuMsPerSecond },
  memory: { unit: "B", words: "The memory of the server for its open queries", of: (child: Child) => child.bytes },
} as const;
type Measure = keyof typeof MEASURES;

/** The laws of each strategy: a measure over one variable. */
export const LAWS: readonly { readonly strategy: LiveStrategyName; readonly measure: Measure; readonly variable: Variable }[] = LIVE_STRATEGIES.flatMap((strategy) => [
  { strategy, measure: "delay" as const, variable: "changes" as const },
  { strategy, measure: "cpu" as const, variable: "changes" as const },
  { strategy, measure: "cpu" as const, variable: "queries" as const },
  { strategy, measure: "memory" as const, variable: "queries" as const },
]);

/** This function gives one law over the jobs of a run, or each problem that `readLaw` finds in it. */
export function liveLaw({ strategy, measure, variable }: (typeof LAWS)[number], jobs: readonly LiveJob[], run: Run): { readonly law: Law } | { readonly problems: readonly string[] } {
  const { unit, scale, loads, words, of, takes } = VARIABLES[variable];
  const points = childrenOf(jobs)
    .filter(({ id }) => parseCase(id).strategy === strategy && takes(id))
    .map((child) => ({ load: of(child.id), value: MEASURES[measure].of(child), job: child.job }));
  const fit = fitLaw(
    { x: points.map((point) => point.load), y: points.map((point) => point.value) },
    { forms: FORMS.filter((form) => ["linear", "power", "hinge"].includes(form.id)), binding: { variable }, residual: "relative", bootstrapGroups: points.map((point) => point.job), runs: REPLICATES, seed: 1 },
  );
  if (fit.tag !== "ok") return { problems: [fit.error] };
  const cpu = jobs[0]!.env.cpu;
  const last = points.filter((point) => point.load === loads.at(-1)).map((point) => point.value);
  const read = readLaw({
    format: LAW_FORMAT,
    id: `client/live-query/${strategy}/${measure}-by-${variable}`,
    title: `${MEASURES[measure].words}, by ${words}, for the strategy ${strategy}`,
    subject: "client",
    measure: { id: measure, unit: MEASURES[measure].unit },
    variables: [{ id: variable, unit, min: loads[0], max: loads.at(-1), scale }],
    conditions: {
      "node.version": jobs[0]!.env.node,
      "cpu.model": cpu,
      ...(variable === "changes" ? { "open.queries": String(USUAL_OPEN) } : { "changes.per.day": String(BUSY_RUNG) }),
      "query.rows": String(ROWS),
      source: "a source in memory",
      ...(strategy === "poll" && { "poll.interval": `${POLL_MS} ms` }),
      ...(strategy === "local" && { readers: "in the server process" }),
    },
    form: fit.value.form,
    constants: fit.value.constants,
    replicates: fit.value.replicates,
    fit: fit.value.fit,
    points: points.map((point) => ({ load: { [variable]: point.load }, value: point.value, run: 0, job: run.date })),
    evidence: { runs: [run] },
    noise: { floor: 2 * sd(last), cpu, runs: [run] },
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

/** This function gives the value and the interval of a law at each load of its variable. A load with no interval is an error. */
export function rungValues(law: Law): RungValue[] {
  const variable = law.variables[0]!.id as Variable;
  return VARIABLES[variable].loads.map((load) => {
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
