/**
 * The spread of the write cases of the speed gate of the store, from stored runs of the gate whose head and base have one
 * write path. The functions read the bursts of each paired child, so they compare the measures of a child on the same bursts.
 */

import { childRecords, pairedChildOrder, type ChildRecords, type ChildSource, type JobRecords, type PairedTime } from "@mark1russell7/rigor-bench";
import { mean, median, quantile } from "@mark1russell7/rigor-statistics";
import { WRITE_CASES } from "./gate-verdict.js";
import { blockRecords, timesInOrder } from "./write-blocks.js";
import type { WriteCount } from "./write-cases.js";

/** The measures of a paired child: the ratio of the medians of the arms, or the median of the ratios of the blocks. */
export const MEASURES = ["medians", "blocks"] as const;

/** One measure of a paired child. */
export type Measure = (typeof MEASURES)[number];

/** One line of the counts of a paired child. */
export interface ChildLine extends WriteCount {
  readonly round: number;
}

/** The label of each source in the file of the counts. */
const LABELS: Readonly<Record<string, ChildSource>> = { before: "base", after: "candidate", copy: "copy" };

/** The two records of one child, with its job and its CPU model. */
export interface ChildRead {
  readonly run: string;
  readonly job: string;
  readonly cpu: string;
  readonly case: string;
  readonly records: ChildRecords;
}

/**
 * This function gives the records of each child of one job file from its lines. A child with no line of the source `copy` is
 * from the time before the paired children, so it gives no record. `steps` cuts each child to its first steps.
 */
export function readChildren(run: string, job: string, cpu: string, lines: readonly ChildLine[], measure: Measure, steps = Number.POSITIVE_INFINITY): ChildRead[] {
  const children = new Map<string, Partial<Record<ChildSource, number[]>>>();
  for (const line of lines) {
    const source = LABELS[line.arm];
    if (source === undefined) continue;
    const key = `${line.case}|${line.round}`;
    // The first burst of each source is its warm burst
    children.set(key, { ...children.get(key), [source]: line.burstTimesMs.slice(1) });
  }
  return [...children].flatMap(([key, bursts]) => {
    const [name, round] = key.split("|") as [string, string];
    const { base, candidate, copy } = bursts;
    if (base === undefined || candidate === undefined || copy === undefined) return [];
    const offset = WRITE_CASES.indexOf(name);
    const whole = pairedChildOrder(Number(round), offset, candidate.length / 2);
    const times = timesInOrder(whole, { base, candidate, copy });
    // A step has one block of four samples for each of the two pairs
    const kept = Math.min(candidate.length / 2, steps) * 8;
    const order = whole.slice(0, kept);
    const read = childRecords(name, Number(round), offset, order, times.slice(0, kept));
    return [{ run, job, cpu, case: name, records: measure === "blocks" ? blockRecords(read, order, times.slice(0, kept)) : read }];
  });
}

/** This function gives the log ratio of the candidate pair less the log ratio of the A/A pair: the number that the gate reads. */
export function differenceOf({ candidate, aa }: ChildRecords): number {
  return Math.log(candidate.b / candidate.a) - Math.log(aa.b / aa.a);
}

/** The spread of one case. A share is a part of the sum of the squares of the differences from the mean. */
export interface Spread {
  readonly children: number;
  readonly sd: number;
  /** The standard deviation that the middle half of a normal law with the same quartiles has. */
  readonly bodySd: number;
  /** The share between the CPU models, between the jobs of one model, and inside a job. */
  readonly model: number;
  readonly job: number;
  readonly inside: number;
  /** The share of the 5 percent of the children that are farthest from the median. */
  readonly tail: number;
  /** The children whose difference is over `SLOW_RATIO`, and the largest ratio. The gate drops them, so the record keeps them. */
  readonly slow: number;
  readonly slowest: number;
}

/** The ratio over which a child counts as a slow child. */
export const SLOW_RATIO = 1.25;

/** The distance between the quartiles of a normal law with a standard deviation of 1. */
const NORMAL_IQR = 1.349;

/** This function gives the sum of the squares between the groups of the rows, inside the groups `outer`. */
function between(rows: readonly { readonly value: number; readonly key: string; readonly outer: string }[]): number {
  const groupBy = (key: "key" | "outer"): Map<string, typeof rows> => {
    const out = new Map<string, typeof rows>();
    for (const row of rows) out.set(row[key], [...(out.get(row[key]) ?? []), row]);
    return out;
  };
  const outer = new Map([...groupBy("outer")].map(([key, own]) => [key, mean(own.map((row) => row.value))]));
  return [...groupBy("key").values()].reduce((sum, own) => sum + own.length * (mean(own.map((row) => row.value)) - outer.get(own[0]!.outer)!) ** 2, 0);
}

/** This function gives the spread of the differences of the children of one case. */
export function spreadOf(children: readonly ChildRead[]): Spread {
  const rows = children.map((child) => ({ value: differenceOf(child.records), cpu: child.cpu, job: `${child.cpu}|${child.run}|${child.job}` }));
  const values = rows.map((row) => row.value);
  const centre = mean(values);
  const total = values.reduce((sum, value) => sum + (value - centre) ** 2, 0);
  const model = between(rows.map((row) => ({ value: row.value, key: row.cpu, outer: "" })));
  const job = between(rows.map((row) => ({ value: row.value, key: row.job, outer: row.cpu })));
  const middle = median(values);
  const far = values.map((value) => (value - middle) ** 2).sort((a, b) => b - a);
  const tail = far.slice(0, Math.ceil(far.length * 0.05)).reduce((sum, value) => sum + value, 0);
  const all = far.reduce((sum, value) => sum + value, 0);
  const share = (part: number, whole: number): number => (whole === 0 ? 0 : part / whole);
  return {
    children: values.length,
    sd: Math.sqrt(total / Math.max(1, values.length - 1)),
    bodySd: (quantile(values, 0.75) - quantile(values, 0.25)) / NORMAL_IQR,
    model: share(model, total),
    job: share(job, total),
    inside: total === 0 ? 0 : 1 - share(model + job, total),
    tail: share(tail, all),
    slow: values.filter((value) => value > Math.log(SLOW_RATIO)).length,
    slowest: Math.exp(Math.max(...values)),
  };
}

/** This function gives the records of the jobs for the verdict. The rounds of a job are numbered from 0, so two runs can join. */
export function jobsOf(children: readonly ChildRead[]): JobRecords[] {
  const jobs = new Map<string, { candidate: PairedTime[]; aa: PairedTime[] }>();
  const next = new Map<string, number>();
  for (const { job, case: name, records } of children) {
    const own = jobs.get(job) ?? { candidate: [], aa: [] };
    const round = next.get(`${job}|${name}`) ?? 0;
    next.set(`${job}|${name}`, round + 1);
    own.candidate.push({ ...records.candidate, round });
    own.aa.push({ ...records.aa, round });
    jobs.set(job, own);
  }
  return [...jobs].map(([job, records]) => ({ job, ...records }));
}
