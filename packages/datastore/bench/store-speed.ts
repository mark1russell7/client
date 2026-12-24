/**
 * The speed gate and the capacity laws of an open datastore, on the memory adapter and on the SQLite adapter.
 *
 * The gate has two parts, and each one must pass:
 *
 * - The growth: for 10 times more rows, the time of an operation grows less than its limit in `MAX_GROWTH`. The ratio is
 *   inside each job, so the speed of a runner does not change it. A `query` and a `collection` read each row, so their cost is
 *   linear. A `write` reads only the rows of its batch, so more rows in the store do not make it slower.
 * - The budget: at 10,000 rows, the median time of a call is `BUDGET_MS` or less, on each store.
 *
 * The laws give the CPU time and the memory of one call over the rows and over the size of a batch. Over the callers, they
 * give the CPU time of one call and the time until the last caller has its answer.
 *
 * An outcome that is not a pass fails the check. A `no read` tells that the run has too little data.
 */

import type { Run } from "@mark1russell7/capacity";
import { budgetRecordCases, budgetVerdict, growthVerdict, type BudgetVerdict, type GateRecordCase, type GrowthVerdict, type PairedTime } from "@mark1russell7/rigor-bench";
import { median } from "@mark1russell7/rigor-statistics";
import { dataFaults, makeLaw, unreadCases, type JobFile, type MadeLaw } from "./runs.js";
import { BUDGET_ROWS, CASES, OPERATIONS, parseCase, STORES, USUAL, type Operation, type StoreName } from "./store-cases.js";

/**
 * The largest growth of an operation for 10 times more rows. For a read it is two times a linear cost. For a write it is
 * less than one third of a linear cost.
 */
export const MAX_GROWTH: Readonly<Record<Operation, number>> = { write: 3, query: 20, collection: 20 };

/**
 * The largest median time of a call at 10,000 rows, in milliseconds. It is a claim and not a measurement: with it, a page of
 * five queries in sequence has its rows in one second.
 */
export const BUDGET_MS = 200;

/** The largest difference between the medians of two children of the same build, in milliseconds. A larger one is noise. */
export const MAX_DIFFERENCE_MS = 50;

/** The values that a child gives, in addition to its time. */
export interface ChildValues {
  readonly cpuMs: number;
  readonly bytes: number;
}

type Extra = { readonly extra?: Readonly<Record<string, unknown>> };

/** The file of one job. */
export type StoreJob = JobFile<PairedTime & { readonly fields?: { readonly a: Extra; readonly b: Extra } }>;

/** The growth of one operation on one store. */
export interface StoreGrowth {
  readonly operation: Operation;
  readonly store: StoreName;
  readonly verdict: GrowthVerdict;
}

/** The time of one operation on the two stores at one count of rows, in milliseconds. */
export interface StorePair {
  readonly operation: Operation;
  readonly rows: number;
  readonly times: Readonly<Record<StoreName, number>>;
}

/** The verdict of the gate. The readings are there when the run has all its data. */
export interface StoreSpeed {
  readonly outcome: "pass" | "block" | "no read";
  /** The reasons of an outcome that is not a pass. */
  readonly reasons: readonly string[];
  readonly growths?: readonly StoreGrowth[];
  readonly budget?: BudgetVerdict;
  readonly pairs?: readonly StorePair[];
}

/** This function gives the verdict of the speed gate over the jobs of one run. */
export function storeSpeed(jobs: readonly StoreJob[]): StoreSpeed {
  const faults = dataFaults(CASES.gate, jobs);
  if (faults !== undefined) return faults;
  const records = jobs.flatMap(({ job, records: own }) => own.map((record) => ({ job, record, ...parseCase(record.case) })));
  const growths = OPERATIONS.flatMap((operation) =>
    STORES.map((store): StoreGrowth => ({
      operation,
      store,
      verdict: growthVerdict(
        records.filter((item) => item.operation === operation && item.store === store).flatMap(({ job, record, rows }) => [record.a, record.b].map((value) => ({ job, size: rows, value }))),
        { maxGrowth: MAX_GROWTH[operation] },
      ),
    })),
  );
  const side = (arm: "a" | "b") => records.filter(({ rows }) => rows === BUDGET_ROWS).map(({ record }) => ({ case: record.case, round: record.round, value: record[arm] }));
  const budget = budgetVerdict(side("a"), side("b"), { limit: BUDGET_MS, maxDifference: MAX_DIFFERENCE_MS });
  const timeOf = (id: string): number => median(records.filter(({ record }) => record.case === id).flatMap(({ record }) => [record.a, record.b]));
  const pairs = CASES.gate
    .map((id) => ({ id, ...parseCase(id) }))
    .filter(({ store }) => store === "memory")
    .map(({ id, operation, rows }): StorePair => ({ operation, rows, times: { memory: timeOf(id), sqlite: timeOf(id.replace("-memory-", "-sqlite-")) } }));
  const readings = [
    ...growths.flatMap(({ operation, store, verdict }) =>
      verdict.steps.map(({ outcome, median: middle, low, high, from, to }) => ({
        outcome,
        words: `${operation} on ${store} grows ${middle.toFixed(1)}x (${low.toFixed(1)} to ${high.toFixed(1)}) from ${from} to ${to} rows, limit ${MAX_GROWTH[operation]}x`,
      })),
    ),
    { outcome: budget.outcome, words: `budget of ${BUDGET_MS} ms: ${budget.reason}` },
  ];
  const reasonsOf = (outcome: (typeof readings)[number]["outcome"]): string[] => readings.filter((reading) => reading.outcome === outcome).map(({ words }) => words);
  const beyond = reasonsOf("beyond");
  const open = reasonsOf("cannot decide");
  return { outcome: beyond.length > 0 ? "block" : open.length > 0 ? "no read" : "pass", reasons: beyond.length > 0 ? beyond : open, growths, budget, pairs };
}

