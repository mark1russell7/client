/**
 * The cases of the delay gate and of the capacity laws of live queries: `<strategy>-<changes a day>-<open queries>`.
 *
 * A child writes to one source, and each open query is one reader over its own client. The writes have a seed, and their
 * times are random in the window, so a poll cannot keep step with them.
 */

import { random, seedOf } from "@mark1russell7/rigor-generators";
import { median } from "@mark1russell7/rigor-statistics";
import { LIVE_STRATEGIES, type LiveStrategyName } from "../src/contract/live/reader.js";
import type { LiveSourceWrite } from "../src/contract/live/source.js";

const DAY_SECONDS = 86_400;

/** The counts of changes a day of the laws. The third one is the rate of the gate: 1.2 changes a second. */
export const RUNGS = [10_000, 30_000, 100_000, 300_000, 1_000_000] as const;
export const GATE_RUNG = 100_000;

/**
 * The two top counts of changes a day of the laws: 116 and 1,157 changes a second. A computer can be too slow for such a
 * rung. Its child then tells the reason, and the laws end at the last rung that runs.
 */
export const TOP_RUNGS = [10_000_000, 100_000_000] as const;

/** The longest p99 of the delay, in milliseconds. A person who waits less than one second keeps the thought. */
export const LIMIT_MS = 1_000;

/** The counts of open queries of the laws, and the count of a case that has another variable. */
export const OPEN = [10, 30, 100, 300, 1_000] as const;
export const USUAL_OPEN = 100;

/** The rung of the laws over the open queries. */
export const BUSY_RUNG = 1_000_000;

/** The wait between two polls in milliseconds. A poll with the default wait of 2 s has a delay of up to 2 s, so it cannot pass a gate of 1 s. */
export const POLL_MS = 500;

/** The rows of the query. */
export const ROWS = 100;

/** The kinds of a run: the cases of the gate, and the cases of the laws. */
export const KINDS = ["gate", "laws"] as const;
export type CaseKind = (typeof KINDS)[number];

/** One case of a run. */
export interface LiveCase {
  readonly strategy: LiveStrategyName;
  /** The count of changes a day. */
  readonly rung: number;
  /** The count of open queries. */
  readonly open: number;
}

const idOf = ({ strategy, rung, open }: LiveCase): string => `${strategy}-${rung}-${open}`;

/** This function gives the changes a second of a rung. */
export const rateOf = (rung: number): number => rung / DAY_SECONDS;

/** The ids of the cases of each kind. The laws vary one variable at a time. */
export const CASES: Readonly<Record<CaseKind, readonly string[]>> = {
  gate: LIVE_STRATEGIES.map((strategy) => idOf({ strategy, rung: GATE_RUNG, open: USUAL_OPEN })),
  laws: LIVE_STRATEGIES.flatMap((strategy) => [
    ...[...RUNGS, ...TOP_RUNGS].map((rung) => idOf({ strategy, rung, open: USUAL_OPEN })),
    ...OPEN.filter((open) => open !== USUAL_OPEN).map((open) => idOf({ strategy, rung: BUSY_RUNG, open })),
  ]),
};

/** This function reads the parts of a case from its id. */
export function parseCase(id: string): LiveCase {
  if (!CASES.gate.includes(id) && !CASES.laws.includes(id)) throw new RangeError(`no case ${id}`);
  const parts = id.split("-");
  const [rung, open] = parts.slice(-2).map(Number);
  return { strategy: parts.slice(0, -2).join("-") as LiveStrategyName, rung: rung!, open: open! };
}

/** This function tells that a case is at a top rung. */
export const isTop = (id: string): boolean => (TOP_RUNGS as readonly number[]).includes(parseCase(id).rung);

/** What a child read at the end of its window. */
export interface WindowRead {
  /** The delay of each write, in the order of the writes. A write that did not get to each query has `null`. */
  readonly delays: readonly (number | null)[];
  /** The sessions that the queries opened. */
  readonly sessions: number;
}

/**
 * This function gives the reason when the computer is too slow for a top rung, and `undefined` when the read is good. It
 * throws for a fault of the strategy at each rung: a write that did not arrive, or a query with a second session. A queue
 * that grows also leaves writes on their way, so the function examines it first.
 */
export function slowReason(id: string, { delays, sessions }: WindowRead): string | undefined {
  const { open } = parseCase(id);
  if (sessions !== open) throw new Error(`${id}: ${open} queries opened ${sessions} sessions`);
  const arrived = delays.filter((delay) => delay !== null);
  // A queue that grows has no steady delay, so its law has no meaning
  const end = arrived.length === 0 ? 0 : median(arrived.slice(-Math.ceil(arrived.length / 4)));
  if (isTop(id) && end > LIMIT_MS) return `the median delay at the end of the window is ${Math.round(end)} ms, so the messages wait in a queue that grows`;
  if (arrived.length < delays.length) throw new Error(`${id}: ${delays.length - arrived.length} of ${delays.length} writes did not get to each query`);
  return undefined;
}

/** This function gives the count of the writes of a child for a window of at least `seconds`. A slow rung has 3 writes or more. */
export const writesOf = (rung: number, seconds: number): number => Math.max(3, Math.ceil(rateOf(rung) * seconds));

/** One write of a run, with its time from the start of the window in milliseconds. */
export interface TimedWrite {
  readonly at: number;
  readonly write: LiveSourceWrite;
}

/** This function gives the seeded writes of a case, in the order of their times, in a window of `count` divided by the rate. */
export function writesFor(id: string, count: number): { readonly windowMs: number; readonly writes: readonly TimedWrite[] } {
  const windowMs = (count / rateOf(parseCase(id).rung)) * 1_000;
  const r = random(seedOf(`live delay ${id}`));
  const times = Array.from({ length: count }, () => r.next() * windowMs).sort((a, b) => a - b);
  return { windowMs, writes: times.map((at, n) => ({ at, write: { type: "set", id: `row-${r.int(0, ROWS - 1)}`, values: { n } } })) };
}
