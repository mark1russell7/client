/** The pairwise matrix of the switches: each pair of values that the rules permit is in one cell or more. */

import { coveringRows, random, tupleCoverage } from "@mark1russell7/rigor-generators";
import { faultPlan, faultsOf, type FaultPlan } from "@mark1russell7/rigor-chaos";
import { enumerateSpace } from "@mark1russell7/strategy-space";
import { OPTIONS_SPACE, SWITCHES, SWITCH_NAMES, optionsProblems, type CallFault, type EventOptions, type PlanStep } from "../src/index.js";
import { smallOptions } from "./backends.js";

/** The seed of the matrix. Another seed gives another matrix with the same pairs. */
export const MATRIX_SEED: number = 1221;

type Cell = Record<string, string>;

/** The values of each switch. */
export const DIMENSIONS: Readonly<Record<string, readonly string[]>> = Object.fromEntries(SWITCHES.map((one) => [one.name, one.values.map((value) => value.id)]));

/** This function tells if the rules permit two values together. */
export function permitted(pair: Cell): boolean {
  try {
    enumerateSpace(OPTIONS_SPACE, { mode: "sample", n: 1, seed: 1, draw: "walk", fixed: pair });
    return true;
  } catch (error) {
    if (error instanceof RangeError) return false;
    throw error;
  }
}

/** This function gives the pairs that no cell has and that the rules permit. */
export function missingPairs(cells: readonly Cell[]): readonly Cell[] {
  return tupleCoverage(cells, DIMENSIONS)
    .missing.map((text): Cell => Object.fromEntries(text.split("&").map((one) => one.split("=") as [string, string])))
    .filter(permitted);
}

/** This function gives the cells of the matrix. A covering array gives the first cells, and a cell for each open pair comes after them. */
export function matrixCells(seed: number = MATRIX_SEED): readonly Cell[] {
  const cells: Cell[] = coveringRows(DIMENSIONS, random(seed)).filter((row) => optionsProblems(smallOptions(row as Cell)).length === 0) as Cell[];
  for (const pair of missingPairs(cells)) {
    if (cells.some((cell) => Object.entries(pair).every(([name, value]) => cell[name] === value))) continue;
    const [config] = enumerateSpace(OPTIONS_SPACE, { mode: "sample", n: 1, seed: seed + cells.length, draw: "walk", fixed: pair });
    cells.push(Object.fromEntries(SWITCH_NAMES.map((name) => [name, config!.stages[name]!.option])));
  }
  return cells;
}

/** This function gives the switches of a cell, with the small params. */
export function cellOptions(cell: Cell): EventOptions {
  return smallOptions(cell);
}

/** This function gives the name of a cell: its values that are not the default. */
export function cellName(cell: Cell): string {
  const own = SWITCHES.filter((one) => cell[one.name] !== one.values[0]!.id).map((one) => `${one.name}=${cell[one.name]!}`);
  return own.length === 0 ? "defaults" : own.join(" ");
}

/** This function gives the plan of a seed: appends, work, failures, stops, starts, lost hosts and waits. */
export function seededPlan(seed: number): readonly PlanStep[] {
  const r = random(seed);
  return Array.from({ length: 24 }, (): PlanStep => {
    switch (r.weighted([5, 7, 1, 1, 1, 1, 2])) {
      case 0:
        return { do: "append", events: Array.from({ length: r.int(1, 6) }, () => ({ type: r.below(2), workspace: r.below(2), subject: r.below(3) })) };
      case 1:
        return { do: "work", worker: r.below(2), steps: r.int(1, 6) };
      case 2:
        return { do: "fail", times: r.int(1, 4) };
      case 3:
        return { do: "stop", at: r.pick(["before", "after"] as const) };
      case 4:
        return { do: "restart" };
      case 5:
        return { do: "failover" };
      default:
        return { do: "tick", ms: r.pick([5, 25, 100, 600, 1_500]) };
    }
  });
}

/** The fault plan of a cell: one fault in each third call of the backend. */
export function cellFaults(seed: number): FaultPlan {
  return faultPlan({ connections: 60, perConnection: 1, kinds: { delay: 2, cut: 3, reset: 3, duplicate: 2, stall: 1 }, within: { frame: 1 }, ranges: { delayMs: [5, 30], stallMs: [50, 200] } }, seed);
}

/**
 * This function gives the fault of a call from a fault plan of rigor-chaos. Connection `i` of the plan is call `3 * i`.
 * A cut stops the request, and a reset takes the answer away. A delay and a stall move the clock.
 */
export function callFault(plan: FaultPlan, call: number): CallFault | undefined {
  const [fault] = call % 3 === 0 ? faultsOf(plan, call / 3) : [];
  if (fault === undefined) return undefined;
  if (fault.kind === "cut") return "before";
  if (fault.kind === "reset") return "after";
  if (fault.kind === "duplicate") return "twice";
  return fault.kind === "delay" || fault.kind === "stall" ? { ms: fault.ms } : undefined;
}
