/**
 * The pair of the gate row of the partition store: the arm `partition` against the arm `control` of the same job. The two
 * arms share the runner, so this read needs no frozen limit and gives an outcome on each CPU model. It has two rules:
 *
 * - No transaction of the arm `partition` aborts, at each bound from 2 to 16 writes in flight.
 * - The arm `partition` completes the same share of its plan as the control, inside the noise of the control.
 */

import { median, noiseFloor } from "@mark1russell7/rigor-statistics";
import { KEEP_UP_SHARE, WINDOW_MS, parseTenantCase, type TenantCount } from "./tenant-cases.js";

/**
 * The default of the option `writesInFlight` of the store. This is a copy, because the source of the store needs the built
 * packages, and the verdict of the gate row starts with no build. A test reads that source and holds the copy.
 */
export const DEFAULT_BOUND = 8;

/** The least and the most bound of the writes in flight that the two rules hold for. */
export const PAIR_BOUNDS = { least: 2, most: 16 } as const;

/** The fewest children of the control that give a noise floor. One job of 3 rounds has 6, because the control is also its own A/A. */
export const PAIR_CONTROLS = 5;

/** The largest noise floor that can decide: the loss that the absolute reading of a rung also permits. A wider floor finds no loss. */
export const PAIR_NOISE_LIMIT = Number((1 - KEEP_UP_SHARE).toFixed(6));

/** The two rules in words, for the report. */
export const PAIR_RULE = `At ${PAIR_BOUNDS.least} to ${PAIR_BOUNDS.most} writes in flight, no transaction of the arm partition aborts. The median share of the plan of the arm partition is at most one noise floor below the median share of the control. The floor is 3 standard deviations over the children of the control, and at least the share of the writes that can be in flight at the end of the load.`;

/** The fields of a child that the pair reads. */
export type PairRow = Pick<TenantCount, "arm" | "case" | "planned" | "writesPerSecond" | "transactionsAborted" | "driverHeld" | "writesInFlight">;

/** One job of the pair. */
export interface PairJob {
  readonly file: string;
  readonly counts: readonly PairRow[];
}

/** The read of one job, case and bound. */
export interface PairRead {
  readonly file: string;
  readonly case: string;
  readonly bound: number;
  /** The transactions of the arm partition that aborted, over its children. */
  readonly aborts: number;
  /** The median share of the plan that ended inside the load, for each arm. The value is null for an arm with no child. */
  readonly partitionShare: number | null;
  readonly controlShare: number | null;
  /** The noise floor of the control, or null when the control has too few children. */
  readonly floor: number | null;
  readonly outcome: "pass" | "block" | "no read";
  readonly note: string;
}

/** This function gives the bound of the writes in flight of a child. A record with no bound has the default of the store. */
export const boundOf = (row: Pick<TenantCount, "writesInFlight">): number => (row.writesInFlight === undefined ? DEFAULT_BOUND : Number(row.writesInFlight));

/**
 * This function gives the share of its plan that a child completed inside the load. The plan of each child has its own
 * count of arrivals, so two rates do not compare and two shares do.
 */
export const planShareOf = (row: Pick<PairRow, "planned" | "writesPerSecond">): number => (row.writesPerSecond * (WINDOW_MS / 1000)) / row.planned;

const middle = (rows: readonly PairRow[]): number | null => (rows.length === 0 ? null : median(rows.map(planShareOf)));
const rounded = (value: number | null): number | null => (value === null ? null : Number(value.toFixed(5)));

/** This function reads one case of one job at one bound. */
function pairOf(file: string, name: string, bound: number, rows: readonly PairRow[], rounds: number): PairRead {
  const partition = rows.filter((row) => row.arm === "partition");
  const control = rows.filter((row) => row.arm === "control");
  const aborts = partition.reduce((sum, row) => sum + row.transactionsAborted, 0);
  const partitionShare = middle(partition);
  const controlShare = middle(control);
  // The writes that are in flight at the end of the load complete after it, in each arm
  const margin = partition.length === 0 ? 0 : (bound * parseTenantCase(name).processes) / median(partition.map((row) => row.planned));
  const floor = control.length < PAIR_CONTROLS || !Number.isFinite(margin) ? null : noiseFloor(control.map(planShareOf), { k: 3, minimum: PAIR_CONTROLS, margin });
  const read = (outcome: PairRead["outcome"], words: string): PairRead => ({
    file,
    case: name,
    bound,
    aborts,
    partitionShare: rounded(partitionShare),
    controlShare: rounded(controlShare),
    floor: rounded(floor),
    outcome,
    note: `${name} at ${bound} writes in flight: ${words}`,
  });
  if (!(bound >= PAIR_BOUNDS.least && bound <= PAIR_BOUNDS.most)) return read("no read", `the rules hold for ${PAIR_BOUNDS.least} to ${PAIR_BOUNDS.most} writes in flight only`);
  // A late driver sends its writes in a burst, and then two processes can conflict on the counter of one partition
  if (rows.some((row) => !row.driverHeld)) return read("no read", "a driver did not keep its schedule");
  // An abort with a driver on its schedule is a fault of the store, so it blocks before the reads of the control. This rule
  // is tighter than the abort limit of a rung, because no child of the runs of the gate row had an abort.
  if (aborts > 0) return read("block", `${aborts} transactions of the arm partition aborted, and the limit is 0`);
  if (!Number.isFinite(aborts)) return read("no read", "a child has no count of its aborted transactions");
  if (partition.length !== rounds) return read("no read", `${partition.length} children of the arm partition, not ${rounds}`);
  if (partitionShare === null || controlShare === null || floor === null) return read("no read", `${control.length} children of the control, and the noise floor needs ${PAIR_CONTROLS}`);
  if (floor > PAIR_NOISE_LIMIT) return read("no read", `the noise floor of the control is ${floor.toFixed(4)}, over ${PAIR_NOISE_LIMIT}`);
  const shares = `the share of the plan is ${partitionShare.toFixed(4)} against ${controlShare.toFixed(4)} for the control, with a noise floor of ${floor.toFixed(4)}`;
  return controlShare - partitionShare <= floor ? read("pass", `0 aborts, and ${shares}`) : read("block", `0 aborts, but ${shares}`);
}

/** This function gives the read of each job, case and bound that has a child of the arm `partition` or of the control. */
export function partitionPairs(jobs: readonly PairJob[], rounds = 3): PairRead[] {
  return jobs.flatMap(({ file, counts }) => {
    const rows = counts.filter((row) => row.arm === "partition" || row.arm === "control");
    const groups = Map.groupBy(rows, (row) => `${row.case} ${boundOf(row)}`);
    return [...groups.values()].map((own) => pairOf(file, own[0]!.case, boundOf(own[0]!), own, rounds));
  });
}