/** This function gives the cases of the gate record: each step of the growth and the budget, with the value and the limit. */
export function storeRecordCases({ outcome, growths, budget }: StoreSpeed): GateRecordCase[] {
  if (growths === undefined || budget === undefined) return unreadCases(CASES.gate, outcome);
  const steps = growths.flatMap(({ operation, store, verdict }) => verdict.steps.map(({ outcome, median, low, high, from, to }) => ({ case: `${operation} on ${store} ${from} to ${to} rows`, outcome, value: median, low, high, limit: MAX_GROWTH[operation], unit: "ratio" })));
  return [...steps, ...budgetRecordCases(budget, "ms")];
}

/** One child of a run, with its case and its time. */
interface Child extends ChildValues {
  readonly job: string;
  readonly id: string;
  readonly ms: number;
}

/** This function gives each child of a run. */
const childrenOf = (jobs: readonly StoreJob[]): Child[] =>
  jobs.flatMap(({ job, records }) =>
    records.flatMap((record) =>
      (["a", "b"] as const).map((arm) => {
        const extra = record.fields?.[arm].extra as Partial<ChildValues> | undefined;
        if (extra?.cpuMs === undefined || extra.bytes === undefined) throw new Error(`a child of the case ${record.case} did not give its values`);
        return { job, id: record.case, ms: record[arm], cpuMs: extra.cpuMs, bytes: extra.bytes };
      }),
    ),
  );

/** The load variables of the laws, each with its operation. */
const VARIABLES = {
  rows: { unit: "{row}", operation: "query", words: "the rows of the store" },
  batch: { unit: "{write}", operation: "write", words: "the size of the batch" },
  callers: { unit: "{caller}", operation: "query", words: "the calls at the same time" },
} as const;
type Variable = keyof typeof VARIABLES;

/** The measures of the laws. */
const MEASURES = {
  cpu: { unit: "{core}·ms", words: "The CPU time of one call", of: (child: Child) => child.cpuMs },
  memory: { unit: "B", words: "The memory that one call gets from the heap", of: (child: Child) => child.bytes },
  time: { unit: "ms", words: "The time until the last caller has its answer", of: (child: Child) => child.ms },
} as const;
type Measure = keyof typeof MEASURES;

/** The laws of each store: a measure over one variable. */
export const LAWS: readonly { readonly store: StoreName; readonly measure: Measure; readonly variable: Variable }[] = STORES.flatMap((store) => [
  { store, measure: "cpu" as const, variable: "rows" as const },
  { store, measure: "memory" as const, variable: "rows" as const },
  { store, measure: "cpu" as const, variable: "batch" as const },
  { store, measure: "memory" as const, variable: "batch" as const },
  { store, measure: "cpu" as const, variable: "callers" as const },
  { store, measure: "time" as const, variable: "callers" as const },
]);

/** This function gives one law over the jobs of a run, or each problem that `readLaw` finds in it. */
export function storeLaw({ store, measure, variable }: (typeof LAWS)[number], jobs: readonly StoreJob[], run: Run): MadeLaw {
  const { unit, operation, words } = VARIABLES[variable];
  const others = (Object.keys(VARIABLES) as Variable[]).filter((name) => name !== variable);
  return makeLaw(
    {
      id: `client/datastore/${store}/${operation}-${measure}-by-${variable}`,
      title: `${MEASURES[measure].words}, by ${words}, for a ${operation} on the ${store} adapter`,
      measure: { id: measure, unit: MEASURES[measure].unit },
      variable: { id: variable, unit },
      conditions: { operation, ...Object.fromEntries(others.map((name) => [name, String(USUAL[name])])) },
    },
    childrenOf(jobs)
      .map((child) => ({ child, at: parseCase(child.id) }))
      .filter(({ at }) => at.store === store && at.operation === operation && others.every((name) => at[name] === USUAL[name]))
      .map(({ child, at }) => ({ load: at[variable], value: MEASURES[measure].of(child), job: child.job })),
    jobs[0]!.env,
    run,
  );
}
